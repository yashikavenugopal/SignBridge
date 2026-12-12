import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import {
  Hand,
  MessageSquareText,
  Eye,
  ShieldAlert,
  ArrowUpRight,
  Volume2,
  CheckCircle2,
  Sparkles,
  Play,
  Mic,
  BookOpen,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { speak } from '../utils/tts';
import { Reveal, SectionEyebrow } from '../components/MotionPrimitives';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();

  const recentTranslations = [
    {
      time: '10:42 AM',
      type: 'Sign → Speech',
      text: 'Where is the nearest pharmacy?',
      dialect: 'ISL',
    },
    {
      time: '10:35 AM',
      type: 'Speech → ISL',
      text: 'The pharmacy is on 4th floor, room 402.',
      speaker: 'Dr. Sarah Smith',
    },
    {
      time: '09:15 AM',
      type: 'Surroundings',
      text: 'Crosswalk ahead. Walk signal active in 5 seconds.',
    },
    {
      time: 'Yesterday',
      type: 'Sign → Speech',
      text: 'Thank you for your guidance and help today.',
      dialect: 'ISL',
    },
  ];

  const quickWorkflows = [
    {
      title: 'Two-Way Conversation',
      subtitle: 'Live ISL sign & speech dialogue',
      path: '/conversation',
      icon: MessageSquareText,
      tag: 'Primary',
    },
    {
      title: 'Live Sign Translator',
      subtitle: 'Camera words, A–Z & Speech → Sign',
      path: '/translator',
      icon: Hand,
      tag: 'Studio',
    },
    {
      title: 'Personal ISL Trainer',
      subtitle: 'Guided practice & gesture review',
      path: '/sign-trainer',
      icon: BookOpen,
      tag: 'Learn',
    },
  ];

  return (
    <AppLayout
      title="Accessibility Hub"
      description="Your Indian Sign Language communication studio, practice workspace, and assistive tools."
    >
      <div className="space-y-10">
        {/* ── 01: REDESIGNED EDITORIAL WELCOME HERO ────────────────────────── */}
        <Reveal>
          <section className="atelier-panel rounded-3xl p-6 sm:p-8 lg:p-10 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#D4A373]/25 blur-[100px] pointer-events-none"
            />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Editorial Welcome Copy */}
              <div className="lg:col-span-7 space-y-5">
                <SectionEyebrow index="01" label="Indian Sign Language Atelier" />

                <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-semibold text-[#573D32] tracking-[-0.03em] leading-[1.06]">
                  Communicate{' '}
                  <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">
                    without barriers.
                  </span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#7C6255] leading-[1.7] max-w-xl">
                  Bridge Deaf and hearing conversations in real time — sign in ISL for spoken voice, translate spoken sentences into validated ISL visuals, practice guided signs, or dispatch instant SOS alerts.
                </p>

                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
                  <button
                    onClick={() => navigate('/conversation')}
                    className="px-6 py-3.5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.5)] hover:-translate-y-0.5 active:scale-[0.98] text-xs font-medium tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    <span>Open Two-Way Conversation</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => navigate('/translator')}
                    className="px-5 py-3.5 rounded-full bg-[#FAF3E8] border border-[#573D32]/15 hover:border-[#BC6C4C] hover:bg-[#EADBC8]/50 text-[#573D32] text-xs font-medium transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Hand className="w-4 h-4 text-[#BC6C4C]" />
                    <span>Launch Sign Translator</span>
                  </button>

                  <button
                    onClick={() => navigate('/emergency')}
                    className="px-5 py-3.5 rounded-full bg-[#B83B33]/10 border border-[#B83B33]/30 text-[#9E2A22] text-xs font-medium hover:bg-[#B83B33]/18 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldAlert className="w-4 h-4 text-[#B83B33]" />
                    <span>Emergency SOS</span>
                  </button>
                </div>
              </div>

              {/* Structured Quick-Jump Workspace Card */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#FAF3E8]/90 border border-[#573D32]/[0.09] p-4 sm:p-5 space-y-2 shadow-[0_8px_24px_-14px_rgba(87,61,50,0.14)]">
                  <div className="flex items-center justify-between px-1 pb-2 border-b border-[#573D32]/[0.08]">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                      Quick Launch
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#344E41]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#344E41]" />
                      ISL Ready
                    </span>
                  </div>

                  <div className="divide-y divide-[#573D32]/[0.07]">
                    {quickWorkflows.map((wf) => (
                      <button
                        key={wf.path}
                        type="button"
                        onClick={() => navigate(wf.path)}
                        className="w-full py-3 px-2 rounded-xl hover:bg-[#EADBC8]/45 transition-colors flex items-center justify-between gap-3 text-left group cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#EADBC8]/75 border border-[#D4A373]/35 flex items-center justify-center text-[#BC6C4C] shrink-0 group-hover:scale-105 transition-transform">
                            <wf.icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors truncate">
                              {wf.title}
                            </div>
                            <div className="text-[11px] text-[#7C6255] truncate">
                              {wf.subtitle}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:inline-block font-mono text-[9.5px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FDF9F2] border border-[#573D32]/10 text-[#7C6255]">
                            {wf.tag}
                          </span>
                          <ArrowUpRight className="w-4 h-4 text-[#7C6255] group-hover:text-[#BC6C4C] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </Reveal>

        {/* ── 02: CORE COMMUNICATION SPOTLIGHT (TWO-WAY PROMINENCE) ──────── */}
        <Reveal delay={0.06}>
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <SectionEyebrow index="02" label="Primary Communication Studio" />
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]">
                Bidirectional sign &amp; voice interaction
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Featured Flagship: Two-Way Live Conversation */}
              <div className="lg:col-span-7 atelier-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between space-y-6 border-[#BC6C4C]/25">
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-[#BC6C4C]/12 border border-[#BC6C4C]/25 flex items-center justify-center text-[#BC6C4C]">
                        <MessageSquareText className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold block">
                          Featured Workspace
                        </span>
                        <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#573D32]">
                          Two-Way Live Conversation
                        </h3>
                      </div>
                    </div>

                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#344E41] bg-[#344E41]/10 px-3 py-1 rounded-full border border-[#344E41]/20">
                      ISL Bidirectional
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed max-w-xl">
                    Conduct seamless face-to-face conversations between Deaf and hearing participants in a shared live dialogue stream with persistent session context.
                  </p>

                  {/* Bidirectional Exchange Breakdown */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/10 space-y-1.5">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#344E41] font-semibold">
                        <Hand className="w-3.5 h-3.5" />
                        <span>Deaf Participant</span>
                      </div>
                      <p className="text-xs text-[#573D32] font-medium">
                        Camera ISL Signs → Natural Spoken Voice
                      </p>
                      <p className="text-[11px] text-[#7C6255]">
                        Sign live or type replies with instant TTS readout.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/10 space-y-1.5">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#BC6C4C] font-semibold">
                        <Mic className="w-3.5 h-3.5" />
                        <span>Hearing Participant</span>
                      </div>
                      <p className="text-xs text-[#573D32] font-medium">
                        Microphone Speech → Validated ISL Visuals
                      </p>
                      <p className="text-[11px] text-[#7C6255]">
                        Live captions paired with sequential 21-point ISL playback.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#573D32]/[0.08] flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-[10.5px] text-[#7C6255]">
                    Supports persistent history &amp; quick clinical/daily cards
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/conversation')}
                    className="px-5 py-2.5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    <span>Start Live Conversation</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Companion Spotlight: Sign Translator */}
              <button
                type="button"
                onClick={() => navigate('/translator')}
                className="lg:col-span-5 atelier-card text-left rounded-3xl p-6 sm:p-8 flex flex-col justify-between space-y-6 cursor-pointer group"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-2xl bg-[#D4A373]/22 border border-[#D4A373]/45 flex items-center justify-center text-[#8C5A3C] group-hover:scale-105 transition-transform">
                      <Hand className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#344E41] bg-[#344E41]/10 px-2.5 py-1 rounded-full border border-[#344E41]/20">
                      Live Camera
                    </span>
                  </div>

                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#8C5A3C] font-semibold block mb-1">
                      Translation Studio
                    </span>
                    <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                      Sign Language Translator
                    </h3>
                    <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed mt-2">
                      Translate word signs, A–Z fingerspelling, and Speech → Sign sequences. Includes Gemini sentence synthesis and instant prediction correction feedback.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {['Word Signs', 'A–Z Letters', 'Speech → Sign', 'Corrections'].map((chip) => (
                      <span
                        key={chip}
                        className="font-mono text-[10px] px-2.5 py-1 rounded-full bg-[#EADBC8]/65 text-[#573D32] border border-[#573D32]/[0.08]"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#573D32]/[0.08] font-mono text-[11px] uppercase tracking-[0.14em] text-[#BC6C4C] flex items-center justify-between">
                  <span>Open Translator Studio</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </div>
          </section>
        </Reveal>

        {/* ── 03: LEARNING, SPATIAL VISION & SAFETY MODULES ────────────────── */}
        <Reveal delay={0.1}>
          <section className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <SectionEyebrow index="03" label="Learning, Vision & Safety" />
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]">
                Practice ISL, inspect surroundings &amp; trigger alerts
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Personal ISL Trainer & Continuous Learning */}
              <button
                type="button"
                onClick={() => navigate('/sign-trainer')}
                className="atelier-card text-left p-6 rounded-2xl cursor-pointer group flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#D4A373]/20 border border-[#D4A373]/40 flex items-center justify-center text-[#9C5236]">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#9C5236] bg-[#EADBC8]/75 px-2.5 py-0.5 rounded-full border border-[#D4A373]/40">
                      ISL Practice
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                    Personal ISL Trainer
                  </h3>
                  <p className="text-xs text-[#7C6255] leading-relaxed">
                    Practice verified ISL categories with geometric pose feedback, train custom gestures, and manage versioned correction retraining.
                  </p>
                </div>
                <div className="pt-3 border-t border-[#573D32]/10 font-mono text-[11px] uppercase tracking-[0.14em] text-[#BC6C4C] flex items-center justify-between">
                  <span>Open Trainer</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>

              {/* Vision Assistant */}
              <button
                type="button"
                onClick={() => navigate('/vision')}
                className="atelier-card text-left p-6 rounded-2xl cursor-pointer group flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#344E41]/10 border border-[#344E41]/20 flex items-center justify-center text-[#344E41]">
                      <Eye className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#344E41] bg-[#344E41]/10 px-2.5 py-0.5 rounded-full border border-[#344E41]/20">
                      Vision AI
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#344E41] transition-colors">
                    Vision Assistant
                  </h3>
                  <p className="text-xs text-[#7C6255] leading-relaxed">
                    Environmental vision intelligence identifying doorways, pathways, obstacles, and directional cues with audio narration.
                  </p>
                </div>
                <div className="pt-3 border-t border-[#573D32]/10 font-mono text-[11px] uppercase tracking-[0.14em] text-[#344E41] flex items-center justify-between">
                  <span>Scan Room</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>

              {/* Emergency SOS */}
              <button
                type="button"
                onClick={() => navigate('/emergency')}
                className="atelier-card text-left p-6 rounded-2xl border-[#B83B33]/25 hover:border-[#B83B33]/55 bg-[#F8EAE5]/90 cursor-pointer group flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#B83B33]/12 border border-[#B83B33]/30 flex items-center justify-center text-[#B83B33]">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#9E2A22] bg-[#B83B33]/12 px-2.5 py-0.5 rounded-full border border-[#B83B33]/30">
                      Ready
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#9E2A22] transition-colors">
                    Emergency SOS
                  </h3>
                  <p className="text-xs text-[#7C6255] leading-relaxed">
                    Silent SOS dispatch with GPS coordinates, medical profile, and high-contrast responder display cards.
                  </p>
                </div>
                <div className="pt-3 border-t border-[#B83B33]/15 font-mono text-[11px] uppercase tracking-[0.14em] text-[#9E2A22] flex items-center justify-between">
                  <span>Emergency Mode</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </button>
            </div>
          </section>
        </Reveal>

        {/* ── 04: RECENT ACTIVITY & DAILY ISL GESTURE STUDY ──────────────── */}
        <Reveal delay={0.14}>
          <section className="space-y-5">
            <SectionEyebrow index="04" label="Session Activity & Study" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Activity Feed */}
              <div className="lg:col-span-7 atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#573D32]">
                      Recent Communication Activity
                    </h3>
                    <p className="text-xs text-[#7C6255] mt-0.5">
                      Quick audio replay from recent communication examples
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/conversation')}
                    className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#BC6C4C] hover:underline cursor-pointer font-medium"
                  >
                    Conversation →
                  </button>
                </div>

                <div className="space-y-3">
                  {recentTranslations.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-[#FAF3E8]/85 border border-[#573D32]/10 hover:border-[#D4A373]/70 transition-colors flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#EADBC8]/80 text-[#573D32] border border-[#D4A373]/40 font-medium">
                            {item.type}
                          </span>
                          <span className="font-mono text-[11px] text-[#7C6255]">
                            {item.time}
                          </span>
                          {item.dialect && (
                            <span className="font-mono text-[10px] text-[#BC6C4C] font-medium">
                              ({item.dialect})
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium text-[#573D32]">{item.text}</p>
                        {item.speaker && (
                          <p className="text-xs text-[#7C6255]">Speaker: {item.speaker}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speak(item.text)}
                        aria-label={`Read aloud: ${item.text}`}
                        className="p-2.5 rounded-full bg-[#FDF9F2] border border-[#573D32]/12 text-[#7C6255] hover:text-[#BC6C4C] hover:border-[#BC6C4C]/45 transition-colors shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Daily Gesture Skill Card */}
              <div className="lg:col-span-5 atelier-panel p-6 sm:p-7 rounded-3xl flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                      Daily ISL Study
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#344E41] bg-[#344E41]/10 border border-[#344E41]/20 px-2.5 py-0.5 rounded-full">
                      Greetings
                    </span>
                  </div>

                  <h3 className="font-display text-xl font-semibold text-[#573D32]">
                    ISL Sign: “Thank You”
                  </h3>
                  <p className="text-xs text-[#7C6255] leading-relaxed">
                    Hold fingers gently extended together near your chin and move your hand smoothly outward toward the listener.
                  </p>

                  <div className="relative rounded-2xl overflow-hidden border border-[#573D32]/15 h-44 bg-[#2C1E18]">
                    <img
                      src={IMAGES.trainingThumb}
                      alt="Sign Training Reference"
                      className="w-full h-full object-cover opacity-85"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#2C1E18]/80 via-transparent to-transparent flex items-end p-3.5">
                      <span className="font-mono text-[11px] text-[#FAF3E8] flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A373]" /> Verified Pose Ready
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/sign-trainer')}
                  className="w-full py-3.5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.45)] font-medium text-xs tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Practice in ISL Trainer</span>
                </button>
              </div>
            </div>
          </section>
        </Reveal>
      </div>
    </AppLayout>
  );
};
