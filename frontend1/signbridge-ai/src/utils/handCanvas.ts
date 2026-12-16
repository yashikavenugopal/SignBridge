import type React from 'react';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export function drawHandSkeleton(
  canvas: HTMLCanvasElement | null,
  landmarks: NormalizedLandmark[] | null | undefined,
  options?: { lineColor?: string; jointColor?: string }
): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!landmarks || landmarks.length === 0) return;

  ctx.strokeStyle = options?.lineColor ?? 'rgba(188, 108, 76, 0.88)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const [i, j] of HAND_CONNECTIONS) {
    const a = landmarks[i];
    const b = landmarks[j];
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  }

  ctx.fillStyle = options?.jointColor ?? '#D4A373';
  for (const p of landmarks) {
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 4.5, 0, 2 * Math.PI);
    ctx.fill();
  }
}

export function cropHandToDataUrl(
  video: HTMLVideoElement | null,
  landmarks: NormalizedLandmark[] | null | undefined,
  offscreenCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>,
  size = 224
): string | null {
  if (
    !video ||
    video.readyState < 2 ||
    video.videoWidth === 0 ||
    video.videoHeight === 0 ||
    !landmarks ||
    landmarks.length === 0
  ) {
    return null;
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const margin = 0.22;
  const x1 = Math.max(0, minX - margin);
  const y1 = Math.max(0, minY - margin);
  const x2 = Math.min(1, maxX + margin);
  const y2 = Math.min(1, maxY + margin);

  const srcX = Math.floor(x1 * video.videoWidth);
  const srcY = Math.floor(y1 * video.videoHeight);
  const srcW = Math.max(16, Math.min(video.videoWidth - srcX, Math.ceil((x2 - x1) * video.videoWidth)));
  const srcH = Math.max(16, Math.min(video.videoHeight - srcY, Math.ceil((y2 - y1) * video.videoHeight)));

  if (!offscreenCanvasRef.current) {
    offscreenCanvasRef.current = document.createElement('canvas');
  }
  const crop = offscreenCanvasRef.current;
  crop.width = size;
  crop.height = size;
  const ctx = crop.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, size, size);
  return crop.toDataURL('image/jpeg', 0.86);
}

/**
 * Binary JPEG Blob crop avoids base64 inflation (+33%) and JSON encoding overhead.
 */
export function cropHandToBlob(
  video: HTMLVideoElement | null,
  landmarks: NormalizedLandmark[] | null | undefined,
  offscreenCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>,
  size = 224,
  quality = 0.86
): Promise<Blob | null> {
  if (
    !video ||
    video.readyState < 2 ||
    video.videoWidth === 0 ||
    video.videoHeight === 0 ||
    !landmarks ||
    landmarks.length === 0
  ) {
    return Promise.resolve(null);
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const margin = 0.22;
  const x1 = Math.max(0, minX - margin);
  const y1 = Math.max(0, minY - margin);
  const x2 = Math.min(1, maxX + margin);
  const y2 = Math.min(1, maxY + margin);

  const srcX = Math.floor(x1 * video.videoWidth);
  const srcY = Math.floor(y1 * video.videoHeight);
  const srcW = Math.max(16, Math.min(video.videoWidth - srcX, Math.ceil((x2 - x1) * video.videoWidth)));
  const srcH = Math.max(16, Math.min(video.videoHeight - srcY, Math.ceil((y2 - y1) * video.videoHeight)));

  if (!offscreenCanvasRef.current) {
    offscreenCanvasRef.current = document.createElement('canvas');
  }
  const crop = offscreenCanvasRef.current;
  crop.width = size;
  crop.height = size;
  const ctx = crop.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, size, size);
  return new Promise((resolve) => {
    crop.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

/**
 * Safely opens a camera MediaStream and handles async unmount cancellation cleanly
 * so the webcam LED never remains stuck active after leaving a route.
 */
export function attachCameraStream(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  active: boolean,
  onError: (msg: string | null) => void,
  onReady?: () => void
): () => void {
  let stream: MediaStream | null = null;
  let cancelled = false;

  async function start() {
    if (!active) {
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onError('Camera access is not supported in this browser or requires localhost/HTTPS.');
      return;
    }

    onError(null);
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        onReady?.();
      } else {
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch (err) {
      if (cancelled) return;
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access in browser settings to use live sign recognition.'
          : 'Unable to access camera. Check that a webcam is connected and not used by another application.';
      onError(msg);
    }
  }

  start();
  return () => {
    cancelled = true;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const attached = videoRef.current.srcObject as MediaStream;
      attached.getTracks?.().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
  };
}
