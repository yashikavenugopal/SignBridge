import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '../layouts/MainLayout';
import {
  Hand,
  MessageSquareText,
  Eye,
  ShieldAlert,
  Sparkles,
  ArrowUpRight,
  Volume2,
  ArrowRight,
  Lock,
  Cpu,
  Radio,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { speak, cancelSpeech } from '../utils/tts';
import { Reveal, SectionEyebrow } from '../components/MotionPrimitives';

// 21-point MediaPipe hand landmark coordinates mapped to the 4:3 hero sign gesture photograph
const HERO_LANDMARKS: [number, number][] = [
  [38.5, 55.5], // 0: Wrist
  [36.0, 44.5], // 1: Thumb CMC
  [37.2, 34.0], // 2: Thumb MCP
  [42.0, 26.2], // 3: Thumb IP
  [48.0, 20.0], // 4: Thumb Tip
  [51.5, 31.8], // 5: Index MCP
  [58.0, 25.5], // 6: Index PIP
  [63.8, 21.0], // 7: Index DIP
  [69.5, 18.2], // 8: Index Tip
  [54.8, 36.2], // 9: Middle MCP
  [62.5, 29.8], // 10: Middle PIP
  [69.2, 24.8], // 11: Middle DIP
  [75.0, 20.8], // 12: Middle Tip
  [57.2, 41.2], // 13: Ring MCP
  [64.8, 35.8], // 14: Ring PIP
  [70.5, 31.5], // 15: Ring DIP
  [74.8, 28.0], // 16: Ring Tip
  [59.2, 46.8], // 17: Pinky MCP
  [65.5, 42.0], // 18: Pinky PIP
  [69.5, 38.6], // 19: Pinky DIP
  [72.8, 35.4], // 20: Pinky Tip
];

const HERO_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeGesture, setActiveGesture] = useState('Thank You');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const gestures = [
    {
      name: 'Thank You',
      translation: 'Thank you very much for your assistance!',
      confidence: '99.8%',
      confidenceVal: 99.8,
      code: '01',
      intent: 'Gratitude • ISL/ASL',
    },
    {
      name: 'Hello / Welcome',
      translation: 'Hello! Welcome to our community center.',
      confidence: '99.5%',
      confidenceVal: 99.5,
      code: '02',
      intent: 'Greeting • Open Palm',
    },
    {
      name: 'Need Water',
      translation: 'Could I please have a glass of water?',
      confidence: '98.9%',
      confidenceVal: 98.9,
      code: '03',
      intent: 'Daily Request • W-Sign',
    },
    {
      name: 'Medical Help',
      translation: 'I need urgent medical attention immediately.',
      confidence: '99.9%',
      confidenceVal: 99.9,
      code: '04',
      intent: 'Urgent Care • Priority',
    },
  ];

  const handlePlayAudio = (text: string) => {
    setIsPlayingAudio(true);
    cancelSpeech();
    speak(text);
    const wordCount = text.split(' ').length;
    const estimatedMs = Math.max(1500, wordCount * 350);
    setTimeout(() => setIsPlayingAudio(false), estimatedMs);
  };

  const selectedGestureObj =
    gestures.find((g) => g.name === activeGesture) || gestures[0];

  return (
    <MainLayout>
      {/* ── HERO SECTION: EDITORIAL WARM LINEN ATELIER ────────────────────── */}
      <section className="relative overflow-hidden pt-12 pb-20 lg:pt-20 lg:pb-28 bg-[#FAF3E8] linen-texture architectural-grid border-b border-[#573D32]/[0.08]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-6 space-y-7 text-center lg:text-left">
              <Reveal delay={0.02}>
                <div className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-[#FDF9F2] border border-[#573D32]/[0.08] shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-[#344E41] animate-pulse" />
                  <SectionEyebrow
                    index="00"
                    label="Assistive Vision & Gesture Intelligence"
                  />
                </div>
              </Reveal>

              <Reveal delay={0.08}>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.85rem] xl:text-[4.25rem] font-semibold tracking-[-0.035em] text-[#573D32] leading-[1.03]">
                  Bridging Silence{' '}
                  <span className="block font-serif-editorial italic font-normal text-[#BC6C4C] tracking-[-0.015em] mt-1">
                    &amp; Sound in Real Time.
                  </span>
                </h1>
              </Reveal>

              <Reveal delay={0.14}>
                <p className="text-base sm:text-[1.06rem] text-[#7C6255] max-w-xl mx-auto lg:mx-0 leading-[1.7] font-normal">
                  SignBridge AI translates hand gestures into natural spoken voice, builds fluent sentences from sign streams, narrates physical surroundings, and broadcasts critical SOS alerts — engineered for Deaf and Hard-of-Hearing autonomy.
                </p>
              </Reveal>

              <Reveal delay={0.2}>
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-1">
                  <button
                    onClick={() => navigate('/translator')}
                    className="w-full sm:w-auto px-7 py-4 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_12px_28px_-8px_rgba(188,108,76,0.52)] hover:-translate-y-0.5 active:scale-[0.98] font-medium text-sm tracking-wide transition-all flex items-center justify-center gap-2.5 cursor-pointer group"
                  >
                    <Hand className="w-4 h-4" />
                    <span>Launch Sign Translator</span>
                    <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>

                  <button
                    onClick={() => navigate('/dashboard')}
                    className="w-full sm:w-auto px-7 py-4 rounded-full bg-[#FDF9F2] border border-[#573D32]/12 hover:border-[#344E41]/40 hover:bg-[#EADBC8]/45 hover:-translate-y-0.5 active:scale-[0.98] text-[#573D32] font-medium text-sm tracking-wide transition-all flex items-center justify-center gap-2.5 cursor-pointer shadow-[0_4px_16px_-6px_rgba(87,61,50,0.1)]"
                  >
                    <span>Explore Accessibility Hub</span>
                    <ArrowRight className="w-4 h-4 text-[#344E41]" />
                  </button>
                </div>
              </Reveal>

              {/* Refined Architectural Statistics Strip */}
              <Reveal delay={0.26}>
                <div className="pt-8 mt-2 border-t border-[#573D32]/[0.1] max-w-xl mx-auto lg:mx-0">
                  <div className="grid grid-cols-3 divide-x divide-[#573D32]/[0.1] text-left">
                    <div className="pr-4 sm:pr-6">
                      <div className="font-display text-2xl sm:text-[2rem] font-semibold text-[#573D32] tracking-tight tabular-nums leading-none">
                        &lt;15<span className="text-[#BC6C4C] text-base sm:text-lg font-medium ml-0.5">ms</span>
                      </div>
                      <div className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-[0.16em] text-[#7C6255] mt-2">
                        Landmark Latency
                      </div>
                    </div>

                    <div className="px-4 sm:px-6">
                      <div className="font-display text-2xl sm:text-[2rem] font-semibold text-[#573D32] tracking-tight tabular-nums leading-none">
                        99.4<span className="text-[#344E41] text-base sm:text-lg font-medium ml-0.5">%</span>
                      </div>
                      <div className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-[0.16em] text-[#7C6255] mt-2">
                        ResNet18 Precision
                      </div>
                    </div>

                    <div className="pl-4 sm:pl-6">
                      <div className="font-display text-2xl sm:text-[2rem] font-semibold text-[#573D32] tracking-tight leading-none">
                        Zero
                      </div>
                      <div className="font-mono text-[9.5px] sm:text-[10px] uppercase tracking-[0.16em] text-[#7C6255] mt-2">
                        Video Stored
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>

            {/* Right Interactive Sign-Language Computer Vision Preview */}
            <Reveal delay={0.16} className="lg:col-span-6">
              <div className="atelier-panel rounded-[28px] overflow-hidden">
                {/* Frame Header */}
                <div className="px-5 py-3.5 bg-[#F3E8D8]/85 border-b border-[#573D32]/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-[#344E41] animate-pulse" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#573D32] font-medium">
                      Optical Studio Preview
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="hidden sm:inline-flex font-mono text-[10px] uppercase tracking-[0.14em] text-[#344E41] bg-[#344E41]/[0.09] px-2.5 py-0.5 rounded-full">
                      60 FPS Tracking
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#BC6C4C] bg-[#FAF3E8] border border-[#D4A373]/40 px-2.5 py-0.5 rounded-full">
                      21-Point Mesh
                    </span>
                  </div>
                </div>

                {/* Human Sign Language + MediaPipe Landmark Viewport */}
                <div className="relative h-[22rem] sm:h-[24.5rem] bg-[#3A2820] overflow-hidden group">
                  <img
                    src={IMAGES.heroBanner}
                    alt="Human hand performing ASL sign language gesture with real-time landmark tracking"
                    className="w-full h-full object-cover object-center group-hover:scale-[1.02] transition-transform duration-700"
                    referrerPolicy="no-referrer"
                  />

                  {/* Subtle warm vignette for legibility */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#2C1E18]/80 via-[#2C1E18]/10 to-[#2C1E18]/20 pointer-events-none" />

                  {/* Authentic 21-Point MediaPipe Hand Landmark Overlay */}
                  <svg
                    viewBox="0 0 100 75"
                    preserveAspectRatio="xMidYMid slice"
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full pointer-events-none z-10"
                  >
                    {/* Subtle hand detection reticle frame */}
                    <g stroke="#FAF3E8" strokeOpacity="0.65" strokeWidth="0.35" fill="none">
                      <path d="M 32 19 L 32 15.5 L 35.5 15.5" />
                      <path d="M 75.5 15.5 L 79 15.5 L 79 19" />
                      <path d="M 32 55.5 L 32 59 L 35.5 59" />
                      <path d="M 75.5 59 L 79 59 L 79 55.5" />
                    </g>

                    {/* Soft linen glow under skeletal connections */}
                    {HERO_CONNECTIONS.map(([i, j], idx) => {
                      const [x1, y1] = HERO_LANDMARKS[i];
                      const [x2, y2] = HERO_LANDMARKS[j];
                      return (
                        <line
                          key={`bg-${idx}`}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#FAF3E8"
                          strokeOpacity="0.65"
                          strokeWidth="0.85"
                          strokeLinecap="round"
                        />
                      );
                    })}

                    {/* Terracotta skeletal vector lines */}
                    {HERO_CONNECTIONS.map(([i, j], idx) => {
                      const [x1, y1] = HERO_LANDMARKS[i];
                      const [x2, y2] = HERO_LANDMARKS[j];
                      return (
                        <line
                          key={`fg-${idx}`}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#BC6C4C"
                          strokeOpacity="0.92"
                          strokeWidth="0.45"
                          strokeLinecap="round"
                        />
                      );
                    })}

                    {/* 21 Landmark Joint Nodes */}
                    {HERO_LANDMARKS.map(([cx, cy], idx) => {
                      const isTip = idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20;
                      const isWrist = idx === 0;
                      return (
                        <g key={`pt-${idx}`} className={isTip || isWrist ? 'animate-landmark' : undefined}>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isTip ? 1.15 : isWrist ? 1.25 : 0.85}
                            fill={isTip ? '#344E41' : '#FAF3E8'}
                            stroke={isTip ? '#FAF3E8' : '#BC6C4C'}
                            strokeWidth="0.35"
                          />
                        </g>
                      );
                    })}
                  </svg>

                  <div className="scanning-line" />

                  {/* Top-Left Detection Tag */}
                  <div className="absolute top-3.5 left-3.5 z-20 px-3 py-1.5 rounded-full bg-[#FAF3E8]/90 backdrop-blur-md border border-[#573D32]/10 flex items-center gap-2 shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#344E41] animate-pulse" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#573D32] font-medium">
                      Hand Pose Locked
                    </span>
                  </div>

                  {/* Top-Right Gesture Classification Tag */}
                  <div className="absolute top-3.5 right-3.5 z-20 px-3 py-1.5 rounded-full bg-[#FAF3E8]/90 backdrop-blur-md border border-[#573D32]/10 shadow-xs">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#344E41] font-semibold">
                      Match {selectedGestureObj.confidence}
                    </span>
                  </div>

                  {/* Bottom Polished Translation Card */}
                  <div className="absolute bottom-3.5 inset-x-3.5 z-20">
                    <div className="atelier-glass p-4 sm:p-4.5 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                            Phrase {selectedGestureObj.code}
                          </span>
                          <span className="text-[#573D32]/25">•</span>
                          <span className="font-mono text-[10px] text-[#7C6255]">
                            {selectedGestureObj.intent}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#344E41] bg-[#344E41]/10 px-2 py-0.5 rounded-full font-medium tabular-nums">
                          {selectedGestureObj.confidence}
                        </span>
                      </div>

                      <p className="font-display text-base sm:text-[1.06rem] font-medium text-[#573D32] leading-snug">
                        “{selectedGestureObj.translation}”
                      </p>

                      {/* Confidence Bar + Voice Playback */}
                      <div className="pt-1 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <button
                            onClick={() =>
                              handlePlayAudio(selectedGestureObj.translation)
                            }
                            aria-label={`Play spoken preview for ${selectedGestureObj.name}`}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer active:scale-[0.97] ${
                              isPlayingAudio
                                ? 'bg-[#344E41] text-[#FAF3E8] shadow-xs'
                                : 'bg-[#BC6C4C] text-[#FAF3E8] hover:bg-[#A65A3C] shadow-xs'
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{isPlayingAudio ? 'Speaking...' : 'Play Voice'}</span>
                          </button>

                          {isPlayingAudio && (
                            <div className="flex items-center gap-1 h-4" aria-hidden="true">
                              {[1, 2, 3, 4].map((bar) => (
                                <span
                                  key={bar}
                                  className="wave-bar"
                                  style={{ animationDelay: `${bar * 0.12}s` }}
                                />
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="hidden sm:flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-[#EADBC8] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#344E41] transition-all duration-500"
                              style={{ width: `${selectedGestureObj.confidenceVal}%` }}
                            />
                          </div>
                          <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#7C6255]">
                            TTS Ready
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Gesture Switcher Grid */}
                <div className="p-3 bg-[#F3E8D8]/90 border-t border-[#573D32]/[0.08] grid grid-cols-2 gap-2">
                  {gestures.map((g) => {
                    const isSelected = activeGesture === g.name;
                    return (
                      <button
                        key={g.name}
                        onClick={() => setActiveGesture(g.name)}
                        className={`px-3.5 py-2.5 rounded-xl text-left transition-all duration-200 cursor-pointer border ${
                          isSelected
                            ? 'bg-[#FAF3E8] border-[#BC6C4C]/65 text-[#573D32] shadow-[0_6px_16px_-8px_rgba(87,61,50,0.18)]'
                            : 'bg-[#FDF9F2]/55 border-[#573D32]/[0.07] text-[#7C6255] hover:border-[#D4A373]/70 hover:bg-[#FAF3E8]/80 hover:text-[#573D32]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[#573D32] flex items-center gap-1.5">
                            {isSelected && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#BC6C4C]" />
                            )}
                            {g.name}
                          </span>
                          <span className={`font-mono text-[10px] font-semibold ${isSelected ? 'text-[#BC6C4C]' : 'text-[#7C6255]/70'}`}>
                            {g.code}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#7C6255] truncate mt-0.5">
                          {g.translation}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── SAND EDITORIAL STATEMENT BAND ─────────────────────────────────── */}
      <section
        id="accessibility"
        className="bg-[#EADBC8]/65 text-[#573D32] py-20 lg:py-28 architectural-grid-light border-b border-[#573D32]/[0.08]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <Reveal className="lg:col-span-5 space-y-5">
              <SectionEyebrow
                index="01"
                label="Design Philosophy"
                light
              />
              <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[#573D32]">
                Precision engineering{' '}
                <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">
                  shaped for human dignity.
                </span>
              </h2>
              <p className="text-sm sm:text-base text-[#6B5144] leading-[1.7]">
                Assistive technology shouldn’t feel clinical or experimental. SignBridge AI pairs sub-frame MediaPipe skeletal geometry with calibrated neural classification — giving Deaf and Hard-of-Hearing individuals an effortless, calm, and reliable voice in any environment.
              </p>
              <div className="pt-2">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#344E41]/10 border border-[#344E41]/20 font-mono text-[10px] uppercase tracking-[0.16em] text-[#344E41] font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#344E41]" />
                  Human-Centered Assistive Standards
                </span>
              </div>
            </Reveal>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  icon: Cpu,
                  num: 'A',
                  accent: 'text-[#BC6C4C] bg-[#BC6C4C]/[0.09]',
                  title: 'Dual-Engine Recognition',
                  copy: 'Combines 63-float wrist-normalized RandomForest vectors for word signs with Hugging Face ResNet18 CNN imagery for A–Z fingerspelling.',
                },
                {
                  icon: Radio,
                  num: 'B',
                  accent: 'text-[#344E41] bg-[#344E41]/[0.09]',
                  title: 'Anti-Hallucination Buffer',
                  copy: 'Minimum 0.45 confidence gating and a 6-frame stability buffer prevent erratic predictions when hands enter or exit frame.',
                },
                {
                  icon: Sparkles,
                  num: 'C',
                  accent: 'text-[#9C5236] bg-[#D4A373]/25',
                  title: 'Contextual Sentence Craft',
                  copy: 'Gemini AI reconstructs raw sign sequences into natural, grammatically complete spoken sentences with one click.',
                },
                {
                  icon: Lock,
                  num: 'D',
                  accent: 'text-[#573D32] bg-[#EADBC8]',
                  title: 'Zero-Retention Privacy',
                  copy: 'All spatial hand tracking runs directly in memory on your device — no webcam video streams are ever archived.',
                },
              ].map((item, idx) => (
                <Reveal key={item.num} delay={idx * 0.06}>
                  <div className="p-7 rounded-2xl bg-[#FAF3E8]/95 border border-[#573D32]/[0.07] shadow-[0_12px_30px_-18px_rgba(87,61,50,0.14)] hover:shadow-[0_18px_38px_-18px_rgba(87,61,50,0.2)] hover:-translate-y-0.5 transition-all duration-300 h-full flex flex-col justify-between space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                        Principle {item.num}
                      </span>
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.accent}`}>
                        <item.icon className="w-4 h-4" strokeWidth={1.85} />
                      </div>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#573D32]">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed mt-2">
                        {item.copy}
                      </p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── FULL-WIDTH CAPABILITIES CATALOG ─────────────────────────────── */}
      <section
        id="features"
        className="py-20 lg:py-28 bg-[#FAF3E8] border-b border-[#573D32]/[0.08]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14 pb-8 border-b border-[#573D32]/[0.09]">
            <Reveal className="space-y-4 max-w-2xl">
              <SectionEyebrow index="02" label="Integrated Suite" />
              <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#573D32]">
                Five Specialized Modules.{' '}
                <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">
                  One Cohesive Studio.
                </span>
              </h2>
            </Reveal>
            <Reveal delay={0.08}>
              <p className="text-sm text-[#7C6255] max-w-sm leading-relaxed">
                Every workflow is tuned for live camera, speech, and rapid accessibility response without switching tools.
              </p>
            </Reveal>
          </div>

          {/* Asymmetrical Modular Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
            {/* Primary Spotlight: Sign Translator */}
            <Reveal className="lg:col-span-7">
              <button
                type="button"
                onClick={() => navigate('/translator')}
                className="atelier-card text-left w-full h-full p-8 rounded-[24px] flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#BC6C4C] font-semibold">
                      01 / Live Translation
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-3 py-1 rounded-full bg-[#BC6C4C]/10 text-[#BC6C4C]">
                      Words + A–Z
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#BC6C4C]/10 border border-[#BC6C4C]/20 flex items-center justify-center text-[#BC6C4C] group-hover:scale-105 transition-transform duration-300">
                    <Hand className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                      Dual-Mode Sign Language Translator
                    </h3>
                    <p className="text-sm text-[#7C6255] leading-relaxed mt-3 max-w-xl">
                      Switch seamlessly between multi-word gestures and single-letter ASL fingerspelling. Built-in 6-frame stability filtering and Gemini AI sentence reconstruction deliver fluid spoken output.
                    </p>
                  </div>
                </div>
                <div className="pt-8 mt-6 border-t border-[#573D32]/[0.08] flex items-center justify-between font-mono text-xs uppercase tracking-[0.16em] text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                  <span>Open Translator Studio</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </Reveal>

            {/* Sign Trainer */}
            <Reveal delay={0.06} className="lg:col-span-5">
              <button
                type="button"
                onClick={() => navigate('/sign-trainer')}
                className="atelier-card text-left w-full h-full p-8 rounded-[24px] flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9C5236] font-semibold">
                      02 / Personalization
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-3 py-1 rounded-full bg-[#EADBC8]/80 text-[#7C6255]">
                      Custom ML
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#D4A373]/20 border border-[#D4A373]/35 flex items-center justify-center text-[#9C5236] group-hover:scale-105 transition-transform duration-300">
                    <Sparkles className="w-5 h-5" strokeWidth={1.8} />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                      Interactive Sign Trainer
                    </h3>
                    <p className="text-sm text-[#7C6255] leading-relaxed mt-3">
                      Capture 63-dimensional landmark samples directly from your webcam and train personalized word signs or letter shapes in seconds.
                    </p>
                  </div>
                </div>
                <div className="pt-8 mt-6 border-t border-[#573D32]/[0.08] flex items-center justify-between font-mono text-xs uppercase tracking-[0.16em] text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                  <span>Train Custom Signs</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </Reveal>

            {/* Conversation */}
            <Reveal delay={0.1} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => navigate('/conversation')}
                className="atelier-card text-left w-full h-full p-7 rounded-[24px] flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#8C5A3C] font-semibold">
                      03 / Dialogue
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-[#EADBC8]/70 flex items-center justify-center text-[#8C5A3C] group-hover:scale-105 transition-transform">
                      <MessageSquareText className="w-5 h-5" strokeWidth={1.8} />
                    </div>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                    Two-Way Conversation
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                    Continuous live speech transcription for Deaf participants paired with instant Text-to-Speech replies and clinical or daily quick-cards.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-[#573D32]/[0.08] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#8C5A3C] group-hover:text-[#BC6C4C]">
                  <span>Start Dialogue</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </Reveal>

            {/* Vision */}
            <Reveal delay={0.14} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => navigate('/vision')}
                className="atelier-card text-left w-full h-full p-7 rounded-[24px] hover:border-[#344E41]/35 flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#344E41] font-semibold">
                      04 / Spatial AI
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-[#344E41]/10 flex items-center justify-center text-[#344E41] group-hover:scale-105 transition-transform">
                      <Eye className="w-5 h-5" strokeWidth={1.8} />
                    </div>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#344E41] transition-colors">
                    Vision Assistant
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                    Captures room snapshots and narrates doorways, obstacles, and directional cues via Gemini Vision AI with audio readout.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-[#573D32]/[0.08] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#344E41]">
                  <span>Scan Surroundings</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </Reveal>

            {/* Emergency */}
            <Reveal delay={0.18} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => navigate('/emergency')}
                className="atelier-card text-left w-full h-full p-7 rounded-[24px] border-[#B83B33]/20 hover:border-[#B83B33]/45 bg-[#F9ECE8]/90 flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9E2A22] font-semibold">
                      05 / Critical SOS
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-[#B83B33]/12 flex items-center justify-center text-[#B83B33] group-hover:scale-105 transition-transform">
                      <ShieldAlert className="w-5 h-5" strokeWidth={1.8} />
                    </div>
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#9E2A22] transition-colors">
                    Emergency Assistance
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                    One-tap SOS trigger with haptic feedback, GPS coordinates, pre-configured contacts, and high-contrast responder cards.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-[#B83B33]/12 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#9E2A22]">
                  <span>Open Emergency SOS</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── ARCHITECTURE PIPELINE ───────────────────────────────────────── */}
      <section id="how-it-works" className="py-20 lg:py-28 bg-[#F3E8D8]/70 border-b border-[#573D32]/[0.08]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <Reveal className="max-w-2xl space-y-4 mb-14">
            <SectionEyebrow index="03" label="Pipeline Architecture" />
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#573D32]">
              From optical frame to spoken clarity in three stages.
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                tag: 'MediaPipe Hands',
                accent: 'text-[#BC6C4C]',
                title: '21-Point Spatial Normalization',
                desc: 'Extracts 3D knuckle coordinates at 60 FPS and normalizes relative to wrist origin and middle-finger scale so recognition stays invariant to camera distance.',
              },
              {
                step: '02',
                tag: 'RandomForest + ResNet18 + Gemini',
                accent: 'text-[#344E41]',
                title: 'Calibrated Neural Inference',
                desc: 'Routes word signs through Scikit-Learn and ASL letters through PyTorch ResNet18, then reconstructs fluent sentences via Gemini AI.',
              },
              {
                step: '03',
                tag: 'Web Speech Synthesis',
                accent: 'text-[#9C5236]',
                title: 'Immediate Voice Readout',
                desc: 'Voice-guarded browser TTS converts confirmed signs and typed replies into clear, responsive audio across speakers and hearing aids.',
              },
            ].map((item, idx) => (
              <Reveal key={item.step} delay={idx * 0.08}>
                <div className="atelier-panel p-8 rounded-[24px] h-full flex flex-col justify-between space-y-6 hover:-translate-y-0.5 transition-transform duration-300">
                  <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/[0.08]">
                    <span className={`font-serif-editorial italic text-4xl ${item.accent}`}>
                      {item.step}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]">
                      {item.tag}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    <h3 className="font-display text-xl font-semibold text-[#573D32]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── CLOSING EDITORIAL CALL TO ACTION ────────────────────────────── */}
      <section className="py-24 bg-[#FAF3E8] linen-texture relative overflow-hidden">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 text-center space-y-7 relative z-10">
          <Reveal>
            <SectionEyebrow index="04" label="Begin Now" />
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#573D32]">
              Ready to experience{' '}
              <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">
                effortless communication?
              </span>
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="text-sm sm:text-base text-[#7C6255] max-w-xl mx-auto leading-relaxed">
              Open the live camera translator, train custom vocabulary, or explore two-way voice transcription directly in your browser.
            </p>
          </Reveal>
          <Reveal delay={0.18}>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
              <button
                onClick={() => navigate('/translator')}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_12px_28px_-8px_rgba(188,108,76,0.52)] hover:-translate-y-0.5 active:scale-[0.98] font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Start Translation</span>
              </button>
              <button
                onClick={() => navigate('/emergency')}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#B83B33]/[0.08] border border-[#B83B33]/30 text-[#9E2A22] hover:bg-[#B83B33]/15 hover:-translate-y-0.5 active:scale-[0.98] font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-[#B83B33]" />
                <span>Emergency SOS</span>
              </button>
            </div>
          </Reveal>
        </div>
      </section>
    </MainLayout>
  );
};
