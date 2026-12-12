import { useEffect, useRef, useState, useCallback } from "react";
import type React from "react";
import { HandLandmarker, FilesetResolver, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import { API_BASE_URL } from "../config";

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

const STABLE_CLASSIFICATIONS_NEEDED = 4;
const CLASSIFY_INTERVAL_MS = 160;

export interface GestureResult {
  label: string | null;
  best_match?: string;
  confidence: number;
  is_unknown?: boolean;
  top3?: [string, number][];
}

export interface GestureEngineState {
  isReady: boolean;
  currentGesture: GestureResult | null;
  confirmedGesture: string | null;
  lastLandmarks: NormalizedLandmark[] | null;
  classificationSeq: number;
  backendError: string | null;
  getCurrentVector: () => number[] | null;
}

export function useGestureEngine(
  videoRef: React.RefObject<HTMLVideoElement | null>
): GestureEngineState {
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const [isReady, setIsReady] = useState(false);

  const sessionIdRef = useRef<string>(
    `sess_${Math.random().toString(36).slice(2, 10)}`
  );

  const currentVectorRef = useRef<number[] | null>(null);
  const [lastLandmarks, setLastLandmarks] = useState<NormalizedLandmark[] | null>(null);

  const [currentGesture, setCurrentGesture] = useState<GestureResult | null>(null);
  const [classificationSeq, setClassificationSeq] = useState(0);

  const stableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const [confirmedGesture, setConfirmedGesture] = useState<string | null>(null);

  const lastClassifyAtRef = useRef<number>(0);
  const lastTimestampRef = useRef<number>(0);
  const isRequestInFlightRef = useRef<boolean>(false);
  const hadHandRef = useRef<boolean>(false);
  const [backendError, setBackendError] = useState<string | null>(null);

  // ── Initialise MediaPipe HandLandmarker ────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function init() {
      for (const delegate of ["GPU", "CPU"] as const) {
        try {
          const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
          );
          const lm = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
              delegate,
            },
            runningMode: "VIDEO",
            numHands: 1,
          });
          if (!cancelled) {
            landmarkerRef.current = lm;
            setIsReady(true);
            console.log(`MediaPipe HandLandmarker initialized successfully (${delegate})`);
          }
          return;
        } catch (err) {
          console.warn(`HandLandmarker ${delegate} init failed:`, err);
        }
      }
    }

    init();
    return () => { cancelled = true; };
  }, []);

  // ── RAF animation loop for hand detection ──────────────────────────────────
  useEffect(() => {
    let rafId: number;

    async function classifyRemote(vector: number[]) {
      if (isRequestInFlightRef.current) return;
      isRequestInFlightRef.current = true;
      try {
        const res = await fetch(`${API_BASE_URL}/classify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            vector,
            session_id: sessionIdRef.current,
          }),
          signal: AbortSignal.timeout(2000),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setBackendError((data as any).error ?? `Server error ${res.status}`);
          setCurrentGesture(null);
          return;
        }
        setBackendError(null);
        const data = (await res.json()) as GestureResult;
        const normalizedResult: GestureResult = {
          label: data.label ?? null,
          best_match: data.best_match,
          confidence: data.confidence ?? 0,
          is_unknown: data.is_unknown,
          top3: data.top3 ?? [],
        };

        setCurrentGesture(normalizedResult.label ? normalizedResult : null);
        setClassificationSeq((seq) => seq + 1);

        // Advance stability count ONLY once per remote classification response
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
        setBackendError("Can't reach gesture model server");
        setCurrentGesture(null);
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
      const video = videoRef.current;
      if (video && video.readyState >= 2 && landmarkerRef.current) {
        try {
          const now = performance.now();
          const timestamp = Math.max(now, lastTimestampRef.current + 1);
          lastTimestampRef.current = timestamp;

          const result = landmarkerRef.current.detectForVideo(video, timestamp);
          if (result.landmarks?.length > 0) {
            hadHandRef.current = true;
            const raw = result.landmarks[0];
            setLastLandmarks(raw);
            const vec = normalizeLandmarks(raw);
            currentVectorRef.current = vec;

            if (now - lastClassifyAtRef.current >= CLASSIFY_INTERVAL_MS) {
              lastClassifyAtRef.current = now;
              if (vec) classifyRemote(vec);
            }
          } else {
            if (hadHandRef.current) {
              hadHandRef.current = false;
              resetRemoteSmoothing();
            }
            setLastLandmarks(null);
            currentVectorRef.current = null;
            setCurrentGesture(null);
            stableRef.current = { label: null, count: 0 };
          }
        } catch {
          // Ignore frame detection timing glitches
        }
      }
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [videoRef]);

  const getCurrentVector = useCallback(() => currentVectorRef.current, []);

  return {
    isReady,
    currentGesture,
    confirmedGesture,
    lastLandmarks,
    classificationSeq,
    backendError,
    getCurrentVector,
  };
}
