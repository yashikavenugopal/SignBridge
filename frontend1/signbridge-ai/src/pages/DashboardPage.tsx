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
            className="absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#D4A373]/25 blur-[100px] pointer-events-none"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="space-y-4 max-w-2xl">
              <SectionEyebrow index="01" label="Communication Atelier" />
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#573D32] tracking-[-0.03em] leading-[1.06]">
                Communicate{' '}
                <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">
                  without barriers.
                </span>
              </h2>
              <p className="text-sm text-[#7C6255] leading-relaxed max-w-xl">
                Translate sign gestures into speech, transcribe live conversations, analyze your surroundings with Gemini Vision, or access immediate SOS tools.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                onClick={() => navigate('/translator')}
                className="px-6 py-3 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.5)] text-xs font-medium tracking-wide transition-all flex items-center gap-2 cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Start Translation</span>
              </button>
              <button
                onClick={() => navigate('/sign-trainer')}
                className="px-5 py-3 rounded-full bg-[#FAF3E8] border border-[#573D32]/18 hover:border-[#BC6C4C] hover:bg-[#EADBC8]/50 text-[#573D32] text-xs font-medium transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#BC6C4C]" />
                <span>Train Custom Sign</span>
              </button>
              <button
                onClick={() => navigate('/emergency')}
                className="px-5 py-3 rounded-full bg-[#B83B33]/10 border border-[#B83B33]/35 text-[#9E2A22] text-xs font-medium hover:bg-[#B83B33]/18 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-[#B83B33]" />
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
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]">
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
                  <div className="w-10 h-10 rounded-xl bg-[#BC6C4C]/12 border border-[#BC6C4C]/25 flex items-center justify-center text-[#BC6C4C]">
                    <Hand className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#3F6E51] bg-[#3F6E51]/10 px-2.5 py-0.5 rounded-full border border-[#3F6E51]/25">
                    Active
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                  Sign Translator
                </h3>
                <p className="text-xs text-[#7C6255] leading-relaxed">
                  Translate hand gestures and ASL letters into natural voice and reconstructed sentences.
                </p>
              </div>
              <div className="pt-3 border-t border-[#573D32]/10 font-mono text-[11px] uppercase tracking-[0.14em] text-[#BC6C4C] flex items-center justify-between">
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
                  <div className="w-10 h-10 rounded-xl bg-[#D4A373]/20 border border-[#D4A373]/45 flex items-center justify-center text-[#8C5A3C]">
                    <MessageSquareText className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#8C5A3C] bg-[#EADBC8]/80 px-2.5 py-0.5 rounded-full border border-[#D4A373]/40">
                    Dual Mode
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                  Conversation
                </h3>
                <p className="text-xs text-[#7C6255] leading-relaxed">
                  Simultaneous live speech transcription for Deaf users and spoken voice output for hearing listeners.
                </p>
              </div>
              <div className="pt-3 border-t border-[#573D32]/10 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8C5A3C] group-hover:text-[#BC6C4C] flex items-center justify-between">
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
                  <div className="w-10 h-10 rounded-xl bg-[#3F6E51]/12 border border-[#3F6E51]/25 flex items-center justify-center text-[#3F6E51]">
                    <Eye className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#3F6E51] bg-[#3F6E51]/10 px-2.5 py-0.5 rounded-full border border-[#3F6E51]/25">
                    Vision AI
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-[#573D32] group-hover:text-[#3F6E51] transition-colors">
                  Vision Assistant
                </h3>
                <p className="text-xs text-[#7C6255] leading-relaxed">
                  Environmental vision intelligence identifying doorways, pathways, obstacles, and signs.
                </p>
              </div>
              <div className="pt-3 border-t border-[#573D32]/10 font-mono text-[11px] uppercase tracking-[0.14em] text-[#3F6E51] flex items-center justify-between">
                <span>Scan Room</span>
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('/emergency')}
              className="atelier-card text-left p-6 rounded-2xl border-[#B83B33]/25 hover:border-[#B83B33]/55 bg-[#F8EAE5]/90 cursor-pointer group flex flex-col justify-between space-y-4"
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
                  Silent SOS dispatch with GPS coordinates, medical profile, and high-contrast responder cards.
                </p>
              </div>
              <div className="pt-3 border-t border-[#B83B33]/15 font-mono text-[11px] uppercase tracking-[0.14em] text-[#9E2A22] flex items-center justify-between">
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
            <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#573D32]">
                  Recent Communication Activity
                </h3>
                <p className="text-xs text-[#7C6255] mt-0.5">
                  Logged sessions from the past 24 hours
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/translator')}
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#BC6C4C] hover:underline cursor-pointer font-medium"
              >
                Live Session →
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
          <div className="lg:col-span-4 atelier-panel p-6 sm:p-7 rounded-3xl flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                  Daily Gesture Study
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#3F6E51] bg-[#3F6E51]/10 border border-[#3F6E51]/25 px-2.5 py-0.5 rounded-full">
                  Intermediate
                </span>
              </div>

              <h3 className="font-display text-xl font-semibold text-[#573D32]">
                ASL Sign: “Thank You”
              </h3>
              <p className="text-xs text-[#7C6255] leading-relaxed">
                Place the fingertips of your dominant hand near your chin, then move your hand forward and down toward the listener with palm facing upward.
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
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#D4A373]" /> Practice Ready
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/translator')}
              className="w-full py-3.5 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.45)] font-medium text-xs tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer"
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
