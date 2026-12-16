import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import {
  Hand,
  MessageSquareText,
  Eye,
  ShieldAlert,
  ArrowUpRight,
  Volume2,
  BookOpen,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { speak } from '../utils/tts';
import { Reveal, SectionEyebrow } from '../components/MotionPrimitives';
import { API_BASE_URL } from '../config';
import { useDialect } from '../context/DialectContext';

interface ConversationEntry {
  id: number;
  sender: string;
  mode: string;
  dialect: string;
  raw_text: string;
  created_at: string;
}

interface TrainerSummary {
  total_signs_practiced: number;
  learned_signs_count: number;
  total_attempts: number;
  total_matches: number;
}

interface DictionaryStats {
  total_signs: number;
  recognition_supported_signs: number;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { dialect, voiceLang } = useDialect();

  const [loading, setLoading] = useState(true);
  const [backendOnline, setBackendOnline] = useState(true);
  const [recentMessages, setRecentMessages] = useState<ConversationEntry[]>([]);
  const [trainerSummary, setTrainerSummary] = useState<TrainerSummary | null>(null);
  const [dictStats, setDictStats] = useState<DictionaryStats | null>(null);
  const [trainedClassCount, setTrainedClassCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setLoading(true);
      try {
        const [convRes, progRes, dictRes, gRes] = await Promise.all([
          fetch(`${API_BASE_URL}/conversation/history?session_id=live-conversation-default`).then((r) =>
            r.ok ? r.json() : null
          ).catch(() => null),
          fetch(`${API_BASE_URL}/isl-trainer/progress`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`${API_BASE_URL}/isl-dictionary/stats`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`${API_BASE_URL}/gesture-status`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!active) return;
        const anyOnline = Boolean(convRes || progRes || dictRes || gRes);
        setBackendOnline(anyOnline);
        if (convRes?.messages) {
          setRecentMessages([...convRes.messages].slice(-5).reverse());
        }
        if (progRes?.summary) {
          setTrainerSummary(progRes.summary);
        }
        if (dictRes) {
          setDictStats(dictRes);
        }
        if (Array.isArray(gRes?.classes)) {
          setTrainedClassCount(gRes.classes.length);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const quickWorkflows = [
    {
      title: 'Two-Way Conversation',
      subtitle: 'Live sign + speech conversation turns',
      path: '/conversation',
      icon: MessageSquareText,
    },
    {
      title: 'Live Sign Translator',
      subtitle: 'Camera words, letters & Speech → Sign',
      path: '/translator',
      icon: Hand,
    },
    {
      title: 'ISL Sign Dictionary',
      subtitle: dictStats ? `${dictStats.total_signs} cataloged ISL entries` : 'Search 14 ISL categories',
      path: '/dictionary',
      icon: BookOpen,
    },
  ];

  const workspaceDirectory = [
    {
      path: '/conversation',
      title: 'Two-Way Conversation',
      desc: 'Live Deaf-hearing turn taking combining camera recognition with Speech-to-ISL visuals.',
      icon: MessageSquareText,
    },
    {
      path: '/translator',
      title: 'Sign Translator',
      desc: 'Continuous gesture recognition, English sentence construction, speech output, and Speech-to-Sign.',
      icon: Hand,
    },
    {
      path: '/sign-trainer',
      title: 'Sign Trainer & Custom Gestures',
      desc: 'Record static or dynamic samples, practice verified ISL poses, and review corrections.',
      icon: Sparkles,
    },
    {
      path: '/dictionary',
      title: 'ISL Sign Dictionary',
      desc: 'Browse attributed ISLRTC & INCLUDE signs across 14 categories or import custom batches.',
      icon: BookOpen,
    },
    {
      path: '/vision',
      title: 'Vision Assistant',
      desc: 'Local COCO obstacle detection, left/centre/right corridor estimation, and spoken path guidance.',
      icon: Eye,
    },
    {
      path: '/emergency',
      title: 'Emergency SOS',
      desc: 'High-contrast responder cards, live GPS check, and direct saved contact actions.',
      icon: ShieldAlert,
    },
  ];

  return (
    <AppLayout
      title="Accessibility Hub"
      description="Live workspace overview connected to your SignBridge models, conversation log, and ISL dictionary."
    >
      <div className="space-y-8">
        {/* Hero Editorial Welcome & Quick Launch */}
        <Reveal>
          <section className="atelier-panel rounded-3xl p-6 sm:p-8 lg:p-10 relative overflow-hidden">
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <SectionEyebrow index="01" label={dialect} />

                <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.7rem] font-semibold text-[#573D32] tracking-[-0.03em] leading-[1.08]">
                  Communicate{' '}
                  <span className="font-serif-editorial italic font-normal text-[#BC6C4C]">
                    without barriers.
                  </span>
                </h2>

                <p className="text-sm sm:text-[15px] text-[#6D5448] leading-[1.7] max-w-xl">
                  Start a live two-way conversation, train persistent custom signs in your local model, explore the 14-category ISL dictionary, or run real-time obstacle guidance.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/conversation')}
                    className="px-6 py-3 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.5)] text-xs font-semibold tracking-wide transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    <span>Open Two-Way Conversation</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate('/translator')}
                    className="px-5 py-3 rounded-full bg-[#FAF3E8] border border-[#573D32]/15 hover:border-[#BC6C4C] text-[#573D32] text-xs font-medium transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <Hand className="w-4 h-4 text-[#BC6C4C]" />
                    <span>Launch Sign Translator</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#FAF3E8]/92 border border-[#573D32]/[0.09] p-4 sm:p-5 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between px-1 pb-2 border-b border-[#573D32]/[0.08]">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                      Direct Studio Entry
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-[10px] ${
                        backendOnline ? 'text-[#344E41]' : 'text-[#9E2A22]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          backendOnline ? 'bg-[#344E41]' : 'bg-[#B83B33]'
                        }`}
                      />
                      {backendOnline
                        ? `${trainedClassCount ?? '—'} Classes Ready`
                        : 'Backend Offline'}
                    </span>
                  </div>

                  <div className="divide-y divide-[#573D32]/[0.07]">
                    {quickWorkflows.map((wf) => (
                      <Link
                        key={wf.path}
                        to={wf.path}
                        className="py-3 px-2 rounded-xl hover:bg-[#EADBC8]/45 transition-colors flex items-center justify-between gap-3 group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-[#EADBC8]/75 border border-[#D4A373]/35 flex items-center justify-center text-[#BC6C4C] shrink-0">
                            <wf.icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#573D32] group-hover:text-[#BC6C4C] truncate">
                              {wf.title}
                            </div>
                            <div className="text-[11px] text-[#6D5448] truncate">{wf.subtitle}</div>
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-[#7C6255] group-hover:text-[#BC6C4C] shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </Reveal>

        {/* Live Session Data Row (Real Backend Progress + Conversation Log) */}
        <section aria-label="Live Workspace Activity" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Real Conversation History */}
          <div className="lg:col-span-7 atelier-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#573D32]">
                Recent Conversation Turns
              </h2>
              <Link
                to="/conversation"
                className="text-xs font-semibold text-[#BC6C4C] hover:underline flex items-center gap-1"
              >
                <span>Open Conversation</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-[#7C6255]">
                <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-2 text-[#BC6C4C]" />
                Fetching conversation log...
              </div>
            ) : recentMessages.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#EADBC8]/40 border border-[#D4A373]/30 text-xs text-[#6D5448] space-y-2">
                <p className="font-semibold text-[#573D32]">No saved conversation turns yet</p>
                <p>
                  Messages exchanged in Two-Way Conversation appear here automatically so you can review or replay them aloud.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="p-3.5 rounded-2xl bg-[#FAF3E8]/90 border border-[#573D32]/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[#7C6255]">
                        <span className="font-semibold text-[#BC6C4C]">{msg.sender}</span>
                        <span>·</span>
                        <span>{msg.mode}</span>
                      </div>
                      <p className="text-sm text-[#573D32] font-medium mt-0.5 truncate">{msg.raw_text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speak(msg.raw_text, { lang: voiceLang })}
                      aria-label={`Speak message: ${msg.raw_text}`}
                      className="p-2 rounded-full bg-[#EADBC8]/70 hover:bg-[#BC6C4C] text-[#573D32] hover:text-[#FAF3E8] transition-colors shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Real Trainer & Dictionary Summary */}
          <div className="lg:col-span-5 atelier-panel p-6 rounded-3xl flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-[#573D32]">
                  ISL Practice &amp; Lexicon
                </h2>
                <Link
                  to="/sign-trainer"
                  className="text-xs font-semibold text-[#BC6C4C] hover:underline"
                >
                  Open Trainer
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/10">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C6255]">
                    Signs Learned
                  </span>
                  <p className="font-display text-2xl font-semibold text-[#344E41] mt-1">
                    {trainerSummary ? trainerSummary.learned_signs_count : 0}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FAF3E8] border border-[#573D32]/10">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C6255]">
                    ISL Catalog
                  </span>
                  <p className="font-display text-2xl font-semibold text-[#573D32] mt-1">
                    {dictStats ? dictStats.total_signs : '—'}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#6D5448] leading-relaxed">
                {trainerSummary && trainerSummary.total_attempts > 0
                  ? `${trainerSummary.total_matches} matched attempts out of ${trainerSummary.total_attempts} webcam practice checks.`
                  : 'Practice verified ISL signs with real 21-point hand landmark geometry feedback in ISL Sign Trainer.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                to="/sign-trainer"
                className="flex-1 text-center py-2.5 px-4 rounded-full bg-[#573D32] text-[#FAF3E8] text-xs font-semibold hover:bg-[#432E25] transition-colors"
              >
                Practice Signs
              </Link>
              <Link
                to="/dictionary"
                className="flex-1 text-center py-2.5 px-4 rounded-full bg-[#EADBC8] text-[#573D32] text-xs font-semibold hover:bg-[#DEC8AD] transition-colors"
              >
                Browse Dictionary
              </Link>
            </div>
          </div>
        </section>

        {/* Clean Workspace Directory */}
        <section aria-label="Workspace Modules Directory" className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#573D32]">All Studio Tools</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {workspaceDirectory.map((mod) => (
              <Link
                key={mod.path}
                to={mod.path}
                className="atelier-panel p-5 rounded-2xl hover:border-[#BC6C4C]/45 transition-all group flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EADBC8]/70 flex items-center justify-center text-[#BC6C4C] shrink-0">
                    <mod.icon className="w-5 h-5" />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#7C6255] group-hover:text-[#BC6C4C] transition-colors" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-[#6D5448] mt-1 leading-relaxed">{mod.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppLayout>
  );
};
