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

const STABLE_FRAMES_NEEDED = 8;
const CLASSIFY_INTERVAL_MS = 160;

export interface GestureResult {
  label: string | null;
  best_match?: string;
  confidence: number;
  top3?: [string, number][];
}


export interface GestureEngineState {
  isReady: boolean;
  currentGesture: GestureResult | null;
  confirmedGesture: string | null;
  lastLandmarks: NormalizedLandmark[] | null;
  backendError: string | null;
  getCurrentVector: () => number[] | null;
}

export function useGestureEngine(
  videoRef: React.RefObject<HTMLVideoElement | null>
): GestureEngineState {
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const [isReady, setIsReady] = useState(false);

  const currentVectorRef = useRef<number[] | null>(null);
  const [lastLandmarks, setLastLandmarks] = useState<NormalizedLandmark[] | null>(null);

  const remoteResultRef = useRef<GestureResult>({ label: null, confidence: 0 });
  const [currentGesture, setCurrentGesture] = useState<GestureResult | null>(null);

  const stableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const [confirmedGesture, setConfirmedGesture] = useState<string | null>(null);

  const lastClassifyAtRef = useRef<number>(0);
  const lastTimestampRef = useRef<number>(0);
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
      try {
        const res = await fetch(`${API_BASE_URL}/classify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vector }),
          signal: AbortSignal.timeout(2000),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setBackendError((data as any).error ?? `Server error ${res.status}`);
          remoteResultRef.current = { label: null, confidence: 0 };
          return;
        }
        setBackendError(null);
        const data = await res.json() as GestureResult;
        remoteResultRef.current = {
          label: data.label ?? null,
          best_match: data.best_match,
          confidence: data.confidence ?? 0,
          top3: data.top3 ?? [],
        };

      } catch {
        setBackendError("Can't reach gesture model server");
        remoteResultRef.current = { label: null, confidence: 0 };
      }
    }

    function loop() {
      const video = videoRef.current;
      if (video && video.readyState >= 2 && landmarkerRef.current) {
        try {
          // Guarantee strictly increasing timestamp for MediaPipe VIDEO mode
          const now = performance.now();
          const timestamp = Math.max(now, lastTimestampRef.current + 1);
          lastTimestampRef.current = timestamp;

          const result = landmarkerRef.current.detectForVideo(video, timestamp);
          if (result.landmarks?.length > 0) {
            const raw = result.landmarks[0];
            setLastLandmarks(raw);
            const vec = normalizeLandmarks(raw);
            currentVectorRef.current = vec;

            if (now - lastClassifyAtRef.current >= CLASSIFY_INTERVAL_MS) {
              lastClassifyAtRef.current = now;
              if (vec) classifyRemote(vec);
            }

            const remote = remoteResultRef.current;
            setCurrentGesture(remote.label ? remote : null);

            if (remote.label && remote.label === stableRef.current.label) {
              stableRef.current.count += 1;
            } else {
              stableRef.current = { label: remote.label ?? null, count: 1 };
            }

            if (stableRef.current.count === STABLE_FRAMES_NEEDED && remote.label) {
              setConfirmedGesture(remote.label);
              stableRef.current.count = 0;
            }
          } else {
            setLastLandmarks(null);
            currentVectorRef.current = null;
            setCurrentGesture(null);
            stableRef.current = { label: null, count: 0 };
          }
        } catch (err) {
          // Ignore frame detection timing glitches
        }
      }
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [videoRef]);

  const getCurrentVector = useCallback(() => currentVectorRef.current, []);

  return { isReady, currentGesture, confirmedGesture, lastLandmarks, backendError, getCurrentVector };
}
