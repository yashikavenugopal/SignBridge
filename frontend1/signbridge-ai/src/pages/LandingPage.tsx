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

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeGesture, setActiveGesture] = useState('Thank You');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const gestures = [
    {
      name: 'Thank You',
      translation: 'Thank you very much for your assistance!',
      confidence: '99.8%',
      code: '01',
    },
    {
      name: 'Hello / Welcome',
      translation: 'Hello! Welcome to our community center.',
      confidence: '99.5%',
      code: '02',
    },
    {
      name: 'Need Water',
      translation: 'Could I please have a glass of water?',
      confidence: '98.9%',
      code: '03',
    },
    {
      name: 'Medical Help',
      translation: 'I need urgent medical attention immediately.',
      confidence: '99.9%',
      code: '04',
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
      {/* ── HERO SECTION: OBSIDIAN ATELIER ──────────────────────────────── */}
      <section className="relative overflow-hidden pt-10 pb-20 lg:pt-16 lg:pb-28 architectural-grid border-b border-white/[0.08]">
        {/* Subtle ambient warmth — disciplined, never neon */}
        <div
          aria-hidden="true"
          className="absolute -top-32 right-0 w-[520px] h-[520px] bg-[#D4A874]/[0.07] rounded-full blur-[150px] pointer-events-none"
        />

        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Editorial Copy Column */}
            <div className="lg:col-span-7 space-y-7 text-center lg:text-left">
              <Reveal delay={0.02}>
                <SectionEyebrow
                  index="00"
                  label="Assistive Vision & Gesture Intelligence"
                />
              </Reveal>

              <Reveal delay={0.08}>
                <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.25rem] font-semibold tracking-[-0.035em] text-[#F5F4F0] leading-[1.03]">
                  Bridging Silence{' '}
                  <span className="block font-serif-editorial italic font-normal text-[#E8C9A1] tracking-[-0.015em]">
                    &amp; Sound in Real Time.
                  </span>
                </h1>
              </Reveal>

              <Reveal delay={0.14}>
                <p className="text-base sm:text-lg text-[#A19FA8] max-w-xl mx-auto lg:mx-0 leading-relaxed font-normal">
                  SignBridge AI translates hand gestures into natural spoken voice, builds fluent sentences from sign streams, narrates physical surroundings, and broadcasts critical SOS alerts — engineered for Deaf and Hard-of-Hearing autonomy.
                </p>
              </Reveal>

              <Reveal delay={0.2}>
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                  <button
                    onClick={() => navigate('/translator')}
                    className="w-full sm:w-auto px-7 py-4 rounded-full bg-[#F5F4F0] hover:bg-[#D4A874] text-[#0B0B0D] font-medium text-sm tracking-wide transition-colors flex items-center justify-center gap-2.5 cursor-pointer group"
                  >
                    <Hand className="w-4 h-4" />
                    <span>Launch Sign Translator</span>
                    <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>

                  <button
                    onClick={() => navigate('/dashboard')}
                    className="w-full sm:w-auto px-7 py-4 rounded-full bg-transparent border border-white/15 hover:border-[#D4A874]/60 text-[#F5F4F0] font-medium text-sm tracking-wide transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <span>Explore Accessibility Hub</span>
                    <ArrowRight className="w-4 h-4 text-[#D4A874]" />
                  </button>
                </div>
              </Reveal>

              {/* Hairline Architectural Telemetry Row */}
              <Reveal delay={0.26}>
                <div className="grid grid-cols-3 gap-6 pt-8 border-t border-white/[0.09] max-w-lg mx-auto lg:mx-0 text-left">
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F4F0] tracking-tight">
                      &lt; 15<span className="text-[#D4A874] text-lg ml-0.5">ms</span>
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A19FA8] mt-1">
                      Landmark Latency
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F4F0] tracking-tight">
                      99.4<span className="text-[#38BDF8] text-lg ml-0.5">%</span>
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A19FA8] mt-1">
                      ResNet18 Precision
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F4F0] tracking-tight">
                      Zero
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A19FA8] mt-1">
                      Video Stored
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>

            {/* Right Interactive Sculptural Frame */}
            <Reveal delay={0.16} className="lg:col-span-5">
              <div className="atelier-panel rounded-3xl overflow-hidden">
                {/* Frame Header */}
                <div className="px-5 py-3.5 bg-[#0E0E11] border-b border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#F5F4F0]">
                      Optical Studio Preview
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D4A874] border border-[#D4A874]/30 px-2.5 py-0.5 rounded-full">
                    21-Point Mesh
                  </span>
                </div>

                {/* Camera Preview Viewport */}
                <div className="relative h-72 sm:h-80 bg-[#08080A] overflow-hidden group">
                  <img
                    src={IMAGES.heroBanner}
                    alt="Sign Language Recognition Visual Preview"
                    className="w-full h-full object-cover opacity-80 group-hover:scale-[1.03] transition-transform duration-700"
                    referrerPolicy="no-referrer"
                  />
                  <div className="scanning-line" />

                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/25 to-transparent flex flex-col justify-end p-5">
                    <div className="atelier-glass p-4 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#D4A874]">
                          Phrase {selectedGestureObj.code} — Detected
                        </span>
                        <span className="font-mono text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/25">
                          {selectedGestureObj.confidence}
                        </span>
                      </div>
                      <p className="font-display text-base font-medium text-[#F5F4F0] leading-snug">
                        “{selectedGestureObj.translation}”
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          onClick={() =>
                            handlePlayAudio(selectedGestureObj.translation)
                          }
                          aria-label={`Play spoken preview for ${selectedGestureObj.name}`}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                            isPlayingAudio
                              ? 'bg-[#D4A874] text-[#0B0B0D]'
                              : 'bg-white/10 text-[#F5F4F0] hover:bg-[#D4A874] hover:text-[#0B0B0D]'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isPlayingAudio ? 'Speaking...' : 'Play Voice'}</span>
                        </button>
                        <span className="font-mono text-[10px] text-[#A19FA8]">
                          Web Speech Synthesis
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Gesture Switcher Grid */}
                <div className="p-3 bg-[#101013] border-t border-white/[0.08] grid grid-cols-2 gap-2">
                  {gestures.map((g) => (
                    <button
                      key={g.name}
                      onClick={() => setActiveGesture(g.name)}
                      className={`px-3.5 py-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                        activeGesture === g.name
                          ? 'bg-[#1D1D22] border-[#D4A874]/60 text-[#F5F4F0]'
                          : 'bg-white/[0.02] border-white/[0.06] text-[#A19FA8] hover:border-white/15 hover:text-[#F5F4F0]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#F5F4F0]">
                          {g.name}
                        </span>
                        <span className="font-mono text-[10px] text-[#D4A874]">
                          {g.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A19FA8]/80 truncate mt-0.5">
                        {g.translation}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── ALABASTER EDITORIAL STATEMENT BAND (FUORIPISTA CONTRAST) ───── */}
      <section
        id="accessibility"
        className="bg-[#F3EFE8] text-[#121215] py-20 lg:py-28 architectural-grid-light border-b border-[#121215]/10"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <Reveal className="lg:col-span-5 space-y-5">
              <SectionEyebrow
                index="01"
                label="Design Philosophy"
                light
              />
              <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[#121215]">
                Precision engineering{' '}
                <span className="font-serif-editorial italic font-normal text-[#8C6239]">
                  shaped for human dignity.
                </span>
              </h2>
              <p className="text-sm sm:text-base text-[#52504C] leading-relaxed">
                Assistive technology shouldn’t feel clinical or experimental. SignBridge AI pairs sub-frame MediaPipe skeletal geometry with calibrated neural classification — giving Deaf and Hard-of-Hearing individuals an effortless, calm, and reliable voice in any environment.
              </p>
            </Reveal>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  icon: Cpu,
                  num: 'A',
                  title: 'Dual-Engine Recognition',
                  copy: 'Combines 63-float wrist-normalized RandomForest vectors for word signs with Hugging Face ResNet18 CNN imagery for A–Z fingerspelling.',
                },
                {
                  icon: Radio,
                  num: 'B',
                  title: 'Anti-Hallucination Buffer',
                  copy: 'Minimum 0.45 confidence gating and a 6-frame stability buffer prevent erratic predictions when hands enter or exit frame.',
                },
                {
                  icon: Sparkles,
                  num: 'C',
                  title: 'Contextual Sentence Craft',
                  copy: 'Gemini AI reconstructs raw sign sequences into natural, grammatically complete spoken sentences with one click.',
                },
                {
                  icon: Lock,
                  num: 'D',
                  title: 'Zero-Retention Privacy',
                  copy: 'All spatial hand tracking runs directly in memory on your device — no webcam video streams are ever archived.',
                },
              ].map((item, idx) => (
                <Reveal key={item.num} delay={idx * 0.06}>
                  <div className="p-6 rounded-2xl bg-[#EAE4DA]/75 border border-[#121215]/10 h-full flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#8C6239]">
                        Principle {item.num}
                      </span>
                      <item.icon className="w-4 h-4 text-[#121215]/70" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#121215]">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#52504C] leading-relaxed mt-2">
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
        className="py-20 lg:py-28 bg-[#0E0E11] border-b border-white/[0.08]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14 pb-8 border-b border-white/[0.08]">
            <Reveal className="space-y-4 max-w-2xl">
              <SectionEyebrow index="02" label="Integrated Suite" />
              <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#F5F4F0]">
                Five Specialized Modules.{' '}
                <span className="font-serif-editorial italic font-normal text-[#E8C9A1]">
                  One Cohesive Studio.
                </span>
              </h2>
            </Reveal>
            <Reveal delay={0.08}>
              <p className="text-sm text-[#A19FA8] max-w-sm">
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
                className="atelier-card text-left w-full h-full p-8 rounded-3xl flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4A874]">
                      01 / Live Translation
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-3 py-1 rounded-full bg-[#D4A874]/10 text-[#D4A874] border border-[#D4A874]/30">
                      Words + A–Z
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#D4A874]">
                    <Hand className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F4F0] group-hover:text-[#D4A874] transition-colors">
                      Dual-Mode Sign Language Translator
                    </h3>
                    <p className="text-sm text-[#A19FA8] leading-relaxed mt-3 max-w-xl">
                      Switch seamlessly between multi-word gestures and single-letter ASL fingerspelling. Built-in 6-frame stability filtering and Gemini AI sentence reconstruction deliver fluid spoken output.
                    </p>
                  </div>
                </div>
                <div className="pt-8 mt-6 border-t border-white/[0.08] flex items-center justify-between font-mono text-xs uppercase tracking-[0.16em] text-[#F5F4F0] group-hover:text-[#D4A874] transition-colors">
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
                className="atelier-card text-left w-full h-full p-8 rounded-3xl flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#D4A874]">
                      02 / Personalization
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-3 py-1 rounded-full bg-white/[0.04] text-[#A19FA8] border border-white/10">
                      Custom ML
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-[#E8C9A1]">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-[#F5F4F0] group-hover:text-[#D4A874] transition-colors">
                      Interactive Sign Trainer
                    </h3>
                    <p className="text-sm text-[#A19FA8] leading-relaxed mt-3">
                      Capture 63-dimensional landmark samples directly from your webcam and train personalized word signs or letter shapes in seconds.
                    </p>
                  </div>
                </div>
                <div className="pt-8 mt-6 border-t border-white/[0.08] flex items-center justify-between font-mono text-xs uppercase tracking-[0.16em] text-[#F5F4F0] group-hover:text-[#D4A874] transition-colors">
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
                className="atelier-card text-left w-full h-full p-7 rounded-3xl flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#38BDF8]">
                      03 / Dialogue
                    </span>
                    <MessageSquareText className="w-5 h-5 text-[#38BDF8]" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F5F4F0] group-hover:text-[#38BDF8] transition-colors">
                    Two-Way Conversation
                  </h3>
                  <p className="text-xs sm:text-sm text-[#A19FA8] leading-relaxed">
                    Continuous live speech transcription for Deaf participants paired with instant Text-to-Speech replies and clinical or daily quick-cards.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-white/[0.08] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#38BDF8]">
                  <span>Start Dialogue</span>
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </button>
            </Reveal>

            {/* Vision */}
            <Reveal delay={0.14} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => navigate('/vision')}
                className="atelier-card text-left w-full h-full p-7 rounded-3xl flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-emerald-400">
                      04 / Spatial AI
                    </span>
                    <Eye className="w-5 h-5 text-emerald-400" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F5F4F0] group-hover:text-emerald-400 transition-colors">
                    Vision Assistant
                  </h3>
                  <p className="text-xs sm:text-sm text-[#A19FA8] leading-relaxed">
                    Captures room snapshots and narrates doorways, obstacles, and directional cues via Gemini Vision AI with audio readout.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-white/[0.08] flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-emerald-400">
                  <span>Scan Surroundings</span>
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </button>
            </Reveal>

            {/* Emergency */}
            <Reveal delay={0.18} className="lg:col-span-4">
              <button
                type="button"
                onClick={() => navigate('/emergency')}
                className="atelier-card text-left w-full h-full p-7 rounded-3xl border-red-500/25 hover:border-red-500/60 bg-red-950/[0.14] flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-red-400">
                      05 / Critical SOS
                    </span>
                    <ShieldAlert className="w-5 h-5 text-red-400" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#F5F4F0] group-hover:text-red-300 transition-colors">
                    Emergency Assistance
                  </h3>
                  <p className="text-xs sm:text-sm text-[#A19FA8] leading-relaxed">
                    One-tap SOS trigger with haptic feedback, GPS coordinates, pre-configured contacts, and high-contrast responder cards.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-red-500/20 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-red-300">
                  <span>Open Emergency SOS</span>
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </button>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── ARCHITECTURE PIPELINE ───────────────────────────────────────── */}
      <section id="how-it-works" className="py-20 lg:py-28 bg-[#0B0B0D] border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <Reveal className="max-w-2xl space-y-4 mb-14">
            <SectionEyebrow index="03" label="Pipeline Architecture" />
            <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#F5F4F0]">
              From optical frame to spoken clarity in three stages.
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                tag: 'MediaPipe Hands',
                title: '21-Point Spatial Normalization',
                desc: 'Extracts 3D knuckle coordinates at 60 FPS and normalizes relative to wrist origin and middle-finger scale so recognition stays invariant to camera distance.',
              },
              {
                step: '02',
                tag: 'RandomForest + ResNet18 + Gemini',
                title: 'Calibrated Neural Inference',
                desc: 'Routes word signs through Scikit-Learn and ASL letters through PyTorch ResNet18, then reconstructs fluent sentences via Gemini AI.',
              },
              {
                step: '03',
                tag: 'Web Speech Synthesis',
                title: 'Immediate Voice Readout',
                desc: 'Voice-guarded browser TTS converts confirmed signs and typed replies into clear, responsive audio across speakers and hearing aids.',
              },
            ].map((item, idx) => (
              <Reveal key={item.step} delay={idx * 0.08}>
                <div className="atelier-panel p-8 rounded-3xl h-full flex flex-col justify-between space-y-6">
                  <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
                    <span className="font-display text-3xl font-semibold text-[#D4A874]">
                      {item.step}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A19FA8]">
                      {item.tag}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    <h3 className="font-display text-xl font-semibold text-[#F5F4F0]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#A19FA8] leading-relaxed">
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
      <section className="py-24 bg-[#111114]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 text-center space-y-7">
          <Reveal>
            <SectionEyebrow index="04" label="Begin Now" />
          </Reveal>
          <Reveal delay={0.06}>
            <h2 className="font-display text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-[#F5F4F0]">
              Ready to experience{' '}
              <span className="font-serif-editorial italic font-normal text-[#E8C9A1]">
                effortless communication?
              </span>
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="text-sm sm:text-base text-[#A19FA8] max-w-xl mx-auto leading-relaxed">
              Open the live camera translator, train custom vocabulary, or explore two-way voice transcription directly in your browser.
            </p>
          </Reveal>
          <Reveal delay={0.18}>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2">
              <button
                onClick={() => navigate('/translator')}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#F5F4F0] hover:bg-[#D4A874] text-[#0B0B0D] font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Start Translation</span>
              </button>
              <button
                onClick={() => navigate('/emergency')}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-red-500/15 border border-red-500/40 text-red-300 hover:bg-red-500/25 font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-red-400" />
                <span>Emergency SOS</span>
              </button>
            </div>
          </Reveal>
        </div>
      </section>
    </MainLayout>
  );
};
