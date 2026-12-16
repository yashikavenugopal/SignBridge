import React, { useRef, useState, useEffect, useCallback } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import { Camera, CheckCircle, AlertCircle, Loader, Volume2, Type, Hand, Sparkles, BookOpen, ShieldCheck } from 'lucide-react';
import { useGestureEngine } from '../hooks/useGestureEngine';
import { API_BASE_URL } from '../config';
import { speak, cancelSpeech } from '../utils/tts';
import { IslPracticePanel } from '../components/IslPracticePanel';
import { CorrectionsManagerPanel } from '../components/CorrectionsManagerPanel';
import { useDialect } from '../context/DialectContext';
import { attachCameraStream, cropHandToBlob, drawHandSkeleton } from '../utils/handCanvas';

const PRESET_SIGNS = ['HELLO','PLEASE','YES','NO','THANK YOU','EAT','HELP','MY','NAME','SORRY','WATER','IS'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const GOAL = 25;

export const SignTrainerPage: React.FC = () => {
  const videoRef  = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isHfInFlightRef = useRef<boolean>(false);
  const { voiceLang } = useDialect();

  // Mode tab: 'words' | 'letters' | 'isl-practice' | 'corrections'
  const [tab, setTab] = useState<'words' | 'letters' | 'isl-practice' | 'corrections'>('words');
  const [wordGestureType, setWordGestureType] = useState<'static' | 'dynamic'>('static');
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Currently selected target (Word or Letter)
  const [signName, setSignName] = useState('HELLO');
  const [selectedLetter, setSelectedLetter] = useState('A');

  // Common training state
  const [isCapturing, setIsCapturing] = useState(false);
  const [feedback, setFeedback]       = useState<{ type: 'ok'|'err'|'info'; msg: string } | null>(null);
  const [trainResult, setTrainResult] = useState<any>(null);
  const [isTraining, setIsTraining]   = useState(false);
  const [modelStatus, setModelStatus] = useState<any>(null);
  const [customStatus, setCustomStatus] = useState<any>(null);

  // HuggingFace ASL letter test state
  const [hfPrediction, setHfPrediction]     = useState<{ letter: string | null; confidence: number; top3?: any[] } | null>(null);
  const [hfStatus, setHfStatus]             = useState<any>(null);

  const {
    isReady,
    mediaPipeError,
    backendError,
    lastLandmarks,
    landmarksRef,
    getCurrentVector,
    getRecentSequence,
  } = useGestureEngine(videoRef);

  // Camera stream with async unmount cancellation guard
  useEffect(() => {
    return attachCameraStream(
      videoRef,
      tab === 'words' || tab === 'letters',
      setCameraError
    );
  }, [tab]);

  useEffect(() => {
    return () => cancelSpeech();
  }, []);

  // Draw skeleton overlay (matched 1:1 to mirrored video via CSS transform -scale-x-100)
  useEffect(() => {
    drawHandSkeleton(canvasRef.current, lastLandmarks, {
      lineColor: tab === 'words' ? '#D4A373' : '#BC6C4C',
      jointColor: tab === 'words' ? '#BC6C4C' : '#FAF3E8',
    });
  }, [lastLandmarks, tab]);

  const refreshStatus = useCallback(() => {
    fetch(`${API_BASE_URL}/gesture-status`).then(r => r.json()).then(setModelStatus).catch(() => {});
    fetch(`${API_BASE_URL}/fingerspell/status`).then(r => r.json()).then(setHfStatus).catch(() => {});
    fetch(`${API_BASE_URL}/custom-gestures/status`).then(r => r.json()).then(setCustomStatus).catch(() => {});
  }, []);

  useEffect(() => { refreshStatus(); }, [refreshStatus]);

  // Active target label based on tab
  const activeTarget = tab === 'words' ? signName.trim().toUpperCase() : selectedLetter.toUpperCase();

  // ── Capture Sample (Static Landmark -> /collect; Dynamic Sequence -> /custom-gestures/samples)
  const captureSample = async () => {
    const label = activeTarget;
    if (!label) {
      setFeedback({ type: 'err', msg: 'Select a sign or letter first.' });
      return;
    }
    const vector = getCurrentVector();
    if (!vector) {
      setFeedback({ type: 'err', msg: 'No hand detected — place your hand clearly in front of the camera.' });
      return;
    }

    setIsCapturing(true);
    try {
      if (tab === 'words' && wordGestureType === 'dynamic') {
        const seq = getRecentSequence();
        if (seq.length < 2) {
          setFeedback({ type: 'err', msg: 'Move your hand through the gesture for ~1 second before capturing a dynamic sequence.' });
          return;
        }
        await fetch(`${API_BASE_URL}/custom-gestures`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label, gesture_type: 'dynamic', modality: 'landmark' }),
        });
        const sRes = await fetch(`${API_BASE_URL}/custom-gestures/samples`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ label, frames: seq }),
        });
        const sData = await sRes.json();
        if (!sRes.ok) {
          setFeedback({ type: 'err', msg: sData.error || 'Could not save dynamic sequence sample.' });
          return;
        }
        setFeedback({ type: 'ok', msg: `Dynamic sequence ${sData.total_samples_for_label} (${seq.length} frames) saved for "${label}".` });
        speak(`Sequence ${sData.total_samples_for_label} saved for ${label}`, { lang: voiceLang });
        refreshStatus();
        return;
      }

      const res = await fetch(`${API_BASE_URL}/collect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label, vector }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', msg: data.error });
        return;
      }

      if (data.duplicate) {
        setFeedback({ type: 'info', msg: `Frame unchanged for "${label}" (${data.count} stored) — shift your hand angle slightly before capturing again.` });
        return;
      }

      setFeedback({ type: 'ok', msg: `Sample ${data.count} saved for "${label}". Vary angle slightly between captures.` });
      speak(`Sample ${data.count} saved for ${label}`, { lang: voiceLang });
      refreshStatus();
    } catch {
      setFeedback({ type: 'err', msg: "Can't connect to backend server." });
    } finally {
      setIsCapturing(false);
    }
  };

  // ── Train Model ─────────────────────────────────────────────────────────────
  const trainModel = async () => {
    setIsTraining(true);
    setTrainResult(null);
    setFeedback({ type: 'info', msg: 'Training and checkpointing gesture model...' });
    try {
      if (tab === 'words' && wordGestureType === 'dynamic') {
        const res = await fetch(`${API_BASE_URL}/custom-gestures/train`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modality: 'landmark' }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({ type: 'err', msg: data.error || 'Custom dynamic training requires at least 2 dynamic/custom landmark classes with 5+ samples each.' });
          return;
        }
        setTrainResult({ samples: data.metrics?.train_samples ?? 0, classes: data.classes || [] });
        const valPct = data.metrics?.val_accuracy != null ? ` (Val Acc: ${Math.round(data.metrics.val_accuracy * 100)}%)` : '';
        setFeedback({ type: 'ok', msg: `Dynamic custom landmark model trained across ${data.classes.length} classes${valPct}!` });
        speak('Custom dynamic model trained', { lang: voiceLang });
        refreshStatus();
        return;
      }

      const res = await fetch(`${API_BASE_URL}/train`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', msg: data.error });
        return;
      }
      setTrainResult(data);
      const valPct = data.metrics?.heldout_val_accuracy != null
        ? ` (Validation Accuracy: ${Math.round(data.metrics.heldout_val_accuracy * 100)}%)`
        : '';
      const verTag = data.version_tag ? ` [${data.version_tag}]` : '';
      const msg = `Model trained & persisted${verTag}! ${data.samples} samples across ${data.classes.length} classes${valPct}.`;
      setFeedback({ type: 'ok', msg });
      speak(`Model trained successfully with ${data.classes.length} signs`, { lang: voiceLang });
      refreshStatus();
    } catch {
      setFeedback({ type: 'err', msg: "Can't connect to backend server." });
    } finally {
      setIsTraining(false);
    }
  };

  // ── Poll HuggingFace ASL model using binary Blob & frame deduplication ──────
  useEffect(() => {
    if (tab !== 'letters') return;

    let lastVideoTime = -1;
    const interval = setInterval(async () => {
      if (isHfInFlightRef.current) return;
      const video = videoRef.current;
      if (!video || video.currentTime === lastVideoTime) return;
      const blob = await cropHandToBlob(video, landmarksRef.current, cropCanvasRef, 224, 0.86);
      if (!blob) return;

      lastVideoTime = video.currentTime;
      isHfInFlightRef.current = true;
      try {
        const formData = new FormData();
        formData.append('image', blob, 'hand.jpg');
        const res = await fetch(`${API_BASE_URL}/fingerspell`, {
          method: 'POST',
          body: formData,
        });
        const data = await res.json();
        if (res.ok) setHfPrediction(data);
      } catch {
        setHfPrediction(null);
      } finally {
        isHfInFlightRef.current = false;
      }
    }, 450);

    return () => clearInterval(interval);
  }, [tab, landmarksRef]);

  const currentCount =
    tab === 'words' && wordGestureType === 'dynamic'
      ? (customStatus?.sample_counts?.[activeTarget]?.total ?? 0)
      : (modelStatus?.samples_per_class?.[activeTarget] ?? 0);
  const progressPct = Math.min(100, (currentCount / (wordGestureType === 'dynamic' && tab === 'words' ? 5 : GOAL)) * 100);
  const trainerError = cameraError || mediaPipeError || backendError;

  return (
    <AppLayout
      title="Personal Sign Trainer"
      description="Collect 63-dimensional landmark samples for custom word signs or letters A–Z and retrain your personal gesture classifier."
    >
      {trainerError && (
        <div role="alert" className="mb-4 p-4 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/30 text-[#9E2A22] text-xs font-medium flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{trainerError}</span>
        </div>
      )}

      {/* Editorial Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div
          role="tablist"
          aria-label="Training Mode"
          className="flex flex-wrap items-center gap-1.5 bg-[#EADBC8]/75 p-1.5 rounded-2xl sm:rounded-full border border-[#573D32]/12"
        >
          <button
            role="tab"
            aria-selected={tab === 'words'}
            onClick={() => { setTab('words'); setFeedback(null); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              tab === 'words'
                ? 'bg-[#BC6C4C] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>Word Signs Training</span>
          </button>
          <button
            role="tab"
            aria-selected={tab === 'letters'}
            onClick={() => { setTab('letters'); setFeedback(null); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              tab === 'letters'
                ? 'bg-[#573D32] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Letter Training A–Z</span>
          </button>
          <button
            role="tab"
            aria-selected={tab === 'isl-practice'}
            onClick={() => { setTab('isl-practice'); setFeedback(null); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              tab === 'isl-practice'
                ? 'bg-[#344E41] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>ISL Practice</span>
          </button>
          <button
            role="tab"
            aria-selected={tab === 'corrections'}
            onClick={() => { setTab('corrections'); setFeedback(null); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              tab === 'corrections'
                ? 'bg-[#8C5A3C] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Corrections &amp; Versions</span>
          </button>
        </div>

        {hfStatus && (
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#7C6255] px-3.5 py-1.5 rounded-full bg-[#FDF9F2] border border-[#573D32]/12">
            ResNet18 Baseline: {hfStatus.model_ready ? 'Ready' : 'Offline'}
          </span>
        )}
      </div>

      {tab === 'isl-practice' ? (
        <IslPracticePanel />
      ) : tab === 'corrections' ? (
        <CorrectionsManagerPanel onModelUpdated={refreshStatus} />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Camera Stream & Landmark Skeleton */}
        <div className="lg:col-span-7 space-y-5">
          <div className="relative rounded-3xl overflow-hidden border border-[#573D32]/20 bg-[#2C1E18] shadow-[0_24px_50px_-22px_rgba(87,61,50,0.35)] h-[400px] sm:h-[490px]">
            <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover transform -scale-x-100" />
            <canvas ref={canvasRef} width={1280} height={720} className="absolute inset-0 w-full h-full pointer-events-none transform -scale-x-100" />

            <div className="absolute top-4 left-4 atelier-glass px-3.5 py-1.5 rounded-full flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isReady ? (tab === 'words' ? 'bg-[#BC6C4C]' : 'bg-[#D4A373]') : 'bg-[#7C6255]/45'} animate-pulse`} />
              <span className="font-mono text-[11px] text-[#573D32] font-medium">
                {isReady ? (lastLandmarks ? 'Landmarks Tracked' : 'Searching for hand...') : 'Loading MediaPipe...'}
              </span>
            </div>

            <div className="absolute bottom-4 inset-x-4 atelier-glass p-4 sm:p-5 rounded-2xl flex items-center justify-between gap-4 flex-wrap">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] block text-[#BC6C4C] font-semibold">
                  Target {tab === 'words' ? 'Word Sign' : 'Letter'}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#573D32]">
                  {activeTarget || '—'}
                </h2>
              </div>

              {tab === 'letters' && hfPrediction?.letter && (
                <div className="text-right">
                  <span className="font-mono text-[10px] text-[#7C6255] uppercase tracking-wider block">
                    Pretrained HF Model
                  </span>
                  <span className="font-display text-base font-semibold text-[#BC6C4C]">
                    “{hfPrediction.letter}” ({Math.round((hfPrediction.confidence || 0) * 100)}%)
                  </span>
                </div>
              )}

              <div className="text-right">
                <span className="font-mono text-[10px] text-[#7C6255] uppercase tracking-wider block">
                  Hand Visibility
                </span>
                <span className={`font-mono text-xs font-medium ${lastLandmarks ? 'text-[#344E41]' : 'text-[#7C6255]'}`}>
                  {lastLandmarks ? '✓ Ready to Capture' : '✗ Hand Not Found'}
                </span>
              </div>
            </div>
          </div>

          {/* Model Status Card */}
          {modelStatus && (
            <div className={`atelier-panel p-5 rounded-2xl border font-mono text-xs space-y-2 ${
              modelStatus.model_trained ? 'border-[#344E41]/30' : 'border-[#D4A373]/55'
            }`}>
              <div className="flex items-center justify-between">
                <span className={modelStatus.model_trained ? 'text-[#344E41] font-medium' : 'text-[#9C5236] font-medium'}>
                  {modelStatus.model_trained ? '● Custom Model Active & Trained' : '○ Custom Model Not Trained Yet'}
                </span>
                <span className="text-[#7C6255]">
                  Total Samples: <strong className="text-[#573D32]">{modelStatus.total_samples}</strong>
                </span>
              </div>
              {modelStatus.classes?.length > 0 && (
                <p className="text-[11px] text-[#7C6255] leading-relaxed">
                  Trained Classes: <span className="text-[#573D32] font-medium">{modelStatus.classes.join(', ')}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Collection & Training Controls */}
        <div className="lg:col-span-5 space-y-5">
          {/* Target Selector */}
          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#573D32]">
                Select {tab === 'words' ? 'Word Sign' : 'Letter (A–Z)'}
              </h3>
              <button
                onClick={() => speak(activeTarget)}
                className="font-mono text-[11px] uppercase tracking-wider text-[#BC6C4C] hover:underline flex items-center gap-1.5 cursor-pointer font-medium"
              >
                <Volume2 className="w-3.5 h-3.5" /> Pronounce
              </button>
            </div>

            {tab === 'words' ? (
              <>
                <div className="flex items-center gap-2 p-1 rounded-full bg-[#EADBC8]/60 border border-[#573D32]/10 text-xs">
                  <button
                    type="button"
                    onClick={() => { setWordGestureType('static'); setFeedback(null); }}
                    className={`flex-1 py-1.5 rounded-full font-medium cursor-pointer transition-colors ${
                      wordGestureType === 'static' ? 'bg-[#BC6C4C] text-[#FAF3E8]' : 'text-[#573D32]'
                    }`}
                  >
                    Static Posture (Immediate Persisted)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setWordGestureType('dynamic'); setFeedback(null); }}
                    className={`flex-1 py-1.5 rounded-full font-medium cursor-pointer transition-colors ${
                      wordGestureType === 'dynamic' ? 'bg-[#573D32] text-[#FAF3E8]' : 'text-[#573D32]'
                    }`}
                  >
                    Dynamic Sequence (Motion)
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PRESET_SIGNS.map((w) => {
                    const count = modelStatus?.samples_per_class?.[w] ?? 0;
                    return (
                      <button
                        type="button"
                        key={w}
                        onClick={() => { setSignName(w); setFeedback(null); speak(w, { lang: voiceLang }); }}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                          signName.toUpperCase() === w
                            ? 'bg-[#573D32] border-[#573D32] text-[#FAF3E8]'
                            : count >= GOAL
                            ? 'bg-[#344E41]/10 border-[#344E41]/25 text-[#344E41]'
                            : 'bg-[#FAF3E8] border-[#573D32]/12 text-[#573D32] hover:border-[#BC6C4C]'
                        }`}
                      >
                        {w} {count >= GOAL ? '✓' : count > 0 ? `(${count})` : ''}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label htmlFor="custom-sign-input" className="sr-only">
                    Custom word sign name
                  </label>
                  <input
                    id="custom-sign-input"
                    type="text"
                    value={signName}
                    onChange={(e) => setSignName(e.target.value.toUpperCase())}
                    placeholder="Or type custom word sign (e.g., NAMASTE)..."
                    className="w-full bg-[#FAF3E8] border border-[#573D32]/15 text-[#573D32] placeholder-[#7C6255]/75 px-4 py-2.5 rounded-xl text-sm outline-none focus:border-[#BC6C4C]"
                  />
                </div>
              </>
            ) : (
              <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
                {LETTERS.map((l) => {
                  const count = modelStatus?.samples_per_class?.[l] ?? 0;
                  return (
                    <button
                      key={l}
                      onClick={() => { setSelectedLetter(l); setFeedback(null); speak(l); }}
                      className={`py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-all cursor-pointer ${
                        selectedLetter === l
                          ? 'bg-[#BC6C4C] text-[#FAF3E8] border-[#BC6C4C]'
                          : count >= GOAL
                          ? 'bg-[#344E41]/10 text-[#344E41] border-[#344E41]/25'
                          : count > 0
                          ? 'bg-[#D4A373]/25 text-[#573D32] border-[#D4A373]/55'
                          : 'bg-[#FAF3E8] text-[#7C6255] border-[#573D32]/12 hover:border-[#BC6C4C]/50 hover:text-[#573D32]'
                      }`}
                    >
                      {l}{count > 0 ? `·${count}` : ''}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Progress Card */}
          <div className="atelier-panel p-6 rounded-3xl space-y-3">
            <div className="flex items-center justify-between font-mono text-xs">
              <span className="text-[#7C6255] uppercase tracking-wider text-[11px]">
                “{activeTarget}” Samples
              </span>
              <span className={currentCount >= GOAL ? 'text-[#344E41] font-semibold' : 'text-[#573D32] font-medium'}>
                {currentCount} / {GOAL}
              </span>
            </div>
            <div className="h-2 bg-[#EADBC8] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  background: currentCount >= GOAL
                    ? 'linear-gradient(90deg, #344E41, #4F725F)'
                    : tab === 'words'
                    ? 'linear-gradient(90deg, #BC6C4C, #D4A373)'
                    : 'linear-gradient(90deg, #573D32, #BC6C4C)',
                }}
              />
            </div>
            <p className="text-xs text-[#7C6255] leading-relaxed">
              {currentCount >= GOAL
                ? 'Target reached. You can collect additional variations or train the model now.'
                : 'Hold your hand steady and vary distance or angle slightly between captures.'}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              onClick={captureSample}
              disabled={isCapturing || !isReady}
              className={`w-full py-4 rounded-full font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 ${
                tab === 'words'
                  ? 'bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_10px_22px_-10px_rgba(188,108,76,0.5)]'
                  : 'bg-[#573D32] hover:bg-[#3E2A22] text-[#FAF3E8] shadow-[0_10px_22px_-10px_rgba(87,61,50,0.45)]'
              }`}
            >
              {isCapturing ? <Loader className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{isCapturing ? 'Capturing Sample...' : `Capture Sample for “${activeTarget}”`}</span>
            </button>

            <button
              onClick={trainModel}
              disabled={isTraining || !modelStatus || modelStatus.total_samples < 5}
              className="w-full py-4 rounded-full bg-[#344E41]/10 hover:bg-[#344E41]/18 border border-[#344E41]/30 disabled:opacity-40 text-[#344E41] font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isTraining ? <Loader className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isTraining ? 'Training Model...' : 'Train Custom AI Model'}</span>
            </button>
          </div>

          {/* Feedback & Result Notifications */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`p-4 rounded-2xl border text-xs flex items-start gap-2.5 ${
                feedback.type === 'ok'  ? 'bg-[#344E41]/10 border-[#344E41]/25 text-[#344E41]' :
                feedback.type === 'err' ? 'bg-[#B83B33]/10 border-[#B83B33]/30 text-[#9E2A22]' :
                'bg-[#D4A373]/20 border-[#D4A373]/45 text-[#573D32]'
              }`}
            >
              {feedback.type === 'ok'  ? <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" /> :
               feedback.type === 'err' ? <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> :
               <Loader className="w-4 h-4 animate-spin shrink-0 mt-0.5" />}
              <p className="font-medium leading-relaxed">{feedback.msg}</p>
            </div>
          )}

          {trainResult && (
            <div className="atelier-panel p-5 rounded-2xl border-[#344E41]/30 font-mono text-xs space-y-2">
              <p className="text-[#344E41] font-medium flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> Custom Model Training Complete
              </p>
              <p className="text-[#573D32]">
                Trained on {trainResult.samples} samples across {trainResult.classes.length} classes:
              </p>
              <p className="text-[#BC6C4C] font-semibold">{trainResult.classes.join(', ')}</p>
            </div>
          )}
        </div>
      </div>
      )}
    </AppLayout>
  );
};
