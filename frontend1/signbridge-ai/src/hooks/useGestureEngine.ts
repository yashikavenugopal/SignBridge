import { useEffect, useRef, useState, useCallback } from "react";
import type React from "react";
import { HandLandmarker, FilesetResolver, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import { API_BASE_URL } from "../config";
import { loadSettings } from "../utils/settings";

// ── Landmark normalization (contract with backend) ─────────────────────────
function normalizeLandmarks(landmarks: NormalizedLandmark[]): number[] | null {
  if (!landmarks || landmarks.length === 0) return null;
  const wrist = landmarks[0];
  const shifted = landmarks.map((p) => ({
    x: p.x - wrist.x,
    y: p.y - wrist.y,
    z: p.z - wrist.z,
  }));
  const ref = shifted[9]; // Middle finger MCP joint
  const scale = Math.sqrt(ref.x ** 2 + ref.y ** 2 + ref.z ** 2) || 1;
  return shifted.flatMap((p) => [p.x / scale, p.y / scale, p.z / scale]);
}

function maxVectorDelta(a: number[] | null, b: number[]): number {
  if (!a || a.length !== b.length) return Infinity;
  let maxD = 0;
  for (let i = 0; i < b.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

const STABLE_CLASSIFICATIONS_NEEDED = 4;
const CLASSIFY_INTERVAL_MS = 160;
const STATIONARY_HEARTBEAT_MS = 420;
const LANDMARK_UI_SYNC_MS = 110;
const SEQUENCE_WINDOW_LEN = 8;

// ── Module-level Shared MediaPipe HandLandmarker Singleton ────────────────────
let sharedLandmarker: HandLandmarker | null = null;
let sharedNumHands: number | null = null;
let sharedInitPromise: Promise<HandLandmarker> | null = null;

async function acquireSharedHandLandmarker(numHands: 1 | 2): Promise<HandLandmarker> {
  if (sharedLandmarker && sharedNumHands === numHands) {
    return sharedLandmarker;
  }
  if (sharedInitPromise && sharedNumHands === numHands) {
    return sharedInitPromise;
  }

  if (sharedLandmarker && sharedNumHands !== numHands) {
    try {
      sharedLandmarker.close();
    } catch {
      // ignore close errors
    }
    sharedLandmarker = null;
  }

  sharedNumHands = numHands;
  sharedInitPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm"
    );
    for (const delegate of ["GPU", "CPU"] as const) {
      try {
        const lm = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate,
          },
          runningMode: "VIDEO",
          numHands,
        });
        sharedLandmarker = lm;
        return lm;
      } catch (err) {
        console.warn(`HandLandmarker ${delegate} init failed:`, err);
      }
    }
    throw new Error("HandLandmarker initialization failed on both GPU and CPU delegates.");
  })();

  try {
    return await sharedInitPromise;
  } catch (err) {
    sharedInitPromise = null;
    sharedNumHands = null;
    throw err;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    if (sharedLandmarker) {
      try {
        sharedLandmarker.close();
      } catch {
        // ignore
      }
      sharedLandmarker = null;
      sharedInitPromise = null;
    }
  });
}

export interface CustomGesturePrediction {
  label: string | null;
  best_match?: string;
  confidence: number;
  is_unknown?: boolean;
  gesture_type?: string;
  source?: string;
  custom_prediction?: {
    label: string | null;
    best_match?: string;
    confidence: number;
    is_unknown?: boolean;
    gesture_type?: string;
  };
}

export interface GestureResult {
  label: string | null;
  best_match?: string;
  confidence: number;
  is_unknown?: boolean;
  top3?: [string, number][];
  custom_gesture?: CustomGesturePrediction | null;
  source?: string;
}

export interface GestureEngineState {
  isReady: boolean;
  hasHand: boolean;
  mediaPipeError: string | null;
  currentGesture: GestureResult | null;
  confirmedGesture: string | null;
  lastLandmarks: NormalizedLandmark[] | null;
  landmarksRef: React.MutableRefObject<NormalizedLandmark[] | null>;
  classificationSeq: number;
  backendError: string | null;
  getCurrentVector: () => number[] | null;
  getRecentSequence: () => number[][];
}

