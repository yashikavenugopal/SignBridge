import React, { useState, useEffect } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  Globe,
  Volume2,
  ShieldCheck,
  Save,
  Check,
  Cpu,
  User,
  RotateCcw,
} from 'lucide-react';
import { IMAGES } from '../assets/images';
import { Reveal, SectionEyebrow } from '../components/MotionPrimitives';
import { useDialect } from '../context/DialectContext';
import { API_BASE_URL } from '../config';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from '../utils/settings';
import { speak } from '../utils/tts';

interface LiveSystemStatus {
  backendOnline: boolean;
  landmarkClasses: number | null;
  fingerspellReady: boolean | null;
  visionReady: boolean | null;
}

export const SettingsPage: React.FC = () => {
  const { dialect, setDialect, voiceLang } = useDialect();
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<LiveSystemStatus>({
    backendOnline: false,
    landmarkClasses: null,
    fingerspellReady: null,
    visionReady: null,
  });

  useEffect(() => {
    let active = true;
    const loadSystemStatus = async () => {
      try {
        const [gRes, fRes, vRes] = await Promise.all([
          fetch(`${API_BASE_URL}/gesture-status`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`${API_BASE_URL}/fingerspell/status`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch(`${API_BASE_URL}/vision/status`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);
        if (!active) return;
        setStatus({
          backendOnline: Boolean(gRes || fRes || vRes),
          landmarkClasses: Array.isArray(gRes?.classes) ? gRes.classes.length : null,
          fingerspellReady: typeof fRes?.model_ready === 'boolean' ? fRes.model_ready : null,
          visionReady: typeof vRes?.detector_ready === 'boolean' ? vRes.detector_ready : null,
        });
      } catch {
        if (active) {
          setStatus({ backendOnline: false, landmarkClasses: null, fingerspellReady: null, visionReady: null });
        }
      }
    };
    loadSystemStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = saveSettings(settings);
    setSettings(clean);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  const handleReset = () => {
    const clean = saveSettings(DEFAULT_SETTINGS);
    setSettings(clean);
    setDialect('Indian Sign Language (ISL)');
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <AppLayout
      title="Accessibility & System Preferences"
      description="Persisted recognition thresholds, speech cadence, haptics, and live runtime diagnostics."
    >
      {saved && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-2xl bg-[#344E41]/10 border border-[#344E41]/25 text-[#344E41] text-xs font-medium mb-6 flex items-center gap-2.5"
        >
          <Check className="w-4 h-4 text-[#344E41]" />
          <span>Preferences saved and applied across live recognition, voice synthesis, and SOS haptics.</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Profile Banner */}
          <Reveal>
            <div className="atelier-panel p-6 sm:p-7 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <img
                  src={IMAGES.userAvatar}
                  alt={settings.profileName}
                  className="w-16 h-16 rounded-full border-2 border-[#BC6C4C]/55 object-cover shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <label
                    htmlFor="settings-profile-name"
                    className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255] flex items-center gap-1.5"
                  >
                    <User className="w-3 h-3 text-[#BC6C4C]" /> Display Name
                  </label>
                  <input
                    id="settings-profile-name"
                    type="text"
                    value={settings.profileName}
                    onChange={(e) => setSettings((s) => ({ ...s, profileName: e.target.value }))}
                    maxLength={48}
                    className="w-full max-w-xs px-3.5 py-2 rounded-xl bg-[#FAF3E8] border border-[#573D32]/15 text-sm font-medium text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-3 rounded-full bg-[#FAF3E8] border border-[#573D32]/15 hover:bg-[#EADBC8]/60 text-[#573D32] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="px-6 py-3 rounded-full bg-[#BC6C4C] hover:bg-[#A65A3C] text-[#FAF3E8] shadow-[0_8px_20px_-8px_rgba(188,108,76,0.45)] font-medium text-xs tracking-wide transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Save Preferences</span>
                </button>
              </div>
            </div>
          </Reveal>

          {/* Sign Language Model Settings */}
          <Reveal delay={0.05}>
            <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                <h2 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-[#BC6C4C]" />
                  <span>Sign Language &amp; Recognition Preferences</span>
                </h2>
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
                    <option value="International Sign (IS)">International Sign (IS)</option>
                    <option value="Japanese Sign Language (JSL)">Japanese Sign Language (JSL)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="settings-confidence"
                    className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]"
                  >
                    Minimum Recognition Confidence ({Math.round(settings.confidenceThreshold * 100)}%)
                  </label>
                  <select
                    id="settings-confidence"
                    value={settings.confidenceThreshold}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, confidenceThreshold: Number(e.target.value) }))
                    }
                    className="w-full bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-4 py-3 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                  >
                    <option value={0.35}>35% (Forgiving Tolerance)</option>
                    <option value={0.45}>45% (Balanced Default)</option>
                    <option value={0.60}>60% (Strict Confirmation)</option>
                    <option value={0.75}>75% (High-Precision Only)</option>
                  </select>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Voice Synthesis Settings */}
          <Reveal delay={0.1}>
            <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
              <div className="flex items-center justify-between pb-4 border-b border-[#573D32]/10">
                <h2 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2.5">
                  <Volume2 className="w-4 h-4 text-[#344E41]" />
                  <span>Speech Synthesis &amp; Haptics</span>
                </h2>
                <SectionEyebrow label="02" />
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#FAF3E8]/85 border border-[#573D32]/12">
                  <div>
                    <label
                      htmlFor="settings-autospeak"
                      className="text-sm font-medium text-[#573D32] block cursor-pointer"
                    >
                      Auto-Speak Translated Sentences
                    </label>
                    <p className="text-xs text-[#7C6255] mt-0.5">
                      Automatically speak confirmed sentences in Sign Translator and Two-Way Conversation.
                    </p>
                  </div>
                  <input
                    id="settings-autospeak"
                    type="checkbox"
                    checked={settings.autoSpeak}
                    onChange={(e) => setSettings((s) => ({ ...s, autoSpeak: e.target.checked }))}
                    className="w-5 h-5 accent-[#BC6C4C] cursor-pointer shrink-0"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label
                      htmlFor="settings-speed"
                      className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#7C6255]"
                    >
                      Speech Rate
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        id="settings-speed"
                        value={settings.voiceSpeed}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, voiceSpeed: Number(e.target.value) }))
                        }
                        className="flex-1 bg-[#FAF3E8] border border-[#573D32]/15 rounded-xl px-4 py-3 text-xs text-[#573D32] focus:outline-none focus:border-[#BC6C4C]"
                      >
                        <option value={0.85}>0.85x (Slower / Clearer)</option>
                        <option value={1.05}>1.05x (Natural Default)</option>
                        <option value={1.25}>1.25x (Faster Cadence)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          speak('SignBridge voice cadence test ready.', {
                            rate: settings.voiceSpeed,
                            lang: voiceLang,
                          })
                        }
                        className="px-3.5 py-3 rounded-xl bg-[#EADBC8]/80 hover:bg-[#DEC8AD] text-[#573D32] text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Test
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-[#FAF3E8]/85 border border-[#573D32]/12">
                    <div>
                      <label
                        htmlFor="settings-haptics"
                        className="text-sm font-medium text-[#573D32] block cursor-pointer"
                      >
                        Vibration Feedback (SOS)
                      </label>
                      <p className="text-xs text-[#7C6255] mt-0.5">
                        Trigger device vibration on SOS dispatch when supported.
                      </p>
                    </div>
                    <input
                      id="settings-haptics"
                      type="checkbox"
                      checked={settings.haptics}
                      onChange={(e) => setSettings((s) => ({ ...s, haptics: e.target.checked }))}
                      className="w-5 h-5 accent-[#BC6C4C] cursor-pointer shrink-0"
                    />
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
        </div>

        {/* Right Column: Real Live Backend Diagnostics */}
        <div className="lg:col-span-4 space-y-6">
          <Reveal delay={0.08}>
            <div className="atelier-panel p-6 rounded-3xl space-y-4">
              <h2 className="font-display text-sm font-semibold text-[#573D32] flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#BC6C4C]" />
                <span>Live Runtime Diagnostics</span>
              </h2>

              <div className="space-y-2.5 font-mono text-xs">
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">Flask API Server</span>
                  <span className={`font-medium ${status.backendOnline ? 'text-[#344E41]' : 'text-[#9E2A22]'}`}>
                    {status.backendOnline ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">Landmark Classifier</span>
                  <span className="text-[#573D32] font-medium">
                    {status.landmarkClasses !== null ? `${status.landmarkClasses} classes` : 'Unavailable'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">HF ResNet18 (A–Z)</span>
                  <span className="text-[#344E41] font-medium">
                    {status.fingerspellReady ? 'Ready' : status.fingerspellReady === false ? 'Not Loaded' : 'Unknown'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF3E8]/85 border border-[#573D32]/10 flex justify-between items-center">
                  <span className="text-[#7C6255]">Vision Detector</span>
                  <span className="text-[#BC6C4C] font-medium">
                    {status.visionReady ? 'SSDLite320 Ready' : 'On-Demand'}
                  </span>
                </div>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.14}>
            <div className="atelier-panel p-6 rounded-3xl space-y-3">
              <h2 className="font-display text-sm font-semibold text-[#573D32] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#344E41]" />
                <span>Local Storage &amp; Privacy</span>
              </h2>
              <p className="text-xs text-[#7C6255] leading-relaxed">
                Hand landmark tracking runs client-side in your browser via MediaPipe. Preferences are saved locally, and custom training datasets remain on your local Flask backend (`signbridge.db` and `gesture_data/`).
              </p>
            </div>
          </Reveal>
        </div>
      </form>
    </AppLayout>
  );
};
