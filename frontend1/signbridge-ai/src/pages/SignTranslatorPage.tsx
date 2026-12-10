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
} from 'lucide-react';
import { useGestureEngine } from '../hooks/useGestureEngine';
import { API_BASE_URL } from '../config';
import { speak } from '../utils/tts';

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const PRESET_WORDS = ['HELLO', 'THANK YOU', 'YES', 'NO', 'PLEASE', 'WATER', 'EAT', 'HELP'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const SignTranslatorPage: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Top-level mode separation: 'words' vs 'letters'
  const [translatorMode, setTranslatorMode] = useState<'words' | 'letters'>('words');

  // Sub-engine selection for single letters: 'hf' (HuggingFace ResNet18) vs 'custom' (MediaPipe Landmark vector)
  const [letterEngine, setLetterEngine] = useState<'hf' | 'custom'>('hf');

  const [isCameraActive, setIsCameraActive] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [transcript, setTranscript] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [savedBookmark, setSavedBookmark] = useState(false);
  const [modelStatus, setModelStatus] = useState<any>(null);
  const [hfStatus, setHfStatus] = useState<any>(null);
  const [buildingSentence, setBuildingSentence] = useState(false);
  const [fullSentence, setFullSentence] = useState('');

  // HuggingFace prediction state
  const [hfPrediction, setHfPrediction] = useState<{ letter: string | null; confidence: number; top3?: any[] } | null>(null);
  const [isHfPredicting, setIsHfPredicting] = useState(false);

  // Auto-append stability buffers & cooldowns
  const wordStableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const letterStableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const cooldownRef = useRef(false);

  const { isReady, currentGesture, lastLandmarks } = useGestureEngine(videoRef);

  // Camera stream management
  useEffect(() => {
    let stream: MediaStream | null = null;
    if (isCameraActive) {
      navigator.mediaDevices?.getUserMedia({ video: { width: 1280, height: 720 } })
        .then((s) => { stream = s; if (videoRef.current) videoRef.current.srcObject = s; })
        .catch(console.error);
    } else {
      const v = videoRef.current;
      if (v?.srcObject) { (v.srcObject as MediaStream).getTracks().forEach(t => t.stop()); v.srcObject = null; }
    }
    return () => { stream?.getTracks().forEach(t => t.stop()); };
  }, [isCameraActive]);

  // Draw MediaPipe landmark skeleton
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!lastLandmarks?.length) return;
    ctx.strokeStyle = translatorMode === 'words' ? '#D4A874' : '#38BDF8';
    ctx.lineWidth = 2.5;
    CONNECTIONS.forEach(([i, j]) => {
      const a = lastLandmarks[i], b = lastLandmarks[j];
      ctx.beginPath();
      ctx.moveTo((1 - a.x) * canvas.width, a.y * canvas.height);
      ctx.lineTo((1 - b.x) * canvas.width, b.y * canvas.height);
      ctx.stroke();
    });
    lastLandmarks.forEach((p) => {
      ctx.fillStyle = translatorMode === 'words' ? '#F5F4F0' : '#D4A874';
      ctx.beginPath();
      ctx.arc((1 - p.x) * canvas.width, p.y * canvas.height, 4, 0, 2 * Math.PI);
      ctx.fill();
    });
  }, [lastLandmarks, translatorMode]);

  // Poll backend status
  useEffect(() => {
    const fetch_ = () => {
      fetch(`${API_BASE_URL}/gesture-status`).then(r => r.json()).then(setModelStatus).catch(() => { });
      fetch(`${API_BASE_URL}/fingerspell/status`).then(r => r.json()).then(setHfStatus).catch(() => { });
    };
    fetch_();
    const id = setInterval(fetch_, 4000);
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

  // Poll HuggingFace model ONLY when hand is in frame
  useEffect(() => {
    if (translatorMode !== 'letters' || letterEngine !== 'hf' || !isCameraActive || !lastLandmarks?.length) return;

    const interval = setInterval(async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || isHfPredicting) return;

      const cropCanvas = document.createElement('canvas');
      cropCanvas.width = 224; cropCanvas.height = 224;
      const ctx = cropCanvas.getContext('2d');
      if (!ctx) return;

      let minX = 1, minY = 1, maxX = 0, maxY = 0;
      lastLandmarks.forEach(p => {
        if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      });
      const margin = 0.22;
      minX = Math.max(0, minX - margin); minY = Math.max(0, minY - margin);
      maxX = Math.min(1, maxX + margin); maxY = Math.min(1, maxY + margin);
      const srcX = (1 - maxX) * video.videoWidth;
      const srcY = minY * video.videoHeight;
      const srcW = (maxX - minX) * video.videoWidth;
      const srcH = (maxY - minY) * video.videoHeight;

      ctx.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, 224, 224);
      const base64 = cropCanvas.toDataURL('image/jpeg', 0.90);

      setIsHfPredicting(true);
      try {
        const res = await fetch(`${API_BASE_URL}/fingerspell`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64 }),
        });
        const data = await res.json();
        if (res.ok && data) setHfPrediction(data);
      } catch {
        setHfPrediction(null);
      } finally {
        setIsHfPredicting(false);
      }
    }, 400);

    return () => clearInterval(interval);
  }, [translatorMode, letterEngine, isCameraActive, lastLandmarks, isHfPredicting]);

  // Strict Anti-Hallucination Auto-append
  useEffect(() => {
    if (cooldownRef.current || !lastLandmarks?.length) return;
    let autoLabel: string | null = null;

    if (translatorMode === 'words') {
      const conf = currentGesture?.confidence || 0;
      const label = currentGesture?.label || (conf >= 0.45 ? currentGesture?.best_match : null);

      if (label && label.length > 1 && conf >= 0.45) {
        if (label === wordStableRef.current.label) {
          wordStableRef.current.count += 1;
        } else {
          wordStableRef.current = { label, count: 1 };
        }
        if (wordStableRef.current.count >= 6) {
          autoLabel = label;
          wordStableRef.current.count = 0;
        }
      } else {
        wordStableRef.current = { label: null, count: 0 };
      }
    } else if (translatorMode === 'letters') {
      if (letterEngine === 'hf') {
        const l = hfPrediction?.letter;
        const conf = hfPrediction?.confidence || 0;
        if (l && conf >= 0.45) {
          if (l === letterStableRef.current.label) {
            letterStableRef.current.count += 1;
          } else {
            letterStableRef.current = { label: l, count: 1 };
          }
          if (letterStableRef.current.count >= 6) {
            autoLabel = l;
            letterStableRef.current.count = 0;
          }
        } else {
          letterStableRef.current = { label: null, count: 0 };
        }
      } else {
        const conf = currentGesture?.confidence || 0;
        const candidate = currentGesture?.label || (conf >= 0.45 ? currentGesture?.best_match : null);
        if (candidate && candidate.length === 1 && conf >= 0.45) {
          if (candidate === letterStableRef.current.label) {
            letterStableRef.current.count += 1;
          } else {
            letterStableRef.current = { label: candidate, count: 1 };
          }
          if (letterStableRef.current.count >= 6) {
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
      if (voiceEnabled) speak(autoLabel!);
    }
  }, [translatorMode, letterEngine, currentGesture, hfPrediction, voiceEnabled, lastLandmarks]);

  const appendManual = (token: string) => {
    setTranscript(prev => [...prev, token]);
    if (voiceEnabled) speak(token);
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
      if (voiceEnabled) speak(text);
    } catch {
      const fallback = transcript.join(' ') + '.';
      setFullSentence(fallback);
      if (voiceEnabled) speak(fallback);
    } finally {
      setBuildingSentence(false);
    }
  };

  const modelTrained = modelStatus?.model_trained;

  const getActiveWordDisplay = () => {
    if (!modelTrained) return 'Train word model in Sign Trainer first →';
    if (!lastLandmarks || lastLandmarks.length === 0) return 'Place hand in frame...';
    const conf = currentGesture?.confidence || 0;
    if (conf >= 0.45 && currentGesture?.best_match && currentGesture.best_match.length > 1) {
      return `"${currentGesture.best_match}" (${Math.round(conf * 100)}%)`;
    }
    return 'Analyzing hand gesture...';
  };

  const getActiveLetterDisplay = () => {
    if (!lastLandmarks || lastLandmarks.length === 0) return 'Place hand in frame (A–Z)...';
    if (letterEngine === 'hf') {
      const conf = hfPrediction?.confidence || 0;
      if (conf >= 0.45 && hfPrediction?.letter) {
        return `"${hfPrediction.letter}" (${Math.round(conf * 100)}%)`;
      }
    } else {
      const conf = currentGesture?.confidence || 0;
      if (conf >= 0.45 && currentGesture?.best_match && currentGesture.best_match.length === 1) {
        return `"${currentGesture.best_match}" (${Math.round(conf * 100)}%)`;
      }
    }
    return 'Analyzing ASL letter shape...';
  };

  return (
    <AppLayout
      title="Live Sign Language Translator"
      description="Dual-mode recognition for multi-word signs and ASL A–Z fingerspelling with Gemini sentence synthesis."
    >
      {/* Editorial Mode & Control Console */}
      <div className="atelier-panel p-4 rounded-2xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Translation Mode"
          className="flex items-center gap-1.5 bg-[#0B0B0D] p-1.5 rounded-full border border-white/[0.08]"
        >
          <button
            role="tab"
            aria-selected={translatorMode === 'words'}
            onClick={() => { setTranslatorMode('words'); setFullSentence(''); }}
            className={`px-5 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-all cursor-pointer ${
              translatorMode === 'words'
                ? 'bg-[#F5F4F0] text-[#0B0B0D]'
                : 'text-[#A19FA8] hover:text-[#F5F4F0]'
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
                ? 'bg-[#D4A874] text-[#0B0B0D]'
                : 'text-[#A19FA8] hover:text-[#F5F4F0]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Single Letters (A–Z)</span>
          </button>
        </div>

        {/* Status & Hardware Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsCameraActive(!isCameraActive)}
            aria-pressed={isCameraActive}
            className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer border ${
              isCameraActive
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-red-500/10 text-red-300 border-red-500/30 hover:bg-red-500/20'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{isCameraActive ? 'Camera ON' : 'Camera OFF'}</span>
          </button>

          {translatorMode === 'words' && !modelTrained && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full font-mono text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30">
              <AlertCircle className="w-3.5 h-3.5" /> Train word signs in Sign Trainer
            </span>
          )}

          {translatorMode === 'words' && modelTrained && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full font-mono text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30">
              <Wifi className="w-3.5 h-3.5" /> Word Model Active
            </span>
          )}

          {translatorMode === 'letters' && hfStatus && (
            <span className="flex items-center gap-1.5 px-3.5 py-2 rounded-full font-mono text-[11px] text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/30">
              <Wifi className="w-3.5 h-3.5" /> {hfStatus.model_ready ? 'ResNet18 Ready' : 'HF Loading'}
            </span>
          )}

          <button
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            aria-pressed={voiceEnabled}
            aria-label={voiceEnabled ? 'Mute automatic speech readout' : 'Enable automatic speech readout'}
            className={`px-3.5 py-2 rounded-full border flex items-center gap-2 text-xs font-medium transition-colors cursor-pointer ${
              voiceEnabled
                ? 'bg-[#D4A874]/15 text-[#E8C9A1] border-[#D4A874]/40'
                : 'bg-white/[0.04] text-[#A19FA8] border-white/10'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{voiceEnabled ? 'Voice ON' : 'Voice Muted'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Camera Feed Column */}
        <div className="lg:col-span-7 space-y-5">
          <div className="relative rounded-3xl overflow-hidden border border-white/15 bg-[#070709] shadow-2xl h-[400px] sm:h-[490px]">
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
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#09090B] text-[#A19FA8] space-y-3">
                <Camera className="w-10 h-10 opacity-35" />
                <p className="font-mono text-xs uppercase tracking-widest">Camera Feed Paused</p>
              </div>
            )}

            {/* Top Optical Status */}
            <div className="absolute top-4 left-4 atelier-glass px-3.5 py-1.5 rounded-full flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isReady && lastLandmarks ? 'bg-emerald-400 animate-pulse' : 'bg-white/30'
                }`}
              />
              <span className="font-mono text-[11px] text-[#F5F4F0]">
                {isReady
                  ? lastLandmarks
                    ? 'Hand Tracked (21-Point)'
                    : 'Searching for hand...'
                  : 'Loading MediaPipe...'}
              </span>
            </div>

            {/* Engine Sub-Selector in Single Letters Mode */}
            {translatorMode === 'letters' && (
              <div className="absolute top-4 right-4 atelier-glass p-1 rounded-full flex items-center gap-1">
                <button
                  onClick={() => setLetterEngine('hf')}
                  className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                    letterEngine === 'hf'
                      ? 'bg-[#D4A874] text-[#0B0B0D] font-semibold'
                      : 'text-[#A19FA8] hover:text-[#F5F4F0]'
                  }`}
                >
                  HF ResNet18
                </button>
                <button
                  onClick={() => setLetterEngine('custom')}
                  className={`px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-wider transition-all cursor-pointer ${
                    letterEngine === 'custom'
                      ? 'bg-[#F5F4F0] text-[#0B0B0D] font-semibold'
                      : 'text-[#A19FA8] hover:text-[#F5F4F0]'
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
                    <span className="font-mono text-[10px] text-[#D4A874] uppercase tracking-[0.18em] block mb-1">
                      Word Sign Prediction
                    </span>
                    <h3
                      aria-live="polite"
                      className="font-display text-xl sm:text-2xl font-semibold text-[#F5F4F0]"
                    >
                      {getActiveWordDisplay()}
                    </h3>
                  </div>
                  {currentGesture?.best_match &&
                    currentGesture.best_match.length > 1 &&
                    (currentGesture.confidence || 0) >= 0.45 && (
                      <button
                        onClick={() => appendManual(currentGesture.best_match!)}
                        className="px-4 py-2 rounded-full bg-[#F5F4F0] hover:bg-[#D4A874] text-[#0B0B0D] font-medium text-xs cursor-pointer transition-colors"
                      >
                        Add “{currentGesture.best_match}”
                      </button>
                    )}
                </>
              ) : (
                <>
                  <div>
                    <span className="font-mono text-[10px] text-[#38BDF8] uppercase tracking-[0.18em] block mb-1">
                      Single Letter ({letterEngine === 'hf' ? 'Hugging Face ResNet18' : 'Custom Landmark Model'})
                    </span>
                    <h3
                      aria-live="polite"
                      className="font-display text-xl sm:text-2xl font-semibold text-[#E8C9A1]"
                    >
                      {getActiveLetterDisplay()}
                    </h3>
                  </div>
                  {((letterEngine === 'hf' &&
                    hfPrediction?.letter &&
                    (hfPrediction.confidence || 0) >= 0.45) ||
                    (letterEngine === 'custom' &&
                      currentGesture?.best_match &&
                      currentGesture.best_match.length === 1 &&
                      (currentGesture.confidence || 0) >= 0.45)) && (
                    <button
                      onClick={() =>
                        appendManual(
                          letterEngine === 'hf'
                            ? hfPrediction!.letter!
                            : currentGesture!.best_match!
                        )
                      }
                      className="px-4 py-2 rounded-full bg-[#D4A874] hover:bg-[#E8C9A1] text-[#0B0B0D] font-medium text-xs cursor-pointer transition-colors"
                    >
                      Add “{letterEngine === 'hf' ? hfPrediction?.letter : currentGesture?.best_match}”
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Quick Shortcuts Console */}
          <div className="atelier-panel p-5 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-[#D4A874] uppercase tracking-[0.18em]">
                {translatorMode === 'words' ? 'Quick Word Shortcuts' : 'ASL Letter Keyboard (A–Z)'}
              </span>
              <span className="font-mono text-[10px] text-[#A19FA8]">
                Click to append
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {translatorMode === 'words'
                ? PRESET_WORDS.map((w) => (
                    <button
                      key={w}
                      onClick={() => appendManual(w)}
                      className="px-3.5 py-1.5 rounded-full bg-white/[0.04] hover:bg-[#D4A874] hover:text-[#0B0B0D] border border-white/10 text-xs font-medium text-[#F5F4F0] transition-colors cursor-pointer"
                    >
                      {w}
                    </button>
                  ))
                : LETTERS.map((l) => (
                    <button
                      key={l}
                      onClick={() => appendManual(l)}
                      className="w-8 h-8 rounded-lg bg-white/[0.04] hover:bg-[#D4A874] hover:text-[#0B0B0D] border border-white/10 text-xs font-mono font-semibold text-[#E8C9A1] transition-colors cursor-pointer flex items-center justify-center"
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
              <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
                <h2 className="font-display text-base font-semibold text-[#F5F4F0] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4A874]" />
                  <span>Live Translated Stream</span>
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#A19FA8] bg-white/[0.04] border border-white/[0.08] px-2.5 py-1 rounded-full">
                  {transcript.length} tokens
                </span>
              </div>

              <div
                aria-live="polite"
                className="p-4 rounded-2xl bg-[#09090B] border border-white/[0.08] min-h-[150px] flex flex-wrap gap-2 content-start"
              >
                {transcript.length > 0 ? (
                  transcript.map((token, i) => (
                    <span
                      key={i}
                      className={`inline-block px-3 py-1 rounded-full text-xs font-medium border ${
                        token.length === 1
                          ? 'bg-[#D4A874]/15 text-[#E8C9A1] border-[#D4A874]/35 font-mono'
                          : 'bg-white/[0.07] text-[#F5F4F0] border-white/15'
                      }`}
                    >
                      {token}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#A19FA8]/70 italic">
                    {translatorMode === 'words'
                      ? 'Perform word signs in front of the camera or select a shortcut below...'
                      : 'Perform ASL single letter shapes A–Z in front of the camera...'}
                  </span>
                )}
              </div>

              {fullSentence && (
                <div className="p-5 rounded-2xl bg-[#15181E] border border-[#38BDF8]/30 space-y-1.5">
                  <p className="font-mono text-[10px] text-[#38BDF8] uppercase tracking-[0.18em]">
                    Gemini AI Reconstructed Sentence
                  </p>
                  <p className="font-display text-lg font-medium text-[#F5F4F0] leading-relaxed">
                    “{fullSentence}”
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                onClick={buildSentence}
                disabled={!transcript.length || buildingSentence}
                className="col-span-2 py-3.5 px-5 rounded-full bg-[#F5F4F0] hover:bg-[#D4A874] disabled:opacity-40 text-[#0B0B0D] font-medium text-xs tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {buildingSentence ? 'Reconstructing Sentence...' : 'Build Full Sentence (Gemini AI)'}
                </span>
              </button>

              <button
                onClick={() => speak(fullSentence || transcript.join(' '))}
                className="py-3 px-4 rounded-full bg-[#D4A874]/15 hover:bg-[#D4A874] hover:text-[#0B0B0D] border border-[#D4A874]/35 text-[#E8C9A1] font-medium text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" /> Read Aloud
              </button>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(fullSentence || transcript.join(' '));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="py-3 px-4 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[#F5F4F0] font-medium text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>

              <button
                onClick={() => {
                  setSavedBookmark(true);
                  setTimeout(() => setSavedBookmark(false), 2000);
                }}
                className="py-2.5 px-4 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[#A19FA8] hover:text-[#F5F4F0] text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#D4A874]" />
                <span>{savedBookmark ? 'Saved' : 'Bookmark'}</span>
              </button>

              <button
                onClick={() => { setTranscript([]); setFullSentence(''); }}
                className="py-2.5 px-4 rounded-full bg-white/[0.04] hover:bg-red-500/15 border border-white/10 hover:border-red-500/35 text-red-300 text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear
              </button>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