export function useGestureEngine(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  numHands: 1 | 2 = 1
): GestureEngineState {
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const [isReady, setIsReady] = useState(() => Boolean(sharedLandmarker && sharedNumHands === numHands));
  const [hasHand, setHasHand] = useState(false);
  const [mediaPipeError, setMediaPipeError] = useState<string | null>(null);

  const sessionIdRef = useRef<string>(
    `sess_${Math.random().toString(36).slice(2, 10)}`
  );

  const currentVectorRef = useRef<number[] | null>(null);
  const landmarksRef = useRef<NormalizedLandmark[] | null>(null);
  const recentSeqRef = useRef<number[][]>([]);
  const [lastLandmarks, setLastLandmarks] = useState<NormalizedLandmark[] | null>(null);

  const [currentGesture, setCurrentGesture] = useState<GestureResult | null>(null);
  const [classificationSeq, setClassificationSeq] = useState(0);

  const stableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const [confirmedGesture, setConfirmedGesture] = useState<string | null>(null);

  const lastClassifyAtRef = useRef<number>(0);
  const lastUiSyncAtRef = useRef<number>(0);
  const lastTimestampRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const lastSentVecRef = useRef<number[] | null>(null);
  const lastSentAtRef = useRef<number>(0);
  const isRequestInFlightRef = useRef<boolean>(false);
  const hadHandRef = useRef<boolean>(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const thresholdRef = useRef<number>(loadSettings().confidenceThreshold);

  useEffect(() => {
    const syncSettings = () => {
      thresholdRef.current = loadSettings().confidenceThreshold;
    };
    window.addEventListener("signbridge-settings-updated", syncSettings as EventListener);
    window.addEventListener("storage", syncSettings);
    return () => {
      window.removeEventListener("signbridge-settings-updated", syncSettings as EventListener);
      window.removeEventListener("storage", syncSettings);
    };
  }, []);

  // ── Acquire Shared MediaPipe HandLandmarker Singleton ─────────────────────
  useEffect(() => {
    let cancelled = false;
    setMediaPipeError(null);

    acquireSharedHandLandmarker(numHands)
      .then((lm) => {
        if (!cancelled) {
          landmarkerRef.current = lm;
          setIsReady(true);
          setMediaPipeError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMediaPipeError(
            "Hand tracking model could not initialize (check WebGL support or internet access for MediaPipe WASM)."
          );
        }
      });

    return () => {
      cancelled = true;
      landmarkerRef.current = null;
    };
  }, [numHands]);

  // ── Frame-Synced RAF Loop (skips unchanged video frames & redundant stationary HTTP calls)
  useEffect(() => {
    let rafId = 0;
    let unmounted = false;

    async function classifyRemote(vector: number[], sequenceSnapshot: number[][]) {
      if (isRequestInFlightRef.current || unmounted) return;
      isRequestInFlightRef.current = true;
      lastSentVecRef.current = vector;
      lastSentAtRef.current = performance.now();

      try {
        const res = await fetch(`${API_BASE_URL}/classify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vector,
            sequence: sequenceSnapshot.length >= 2 ? sequenceSnapshot : undefined,
            session_id: sessionIdRef.current,
            confidence_threshold: thresholdRef.current,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (unmounted) return;
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setBackendError((data as any).error ?? `Server error ${res.status}`);
          setCurrentGesture(null);
          return;
        }
        setBackendError(null);
        const data = (await res.json()) as GestureResult;
        const customPred = data.custom_gesture;
        const customLabel =
          customPred && !customPred.is_unknown ? customPred.label ?? null : null;
        const baseLabel = !data.is_unknown ? data.label ?? null : null;

        let resolvedLabel = baseLabel;
        let resolvedConf = data.confidence ?? 0;
        let resolvedSource = "base_landmark";
        if (
          customLabel &&
          customPred &&
          (baseLabel === null || customPred.confidence >= resolvedConf)
        ) {
          resolvedLabel = customLabel;
          resolvedConf = customPred.confidence;
          resolvedSource = "custom_landmark";
        }

        const normalizedResult: GestureResult = {
          label: resolvedLabel,
          best_match: resolvedLabel ?? customPred?.best_match ?? data.best_match,
          confidence: resolvedConf,
          is_unknown: resolvedLabel === null,
          top3: data.top3 ?? [],
          custom_gesture: customPred ?? null,
          source: resolvedSource,
        };

        setCurrentGesture(normalizedResult);
        setClassificationSeq((seq) => seq + 1);

        if (normalizedResult.label && normalizedResult.label === stableRef.current.label) {
          stableRef.current.count += 1;
        } else {
          stableRef.current = {
            label: normalizedResult.label ?? null,
            count: normalizedResult.label ? 1 : 0,
          };
        }

        if (stableRef.current.count >= STABLE_CLASSIFICATIONS_NEEDED && normalizedResult.label) {
          setConfirmedGesture(normalizedResult.label);
          stableRef.current.count = 0;
        }
      } catch {
        if (!unmounted) {
          setBackendError(`Can't reach gesture model server (${API_BASE_URL})`);
          setCurrentGesture(null);
        }
      } finally {
        isRequestInFlightRef.current = false;
      }
    }

    function resetRemoteSmoothing() {
      fetch(`${API_BASE_URL}/classify/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionIdRef.current }),
      }).catch(() => {});
    }

    function loop() {
      if (unmounted) return;
      const video = videoRef.current;
      if (
        video &&
        video.readyState >= 2 &&
        video.videoWidth > 0 &&
        landmarkerRef.current &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        lastVideoTimeRef.current = video.currentTime;
        try {
          const now = performance.now();
          const timestamp = Math.max(now, lastTimestampRef.current + 1);
          lastTimestampRef.current = timestamp;

          const result = landmarkerRef.current.detectForVideo(video, timestamp);
          if (result.landmarks?.length > 0) {
            const raw = result.landmarks[0];
            landmarksRef.current = raw;
            const vec = normalizeLandmarks(raw);
            currentVectorRef.current = vec;

            if (vec) {
              recentSeqRef.current.push(vec);
              if (recentSeqRef.current.length > SEQUENCE_WINDOW_LEN) {
                recentSeqRef.current.shift();
              }
            }

            if (!hadHandRef.current) {
              hadHandRef.current = true;
              setHasHand(true);
              setLastLandmarks(raw);
              lastUiSyncAtRef.current = now;
            } else if (now - lastUiSyncAtRef.current >= LANDMARK_UI_SYNC_MS) {
              lastUiSyncAtRef.current = now;
              setLastLandmarks(raw);
            }

            if (vec && now - lastClassifyAtRef.current >= CLASSIFY_INTERVAL_MS) {
              const delta = maxVectorDelta(lastSentVecRef.current, vec);
              const heartbeatDue = now - lastSentAtRef.current >= STATIONARY_HEARTBEAT_MS;
              if (delta >= 0.004 || heartbeatDue) {
                lastClassifyAtRef.current = now;
                classifyRemote(vec, [...recentSeqRef.current]);
              }
            }
          } else if (hadHandRef.current) {
            hadHandRef.current = false;
            setHasHand(false);
            landmarksRef.current = null;
            currentVectorRef.current = null;
            lastSentVecRef.current = null;
            recentSeqRef.current = [];
            setLastLandmarks(null);
            setCurrentGesture(null);
            stableRef.current = { label: null, count: 0 };
            resetRemoteSmoothing();
          }
        } catch {
          // Ignore single-frame detection timing glitches
        }
      }
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
    return () => {
      unmounted = true;
      cancelAnimationFrame(rafId);
    };
  }, [videoRef]);

  const getCurrentVector = useCallback(() => currentVectorRef.current, []);
  const getRecentSequence = useCallback(() => [...recentSeqRef.current], []);

  return {
    isReady,
    hasHand,
    mediaPipeError,
    currentGesture,
    confirmedGesture,
    lastLandmarks,
    landmarksRef,
    classificationSeq,
    backendError,
    getCurrentVector,
    getRecentSequence,
  };
}
