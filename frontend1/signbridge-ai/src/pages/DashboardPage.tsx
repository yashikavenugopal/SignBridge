import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { MetricCard } from '../components/MetricCard';
import {
  Hand,
  MessageSquareText,
  Eye,
  ShieldAlert,
  Activity,
  ArrowUpRight,
  Volume2,
  CheckCircle2,
  Sparkles,
  Play,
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
      duration: '1.2s',
    },
    {
      time: '10:35 AM',
      type: 'Speech → Text',
      text: 'The pharmacy is on 4th floor, room 402.',
      speaker: 'Dr. Sarah Smith',
      duration: '3.1s',
    },
    {
      time: '09:15 AM',
      type: 'Surroundings',
      text: 'Crosswalk ahead. Walk signal active in 5 seconds.',
      location: 'Main Street',
      duration: '0.8s',
    },
    {
      time: 'Yesterday',
      type: 'Sign → Speech',
      text: 'Thank you for your guidance and help today.',
      dialect: 'ISL',
      duration: '1.5s',
    },
  ];

  return (
    <AppLayout
      title="Accessibility Hub"
      description="Overview of your communication workspace, recent session logs, and active AI engines."
    >
      {/* Editorial Hero Banner */}
      <Reveal>
        <section className="atelier-panel rounded-3xl p-7 md:p-10 mb-8 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#D4A874]/10 blur-[100px] pointer-events-none"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="space-y-4 max-w-2xl">
              <SectionEyebrow index="01" label="Communication Atelier" />
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#F5F4F0] tracking-[-0.03em] leading-[1.06]">
                Communicate{' '}
                <span className="font-serif-editorial italic font-normal text-[#E8C9A1]">
                  without barriers.
                </span>
              </h2>
              <p className="text-sm text-[#A19FA8] leading-relaxed max-w-xl">
                Translate sign gestures into speech, transcribe live conversations, analyze your surroundings with Gemini Vision, or access immediate SOS tools.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                onClick={() => navigate('/translator')}
                className="px-6 py-3 rounded-full bg-[#F5F4F0] hover:bg-[#D4A874] text-[#0B0B0D] text-xs font-medium tracking-wide transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Start Translation</span>
              </button>
              <button
                onClick={() => navigate('/sign-trainer')}
                className="px-5 py-3 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#D4A874]/50 text-[#F5F4F0] text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#D4A874]" />
                <span>Train Custom Sign</span>
              </button>
              <button
                onClick={() => navigate('/emergency')}
                className="px-5 py-3 rounded-full bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-medium hover:bg-red-500/25 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-red-400" />
                <span>Emergency SOS</span>
              </button>
            </div>
          </div>
        </section>
      </Reveal>

      {/* Metrics Row */}
      <Reveal delay={0.05}>
        <section aria-label="Activity Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          <MetricCard
            label="Signs Recognized Today"
            value="127"
            change="+18%"
            isPositive={true}
            icon={Activity}
            subtext="Gesture translations logged"
          />
          <MetricCard
            label="Conversation Sessions"
            value="48"
            change="+12%"
            isPositive={true}
            icon={MessageSquareText}
            subtext="Two-way speech & text chats"
          />
          <MetricCard
            label="Scene Descriptions"
            value="21"
            change="+8%"
            isPositive={true}
            icon={Eye}
            subtext="Ambient vision scans"
          />
          <MetricCard
            label="Emergency Readiness"
            value="2"
            change="Active"
            isPositive={true}
            icon={ShieldAlert}
            subtext="SOS contacts & test alerts"
          />
        </section>
      </Reveal>

      {/* Primary Modules Grid */}
      <Reveal delay={0.1}>
        <section className="mb-10">
          <div className="flex items-center justify-between mb-5">
            <SectionEyebrow index="02" label="Workspace Modules" />
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A19FA8]">
              Select a module to launch
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => navigate('/translator')}
              className="atelier-card text-left p-6 rounded-2xl cursor-pointer group flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#D4A874]/10 border border-[#D4A874]/30 flex items-center justify-center text-[#D4A874]">
                    <Hand className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/25">
                    Active
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F5F4F0] group-hover:text-[#D4A874] transition-colors">
                  Sign Translator
                </h3>
                <p className="text-xs text-[#A19FA8] leading-relaxed">
                  Translate hand gestures and ASL letters into natural voice and reconstructed sentences.
                </p>
              </div>
              <div className="pt-3 border-t border-white/[0.08] font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4A874] flex items-center justify-between">
                <span>Start Translation</span>
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/conversation')}
              className="atelier-card text-left p-6 rounded-2xl cursor-pointer group flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/30 flex items-center justify-center text-[#38BDF8]">
                    <MessageSquareText className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#38BDF8] bg-[#38BDF8]/10 px-2.5 py-0.5 rounded-full border border-[#38BDF8]/25">
                    Dual Mode
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F5F4F0] group-hover:text-[#38BDF8] transition-colors">
                  Conversation
                </h3>
                <p className="text-xs text-[#A19FA8] leading-relaxed">
                  Simultaneous live speech transcription for Deaf users and spoken voice output for hearing listeners.
                </p>
              </div>
              <div className="pt-3 border-t border-white/[0.08] font-mono text-[11px] uppercase tracking-[0.14em] text-[#38BDF8] flex items-center justify-between">
                <span>Open Dialogue</span>
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/vision')}
              className="atelier-card text-left p-6 rounded-2xl cursor-pointer group flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Eye className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/25">
                    Vision AI
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F5F4F0] group-hover:text-emerald-400 transition-colors">
                  Vision Assistant
                </h3>
                <p className="text-xs text-[#A19FA8] leading-relaxed">
                  Environmental vision intelligence identifying doorways, pathways, obstacles, and signs.
                </p>
              </div>
              <div className="pt-3 border-t border-white/[0.08] font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400 flex items-center justify-between">
                <span>Scan Room</span>
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/emergency')}
              className="atelier-card text-left p-6 rounded-2xl border-red-500/25 hover:border-red-500/60 bg-red-950/[0.14] cursor-pointer group flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/35 flex items-center justify-center text-red-400">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-red-300 bg-red-500/15 px-2.5 py-0.5 rounded-full border border-red-500/35">
                    Ready
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#F5F4F0] group-hover:text-red-300 transition-colors">
                  Emergency SOS
                </h3>
                <p className="text-xs text-[#A19FA8] leading-relaxed">
                  Silent SOS dispatch with GPS coordinates, medical profile, and high-contrast responder cards.
                </p>
              </div>
              <div className="pt-3 border-t border-red-500/20 font-mono text-[11px] uppercase tracking-[0.14em] text-red-300 flex items-center justify-between">
                <span>Emergency Mode</span>
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </button>
          </div>
        </section>
      </Reveal>

      {/* Two Column: Activity Log + Practice Module */}
      <Reveal delay={0.14}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Activity Feed */}
          <div className="lg:col-span-8 atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F5F4F0]">
                  Recent Communication Activity
                </h3>
                <p className="text-xs text-[#A19FA8] mt-0.5">
                  Logged sessions from the past 24 hours
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/translator')}
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#D4A874] hover:underline cursor-pointer"
              >
                Live Session →
              </button>
            </div>

            <div className="space-y-3">
              {recentTranslations.map((item, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-white/15 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#D4A874]/10 text-[#D4A874] border border-[#D4A874]/25">
                        {item.type}
                      </span>
                      <span className="font-mono text-[11px] text-[#A19FA8]">
                        {item.time}
                      </span>
                      {item.dialect && (
                        <span className="font-mono text-[10px] text-[#38BDF8]">
                          ({item.dialect})
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-[#F5F4F0]">{item.text}</p>
                    {item.speaker && (
                      <p className="text-xs text-[#A19FA8]">Speaker: {item.speaker}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speak(item.text)}
                    aria-label={`Read aloud: ${item.text}`}
                    className="p-2.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#A19FA8] hover:text-[#D4A874] hover:border-[#D4A874]/40 transition-colors shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Daily Gesture Skill Card */}
          <div className="lg:col-span-4 atelier-panel p-6 sm:p-7 rounded-3xl flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D4A874]">
                  Daily Gesture Study
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full">
                  Intermediate
                </span>
              </div>

              <h3 className="font-display text-xl font-semibold text-[#F5F4F0]">
                ASL Sign: “Thank You”
              </h3>
              <p className="text-xs text-[#A19FA8] leading-relaxed">
                Place the fingertips of your dominant hand near your chin, then move your hand forward and down toward the listener with palm facing upward.
              </p>

              <div className="relative rounded-2xl overflow-hidden border border-white/10 h-44 bg-[#0B0B0D]">
                <img
                  src={IMAGES.trainingThumb}
                  alt="Sign Training Reference"
                  className="w-full h-full object-cover opacity-80"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-transparent to-transparent flex items-end p-3.5">
                  <span className="font-mono text-[11px] text-[#F5F4F0] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Practice Ready
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/translator')}
              className="w-full py-3.5 rounded-full bg-[#F5F4F0] hover:bg-[#D4A874] text-[#0B0B0D] font-medium text-xs tracking-wide transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Practice in Live Translator</span>
            </button>
          </div>
        </div>
      </Reveal>
    </AppLayout>
  );
};
