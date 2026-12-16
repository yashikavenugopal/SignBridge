import React, { useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, SkipBack, SkipForward, AlertTriangle } from 'lucide-react';

export interface SignSequenceUnit {
  gloss: string;
  display_label: string;
  status: 'supported' | 'fingerspelled' | 'unsupported';
  asset_type: string;
  gesture_type?: string;
  frames: number[][][]; // Array of frames, each 21 x [x, y, z]
  letters?: { letter: string; frames: number[][][] }[];
  source: string;
  note: string;
}

interface PlaybackStep {
  unitIndex: number;
  gloss: string;
  subLabel?: string;
  status: 'supported' | 'fingerspelled' | 'unsupported';
  points: number[][] | null; // 21 x [x, y, z]
  note: string;
  source: string;
}

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const PALM_INDICES = [0, 1, 5, 9, 13, 17];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

export function flattenSequenceToSteps(sequence: SignSequenceUnit[]): PlaybackStep[] {
  const steps: PlaybackStep[] = [];
  sequence.forEach((unit, unitIndex) => {
    if (unit.status === 'unsupported' || !unit.frames || unit.frames.length === 0) {
      steps.push({
        unitIndex,
        gloss: unit.gloss,
        status: 'unsupported',
        points: null,
        note: unit.note,
        source: unit.source,
      });
    } else if (unit.status === 'fingerspelled' && unit.letters?.length) {
      unit.letters.forEach((lStep) => {
        steps.push({
          unitIndex,
          gloss: unit.gloss,
          subLabel: `Letter “${lStep.letter}”`,
          status: 'fingerspelled',
          points: lStep.frames[0] || null,
          note: unit.note,
          source: unit.source,
        });
      });
    } else {
      unit.frames.forEach((framePts, fIdx) => {
        steps.push({
          unitIndex,
          gloss: unit.gloss,
          subLabel: unit.frames.length > 1 ? `Frame ${fIdx + 1}/${unit.frames.length}` : undefined,
          status: unit.status,
          points: framePts,
          note: unit.note,
          source: unit.source,
        });
      });
    }
  });
  return steps;
}

