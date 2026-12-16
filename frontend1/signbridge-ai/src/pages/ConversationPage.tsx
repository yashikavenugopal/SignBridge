import React, { useState, useRef, useEffect, useMemo } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Mic,
  MicOff,
  Volume2,
  Send,
  Sparkles,
  RotateCcw,
  ArrowUpRight,
  Camera,
  CameraOff,
  Hand,
  Eye,
  Database,
  Trash2,
} from 'lucide-react';
import { speak, cancelSpeech } from '../utils/tts';
import { API_BASE_URL } from '../config';
import { useDialect } from '../context/DialectContext';
import { useGestureEngine } from '../hooks/useGestureEngine';
import { SignPosePlayer, SignSequenceUnit, flattenSequenceToSteps } from '../components/SignPosePlayer';
import { loadSettings } from '../utils/settings';
import { attachCameraStream, drawHandSkeleton } from '../utils/handCanvas';

interface HistoryLine {
  id: string;
  sender: 'hearing' | 'deaf';
  mode?: 'spoken' | 'signed' | 'typed';
  text: string;
  glosses?: string[];
  timestamp: string;
}

interface SpeechToSignResult {
  input_text: string;
  dialect: string;
  intent: string;
  glosses: string[];
  grammar_notes: string;
  sequence: SignSequenceUnit[];
  summary: {
    total_units: number;
    visualized_units: number;
    unsupported_units: string[];
    has_unsupported: boolean;
  };
}

const CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const SESSION_ID = 'live-conversation-default';

