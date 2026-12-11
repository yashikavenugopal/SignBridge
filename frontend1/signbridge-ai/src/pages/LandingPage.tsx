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
      {/* ── HERO SECTION: WARM LINEN ATELIER ──────────────────────────────── */}
      <section className="relative overflow-hidden pt-10 pb-20 lg:pt-16 lg:pb-28 bg-[#FAF3E8] architectural-grid border-b border-[#573D32]/10">
        {/* Subtle ambient terracotta & camel warmth */}
        <div
          aria-hidden="true"
          className="absolute -top-32 right-0 w-[540px] h-[540px] bg-[#D4A373]/22 rounded-full blur-[150px] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-0 -left-24 w-[380px] h-[380px] bg-[#BC6C4C]/10 rounded-full blur-[130px] pointer-events-none"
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
                <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.25rem] font-semibold tracking-[-0.035em] text-[#573D32] leading-[1.03]">
                  Bridging Silence{' '}
                  <span className="block font-serif-editorial italic font-normal text-[#BC6C4C] tracking-[-0.015em]">
                    &amp; Sound in Real Time.
                  </span>
                </h1>
              </Reveal>

              <Reveal delay={0.14}>
                <p className="text-base sm:text-lg text-[#7C6255] max-w-xl mx-auto lg:mx-0 leading-relaxed font-normal">
                  SignBridge AI translates hand gestures into natural spoken voice, builds fluent sentences from sign streams, narrates physical surroundings, and broadcasts critical SOS alerts — engineered for Deaf and Hard-of-Hearing autonomy.
                </p>
              </Reveal>

              <Reveal delay={0.2}>
                <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-2">
                  <button
                    onClick={() => navigate('/translator')}
                    className="w-full sm:w-auto px-7 py-4 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_12px_26px_-10px_rgba(188,108,76,0.55)] font-medium text-sm tracking-wide transition-all flex items-center justify-center gap-2.5 cursor-pointer group"
                  >
                    <Hand className="w-4 h-4" />
                    <span>Launch Sign Translator</span>
                    <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>

                  <button
                    onClick={() => navigate('/dashboard')}
                    className="w-full sm:w-auto px-7 py-4 rounded-full bg-[#FDF9F2] border border-[#573D32]/18 hover:border-[#BC6C4C] hover:bg-[#EADBC8]/50 text-[#573D32] font-medium text-sm tracking-wide transition-all flex items-center justify-center gap-2.5 cursor-pointer shadow-2xs"
                  >
                    <span>Explore Accessibility Hub</span>
                    <ArrowRight className="w-4 h-4 text-[#BC6C4C]" />
                  </button>
                </div>
              </Reveal>

              {/* Hairline Architectural Telemetry Row */}
              <Reveal delay={0.26}>
                <div className="grid grid-cols-3 gap-6 pt-8 border-t border-[#573D32]/12 max-w-lg mx-auto lg:mx-0 text-left">
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-semibold text-[#573D32] tracking-tight">
                      &lt; 15<span className="text-[#BC6C4C] text-lg ml-0.5">ms</span>
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255] mt-1">
                      Landmark Latency
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-semibold text-[#573D32] tracking-tight">
                      99.4<span className="text-[#D4A373] text-lg ml-0.5">%</span>
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255] mt-1">
                      ResNet18 Precision
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-semibold text-[#573D32] tracking-tight">
                      Zero
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255] mt-1">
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
                <div className="px-5 py-3.5 bg-[#EADBC8]/70 border-b border-[#573D32]/10 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-[#3F6E51] animate-pulse" />
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#573D32] font-medium">
                      Optical Studio Preview
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#BC6C4C] bg-[#FAF3E8] border border-[#D4A373]/50 px-2.5 py-0.5 rounded-full">
                    21-Point Mesh
                  </span>
                </div>

                {/* Camera Preview Viewport */}
                <div className="relative h-72 sm:h-80 bg-[#2C1E18] overflow-hidden group">
                  <img
                    src={IMAGES.heroBanner}
                    alt="Sign Language Recognition Visual Preview"
                    className="w-full h-full object-cover opacity-85 group-hover:scale-[1.03] transition-transform duration-700"
                    referrerPolicy="no-referrer"
                  />
                  <div className="scanning-line" />

                  <div className="absolute inset-0 bg-gradient-to-t from-[#2C1E18]/75 via-[#2C1E18]/15 to-transparent flex flex-col justify-end p-5">
                    <div className="atelier-glass p-4 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                          Phrase {selectedGestureObj.code} — Detected
                        </span>
                        <span className="font-mono text-[10px] text-[#3F6E51] bg-[#3F6E51]/12 px-2 py-0.5 rounded-full border border-[#3F6E51]/25 font-medium">
                          {selectedGestureObj.confidence}
                        </span>
                      </div>
                      <p className="font-display text-base font-medium text-[#573D32] leading-snug">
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
                              ? 'bg-[#573D32] text-[#FAF3E8]'
                              : 'bg-[#BC6C4C] text-[#FAF3E8] hover:bg-[#A65A3C]'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isPlayingAudio ? 'Speaking...' : 'Play Voice'}</span>
                        </button>
                        <span className="font-mono text-[10px] text-[#7C6255]">
                          Web Speech Synthesis
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Gesture Switcher Grid */}
                <div className="p-3 bg-[#F3E8D8]/90 border-t border-[#573D32]/10 grid grid-cols-2 gap-2">
                  {gestures.map((g) => (
                    <button
                      key={g.name}
                      onClick={() => setActiveGesture(g.name)}
                      className={`px-3.5 py-2.5 rounded-xl text-left transition-all cursor-pointer border ${
                        activeGesture === g.name
                          ? 'bg-[#FAF3E8] border-[#BC6C4C] text-[#573D32] shadow-xs'
                          : 'bg-[#FDF9F2]/55 border-[#573D32]/10 text-[#7C6255] hover:border-[#D4A373] hover:text-[#573D32]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#573D32]">
                          {g.name}
                        </span>
                        <span className="font-mono text-[10px] text-[#BC6C4C] font-semibold">
                          {g.code}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#7C6255] truncate mt-0.5">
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

      {/* ── SAND EDITORIAL STATEMENT BAND ─────────────────────────────────── */}
      <section
        id="accessibility"
        className="bg-[#EADBC8]/75 text-[#573D32] py-20 lg:py-28 architectural-grid-light border-b border-[#573D32]/12"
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
              <p className="text-sm sm:text-base text-[#6B5144] leading-relaxed">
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
                  <div className="p-6 rounded-2xl bg-[#FAF3E8]/92 border border-[#573D32]/12 shadow-[0_10px_28px_-20px_rgba(87,61,50,0.16)] h-full flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#BC6C4C] font-semibold">
                        Principle {item.num}
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-[#EADBC8]/70 flex items-center justify-center text-[#573D32]">
                        <item.icon className="w-4 h-4" />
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
        className="py-20 lg:py-28 bg-[#FAF3E8] border-b border-[#573D32]/10"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14 pb-8 border-b border-[#573D32]/10">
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
              <p className="text-sm text-[#7C6255] max-w-sm">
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
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#BC6C4C] font-semibold">
                      01 / Live Translation
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-3 py-1 rounded-full bg-[#BC6C4C]/10 text-[#BC6C4C] border border-[#BC6C4C]/25">
                      Words + A–Z
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#EADBC8]/70 border border-[#D4A373]/45 flex items-center justify-center text-[#BC6C4C]">
                    <Hand className="w-6 h-6" />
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
                <div className="pt-8 mt-6 border-t border-[#573D32]/10 flex items-center justify-between font-mono text-xs uppercase tracking-[0.16em] text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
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
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9C5236] font-semibold">
                      02 / Personalization
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-widest px-3 py-1 rounded-full bg-[#EADBC8]/70 text-[#7C6255] border border-[#573D32]/12">
                      Custom ML
                    </span>
                  </div>
                  <div className="w-12 h-12 rounded-2xl bg-[#EADBC8]/70 border border-[#D4A373]/45 flex items-center justify-center text-[#9C5236]">
                    <Sparkles className="w-6 h-6" />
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
                <div className="pt-8 mt-6 border-t border-[#573D32]/10 flex items-center justify-between font-mono text-xs uppercase tracking-[0.16em] text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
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
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#8C5A3C] font-semibold">
                      03 / Dialogue
                    </span>
                    <MessageSquareText className="w-5 h-5 text-[#8C5A3C]" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#BC6C4C] transition-colors">
                    Two-Way Conversation
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                    Continuous live speech transcription for Deaf participants paired with instant Text-to-Speech replies and clinical or daily quick-cards.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-[#573D32]/10 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#8C5A3C] group-hover:text-[#BC6C4C]">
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
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#3F6E51] font-semibold">
                      04 / Spatial AI
                    </span>
                    <Eye className="w-5 h-5 text-[#3F6E51]" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#3F6E51] transition-colors">
                    Vision Assistant
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                    Captures room snapshots and narrates doorways, obstacles, and directional cues via Gemini Vision AI with audio readout.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-[#573D32]/10 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#3F6E51]">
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
                className="atelier-card text-left w-full h-full p-7 rounded-3xl border-[#B83B33]/25 hover:border-[#B83B33]/55 bg-[#F8EAE5]/90 flex flex-col justify-between group cursor-pointer"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9E2A22] font-semibold">
                      05 / Critical SOS
                    </span>
                    <ShieldAlert className="w-5 h-5 text-[#B83B33]" />
                  </div>
                  <h3 className="font-display text-xl font-semibold text-[#573D32] group-hover:text-[#9E2A22] transition-colors">
                    Emergency Assistance
                  </h3>
                  <p className="text-xs sm:text-sm text-[#7C6255] leading-relaxed">
                    One-tap SOS trigger with haptic feedback, GPS coordinates, pre-configured contacts, and high-contrast responder cards.
                  </p>
                </div>
                <div className="pt-6 mt-5 border-t border-[#B83B33]/15 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.16em] text-[#9E2A22]">
                  <span>Open Emergency SOS</span>
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </button>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── ARCHITECTURE PIPELINE ───────────────────────────────────────── */}
      <section id="how-it-works" className="py-20 lg:py-28 bg-[#F3E8D8]/75 border-b border-[#573D32]/10">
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
                  <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                    <span className="font-display text-3xl font-semibold text-[#BC6C4C]">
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
      <section className="py-24 bg-[#FAF3E8] relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 mx-auto w-[480px] h-[240px] bg-[#D4A373]/18 rounded-full blur-[120px] pointer-events-none"
        />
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
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_12px_26px_-10px_rgba(188,108,76,0.55)] font-medium text-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                <span>Start Translation</span>
              </button>
              <button
                onClick={() => navigate('/emergency')}
                className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#B83B33]/10 border border-[#B83B33]/35 text-[#9E2A22] hover:bg-[#B83B33]/18 font-medium text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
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