function drawHandPose(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: number[][]
) {
  ctx.clearRect(0, 0, width, height);

  // Compute bounding box of the 21 normalized 3D landmarks
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const spanX = Math.max(maxX - minX, 0.8);
  const spanY = Math.max(maxY - minY, 0.8);
  const padding = 58;
  const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const project = (pt: number[]): [number, number, number] => {
    const px = width / 2 + (pt[0] - cx) * scale;
    const py = height / 2 + (pt[1] - cy) * scale;
    return [px, py, pt[2] ?? 0];
  };

  const projected = points.map(project);

  // Draw subtle anatomical palm polygon
  ctx.save();
  ctx.beginPath();
  PALM_INDICES.forEach((idx, i) => {
    const [px, py] = projected[idx];
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(212, 163, 115, 0.24)';
  ctx.fill();
  ctx.restore();

  // Draw skeletal connections (outer warm espresso halo + inner terracotta bone)
  HAND_CONNECTIONS.forEach(([i, j]) => {
    const [x1, y1] = projected[i];
    const [x2, y2] = projected[j];

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = 'rgba(87, 61, 50, 0.22)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = '#BC6C4C';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  });

  // Draw 21 joints with depth-aware radius
  projected.forEach(([px, py, pz], idx) => {
    const isTip = FINGERTIPS.has(idx);
    const isWrist = idx === 0;
    const depthBoost = Math.max(-1.2, Math.min(1.5, -pz * 1.5));
    const r = (isTip ? 7 : isWrist ? 8 : 5.5) + depthBoost;

    ctx.beginPath();
    ctx.arc(px, py, Math.max(3.5, r), 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#344E41' : isWrist ? '#573D32' : '#FAF3E8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isTip ? '#FAF3E8' : '#573D32';
    ctx.stroke();
  });
}

interface SignPosePlayerProps {
  steps: PlaybackStep[];
  activeStepIndex: number;
  isPlaying: boolean;
  speed: number;
  onTogglePlay: () => void;
  onReplay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onChangeSpeed: (speed: number) => void;
}

export const SignPosePlayer: React.FC<SignPosePlayerProps> = ({
  steps,
  activeStepIndex,
  isPlaying,
  speed,
  onTogglePlay,
  onReplay,
  onPrev,
  onNext,
  onChangeSpeed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevPointsRef = useRef<number[][] | null>(null);

  const currentStep = steps[activeStepIndex] ?? null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!currentStep?.points) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      prevPointsRef.current = null;
      return;
    }

    const target = currentStep.points;
    const start = prevPointsRef.current;

    if (!start || start.length !== 21) {
      drawHandPose(ctx, canvas.width, canvas.height, target);
      prevPointsRef.current = target;
      return;
    }

    // Smoothly interpolate between consecutive verified poses
    let rafId = 0;
    const durationMs = 200 / speed;
    const startedAt = performance.now();

    const animate = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const interp = target.map((pt, i) => [
        start[i][0] + (pt[0] - start[i][0]) * eased,
        start[i][1] + (pt[1] - start[i][1]) * eased,
        start[i][2] + (pt[2] - start[i][2]) * eased,
      ]);
      drawHandPose(ctx, canvas.width, canvas.height, interp);
      if (t < 1) {
        rafId = requestAnimationFrame(animate);
      } else {
        prevPointsRef.current = target;
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [currentStep, speed]);

  return (
    <div className="space-y-4">
      {/* Stage Canvas */}
      <div className="relative rounded-3xl overflow-hidden border border-[#573D32]/15 bg-[#FDF9F2] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_18px_40px_-20px_rgba(87,61,50,0.18)] h-[350px] sm:h-[390px] flex items-center justify-center architectural-grid-light">
        <canvas
          ref={canvasRef}
          width={560}
          height={390}
          role="img"
          aria-label={
            currentStep
              ? `21-point 3D hand landmark pose for sign ${currentStep.gloss}${
                  currentStep.subLabel ? ` (${currentStep.subLabel})` : ''
                }`
              : 'Sign pose stage'
          }
          className="w-full h-full object-contain"
        />

        {/* Top Status Pill */}
        {currentStep && (
          <div className="absolute top-4 left-4 atelier-glass px-3.5 py-1.5 rounded-full flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                currentStep.status === 'unsupported'
                  ? 'bg-[#B83B33]'
                  : currentStep.status === 'fingerspelled'
                  ? 'bg-[#D4A373]'
                  : 'bg-[#344E41]'
              }`}
            />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#573D32] font-medium">
              {currentStep.status === 'unsupported'
                ? 'Unsupported Sign'
                : currentStep.status === 'fingerspelled'
                ? 'ASL Fingerspelling'
                : 'Recorded 21-Point Pose'}
            </span>
          </div>
        )}

        {/* Step Counter */}
        {steps.length > 0 && (
          <div className="absolute top-4 right-4 atelier-glass px-3 py-1 rounded-full font-mono text-[10.5px] text-[#7C6255]">
            {activeStepIndex + 1} / {steps.length}
          </div>
        )}

        {/* Unsupported Sign Transparent Notice */}
        {currentStep?.status === 'unsupported' && (
          <div className="absolute inset-x-8 max-w-md mx-auto p-6 rounded-2xl bg-[#FAF3E8]/95 border border-[#B83B33]/30 text-center space-y-2 shadow-sm">
            <div className="w-10 h-10 rounded-full bg-[#B83B33]/10 border border-[#B83B33]/25 text-[#B83B33] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h4 className="font-display text-lg font-semibold text-[#573D32]">
              “{currentStep.gloss}” Not Available
            </h4>
            <p className="text-xs text-[#7C6255] leading-relaxed">
              {currentStep.note}
            </p>
          </div>
        )}

        {/* Empty Initial State */}
        {!currentStep && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <p className="font-display text-base font-semibold text-[#573D32]">
              Sign Visual Stage Ready
            </p>
            <p className="text-xs text-[#7C6255] max-w-sm leading-relaxed">
              Speak into your microphone or enter a phrase to view the sign-language sequence rendered from recorded 21-point hand landmarks.
            </p>
          </div>
        )}

        {/* Bottom Active Gloss Overlay */}
        {currentStep && (
          <div className="absolute bottom-4 inset-x-4 atelier-glass px-4 py-3 rounded-2xl flex items-center justify-between gap-3">
            <div>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[#BC6C4C] font-semibold block">
                {currentStep.subLabel ? `${currentStep.gloss} • ${currentStep.subLabel}` : 'Active Sign Gloss'}
              </span>
              <div className="font-display text-lg font-semibold text-[#573D32]">
                {currentStep.subLabel || currentStep.gloss}
              </div>
            </div>
            <span className="font-mono text-[10px] text-[#7C6255] text-right max-w-[220px] truncate">
              {currentStep.source === 'none' ? 'No visual asset' : currentStep.source}
            </span>
          </div>
        )}
      </div>

      {/* Playback Controls */}
      <div className="atelier-panel p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={!steps.length || activeStepIndex === 0}
            aria-label="Previous sign"
            className="p-2.5 rounded-full bg-[#FAF3E8] border border-[#573D32]/12 text-[#573D32] hover:border-[#BC6C4C] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!steps.length}
            className="px-5 py-2.5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] disabled:opacity-40 text-[#FAF3E8] font-medium text-xs flex items-center gap-2 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!steps.length || activeStepIndex >= steps.length - 1}
            aria-label="Next sign"
            className="p-2.5 rounded-full bg-[#FAF3E8] border border-[#573D32]/12 text-[#573D32] hover:border-[#BC6C4C] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onReplay}
            disabled={!steps.length}
            className="px-3.5 py-2.5 rounded-full bg-[#FAF3E8] border border-[#573D32]/12 hover:border-[#BC6C4C] disabled:opacity-40 text-[#573D32] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#BC6C4C]" />
            <span>Replay</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 bg-[#EADBC8]/70 p-1 rounded-full border border-[#573D32]/10">
          {[0.75, 1, 1.5].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onChangeSpeed(spd)}
              className={`px-2.5 py-1 rounded-full font-mono text-[10px] transition-colors cursor-pointer ${
                speed === spd
                  ? 'bg-[#573D32] text-[#FAF3E8]'
                  : 'text-[#7C6255] hover:text-[#573D32]'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