export const ConversationPage: React.FC = () => {
  const { dialect, speechRecognitionLang, voiceLang } = useDialect();
  const dialectRef = useRef(dialect);
  dialectRef.current = dialect;

  const [isListening, setIsListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [persistEnabled, setPersistEnabled] = useState(true);
  const [history, setHistory] = useState<HistoryLine[]>([]);
  const [typedReply, setTypedReply] = useState('');
  const [activeCategory, setActiveCategory] = useState<'doctor' | 'general' | 'directions'>('doctor');

  // Sign-to-Speech camera state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [signBuffer, setSignBuffer] = useState<string[]>([]);
  const [isBuildingSignSentence, setIsBuildingSignSentence] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const signStableRef = useRef<{ label: string | null; count: number }>({ label: null, count: 0 });
  const signCooldownRef = useRef(false);

  const { isReady, mediaPipeError, backendError, currentGesture, lastLandmarks, classificationSeq } =
    useGestureEngine(videoRef);

  // Speech-to-ISL visual output state
  const [islVisual, setIslVisual] = useState<SpeechToSignResult | null>(null);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isPlayingIsl, setIsPlayingIsl] = useState(false);
  const [islSpeed, setIslSpeed] = useState(1);

  const recognitionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const persistRef = useRef(persistEnabled);
  persistRef.current = persistEnabled;

  const islSteps = useMemo(
    () => (islVisual ? flattenSequenceToSteps(islVisual.sequence) : []),
    [islVisual]
  );

  // Load persisted conversation history on mount
  useEffect(() => {
    fetch(`${API_BASE_URL}/conversation/history?session_id=${encodeURIComponent(SESSION_ID)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        setHistoryError(null);
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setHistory(
            data.messages.map((m: any) => ({
              id: String(m.id),
              sender: m.sender,
              mode: m.mode,
              text: m.raw_text,
              glosses: m.glosses,
              timestamp: new Date(m.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
            }))
          );
        }
      })
      .catch(() => setHistoryError('Unable to reach conversation history server; new turns will stay in local view.'));
    return () => cancelSpeech();
  }, []);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, interimTranscript]);

  // Camera stream management with cancellation guard
  useEffect(() => {
    return attachCameraStream(videoRef, isCameraActive, (err) => {
      setCameraError(err);
      if (err) setIsCameraActive(false);
    });
  }, [isCameraActive]);

  // Draw hand landmarks cleanly (mirrored canvas matches mirrored video)
  useEffect(() => {
    drawHandSkeleton(canvasRef.current, lastLandmarks, {
      lineColor: '#D4A373',
      jointColor: '#BC6C4C',
    });
  }, [lastLandmarks]);

  // Accumulate stable word signs into signBuffer (excludes single A-Z letters)
  useEffect(() => {
    if (!isCameraActive || signCooldownRef.current || !lastLandmarks?.length) return;
    const label = currentGesture?.label;
    const conf = currentGesture?.confidence || 0;
    if (label && label.length > 1 && !currentGesture?.is_unknown && conf >= 0.45) {
      if (label === signStableRef.current.label) {
        signStableRef.current.count += 1;
      } else {
        signStableRef.current = { label, count: 1 };
      }
      if (signStableRef.current.count >= 3) {
        signStableRef.current.count = 0;
        signCooldownRef.current = true;
        setTimeout(() => { signCooldownRef.current = false; }, 1400);
        setSignBuffer((prev) => [...prev, label]);
      }
    } else {
      signStableRef.current = { label: null, count: 0 };
    }
  }, [isCameraActive, classificationSeq, currentGesture, lastLandmarks]);

  // Sequential ISL visual playback timer
  useEffect(() => {
    if (!isPlayingIsl || islSteps.length === 0) return;
    const step = islSteps[activeStepIndex];
    const baseMs = step?.status === 'fingerspelled' ? 680 : step?.status === 'unsupported' ? 1300 : 1050;
    const timer = setTimeout(() => {
      if (activeStepIndex < islSteps.length - 1) {
        setActiveStepIndex((i) => i + 1);
      } else {
        setIsPlayingIsl(false);
      }
    }, Math.round(baseMs / islSpeed));
    return () => clearTimeout(timer);
  }, [isPlayingIsl, activeStepIndex, islSteps, islSpeed]);

  const translateToIslVisual = async (text: string) => {
    const activeDialect = dialectRef.current;
    const isAsl = activeDialect.toUpperCase().includes('ASL') || activeDialect.toUpperCase().includes('AMERICAN');
    try {
      const res = await fetch(`${API_BASE_URL}/speech-to-sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          dialect: activeDialect,
          allow_fingerspelling: isAsl,
        }),
      });
      const data = await res.json();
      if (res.ok && data.sequence) {
        setIslVisual(data);
        setActiveStepIndex(0);
        setIsPlayingIsl(true);
        return data as SpeechToSignResult;
      }
    } catch {
      // Ignore network failure gracefully
    }
    return null;
  };

  const addToHistory = async (
    sender: 'hearing' | 'deaf',
    text: string,
    mode: 'spoken' | 'signed' | 'typed' = sender === 'hearing' ? 'spoken' : 'typed',
    glosses?: string[]
  ) => {
    const activeDialect = dialectRef.current;
    let resolvedGlosses = glosses;
    let islSummary: any = undefined;

    if (sender === 'hearing') {
      const islData = await translateToIslVisual(text);
      if (islData) {
        resolvedGlosses = islData.glosses;
        islSummary = islData.summary;
      }
    }

    const line: HistoryLine = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender,
      mode,
      text,
      glosses: resolvedGlosses,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHistory((prev) => [...prev, line]);

    // Auto-speak deaf participant's message when autoSpeak preference is enabled
    if (sender === 'deaf' && loadSettings().autoSpeak) {
      speak(text, { lang: voiceLang });
    }

    if (persistRef.current) {
      fetch(`${API_BASE_URL}/conversation/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: SESSION_ID,
          sender,
          mode,
          dialect: activeDialect,
          raw_text: text,
          glosses: resolvedGlosses || [],
          isl_summary: islSummary,
        }),
      }).catch(() => {});
    }
  };

  const addToHistoryRef = useRef(addToHistory);
  addToHistoryRef.current = addToHistory;

  // Initialise SpeechRecognition (continuous mode with interim results)
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      recognitionRef.current = null;
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = speechRecognitionLang;

    recognition.onresult = (event: any) => {
      let finalText = '';
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += text;
        } else {
          interimText += text;
        }
      }

      if (finalText.trim()) {
        addToHistoryRef.current('hearing', finalText.trim(), 'spoken');
        setInterimTranscript('');
      } else {
        setInterimTranscript(interimText);
      }
    };

    recognition.onerror = (e: any) => {
      const code = e?.error || 'unknown';
      const detail =
        code === 'not-allowed'
          ? 'Microphone permission denied. Allow microphone access in browser settings.'
          : code === 'network'
          ? 'Speech recognition network service unavailable (try Chrome with active internet, or type below).'
          : `Microphone error: ${code}`;
      setMicError(detail);
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = recognition;
    return () => {
      try { recognition.stop(); } catch {}
    };
  }, [speechRecognitionLang]);

  const startListening = async () => {
    setMicError(null);
    if (!recognitionRef.current) {
      setMicError('SpeechRecognition is not supported in this browser (use Chrome or Edge).');
      return;
    }
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
      }
      recognitionRef.current.lang = speechRecognitionLang;
      recognitionRef.current.start();
      setIsListening(true);
    } catch {
      setMicError('Microphone permission denied or unavailable.');
      setIsListening(false);
    }
  };

  const stopListening = () => {
    try { recognitionRef.current?.stop(); } catch {}
    setIsListening(false);
  };

  const handleSendSignedBuffer = async () => {
    if (!signBuffer.length) return;
    setIsBuildingSignSentence(true);
    let sentence = signBuffer.join(' ');
    try {
      const res = await fetch(`${API_BASE_URL}/sentence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: signBuffer }),
      });
      const data = await res.json();
      if (res.ok && data.sentence) {
        sentence = data.sentence;
      }
    } catch {
      // fallback to joined words
    } finally {
      setIsBuildingSignSentence(false);
    }
    const glossSnapshot = [...signBuffer];
    setSignBuffer([]);
    await addToHistory('deaf', sentence, 'signed', glossSnapshot);
  };

  const handleTypedReply = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && typedReply.trim()) {
      addToHistory('deaf', typedReply.trim(), 'typed');
      setTypedReply('');
    }
  };

  const handleSendBtn = () => {
    if (!typedReply.trim()) return;
    addToHistory('deaf', typedReply.trim(), 'typed');
    setTypedReply('');
  };

  const handleClearConversation = () => {
    setHistory([]);
    setIslVisual(null);
    if (persistEnabled) {
      fetch(`${API_BASE_URL}/conversation/history?session_id=${encodeURIComponent(SESSION_ID)}`, {
        method: 'DELETE',
      }).catch(() => {});
    }
  };

  const presetPhrases = {
    doctor: ['I have an appointment at 10:30 AM.', 'Could you please speak slower?', 'Where is the elevator?', 'Thank you for your help!'],
    general: ['Yes, I understand.', 'Could you write that down?', 'No problem at all.', 'Have a wonderful day!'],
    directions: ['Which way to the main exit?', 'Is there an accessible restroom?', 'Where can I find the pharmacy?', 'Is parking validated here?'],
  };

  return (
    <AppLayout
      title="Two-Way Live Conversation (ISL)"
      description="Bidirectional ISL communication: live Sign-to-Speech camera translation paired with Speech-to-ISL visual output."
    >
      {(historyError || cameraError || mediaPipeError || backendError) && (
        <div
          role="alert"
          className="mb-4 p-4 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/30 text-[#9E2A22] text-xs font-medium"
        >
          {cameraError || mediaPipeError || backendError || historyError}
        </div>
      )}

      {/* Context & Session Persistence Bar */}
      <div className="atelier-panel p-4 rounded-2xl mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] mr-2 font-semibold">
            Context:
          </span>
          {(['doctor', 'general', 'directions'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-medium transition-all cursor-pointer ${
                activeCategory === cat
                  ? 'bg-[#BC6C4C] text-[#FAF3E8] shadow-xs'
                  : 'bg-[#FAF3E8] text-[#7C6255] hover:text-[#573D32] border border-[#573D32]/12'
              }`}
            >
              {cat === 'doctor' ? 'Clinic / Hospital' : cat === 'general' ? 'Daily Conversation' : 'Navigation & Help'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPersistEnabled((v) => !v)}
            aria-pressed={persistEnabled}
            className={`px-3.5 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-[0.14em] border flex items-center gap-1.5 cursor-pointer transition-colors ${
              persistEnabled
                ? 'bg-[#344E41]/10 border-[#344E41]/25 text-[#344E41]'
                : 'bg-[#FAF3E8] border-[#573D32]/15 text-[#7C6255]'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{persistEnabled ? 'History Saved' : 'History Ephemeral'}</span>
          </button>

          <span className="px-3.5 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-[0.16em] bg-[#EADBC8]/70 border border-[#D4A373]/45 text-[#8C5A3C] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#BC6C4C]" /> ISL Bidirectional Mode
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left/Center Column: Main Conversation Stream + Sign Camera */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex flex-col h-[520px] atelier-panel rounded-3xl overflow-hidden">
            {/* Stream Header */}
            <div className="px-6 py-4 bg-[#EADBC8]/60 border-b border-[#573D32]/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[#344E41] animate-pulse" />
                <span className="font-display text-sm font-semibold text-[#573D32]">
                  Live Dialogue Log
                </span>
              </div>
              <button
                onClick={handleClearConversation}
                className="font-mono text-[11px] uppercase tracking-wider text-[#7C6255] hover:text-[#9E2A22] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear
              </button>
            </div>

            {/* Messages */}
            <div ref={scrollRef} className="flex-1 p-6 overflow-y-auto space-y-5 bg-[#FAF3E8]/75">
              {history.length === 0 && (
                <div className="h-full flex flex-col items-center justify-center text-center text-[#7C6255] space-y-2">
                  <p className="font-display text-sm font-medium text-[#573D32]">
                    Start a Two-Way ISL Conversation
                  </p>
                  <p className="text-xs max-w-sm">
                    Use the camera to sign and speak aloud, type a reply, or tap the Hearing Participant Mic to translate speech into ISL visuals.
                  </p>
                </div>
              )}

              {history.map((msg) => (
                <div key={msg.id} className={`flex flex-col ${msg.sender === 'deaf' ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="font-mono text-[10px] text-[#7C6255]">{msg.timestamp}</span>
                    <span
                      className={`font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                        msg.sender === 'deaf'
                          ? msg.mode === 'signed'
                            ? 'bg-[#344E41]/10 text-[#344E41] border-[#344E41]/25'
                            : 'bg-[#BC6C4C]/12 text-[#BC6C4C] border-[#BC6C4C]/25'
                          : 'bg-[#D4A373]/20 text-[#8C5A3C] border-[#D4A373]/40'
                      }`}
                    >
                      {msg.sender === 'deaf'
                        ? msg.mode === 'signed'
                          ? 'Deaf Participant (Signed)'
                          : 'Deaf Participant (Typed)'
                        : 'Hearing Participant (Spoken)'}
                    </span>
                  </div>
                  <div
                    className={`p-4 sm:p-5 rounded-2xl max-w-lg space-y-2.5 border shadow-2xs ${
                      msg.sender === 'deaf'
                        ? 'bg-[#EADBC8]/85 border-[#D4A373]/60 text-[#573D32] rounded-tr-none'
                        : 'bg-[#FDF9F2] border-[#573D32]/12 text-[#573D32] rounded-tl-none'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-normal leading-relaxed">{msg.text}</p>
                    {msg.glosses && msg.glosses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {msg.glosses.map((g, i) => (
                          <span
                            key={i}
                            className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#FAF3E8] border border-[#573D32]/12 text-[#7C6255]"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-4">
                      {msg.sender === 'hearing' && (
                        <button
                          onClick={() => translateToIslVisual(msg.text)}
                          className="font-mono text-[11px] text-[#344E41] hover:underline flex items-center gap-1 cursor-pointer font-medium"
                        >
                          <Eye className="w-3.5 h-3.5" /> Play ISL
                        </button>
                      )}
                      <button
                        onClick={() => speak(msg.text)}
                        aria-label={`Speak: ${msg.text}`}
                        className="font-mono text-[11px] text-[#BC6C4C] hover:underline flex items-center gap-1.5 cursor-pointer font-medium"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Read Aloud
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {/* Live interim captions */}
              {interimTranscript && (
                <div aria-live="polite" aria-atomic="true" className="flex flex-col items-start">
                  <div className="px-4 py-3 rounded-2xl rounded-tl-none border border-dashed border-[#BC6C4C]/45 bg-[#BC6C4C]/8 max-w-lg">
                    <span className="font-mono text-[10px] text-[#BC6C4C] block mb-1 uppercase tracking-wider font-semibold">
                      Live Caption (Interim)
                    </span>
                    <p className="text-base text-[#573D32] italic leading-relaxed">{interimTranscript}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Deaf Participant Typed Reply */}
            <div className="p-4 sm:p-5 bg-[#EADBC8]/55 border-t border-[#573D32]/10">
              <div className="flex items-center gap-3">
                <label htmlFor="typed-reply" className="sr-only">Type a reply to speak aloud</label>
                <input
                  id="typed-reply"
                  type="text"
                  value={typedReply}
                  onChange={(e) => setTypedReply(e.target.value)}
                  onKeyDown={handleTypedReply}
                  placeholder="Type your reply — press Enter or Send to speak it aloud..."
                  className="flex-1 bg-[#FAF3E8] border border-[#573D32]/15 rounded-full px-5 py-3 text-sm text-[#573D32] placeholder-[#7C6255]/60 focus:outline-none focus:border-[#BC6C4C]"
                />
                <button
                  onClick={handleSendBtn}
                  disabled={!typedReply.trim()}
                  className="px-6 py-3 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] disabled:opacity-40 text-[#FAF3E8] shadow-xs font-medium text-xs transition-colors flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <span>Send &amp; Speak</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Live Camera Sign-to-Speech Console */}
          <div className="atelier-panel p-5 sm:p-6 rounded-3xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2">
                  <Hand className="w-4 h-4 text-[#BC6C4C]" />
                  <span>Deaf Participant Sign-to-Speech Camera</span>
                </h3>
                <p className="text-xs text-[#7C6255]">
                  Sign supported ISL gestures to build a spoken message bubble
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCameraActive((v) => !v)}
                className={`px-4 py-2 rounded-full text-xs font-medium flex items-center gap-2 border transition-colors cursor-pointer ${
                  isCameraActive
                    ? 'bg-[#B83B33]/10 text-[#9E2A22] border-[#B83B33]/25'
                    : 'bg-[#344E41] text-[#FAF3E8] border-[#344E41]'
                }`}
              >
                {isCameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                <span>{isCameraActive ? 'Stop Signing Camera' : 'Start Signing Camera'}</span>
              </button>
            </div>

            {isCameraActive && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                <div className="sm:col-span-7 relative rounded-2xl overflow-hidden bg-[#2C1E18] border border-[#573D32]/20 h-56">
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
                  <div className="absolute bottom-2.5 inset-x-2.5 atelier-glass px-3.5 py-2 rounded-xl flex items-center justify-between text-xs">
                    <span className="font-mono text-[#573D32] font-medium">
                      {!isReady
                        ? 'Loading MediaPipe...'
                        : !lastLandmarks
                        ? 'Place hand in frame...'
                        : currentGesture?.label
                        ? `Detected: ${currentGesture.label} (${Math.round(currentGesture.confidence * 100)}%)`
                        : 'Analyzing gesture...'}
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-5 flex flex-col justify-between p-4 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/12 space-y-3">
                  <div className="space-y-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#BC6C4C] font-semibold block">
                      Captured Signs ({signBuffer.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5 min-h-[60px] content-start">
                      {signBuffer.length > 0 ? (
                        signBuffer.map((tok, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-full bg-[#EADBC8] text-[#573D32] text-xs font-medium"
                          >
                            {tok}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[#7C6255] italic">
                          Hold a sign steady to append...
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSendSignedBuffer}
                      disabled={!signBuffer.length || isBuildingSignSentence}
                      className="flex-1 py-2.5 px-3 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] disabled:opacity-45 text-[#FAF3E8] text-xs font-medium cursor-pointer"
                    >
                      {isBuildingSignSentence ? 'Speaking...' : 'Speak & Send'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignBuffer([])}
                      disabled={!signBuffer.length}
                      aria-label="Clear sign buffer"
                      className="p-2.5 rounded-full bg-[#EADBC8]/70 text-[#9E2A22] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Hearing Mic + ISL Visual Output + Quick Cards */}
        <div className="lg:col-span-5 space-y-6">
          <div className="atelier-panel p-6 rounded-3xl text-center space-y-4">
            <div className="space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                Voice Capture → ISL
              </span>
              <h3 className="font-display text-lg font-semibold text-[#573D32]">
                Hearing Participant Mic
              </h3>
              <p className="text-xs text-[#7C6255] leading-relaxed">
                Speak naturally — live captions appear and validated ISL signs play below.
              </p>
            </div>

            <button
              onClick={isListening ? stopListening : startListening}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop listening' : "Start listening to hearing person's speech"}
              className={`w-24 h-24 mx-auto rounded-full flex flex-col items-center justify-center transition-all cursor-pointer border-2 ${
                isListening
                  ? 'bg-[#B83B33] text-[#FAF3E8] border-[#F2B8B5] animate-pulse shadow-lg'
                  : 'bg-[#FAF3E8] hover:border-[#BC6C4C] text-[#573D32] border-[#D4A373]/60 hover:scale-105 shadow-sm'
              }`}
            >
              {isListening ? <MicOff className="w-7 h-7 text-[#FAF3E8]" /> : <Mic className="w-7 h-7 text-[#BC6C4C]" />}
              <span className="font-mono text-[10px] uppercase tracking-widest mt-1.5">
                {isListening ? 'Stop' : 'Speak'}
              </span>
            </button>

            {isListening && (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {[6, 8, 4, 7, 5].map((h, i) => (
                  <div key={i} className="wave-bar" style={{ height: `${h * 4}px`, animationDelay: `${i * 0.1}s` }} />
                ))}
              </div>
            )}

            {micError && (
              <p className="text-xs text-[#9E2A22]">{micError}</p>
            )}

            {isListening && interimTranscript && (
              <p aria-live="polite" className="text-xs text-[#BC6C4C] italic px-2 leading-relaxed">
                “{interimTranscript}”
              </p>
            )}
          </div>

          {/* Speech-to-ISL Visual Output Panel */}
          <div className="atelier-panel p-5 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-mono text-[10px] text-[#344E41] uppercase tracking-[0.18em] font-semibold">
                ISL Visual Translation
              </h4>
              {islVisual && (
                <span className="font-mono text-[10px] text-[#7C6255]">
                  {islVisual.summary.visualized_units}/{islVisual.summary.total_units} supported
                </span>
              )}
            </div>

            <SignPosePlayer
              steps={islSteps}
              activeStepIndex={activeStepIndex}
              isPlaying={isPlayingIsl}
              speed={islSpeed}
              onTogglePlay={() => {
                if (!isPlayingIsl && activeStepIndex >= islSteps.length - 1) setActiveStepIndex(0);
                setIsPlayingIsl((p) => !p);
              }}
              onReplay={() => {
                setActiveStepIndex(0);
                setIsPlayingIsl(true);
              }}
              onPrev={() => {
                setIsPlayingIsl(false);
                setActiveStepIndex((i) => Math.max(0, i - 1));
              }}
              onNext={() => {
                setIsPlayingIsl(false);
                setActiveStepIndex((i) => Math.min(islSteps.length - 1, i + 1));
              }}
              onChangeSpeed={setIslSpeed}
            />

            {islVisual && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {islVisual.sequence.map((u, idx) => (
                    <span
                      key={idx}
                      className={`px-2.5 py-1 rounded-full font-mono text-[10px] border ${
                        u.status === 'unsupported'
                          ? 'bg-[#B83B33]/10 border-[#B83B33]/25 text-[#9E2A22]'
                          : 'bg-[#344E41]/10 border-[#344E41]/25 text-[#344E41]'
                      }`}
                    >
                      {u.gloss} {u.status === 'unsupported' ? '(Unsupported)' : ''}
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-[#7C6255] leading-relaxed">
                  {islVisual.grammar_notes}
                </p>
              </div>
            )}
          </div>

          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <h4 className="font-mono text-[10px] text-[#BC6C4C] uppercase tracking-[0.18em] font-semibold">
              Quick Response Cards
            </h4>
            <div className="space-y-2">
              {presetPhrases[activeCategory].map((phrase, idx) => (
                <button
                  key={idx}
                  onClick={() => addToHistory('deaf', phrase, 'typed')}
                  className="w-full text-left p-3.5 rounded-xl bg-[#FAF3E8] hover:bg-[#EADBC8]/70 border border-[#573D32]/12 hover:border-[#BC6C4C]/45 text-xs text-[#573D32] transition-all flex items-center justify-between cursor-pointer group"
                >
                  <span>“{phrase}”</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#BC6C4C] opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-2" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
