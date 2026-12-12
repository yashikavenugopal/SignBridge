import React, { useState } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Globe,
  Volume2,
  ShieldCheck,
  Save,
  Check,
  Cpu,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { Reveal, SectionEyebrow } from '../components/MotionPrimitives';
import { useDialect } from '../context/DialectContext';

export const SettingsPage: React.FC = () => {
  const { dialect, setDialect } = useDialect();
  const [confidenceThreshold, setConfidenceThreshold] = useState('95%');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceSpeed, setVoiceSpeed] = useState('1.0x (Normal)');
  const [haptics, setHaptics] = useState('Medium');
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <AppLayout
      title="Accessibility & System Preferences"
      description="Configure gesture sensitivity, speech synthesis cadence, and privacy parameters."
    >
      {saved && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-2xl bg-[#344E41]/10 border border-[#344E41]/25 text-[#344E41] text-xs font-medium mb-6 flex items-center gap-2.5"
        >
          <Check className="w-4 h-4 text-[#344E41]" />
          <span>Preferences saved. Active translation and speech models updated.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Profile Banner */}
          <Reveal>
            <div className="atelier-panel p-6 sm:p-7 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <img
                  src={IMAGES.userAvatar}
                  alt="Demo User"
                  className="w-16 h-16 rounded-full border-2 border-[#BC6C4C]/55 object-cover"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#573D32]">
                    Demo User
                  </h2>
                  <p className="text-xs text-[#7C6255] mt-0.5">
                    Studio Profile • Active Session
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#EADBC8]/80 text-[#BC6C4C] border border-[#D4A373]/50 font-medium">
                      Verified Profile
                    </span>
                    <span className="font-mono text-[10px] text-[#8C5A3C]">
                      ID: SB-892401
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSave}
                className="px-6 py-3 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.45)] font-medium text-xs tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <Save className="w-4 h-4" />
                <span>Save Preferences</span>
              </button>
            </div>
          </Reveal>

          {/* Sign Language Model Settings */}
          <Reveal delay={0.06}>
            <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                <h3 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-[#BC6C4C]" />
                  <span>Sign Language Engine Preferences</span>
                </h3>
                <SectionEyebrow label="01" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label
                    htmlFor="settings-dialect"
                    className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]"
                  >
                    Default Sign Language Dialect
                  </label>
                  <select
                    id="settings-dialect"
                    value={dialect}
                    onChange={(e) => setDialect(e.target.value)}
                    className="w-full bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-4 py-3 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                  >
                    <option value="Indian Sign Language (ISL)">Indian Sign Language (ISL)</option>
                    <option value="American Sign Language (ASL)">American Sign Language (ASL)</option>
                    <option value="British Sign Language (BSL)">British Sign Language (BSL)</option>
                    <option value="International Sign (ISL)">International Sign (ISL)</option>
                    <option value="Japanese Sign Language (JSL)">Japanese Sign Language (JSL)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="settings-confidence"
                    className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]"
                  >
                    Minimum Confidence Match
                  </label>
                  <select
                    id="settings-confidence"
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(e.target.value)}
                    className="w-full bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-4 py-3 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                  >
                    <option value="90%">90% (Higher Tolerance)</option>
                    <option value="95%">95% (Balanced Default)</option>
                    <option value="98%">98% (Strict Accuracy)</option>
                  </select>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Voice Synthesis Settings */}
          <Reveal delay={0.12}>
            <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                <h3 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2.5">
                  <Volume2 className="w-4 h-4 text-[#344E41]" />
                  <span>Speech Synthesis Preferences</span>
                </h3>
                <SectionEyebrow label="02" />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#FAF3E8]/85 border border-[#573D32]/12">
                  <div>
                    <label
                      htmlFor="settings-autospeak"
                      className="text-sm font-medium text-[#573D32] block cursor-pointer"
                    >
                      Auto-Speak Gesture Translations
                    </label>
                    <p className="text-xs text-[#7C6255] mt-0.5">
                      Automatically convert confirmed sign gestures into voice audio output
                    </p>
                  </div>
                  <input
                    id="settings-autospeak"
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={(e) => setAutoSpeak(e.target.checked)}
                    className="w-5 h-5 accent-[#BC6C4C] cursor-pointer shrink-0"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label
                      htmlFor="settings-speed"
                      className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]"
                    >
                      Speech Speed
                    </label>
                    <select
                      id="settings-speed"
                      value={voiceSpeed}
                      onChange={(e) => setVoiceSpeed(e.target.value)}
                      className="w-full bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-4 py-3 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                    >
                      <option value="0.8x (Slower)">0.8x (Slower)</option>
                      <option value="1.0x (Normal)">1.0x (Normal)</option>
                      <option value="1.2x (Faster)">1.2x (Faster)</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="settings-haptics"
                      className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]"
                    >
                      Haptic Feedback
                    </label>
                    <select
                      id="settings-haptics"
                      value={haptics}
                      onChange={(e) => setHaptics(e.target.value)}
                      className="w-full bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-4 py-3 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                    >
                      <option value="Light">Light Vibration</option>
                      <option value="Medium">Medium Vibration</option>
                      <option value="Strong">Strong Vibration</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-4 space-y-6">
          <Reveal delay={0.08}>
            <div className="atelier-panel p-6 rounded-3xl space-y-4">
              <h3 className="font-display text-sm font-semibold text-[#573D32] flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#BC6C4C]" />
                <span>Hardware Engine Status</span>
              </h3>

              <div className="space-y-2.5 font-mono text-xs">
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">Model Engine</span>
                  <span className="text-[#573D32] font-medium">Gemini 2.5 Flash</span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">Pose Framework</span>
                  <span className="text-[#344E41] font-medium">MediaPipe v0.10</span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">Data Privacy</span>
                  <span className="text-[#BC6C4C] font-medium">Zero-Retention</span>
                </div>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.14}>
            <div className="atelier-panel p-6 rounded-3xl space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#573D32] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#344E41]" />
                <span>Security &amp; Privacy</span>
              </h3>
              <p className="text-xs text-[#7C6255] leading-relaxed">
                Video feeds and microphone streams are processed directly on-device in real time. No raw video footage is ever recorded or stored to external servers.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </AppLayout>
  );
};
