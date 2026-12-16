import React, { useState, useEffect, useRef } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Camera,
  Volume2,
  VolumeX,
  Copy,
  Trash2,
  Bookmark,
  Sparkles,
  Check,
  Wifi,
  Type,
  Hand,
  AlertCircle,
  Mic,
} from 'lucide-react';
import { useGestureEngine } from '../hooks/useGestureEngine';
import { API_BASE_URL } from '../config';
import { speak, cancelSpeech } from '../utils/tts';
import { SpeechToSignPanel } from '../components/SpeechToSignPanel';
import { useDialect } from '../context/DialectContext';
import { loadSettings } from '../utils/settings';
import { attachCameraStream, cropHandToBlob, drawHandSkeleton } from '../utils/handCanvas';

const PRESET_WORDS = ['HELLO', 'THANK YOU', 'YES', 'NO', 'PLEASE', 'EAT', 'HELP', 'MY', 'NAME', 'SORRY', 'WATER', 'IS'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const SAVED_PHRASES_KEY = 'signbridge_saved_phrases_v1';

export const SignTranslatorPage: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isHfInFlightRef = useRef<boolean>(false);

  const { voiceLang } = useDialect();

  // Top-level mode separation: 'words' vs 'letters' vs 'speech-to-sign'
  const [translatorMode, setTranslatorMode] = useState<'words' | 'letters' | 'speech-to-sign'>('words');

  // Sub-engine selection for single letters: 'hf' (HuggingFace ResNet18) vs 'custom' (MediaPipe Landmark vector)
  const [letterEngine, setLetterEngine] = useState<'hf' | 'custom'>('hf');

  const [isCameraActive, setIsCameraActive] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(() => loadSettings().autoSpeak);
  const [transcript, setTranscript] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [savedBookmark, setSavedBookmark] = useState(false);
  const [savedPhrases, setSavedPhrases] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_PHRASES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [modelStatus, setModelStatus] = useState<any>(null);
  const [hfStatus, setHfStatus] = useState<any>(null);
  const [buildingSentence, setBuildingSentence] = useState(false);
  const [fullSentence, setFullSentence] = useState('');

  // HuggingFace prediction state
  const [hfPrediction, setHfPrediction] = useState<{ letter: string | null; confidence: number; top3?: any[]; custom_gesture?: { label: string | null; confidence: number; is_unknown?: boolean } } | null>(null);
  const [hfSeq, setHfSeq] = useState(0);

  // Auto-append stability buffers & cooldowns
  const wordStableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const letterStableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const cooldownRef = useRef(false);

  // Gesture correction feedback state
  const [showCorrectionBox, setShowCorrectionBox] = useState(false);
  const [correctionLabel, setCorrectionLabel] = useState('HELLO');
  const [correctionNotice, setCorrectionNotice] = useState<string | null>(null);
  const [isSubmittingCorrection, setIsSubmittingCorrection] = useState(false);

  const {
    isReady,
    mediaPipeError,
    backendError,
    currentGesture,
    lastLandmarks,
    landmarksRef,
    classificationSeq,
    getCurrentVector,
  } = useGestureEngine(videoRef);

  const submitPredictionFeedback = async (isCorrect: boolean, overrideLabel?: string) => {
    const vec = getCurrentVector();
    if (!vec) {
      setCorrectionNotice('Place your hand in frame to attach landmark data.');
      setTimeout(() => setCorrectionNotice(null), 2500);
      return;
    }
    const predictedLabel =
      translatorMode === 'words'
        ? (currentGesture?.label || currentGesture?.best_match || null)
        : letterEngine === 'hf'
        ? (hfPrediction?.letter || null)
        : (currentGesture?.label || currentGesture?.best_match || null);
    const predictedConf =
      translatorMode === 'words' || letterEngine === 'custom'
        ? (currentGesture?.confidence || 0)
        : (hfPrediction?.confidence || 0);

    const targetLabel = isCorrect ? (predictedLabel || '') : (overrideLabel || correctionLabel);
    if (!targetLabel.trim()) {
      setCorrectionNotice('Select or enter the correct ISL gesture label.');
      setTimeout(() => setCorrectionNotice(null), 2500);
      return;
    }

    setIsSubmittingCorrection(true);
    try {
      const res = await fetch(`${API_BASE_URL}/corrections/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          predicted_label: predictedLabel,
          predicted_confidence: predictedConf,
          corrected_label: targetLabel,
          is_correct: isCorrect,
          modality: 'landmark',
          vector: vec,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCorrectionNotice(data.error || 'Could not record feedback.');
      } else {
        setCorrectionNotice(
          isCorrect
            ? `Confirmed "${targetLabel}" prediction.`
            : `Saved pending correction → "${targetLabel}" (review in Sign Trainer).`
        );
        setShowCorrectionBox(false);
      }
    } catch {
      setCorrectionNotice('Failed to reach correction server.');
    } finally {
      setIsSubmittingCorrection(false);
    }
    setTimeout(() => setCorrectionNotice(null), 3500);
  };

  // Camera stream management with unmount cancellation guard
  useEffect(() => {
    return attachCameraStream(
      videoRef,
      isCameraActive && translatorMode !== 'speech-to-sign',
      setCameraError
    );
  }, [isCameraActive, translatorMode]);

  useEffect(() => {
    return () => cancelSpeech();
  }, []);

  // Draw MediaPipe landmark skeleton (matched 1:1 to video via CSS transform -scale-x-100 on canvas)
  useEffect(() => {
    drawHandSkeleton(canvasRef.current, lastLandmarks, {
      lineColor: translatorMode === 'words' ? '#D4A373' : '#BC6C4C',
      jointColor: translatorMode === 'words' ? '#BC6C4C' : '#FAF3E8',
    });
  }, [lastLandmarks, translatorMode]);

  // Poll backend status
  useEffect(() => {
    const fetch_ = () => {
      fetch(`${API_BASE_URL}/gesture-status`).then(r => r.json()).then(setModelStatus).catch(() => {});
      fetch(`${API_BASE_URL}/fingerspell/status`).then(r => r.json()).then(setHfStatus).catch(() => {});
    };
    fetch_();
    const id = setInterval(fetch_, 6000);
    return () => clearInterval(id);
  }, []);

  // Reset buffers when no hand is in frame (Anti-hallucination safeguard)
  useEffect(() => {
    if (!lastLandmarks || lastLandmarks.length === 0) {
      wordStableRef.current = { label: null, count: 0 };
      letterStableRef.current = { label: null, count: 0 };
      setHfPrediction(null);
    }
  }, [lastLandmarks]);

  // Poll HuggingFace ResNet18 model cleanly using binary JPEG Blob & video-frame deduplication
  useEffect(() => {
    if (translatorMode !== 'letters' || letterEngine !== 'hf' || !isCameraActive) return;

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
        if (res.ok && data) {
          setHfPrediction(data);
          setHfSeq(s => s + 1);
        }
      } catch {
        setHfPrediction(null);
      } finally {
        isHfInFlightRef.current = false;
      }
    }, 450);

    return () => clearInterval(interval);
  }, [translatorMode, letterEngine, isCameraActive, landmarksRef]);

  // Strict Anti-Hallucination Auto-append (triggers ONLY on new classification responses)
  useEffect(() => {
    if (cooldownRef.current || !lastLandmarks?.length || translatorMode === 'speech-to-sign') return;
    let autoLabel: string | null = null;

    if (translatorMode === 'words') {
      const conf = currentGesture?.confidence || 0;
      const label = currentGesture?.label;

      if (label && label.length > 1 && conf >= 0.45) {
        if (label === wordStableRef.current.label) {
          wordStableRef.current.count += 1;
        } else {
          wordStableRef.current = { label, count: 1 };
        }
        if (wordStableRef.current.count >= 3) {
          autoLabel = label;
          wordStableRef.current.count = 0;
        }
      } else {
        wordStableRef.current = { label: null, count: 0 };
      }
    } else if (translatorMode === 'letters') {
      if (letterEngine === 'hf') {
        const customLbl = hfPrediction?.custom_gesture && !hfPrediction.custom_gesture.is_unknown
          ? hfPrediction.custom_gesture.label
          : null;
        const l = customLbl || hfPrediction?.letter;
        const conf = customLbl
          ? (hfPrediction?.custom_gesture?.confidence || 0)
          : (hfPrediction?.confidence || 0);
        if (l && conf >= 0.45) {
          if (l === letterStableRef.current.label) {
            letterStableRef.current.count += 1;
          } else {
            letterStableRef.current = { label: l, count: 1 };
          }
          if (letterStableRef.current.count >= 3) {
            autoLabel = l;
            letterStableRef.current.count = 0;
          }
        } else {
          letterStableRef.current = { label: null, count: 0 };
        }
      } else {
        const conf = currentGesture?.confidence || 0;
        const candidate = currentGesture?.label;
        if (candidate && candidate.length === 1 && conf >= 0.45) {
          if (candidate === letterStableRef.current.label) {
            letterStableRef.current.count += 1;
          } else {
            letterStableRef.current = { label: candidate, count: 1 };
          }
          if (letterStableRef.current.count >= 3) {
            autoLabel = candidate;
            letterStableRef.current.count = 0;
          }
        } else {
          letterStableRef.current = { label: null, count: 0 };
        }
      }
    }

    if (autoLabel) {
      cooldownRef.current = true;
      setTimeout(() => { cooldownRef.current = false; }, 1500);
      setTranscript(prev => [...prev, autoLabel!]);
      if (voiceEnabled) speak(autoLabel!, { lang: voiceLang });
    }
  }, [translatorMode, letterEngine, classificationSeq, hfSeq, voiceEnabled, voiceLang]);

  const appendManual = (token: string) => {
    setTranscript(prev => [...prev, token]);
    if (voiceEnabled) speak(token, { lang: voiceLang });
  };

  const buildSentence = async () => {
    if (!transcript.length) return;
    setBuildingSentence(true);
    try {
      const res = await fetch(`${API_BASE_URL}/sentence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: transcript }),
      });
      const data = await res.json();
      const text = data.sentence || transcript.join(' ') + '.';
      setFullSentence(text);
      if (voiceEnabled) speak(text, { lang: voiceLang });
    } catch {
      const fallback = transcript.join(' ') + '.';
      setFullSentence(fallback);
      if (voiceEnabled) speak(fallback, { lang: voiceLang });
    } finally {
      setBuildingSentence(false);
    }
  };

  const modelTrained = modelStatus?.model_trained;

  const getActiveWordDisplay = () => {
    if (!modelTrained) return 'Train word model in Sign Trainer first →';
    if (!lastLandmarks || lastLandmarks.length === 0) return 'Place hand in frame...';
    const conf = currentGesture?.confidence || 0;
    if (currentGesture?.label && currentGesture.label.length > 1 && !currentGesture.is_unknown) {
      return `"${currentGesture.label}" (${Math.round(conf * 100)}%)`;
    }
    if (currentGesture?.is_unknown) {
      return 'Unknown / Unrecognized Gesture';
    }
    return 'Analyzing hand gesture...';
  };

  const getActiveLetterDisplay = () => {
    if (!lastLandmarks || lastLandmarks.length === 0) return 'Place hand in frame (A–Z)...';
    if (letterEngine === 'hf') {
      const customG = hfPrediction?.custom_gesture;
      if (customG && !customG.is_unknown && customG.label && (customG.confidence || 0) >= 0.45) {
        return `"${customG.label}" (${Math.round(customG.confidence * 100)}%)`;
      }
      const conf = hfPrediction?.confidence || 0;
      if (conf >= 0.45 && hfPrediction?.letter) {
        return `"${hfPrediction.letter}" (${Math.round(conf * 100)}%)`;
      }
    } else {
      const conf = currentGesture?.confidence || 0;
      if (currentGesture?.label && currentGesture.label.length === 1 && !currentGesture.is_unknown) {
        return `"${currentGesture.label}" (${Math.round(conf * 100)}%)`;
      }
      if (currentGesture?.is_unknown) {
        return 'Unknown Letter Shape';
      }
    }
    return 'Analyzing ASL letter shape...';
  };

  const activeError = cameraError || mediaPipeError || backendError;

  return (
    <AppLayout
      title="Live Sign Language Translator"
      description="Dual-mode recognition for multi-word signs and ASL A–Z fingerspelling with Gemini sentence synthesis."
    >
      {activeError && (
        <div role="alert" className="mb-4 p-4 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/30 text-[#9E2A22] text-xs font-medium flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{activeError}</span>
        </div>
      )}

      {/* Editorial Mode & Control Console */}
      <div className="atelier-panel p-4 rounded-2xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Translation Mode"
          onKeyDown={(e) => {
            const modes: ('words' | 'letters' | 'speech-to-sign')[] = ['words', 'letters', 'speech-to-sign'];
            const idx = modes.indexOf(translatorMode);
            if (e.key === 'ArrowRight') {
              setTranslatorMode(modes[(idx + 1) % modes.length]);
              setFullSentence('');
            } else if (e.key === 'ArrowLeft') {
              setTranslatorMode(modes[(idx - 1 + modes.length) % modes.length]);
              setFullSentence('');
            }
          }}
          className="flex flex-wrap items-center gap-1.5 bg-[#EADBC8]/75 p-1.5 rounded-2xl sm:rounded-full border border-[#573D32]/12"
        >
          <button
            role="tab"
            aria-selected={translatorMode === 'words'}
            onClick={() => { setTranslatorMode('words'); setFullSentence(''); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              translatorMode === 'words'
                ? 'bg-[#BC6C4C] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>Word Signs Mode</span>
          </button>

          <button
            role="tab"
            aria-selected={translatorMode === 'letters'}
            onClick={() => { setTranslatorMode('letters'); setFullSentence(''); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              translatorMode === 'letters'
                ? 'bg-[#573D32] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Single Letters (A–Z)</span>
          </button>

          <button
            role="tab"
            aria-selected={translatorMode === 'speech-to-sign'}
            onClick={() => { setTranslatorMode('speech-to-sign'); setFullSentence(''); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              translatorMode === 'speech-to-sign'
                ? 'bg-[#344E41] text-[#FAF3E8] shadow-xs'
                : 'text-[#7C6255] hover:text-[#573D32]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Speech → Sign</span>
          </button>
        </div>

        {/* Status & Hardware Controls */}
        {translatorMode !== 'speech-to-sign' && (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsCameraActive(!isCameraActive)}
            aria-pressed={isCameraActive}
            className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer border ${
              isCameraActive
                ? 'bg-[#344E41]/10 text-[#344E41] border-[#344E41]/25 hover:bg-[#344E41]/18'
                : 'bg-[#B83B33]/10 text-[#9E2A22] border-[#B83B33]/25 hover:bg-[#B83B33]/18'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isCameraActive ? 'Camera ON' : 'Camera OFF'}</span>
          </button>

          {translatorMode === 'words' && !modelTrained && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full font-mono text-[11px] text-[#8C5320] bg-[#D4A373]/25 border border-[#D4A373]/50">
              <AlertCircle className="w-3.5 h-3.5" /> Train word signs in Sign Trainer
            </span>
          )}

          {translatorMode === 'words' && modelTrained && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full font-mono text-[11px] text-[#344E41] bg-[#344E41]/10 border border-[#344E41]/25">
              <Wifi className="w-3.5 h-3.5" /> Word Model Active
            </span>
          )}

          {translatorMode === 'letters' && hfStatus && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full font-mono text-[11px] text-[#8C5A3C] bg-[#EADBC8]/70 border border-[#D4A373]/50">
              <Wifi className="w-3.5 h-3.5" /> {hfStatus.model_ready ? 'ResNet18 Ready' : 'HF Loading'}
            </span>
          )}

          <button
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            aria-pressed={voiceEnabled}
            aria-label={voiceEnabled ? 'Mute automatic speech readout' : 'Enable automatic speech readout'}
            className={`px-3.5 py-2 rounded-full border flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              voiceEnabled
                ? 'bg-[#BC6C4C]/12 text-[#BC6C4C] border-[#BC6C4C]/35'
                : 'bg-[#FAF3E8] text-[#7C6255] border-[#573D32]/15'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{voiceEnabled ? 'Voice ON' : 'Voice Muted'}</span>
          </button>
        </div>
        )}
      </div>

      {translatorMode === 'speech-to-sign' ? (
        <SpeechToSignPanel />
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Camera Feed Column */}
        <div className="lg:col-span-7 space-y-5">
          <div className="relative rounded-3xl overflow-hidden border border-[#573D32]/20 bg-[#2C1E18] shadow-[0_24px_50px_-22px_rgba(87,61,50,0.35)] h-[400px] sm:h-[490px]">
            {isCameraActive ? (
              <>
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
                  className="absolute inset-0 w-full h-full pointer-events-none transform -scale-x-100"
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#F3E8D8] text-[#7C6255] space-y-3">
                <Camera className="w-10 h-10 opacity-45 text-[#BC6C4C]" />
                <p className="font-mono text-xs uppercase tracking-widest">Camera Feed Paused</p>
              </div>
            )}

            {/* Top Optical Status */}
            <div className="absolute top-4 left-4 atelier-glass px-3.5 py-1.5 rounded-full flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isReady && lastLandmarks ? 'bg-[#344E41] animate-pulse' : 'bg-[#7C6255]/45'
                }`}
              />
              <span className="font-mono text-[11px] text-[#573D32] font-medium">
                {isReady
                  ? lastLandmarks
                    ? 'Hand Tracked (21-Point)'
                    : 'Searching for hand...'
                  : 'Loading MediaPipe...'}
              </span>
            </div>

            {/* Engine Sub-Selector in Single Letters Mode */}
            {translatorMode === 'letters' && (
              <div className="absolute top-14 sm:top-4 left-4 sm:left-auto sm:right-4 atelier-glass p-1 rounded-full flex items-center gap-1">
                <button
                  onClick={() => setLetterEngine('hf')}
                  className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                    letterEngine === 'hf'
                      ? 'bg-[#BC6C4C] text-[#FAF3E8] font-semibold'
                      : 'text-[#7C6255] hover:text-[#573D32]'
                  }`}
                >
                  HF ResNet18
                </button>
                <button
                  onClick={() => setLetterEngine('custom')}
                  className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                    letterEngine === 'custom'
                      ? 'bg-[#573D32] text-[#FAF3E8] font-semibold'
                      : 'text-[#7C6255] hover:text-[#573D32]'
                  }`}
                >
                  Custom Trained
                </button>
              </div>
            )}

            {/* Bottom Live Prediction HUD */}
            <div className="absolute bottom-4 inset-x-4 atelier-glass p-4 sm:p-5 rounded-2xl flex items-center justify-between flex-wrap gap-3">
              {translatorMode === 'words' ? (
                <>
                  <div>
                    <span className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] block mb-1 font-semibold">
                      Word Sign Prediction
                    </span>
                    <h3
                      aria-live="polite"
                      className="font-display text-xl sm:text-2xl font-semibold text-[#573D32]"
                    >
                      {getActiveWordDisplay()}
                    </h3>
                  </div>
                  {currentGesture?.label &&
                    currentGesture.label.length > 1 &&
                    !currentGesture.is_unknown && (
                      <button
                        type="button"
                        onClick={() => appendManual(currentGesture.label!)}
                        className="px-4 py-2 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] font-medium text-xs cursor-pointer transition-colors"
                      >
                        Add “{currentGesture.label}”
                      </button>
                    )}
                </>
              ) : (
                <>
                  <div>
                    <span className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] block mb-1 font-semibold">
                      Single Letter ({letterEngine === 'hf' ? 'Hugging Face ResNet18' : 'Custom Landmark Model'})
                    </span>
                    <h3
                      aria-live="polite"
                      className="font-display text-xl sm:text-2xl font-semibold text-[#573D32]"
                    >
                      {getActiveLetterDisplay()}
                    </h3>
                  </div>
                  {((letterEngine === 'hf' &&
                    ((hfPrediction?.custom_gesture && !hfPrediction.custom_gesture.is_unknown && hfPrediction.custom_gesture.label) ||
                     (hfPrediction?.letter && (hfPrediction.confidence || 0) >= 0.45))) ||
                    (letterEngine === 'custom' &&
                      currentGesture?.label &&
                      currentGesture.label.length === 1 &&
                      !currentGesture.is_unknown)) && (
                    <button
                      type="button"
                      onClick={() =>
                        appendManual(
                          letterEngine === 'hf'
                            ? ((hfPrediction?.custom_gesture && !hfPrediction.custom_gesture.is_unknown && hfPrediction.custom_gesture.label) || hfPrediction!.letter!)
                            : currentGesture!.label!
                        )
                      }
                      className="px-4 py-2 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] font-medium text-xs cursor-pointer transition-colors"
                    >
                      Add “{letterEngine === 'hf'
                        ? ((hfPrediction?.custom_gesture && !hfPrediction.custom_gesture.is_unknown && hfPrediction.custom_gesture.label) || hfPrediction?.letter)
                        : currentGesture?.label}”
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Gesture Prediction Confirmation & Correction Bar */}
          <div className="atelier-panel p-4 rounded-2xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#7C6255]">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#BC6C4C] font-semibold mr-2">
                  Prediction Feedback
                </span>
                <span>Confirm accurate signs or submit corrections for review.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => submitPredictionFeedback(true)}
                  disabled={!lastLandmarks || isSubmittingCorrection}
                  className="px-3.5 py-1.5 rounded-full bg-[#344E41]/10 hover:bg-[#344E41] text-[#344E41] hover:text-[#FAF3E8] border border-[#344E41]/25 disabled:opacity-40 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5" /> {isSubmittingCorrection ? 'Saving...' : 'Confirm Correct'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCorrectionBox((v) => !v)}
                  disabled={!lastLandmarks}
                  className="px-3.5 py-1.5 rounded-full bg-[#FAF3E8] hover:bg-[#EADBC8] text-[#573D32] border border-[#573D32]/15 disabled:opacity-40 text-xs font-medium cursor-pointer transition-colors"
                >
                  {showCorrectionBox ? 'Cancel' : 'Fix Label'}
                </button>
              </div>
            </div>

            {showCorrectionBox && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#573D32]/10">
                <select
                  aria-label="Select correct ISL gesture"
                  value={correctionLabel}
                  onChange={(e) => setCorrectionLabel(e.target.value)}
                  className="bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-3 py-2 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                >
                  {(modelStatus?.classes?.length ? modelStatus.classes : PRESET_WORDS).map((lbl: string) => (
                    <option key={lbl} value={lbl}>
                      {lbl}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  aria-label="Or enter custom ISL gesture label"
                  value={correctionLabel}
                  onChange={(e) => setCorrectionLabel(e.target.value.toUpperCase())}
                  placeholder="Or custom ISL label..."
                  className="flex-1 min-w-[140px] bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-3 py-2 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                />
                <button
                  type="button"
                  onClick={() => submitPredictionFeedback(false, correctionLabel)}
                  className="px-4 py-2 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] text-xs font-medium cursor-pointer"
                >
                  Save Correction
                </button>
              </div>
            )}

            {correctionNotice && (
              <p role="status" className="font-mono text-[11px] text-[#344E41]">
                {correctionNotice}
              </p>
            )}
          </div>

          {/* Quick Shortcuts Console */}
          <div className="atelier-panel p-5 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] font-semibold">
                {translatorMode === 'words' ? 'Quick Word Shortcuts' : 'ASL Letter Keyboard (A–Z)'}
              </span>
              <span className="font-mono text-[10px] text-[#7C6255]">
                Click to append
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {translatorMode === 'words'
                ? PRESET_WORDS.map((w) => (
                    <button
                      key={w}
                      onClick={() => appendManual(w)}
                      className="px-3.5 py-1.5 rounded-full bg-[#FAF3E8] hover:bg-[#BC6C4C] hover:text-[#FAF3E8] border border-[#573D32]/15 hover:border-[#BC6C4C] text-xs font-medium text-[#573D32] transition-colors cursor-pointer"
                    >
                      {w}
                    </button>
                  ))
                : LETTERS.map((l) => (
                    <button
                      key={l}
                      onClick={() => appendManual(l)}
                      className="w-8 h-8 rounded-lg bg-[#FAF3E8] hover:bg-[#BC6C4C] hover:text-[#FAF3E8] border border-[#573D32]/15 hover:border-[#BC6C4C] text-xs font-mono font-semibold text-[#573D32] transition-colors cursor-pointer flex items-center justify-center"
                    >
                      {l}
                    </button>
                  ))}
            </div>
          </div>
        </div>

        {/* Translated Output Stream Column */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5 flex-1 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                <h2 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#BC6C4C]" />
                  <span>Live Translated Stream</span>
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C6255] bg-[#EADBC8]/70 border border-[#573D32]/12 px-2.5 py-1 rounded-full">
                  {transcript.length} tokens
                </span>
              </div>

              <div
                aria-live="polite"
                className="p-4 rounded-2xl bg-[#F3E8D8]/75 border border-[#573D32]/12 min-h-[150px] flex flex-wrap gap-2 content-start"
              >
                {transcript.length > 0 ? (
                  transcript.map((token, i) => (
                    <span
                      key={i}
                      className={`inline-block px-3 py-1 rounded-full text-xs font-medium border ${
                        token.length === 1
                          ? 'bg-[#D4A373]/25 text-[#573D32] border-[#D4A373]/55 font-mono'
                          : 'bg-[#FAF3E8] text-[#573D32] border-[#573D32]/15 shadow-2xs'
                      }`}
                    >
                      {token}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#7C6255] italic">
                    {translatorMode === 'words'
                      ? 'Perform word signs in front of the camera or select a shortcut below...'
                      : 'Perform ASL single letter shapes A–Z in front of the camera...'}
                  </span>
                )}
              </div>

              {fullSentence && (
                <div className="p-5 rounded-2xl bg-[#EADBC8]/65 border border-[#BC6C4C]/35 space-y-1.5">
                  <p className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] font-semibold">
                    Gemini AI Reconstructed Sentence
                  </p>
                  <p className="font-display text-lg font-medium text-[#573D32] leading-relaxed">
                    “{fullSentence}”
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                onClick={buildSentence}
                disabled={!transcript.length || buildingSentence}
                className="col-span-2 py-3.5 px-5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] disabled:opacity-45 text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.45)] font-medium text-xs tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {buildingSentence ? 'Reconstructing Sentence...' : 'Build Full Sentence (Gemini AI)'}
                </span>
              </button>

              <button
                onClick={() => speak(fullSentence || transcript.join(' '))}
                className="py-3 px-4 rounded-full bg-[#D4A373]/25 hover:bg-[#D4A373]/45 border border-[#D4A373]/60 text-[#573D32] font-medium text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#BC6C4C]" /> Read Aloud
              </button>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(fullSentence || transcript.join(' '));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="py-3 px-4 rounded-full bg-[#FAF3E8] hover:bg-[#EADBC8]/70 border border-[#573D32]/15 text-[#573D32] font-medium text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#344E41]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                type="button"
                disabled={!transcript.length && !fullSentence}
                onClick={() => {
                  const phrase = (fullSentence || transcript.join(' ')).trim();
                  if (!phrase) return;
                  const next = [phrase, ...savedPhrases.filter((p) => p !== phrase)].slice(0, 12);
                  setSavedPhrases(next);
                  try {
                    localStorage.setItem(SAVED_PHRASES_KEY, JSON.stringify(next));
                  } catch {
                    // ignore storage quota errors
                  }
                  setSavedBookmark(true);
                  setTimeout(() => setSavedBookmark(false), 2000);
                }}
                className="py-2.5 px-4 rounded-full bg-[#FAF3E8] hover:bg-[#EADBC8]/70 disabled:opacity-45 border border-[#573D32]/15 text-[#7C6255] hover:text-[#573D32] text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#BC6C4C]" />
                <span>{savedBookmark ? 'Saved to List' : 'Save Phrase'}</span>
              </button>

              <button
                type="button"
                onClick={() => { setTranscript([]); setFullSentence(''); }}
                className="py-2.5 px-4 rounded-full bg-[#FAF3E8] hover:bg-[#B83B33]/12 border border-[#573D32]/15 hover:border-[#B83B33]/35 text-[#9E2A22] text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear
              </button>
            </div>

            {savedPhrases.length > 0 && (
              <div className="pt-3 border-t border-[#573D32]/10 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#7C6255]">
                  <span>Saved Phrases ({savedPhrases.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSavedPhrases([]);
                      try { localStorage.removeItem(SAVED_PHRASES_KEY); } catch {}
                    }}
                    className="text-[#9E2A22] hover:underline cursor-pointer"
                  >
                    Clear Saved
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {savedPhrases.map((phrase, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => speak(phrase, { lang: voiceLang })}
                      className="px-3 py-1 rounded-full bg-[#FAF3E8] border border-[#573D32]/15 hover:border-[#BC6C4C] text-xs text-[#573D32] flex items-center gap-1.5 cursor-pointer"
                      title="Click to speak saved phrase"
                    >
                      <Volume2 className="w-3 h-3 text-[#BC6C4C]" />
                      <span className="truncate max-w-[180px]">{phrase}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </AppLayout>
  );
};
