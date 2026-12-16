import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Mic, MicOff, Send, Sparkles, AlertCircle, Globe, CheckCircle2 } from 'lucide-react';
import { API_BASE_URL } from '../config';
import { useDialect } from '../context/DialectContext';
import { SignPosePlayer, SignSequenceUnit, flattenSequenceToSteps } from './SignPosePlayer';

interface SpeechToSignResponse {
  input_text: string;
  dialect: string;
  intent: string;
  glosses: string[];
  grammar_notes: string;
  used_gemini: boolean;
  sequence: SignSequenceUnit[];
  summary: {
    total_units: number;
    visualized_units: number;
    unsupported_units: string[];
    has_unsupported: boolean;
  };
}

export const SpeechToSignPanel: React.FC = () => {
  const { dialect, speechRecognitionLang } = useDialect();

  const [isRecording, setIsRecording] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<SpeechToSignResponse | null>(null);

  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef<string>('');
  const dialectRef = useRef<string>(dialect);
  dialectRef.current = dialect;
  const shouldTranslateOnEndRef = useRef<boolean>(false);

  const steps = useMemo(
    () => (result ? flattenSequenceToSteps(result.sequence) : []),
    [result]
  );

  // Translate text whenever user submits or stops speech recording
  const translateTextToSign = async (textToTranslate: string) => {
    const cleaned = textToTranslate.trim();
    if (!cleaned) return;
    setIsTranslating(true);
    setApiError(null);
    setIsPlaying(false);

    try {
      const res = await fetch(`${API_BASE_URL}/speech-to-sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleaned,
          dialect: dialectRef.current,
          allow_fingerspelling: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Server error ${res.status}`);
      }
      setResult(data);
      setActiveStepIndex(0);
      if (data.sequence?.length > 0) {
        setIsPlaying(true);
      }
    } catch (err: any) {
      setApiError(err.message || 'Could not reach Speech-to-Sign backend.');
    } finally {
      setIsTranslating(false);
    }
  };
  const translateRef = useRef(translateTextToSign);
  translateRef.current = translateTextToSign;

  // Setup Web Speech API SpeechRecognition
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
      let finals = finalTranscriptRef.current;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finals = `${finals} ${piece}`.trim();
        } else {
          interim += piece;
        }
      }
      finalTranscriptRef.current = finals;
      setSpokenText(finals);
      setInterimText(interim);
    };

    recognition.onerror = (event: any) => {
      shouldTranslateOnEndRef.current = false;
      const code = event?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setMicError('Microphone permission denied. Please allow microphone access in your browser or type your sentence below.');
      } else if (code === 'no-speech') {
        setMicError('No speech detected. Please speak clearly near your microphone.');
      } else if (code === 'network') {
        setMicError('Speech recognition network service unavailable. Type your sentence below instead.');
      } else {
        setMicError(`Speech recognition error: ${code || 'unknown'}.`);
      }
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
      setInterimText('');
      if (shouldTranslateOnEndRef.current && finalTranscriptRef.current.trim()) {
        shouldTranslateOnEndRef.current = false;
        translateRef.current(finalTranscriptRef.current);
      }
    };

    recognitionRef.current = recognition;
    return () => {
      shouldTranslateOnEndRef.current = false;
      try {
        recognition.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    };
  }, [speechRecognitionLang]);

  const startRecording = async () => {
    setMicError(null);
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition || !recognitionRef.current) {
      setMicError('Live SpeechRecognition is not supported in this browser (use Chrome or Edge), or type a sentence below.');
      return;
    }

    try {
      // Request explicit mic permission first so permission failures are handled gracefully
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
      finalTranscriptRef.current = '';
      shouldTranslateOnEndRef.current = true;
      setSpokenText('');
      setInterimText('');
      recognitionRef.current.lang = speechRecognitionLang;
      recognitionRef.current.start();
      setIsRecording(true);
    } catch {
      shouldTranslateOnEndRef.current = false;
      setMicError('Microphone access blocked or unavailable. Check browser permissions or type your sentence below.');
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setIsRecording(false);
  };

  // Sequential playback timer
  useEffect(() => {
    if (!isPlaying || steps.length === 0) return;
    const step = steps[activeStepIndex];
    const baseMs = step?.status === 'fingerspelled' ? 680 : step?.status === 'unsupported' ? 1400 : 1050;
    const timer = setTimeout(() => {
      if (activeStepIndex < steps.length - 1) {
        setActiveStepIndex((idx) => idx + 1);
      } else {
        setIsPlaying(false);
      }
    }, Math.round(baseMs / speed));

    return () => clearTimeout(timer);
  }, [isPlaying, activeStepIndex, steps, speed]);

  const jumpToUnit = (unitIndex: number) => {
    const idx = steps.findIndex((s) => s.unitIndex === unitIndex);
    if (idx >= 0) {
      setIsPlaying(false);
      setActiveStepIndex(idx);
    }
  };

  const currentUnitIndex = steps[activeStepIndex]?.unitIndex ?? -1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Visual Sign Sequence Player */}
      <div className="lg:col-span-7 space-y-5">
        <SignPosePlayer
          steps={steps}
          activeStepIndex={activeStepIndex}
          isPlaying={isPlaying}
          speed={speed}
          onTogglePlay={() => {
            if (!isPlaying && activeStepIndex >= steps.length - 1) {
              setActiveStepIndex(0);
            }
            setIsPlaying((p) => !p);
          }}
          onReplay={() => {
            setActiveStepIndex(0);
            setIsPlaying(true);
          }}
          onPrev={() => {
            setIsPlaying(false);
            setActiveStepIndex((i) => Math.max(0, i - 1));
          }}
          onNext={() => {
            setIsPlaying(false);
            setActiveStepIndex((i) => Math.min(steps.length - 1, i + 1));
          }}
          onChangeSpeed={setSpeed}
        />

        {/* Gloss Sequence Timeline */}
        {result && (
          <div className="atelier-panel p-5 rounded-2xl space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                Sign Grammar Sequence ({result.dialect})
              </span>
              <span className="font-mono text-[10px] text-[#7C6255]">
                {result.summary.visualized_units}/{result.summary.total_units} visually supported
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {result.sequence.map((unit, idx) => {
                const isActive = idx === currentUnitIndex;
                return (
                  <button
                    key={`${unit.gloss}-${idx}`}
                    type="button"
                    onClick={() => jumpToUnit(idx)}
                    className={`px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      unit.status === 'unsupported'
                        ? isActive
                          ? 'bg-[#B83B33]/15 border-[#B83B33] text-[#9E2A22]'
                          : 'bg-[#B83B33]/[0.06] border-[#B83B33]/30 text-[#9E2A22]'
                        : unit.status === 'fingerspelled'
                        ? isActive
                          ? 'bg-[#D4A373]/40 border-[#BC6C4C] text-[#573D32]'
                          : 'bg-[#D4A373]/18 border-[#D4A373]/45 text-[#573D32]'
                        : isActive
                        ? 'bg-[#344E41] border-[#344E41] text-[#FAF3E8]'
                        : 'bg-[#FAF3E8] border-[#573D32]/15 text-[#573D32] hover:border-[#BC6C4C]'
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold">{unit.gloss}</div>
                    <div className="font-mono text-[9.5px] opacity-80">
                      {unit.status === 'unsupported'
                        ? 'Unsupported'
                        : unit.status === 'fingerspelled'
                        ? 'ASL Spell'
                        : 'Verified'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#573D32]/10 space-y-1">
              <p className="text-xs text-[#7C6255] leading-relaxed">
                <strong className="text-[#573D32]">Grammar:</strong> {result.grammar_notes}
              </p>
              {result.summary.has_unsupported && (
                <p className="text-xs text-[#9E2A22] leading-relaxed">
                  <strong>Unsupported in {result.dialect}:</strong> {result.summary.unsupported_units.join(', ')} — not substituted with unrelated signs.
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Speech Input & Translation Controls */}
      <div className="lg:col-span-5 space-y-5">
        <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
            <div>
              <h2 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#BC6C4C]" />
                <span>Spoken Input → Sign</span>
              </h2>
              <p className="text-xs text-[#7C6255] mt-0.5">
                Record live speech or enter a phrase to translate
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#EADBC8]/70 text-[#573D32] border border-[#D4A373]/40 flex items-center gap-1.5">
              <Globe className="w-3 h-3 text-[#BC6C4C]" />
              {speechRecognitionLang}
            </span>
          </div>

          {/* Microphone Capture Button */}
          <div className="text-center py-2 space-y-3">
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              aria-pressed={isRecording}
              className={`w-24 h-24 mx-auto rounded-full flex flex-col items-center justify-center transition-all cursor-pointer border-2 ${
                isRecording
                  ? 'bg-[#B83B33] text-[#FAF3E8] border-[#F2B8B5] animate-pulse shadow-lg'
                  : 'bg-[#FAF3E8] hover:border-[#BC6C4C] text-[#573D32] border-[#D4A373]/60 hover:scale-105 shadow-xs'
              }`}
            >
              {isRecording ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7 text-[#BC6C4C]" />}
              <span className="font-mono text-[10px] uppercase tracking-widest mt-1.5">
                {isRecording ? 'Stop' : 'Speak'}
              </span>
            </button>

            {isRecording && (
              <div className="flex items-center justify-center gap-1.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="wave-bar" style={{ animationDelay: `${i * 0.1}s` }} />
                ))}
              </div>
            )}

            {interimText && (
              <p aria-live="polite" className="text-xs italic text-[#BC6C4C]">
                “{interimText}”
              </p>
            )}
          </div>

          {micError && (
            <div role="alert" className="p-3.5 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/25 text-xs text-[#9E2A22] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{micError}</span>
            </div>
          )}

          {/* Recognized Sentence Input & Trigger */}
          <div className="space-y-2.5">
            <label htmlFor="speech-to-sign-input" className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255] block">
              Recognized Spoken Sentence
            </label>
            <textarea
              id="speech-to-sign-input"
              rows={3}
              value={spokenText}
              onChange={(e) => {
                setSpokenText(e.target.value);
                finalTranscriptRef.current = e.target.value;
              }}
              placeholder="Speak into your mic or type e.g. “Hello, how are you?” or “Please help me”"
              className="w-full bg-[#FAF3E8] border border-[#573D32]/15 rounded-2xl p-3.5 text-sm text-[#573D32] placeholder-[#7C6255]/60 focus:outline-none focus:border-[#BC6C4C] resize-none"
            />
            <button
              type="button"
              onClick={() => translateTextToSign(spokenText)}
              disabled={!spokenText.trim() || isTranslating}
              className="w-full py-3.5 px-5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] disabled:opacity-45 text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.45)] font-medium text-xs tracking-wide flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isTranslating ? 'Translating to Sign Sequence...' : 'Translate Speech to Sign'}</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>

          {apiError && (
            <div role="alert" className="p-3.5 rounded-2xl bg-[#B83B33]/10 border border-[#B83B33]/25 text-xs text-[#9E2A22] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{apiError}</span>
            </div>
          )}

          {/* Quick Example Phrases */}
          <div className="pt-2 border-t border-[#573D32]/10 space-y-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255] block">
              Sample Phrases
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Hello, thank you very much!',
                'Please help me.',
                'May I have water please?',
                'Hello, how are you?',
              ].map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => {
                    setSpokenText(phrase);
                    finalTranscriptRef.current = phrase;
                    translateTextToSign(phrase);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#FAF3E8] hover:bg-[#EADBC8] border border-[#573D32]/12 text-[11px] text-[#573D32] transition-colors cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>

          {result && (
            <div className="p-3.5 rounded-2xl bg-[#344E41]/[0.07] border border-[#344E41]/20 text-[11px] text-[#344E41] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Target Dialect: <strong>{result.dialect}</strong> • Intent: <strong>{result.intent}</strong>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
