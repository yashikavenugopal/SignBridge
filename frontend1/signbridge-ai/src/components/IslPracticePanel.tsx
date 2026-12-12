import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Camera,
  RotateCcw,
  Award,
  Sparkles,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { useGestureEngine } from '../hooks/useGestureEngine';
import { SignPosePlayer, SignSequenceUnit, flattenSequenceToSteps } from './SignPosePlayer';

interface CurriculumSign {
  label: string;
  category: string;
  meaning: string;
  usage: string;
  guide: string;
  frames: number[][][];
  gesture_type: string;
  sample_count: number;
  source: string;
}

interface CurriculumCategory {
  id: string;
  title: string;
  description: string;
  verified_available: boolean;
  verified_note: string | null;
  signs: CurriculumSign[];
}

interface PracticeProgress {
  summary: {
    signs_attempted: number;
    signs_learned: number;
    total_attempts: number;
    total_recognized: number;
    success_rate: number;
  };
  learned_signs: string[];
  category_performance: Record<string, {
    signs_attempted: number;
    signs_learned: number;
    total_attempts: number;
    total_recognized: number;
  }>;
  recent_history: Array<{
    id: number;
    sign_label: string;
    category: string;
    predicted_label: string | null;
    confidence: number;
    pose_similarity: number;
    matched: boolean;
    feedback: string;
    created_at: string;
  }>;
}

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export const IslPracticePanel: React.FC = () => {
  const [categories, setCategories] = useState<CurriculumCategory[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<string>('Greetings');
  const [selectedSignLabel, setSelectedSignLabel] = useState<string>('HELLO');
  const [progress, setProgress] = useState<PracticeProgress | null>(null);

  const [evaluating, setEvaluating] = useState(false);
  const [evalResult, setEvalResult] = useState<any>(null);
  const [evalError, setEvalError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isReady, lastLandmarks, getCurrentVector } = useGestureEngine(videoRef);

  const loadCurriculumAndProgress = () => {
    fetch(`${API_BASE_URL}/isl-trainer/curriculum`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.categories)) {
          setCategories(data.categories);
        }
      })
      .catch(() => {});

    fetch(`${API_BASE_URL}/isl-trainer/progress`)
      .then((r) => r.json())
      .then(setProgress)
      .catch(() => {});
  };

  useEffect(() => {
    loadCurriculumAndProgress();
  }, []);

  // Webcam stream for practice
  useEffect(() => {
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => {});
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Landmark skeleton overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lastLandmarks?.length) return;
    ctx.strokeStyle = '#D4A373';
    ctx.lineWidth = 2.5;
    CONNECTIONS.forEach(([i, j]) => {
      const a = lastLandmarks[i], b = lastLandmarks[j];
      ctx.beginPath();
      ctx.moveTo((1 - a.x) * canvas.width, a.y * canvas.height);
      ctx.lineTo((1 - b.x) * canvas.width, b.y * canvas.height);
      ctx.stroke();
    });
    lastLandmarks.forEach((p) => {
      ctx.fillStyle = '#BC6C4C';
      ctx.beginPath();
      ctx.arc((1 - p.x) * canvas.width, p.y * canvas.height, 4, 0, 2 * Math.PI);
      ctx.fill();
    });
  }, [lastLandmarks]);

  const activeCategory = categories.find((c) => c.id === selectedCatId) || categories[0] || null;
  const activeSign =
    activeCategory?.signs.find((s) => s.label === selectedSignLabel) ||
    activeCategory?.signs[0] ||
    null;

  const referenceSteps = activeSign
    ? flattenSequenceToSteps([
        {
          gloss: activeSign.label,
          display_label: activeSign.label,
          status: 'supported',
          asset_type: 'landmark_pose',
          gesture_type: activeSign.gesture_type,
          frames: activeSign.frames,
          source: activeSign.source,
          note: activeSign.guide,
        } as SignSequenceUnit,
      ])
    : [];

  const handleEvaluateAttempt = async () => {
    if (!activeSign) return;
    setEvalError(null);
    const vec = getCurrentVector();
    if (!vec) {
      setEvalError('No hand detected — hold your sign clearly in front of the camera.');
      return;
    }

    setEvaluating(true);
    try {
      const res = await fetch(`${API_BASE_URL}/isl-trainer/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_sign: activeSign.label,
          category: activeSign.category,
          vector: vec,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Evaluation failed');
      setEvalResult(data);
      if (data.progress) setProgress(data.progress);
    } catch (err: any) {
      setEvalError(err.message || 'Could not evaluate attempt.');
    } finally {
      setEvaluating(false);
    }
  };

  const learnedSet = new Set(progress?.learned_signs || []);

  return (
    <div className="space-y-6">
      {/* Progress Summary Strip */}
      {progress && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="atelier-panel p-4 rounded-2xl">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C6255]">
              Signs Attempted
            </span>
            <div className="font-display text-2xl font-semibold text-[#573D32] mt-1">
              {progress.summary.signs_attempted}
            </div>
          </div>
          <div className="atelier-panel p-4 rounded-2xl">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#344E41]">
              Signs Learned
            </span>
            <div className="font-display text-2xl font-semibold text-[#344E41] mt-1">
              {progress.summary.signs_learned}
            </div>
          </div>
          <div className="atelier-panel p-4 rounded-2xl">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C6255]">
              Total Attempts
            </span>
            <div className="font-display text-2xl font-semibold text-[#573D32] mt-1">
              {progress.summary.total_attempts}
            </div>
          </div>
          <div className="atelier-panel p-4 rounded-2xl">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#BC6C4C]">
              Success Rate
            </span>
            <div className="font-display text-2xl font-semibold text-[#BC6C4C] mt-1">
              {Math.round(progress.summary.success_rate * 100)}%
            </div>
          </div>
        </div>
      )}

      {/* Category Selection */}
      <div className="atelier-panel p-5 rounded-3xl space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5" /> ISL Learning Categories
          </span>
          <span className="font-mono text-[10px] text-[#7C6255]">
            Only signs with verified dataset poses are enabled
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCatId(cat.id);
                setEvalResult(null);
                setEvalError(null);
                if (cat.signs.length > 0) setSelectedSignLabel(cat.signs[0].label);
              }}
              className={`px-4 py-2 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                selectedCatId === cat.id
                  ? 'bg-[#BC6C4C] border-[#BC6C4C] text-[#FAF3E8]'
                  : cat.verified_available
                  ? 'bg-[#FAF3E8] border-[#573D32]/15 text-[#573D32] hover:border-[#BC6C4C]'
                  : 'bg-[#EADBC8]/45 border-[#573D32]/10 text-[#7C6255]'
              }`}
            >
              {cat.title} ({cat.signs.length})
            </button>
          ))}
        </div>

        {activeCategory && !activeCategory.verified_available && (
          <div className="p-4 rounded-2xl bg-[#D4A373]/18 border border-[#D4A373]/45 text-xs text-[#573D32] flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-[#9C5236] shrink-0 mt-0.5" />
            <div>
              <strong className="block">{activeCategory.title}: No Verified ISL Reference Material</strong>
              <span className="text-[#7C6255]">{activeCategory.verified_note}</span>
            </div>
          </div>
        )}

        {activeCategory && activeCategory.verified_available && (
          <div className="flex flex-wrap gap-2 pt-1">
            {activeCategory.signs.map((s) => {
              const isLearned = learnedSet.has(s.label);
              const isSelected = activeSign?.label === s.label;
              return (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setSelectedSignLabel(s.label);
                    setEvalResult(null);
                    setEvalError(null);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#573D32] border-[#573D32] text-[#FAF3E8]'
                      : isLearned
                      ? 'bg-[#344E41]/10 border-[#344E41]/30 text-[#344E41]'
                      : 'bg-[#FAF3E8] border-[#573D32]/15 text-[#573D32] hover:border-[#BC6C4C]'
                  }`}
                >
                  <span>{s.label}</span>
                  {isLearned && <CheckCircle2 className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Practice Workspace: Reference Pose (Left) + Webcam Attempt (Right) */}
      {activeSign && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Reference Sign Visual + Explanation */}
          <div className="lg:col-span-6 space-y-4">
            <div className="atelier-panel p-6 rounded-3xl space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                    Reference ISL Sign • {activeSign.category}
                  </span>
                  <h3 className="font-display text-2xl font-semibold text-[#573D32]">
                    {activeSign.label}
                  </h3>
                </div>
                {learnedSet.has(activeSign.label) && (
                  <span className="px-3 py-1 rounded-full bg-[#344E41]/12 border border-[#344E41]/25 text-[#344E41] font-mono text-[10px] uppercase tracking-wider flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5" /> Learned
                  </span>
                )}
              </div>

              <SignPosePlayer
                steps={referenceSteps}
                activeStepIndex={0}
                isPlaying={false}
                speed={1}
                onTogglePlay={() => {}}
                onReplay={() => {}}
                onPrev={() => {}}
                onNext={() => {}}
                onChangeSpeed={() => {}}
              />

              <div className="p-4 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/10 space-y-2 text-xs text-[#7C6255]">
                <p><strong className="text-[#573D32]">Meaning:</strong> {activeSign.meaning}</p>
                <p><strong className="text-[#573D32]">How to sign:</strong> {activeSign.guide}</p>
                <p><strong className="text-[#573D32]">Usage:</strong> {activeSign.usage}</p>
              </div>
            </div>
          </div>

          {/* Live Webcam Practice & Evaluation */}
          <div className="lg:col-span-6 space-y-4">
            <div className="relative rounded-3xl overflow-hidden border border-[#573D32]/20 bg-[#2C1E18] shadow-xl h-[350px] sm:h-[390px]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform -scale-x-100"
              />
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className="absolute inset-0 w-full h-full pointer-events-none"
              />

              <div className="absolute top-4 left-4 atelier-glass px-3.5 py-1.5 rounded-full flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${isReady && lastLandmarks ? 'bg-[#344E41] animate-pulse' : 'bg-[#7C6255]/45'}`} />
                <span className="font-mono text-[11px] text-[#573D32] font-medium">
                  {isReady ? (lastLandmarks ? 'Hand Ready for Evaluation' : 'Place hand in frame...') : 'Loading MediaPipe...'}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleEvaluateAttempt}
                disabled={evaluating || !isReady}
                className="flex-1 py-4 px-6 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] disabled:opacity-45 text-[#FAF3E8] font-medium text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Camera className="w-4 h-4" />
                <span>{evaluating ? 'Evaluating Sign...' : `Practice & Evaluate “${activeSign.label}”`}</span>
              </button>

              {evalResult && (
                <button
                  type="button"
                  onClick={() => {
                    setEvalResult(null);
                    setEvalError(null);
                  }}
                  className="px-5 py-4 rounded-full bg-[#FAF3E8] border border-[#573D32]/15 text-[#573D32] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retry
                </button>
              )}
            </div>

            {evalError && (
              <div className="p-4 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/25 text-xs text-[#9E2A22] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{evalError}</span>
              </div>
            )}

            {evalResult && (
              <div
                className={`atelier-panel p-5 rounded-2xl space-y-3 border ${
                  evalResult.matched ? 'border-[#344E41]/40' : 'border-[#D4A373]/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
                      evalResult.matched ? 'text-[#344E41]' : 'text-[#9C5236]'
                    }`}
                  >
                    {evalResult.matched ? <CheckCircle2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                    {evalResult.matched ? 'Sign Recognized Correctly' : 'Needs Posture Refinement'}
                  </span>
                  <span className="font-mono text-[11px] text-[#7C6255]">
                    Predicted: <strong className="text-[#573D32]">{evalResult.predicted_label || 'Unknown'}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-xl bg-[#FAF3E8] border border-[#573D32]/10">
                    <span className="text-[#7C6255] block text-[10px]">Model Confidence</span>
                    <strong className="text-[#573D32] text-sm">{Math.round(evalResult.confidence * 100)}%</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FAF3E8] border border-[#573D32]/10">
                    <span className="text-[#7C6255] block text-[10px]">Geometric Pose Alignment</span>
                    <strong className="text-[#BC6C4C] text-sm">{Math.round(evalResult.pose_similarity * 100)}%</strong>
                  </div>
                </div>

                <p className="text-xs text-[#573D32] leading-relaxed">{evalResult.feedback}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Category-Wise Performance & Recent Practice History */}
      {progress && (Object.keys(progress.category_performance).length > 0 || progress.recent_history.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 atelier-panel p-6 rounded-3xl space-y-3">
            <h4 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
              Category-Wise Progress
            </h4>
            <div className="space-y-2.5">
              {Object.entries(progress.category_performance).map(([cat, stats]: [string, PracticeProgress['category_performance'][string]]) => (
                <div key={cat} className="p-3.5 rounded-xl bg-[#FAF3E8] border border-[#573D32]/10 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-[#573D32]">{cat}</div>
                    <div className="text-[11px] text-[#7C6255]">
                      {stats.total_recognized}/{stats.total_attempts} successful attempts
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#344E41]">
                    {stats.signs_learned}/{stats.signs_attempted} learned
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 atelier-panel p-6 rounded-3xl space-y-3">
            <h4 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
              Recent Practice History
            </h4>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {progress.recent_history.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-[#FAF3E8] border border-[#573D32]/10 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold text-[#573D32]">{h.sign_label}</span>
                    <span className="text-[#7C6255] ml-2">({h.category})</span>
                    <p className="text-[11px] text-[#7C6255] mt-0.5">{h.feedback}</p>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-2.5 py-0.5 rounded-full shrink-0 ${
                      h.matched
                        ? 'bg-[#344E41]/10 text-[#344E41]'
                        : 'bg-[#D4A373]/25 text-[#9C5236]'
                    }`}
                  >
                    {Math.round(h.pose_similarity * 100)}% pose
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
