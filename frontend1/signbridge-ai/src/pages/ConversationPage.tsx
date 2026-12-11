import React, { useState, useRef, useEffect } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Mic,
  MicOff,
  Volume2,
  Send,
  Sparkles,
  RotateCcw,
  ArrowUpRight,
} from 'lucide-react';
import { speak } from '../utils/tts';

interface HistoryLine {
  id: string;
  sender: 'hearing' | 'deaf';
  text: string;
  timestamp: string;
}

export const ConversationPage: React.FC = () => {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [history, setHistory] = useState<HistoryLine[]>([
    { id: '1', sender: 'hearing', text: 'Hello! Welcome — how can I help you today?', timestamp: '10:30 AM' },
    { id: '2', sender: 'deaf', text: 'I have an appointment with Dr. Smith.', timestamp: '10:31 AM' },
  ]);
  const [typedReply, setTypedReply] = useState('');
  const [activeCategory, setActiveCategory] = useState<'doctor' | 'general' | 'directions'>('doctor');

  const recognitionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history, interimTranscript]);

  // Initialise SpeechRecognition (continuous mode with interim results)
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn('SpeechRecognition not supported — use Chrome or Edge');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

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
        addToHistory('hearing', finalText.trim());
        setInterimTranscript('');
      } else {
        setInterimTranscript(interimText);
      }
    };

    recognition.onerror = (e: any) => {
      console.error('Speech error:', e.error);
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = recognition;
  }, []);

  const startListening = () => {
    recognitionRef.current?.start();
    setIsListening(true);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const addToHistory = (sender: 'hearing' | 'deaf', text: string) => {
    const line: HistoryLine = {
      id: Date.now().toString(),
      sender,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHistory(prev => [...prev, line]);

    // Auto-speak deaf participant's message for the hearing listener
    if (sender === 'deaf') speak(text);
  };

  const handleTypedReply = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && typedReply.trim()) {
      addToHistory('deaf', typedReply.trim());
      setTypedReply('');
    }
  };

  const handleSendBtn = () => {
    if (!typedReply.trim()) return;
    addToHistory('deaf', typedReply.trim());
    setTypedReply('');
  };

  const presetPhrases = {
    doctor: ['I have an appointment at 10:30 AM.', 'Could you please speak slower?', 'Where is the elevator?', 'Thank you for your help!'],
    general: ['Yes, I understand.', 'Could you write that down?', 'No problem at all.', 'Have a wonderful day!'],
    directions: ['Which way to the main exit?', 'Is there an accessible restroom?', 'Where can I find the pharmacy?', 'Is parking validated here?'],
  };

  return (
    <AppLayout
      title="Two-Way Conversation"
      description="Real-time speech transcription for Deaf participants paired with spoken voice synthesis for hearing listeners."
    >
      {/* Context Selector Bar */}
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
        <span className="px-3.5 py-1.5 rounded-full font-mono text-[10px] uppercase tracking-[0.16em] bg-[#EADBC8]/70 border border-[#D4A373]/45 text-[#8C5A3C] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#BC6C4C]" /> Live Speech Recognition
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Conversation Stream */}
        <div className="lg:col-span-8 flex flex-col h-[640px] atelier-panel rounded-3xl overflow-hidden">
          {/* Stream Header */}
          <div className="px-6 py-4 bg-[#EADBC8]/60 border-b border-[#573D32]/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-[#3F6E51] animate-pulse" />
              <span className="font-display text-sm font-semibold text-[#573D32]">
                Live Dialogue Log
              </span>
            </div>
            <button
              onClick={() => setHistory([])}
              className="font-mono text-[11px] uppercase tracking-wider text-[#7C6255] hover:text-[#573D32] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clear
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 p-6 overflow-y-auto space-y-5 bg-[#FAF3E8]/75">
            {history.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.sender === 'deaf' ? 'items-end' : 'items-start'}`}>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="font-mono text-[10px] text-[#7C6255]">{msg.timestamp}</span>
                  <span className={`font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                    msg.sender === 'deaf'
                      ? 'bg-[#BC6C4C]/12 text-[#BC6C4C] border-[#BC6C4C]/25'
                      : 'bg-[#D4A373]/20 text-[#8C5A3C] border-[#D4A373]/40'
                  }`}>
                    {msg.sender === 'deaf' ? 'Deaf Participant' : 'Hearing Participant (Voice)'}
                  </span>
                </div>
                <div className={`p-4 sm:p-5 rounded-2xl max-w-lg space-y-2.5 border shadow-2xs ${
                  msg.sender === 'deaf'
                    ? 'bg-[#EADBC8]/85 border-[#D4A373]/60 text-[#573D32] rounded-tr-none'
                    : 'bg-[#FDF9F2] border-[#573D32]/12 text-[#573D32] rounded-tl-none'
                }`}>
                  <p className="text-sm sm:text-base font-normal leading-relaxed">{msg.text}</p>
                  <div className="flex items-center justify-end">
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

            {/* Live interim captions (aria-live for accessibility) */}
            {interimTranscript && (
              <div
                aria-live="polite"
                aria-atomic="true"
                className="flex flex-col items-start"
              >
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

        {/* Right Column: Mic + Quick Cards */}
        <div className="lg:col-span-4 space-y-6">
          <div className="atelier-panel p-7 rounded-3xl text-center space-y-5">
            <div className="space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                Voice Capture
              </span>
              <h3 className="font-display text-lg font-semibold text-[#573D32]">
                Hearing Participant Mic
              </h3>
              <p className="text-xs text-[#7C6255] leading-relaxed">
                Tap to start continuous speech — live captions stream automatically.
              </p>
            </div>

            <button
              onClick={isListening ? stopListening : startListening}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop listening' : "Start listening to hearing person's speech"}
              className={`w-28 h-28 mx-auto rounded-full flex flex-col items-center justify-center transition-all cursor-pointer border-2 ${
                isListening
                  ? 'bg-[#B83B33] text-[#FAF3E8] border-[#F2B8B5] animate-pulse shadow-lg'
                  : 'bg-[#FAF3E8] hover:border-[#BC6C4C] text-[#573D32] border-[#D4A373]/60 hover:scale-105 shadow-sm'
              }`}
            >
              {isListening ? <MicOff className="w-8 h-8 text-[#FAF3E8]" /> : <Mic className="w-8 h-8 text-[#BC6C4C]" />}
              <span className="font-mono text-[10px] uppercase tracking-widest mt-2">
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

            {isListening && interimTranscript && (
              <p
                aria-live="polite"
                className="text-xs text-[#BC6C4C] italic px-2 leading-relaxed"
              >
                “{interimTranscript}”
              </p>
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
                  onClick={() => addToHistory('deaf', phrase)}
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
