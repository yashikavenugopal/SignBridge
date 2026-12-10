import React, { useState } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  ShieldAlert,
  MapPin,
  PhoneCall,
  UserCheck,
  FileText,
  Radio,
} from 'lucide-react';
import { IMAGES } from '../assets/images';

export const EmergencyPage: React.FC = () => {
  const [sosActivated, setSosActivated] = useState(false);
  const [activeCardTab, setActiveCardTab] = useState<'deaf' | 'medical' | 'police'>('deaf');
  const [holdingProgress, setHoldingProgress] = useState(0);

  const handleSOS = () => {
    setSosActivated(true);
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 400]);
    }
  };

  return (
    <AppLayout
      title="Emergency Assistance"
      description="High-contrast SOS dispatch with GPS coordinate broadcast, silent responder alerts, and medical cards."
    >
      {/* Active Broadcast Alert Banner */}
      {sosActivated && (
        <div
          role="alert"
          className="p-5 sm:p-6 rounded-3xl bg-red-600/25 border-2 border-red-500 mb-8 flex flex-col md:flex-row items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-red-500 flex items-center justify-center text-white shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white uppercase tracking-wider">
                Emergency Alert Broadcast Active
              </h2>
              <p className="text-xs text-red-100 mt-0.5">
                GPS location transmitted to Emergency Dispatch (911) and configured emergency contacts.
              </p>
            </div>
          </div>

          <button
            onClick={() => setSosActivated(false)}
            className="px-6 py-2.5 rounded-full bg-white text-red-700 font-semibold text-xs hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
          >
            Cancel Alert
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: SOS Trigger & High-Contrast Responder Cards */}
        <div className="lg:col-span-7 space-y-6">
          {/* SOS Trigger Console */}
          <div className="atelier-panel p-8 sm:p-10 rounded-3xl border-red-500/35 bg-gradient-to-b from-red-950/25 to-transparent text-center space-y-6">
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-semibold text-red-400 uppercase tracking-[0.2em] block">
                Immediate Response Engine
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5F4F0]">
                One-Tap Emergency SOS
              </h2>
              <p className="text-xs sm:text-sm text-[#A19FA8] max-w-md mx-auto leading-relaxed">
                Instantly transmits GPS coordinates, medical profile, and silent text alerts to local emergency services.
              </p>
            </div>

            <button
              onClick={handleSOS}
              aria-pressed={sosActivated}
              aria-label={sosActivated ? 'Emergency SOS alert active' : 'Tap to activate Emergency SOS'}
              className={`w-40 h-40 mx-auto rounded-full flex flex-col items-center justify-center text-white transition-all cursor-pointer shadow-2xl ${
                sosActivated
                  ? 'bg-red-600 animate-pulse border-8 border-red-300'
                  : 'bg-gradient-to-br from-red-600 to-rose-700 hover:scale-105 border-4 border-red-400/50 animate-pulse-emergency'
              }`}
            >
              <ShieldAlert className="w-12 h-12" />
              <span className="font-mono text-xs font-bold uppercase tracking-[0.18em] mt-2">
                {sosActivated ? 'Alert Sent' : 'Tap for SOS'}
              </span>
            </button>

            <div className="flex items-center justify-center gap-6 font-mono text-[11px] text-[#A19FA8]">
              <span className="flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-red-400" /> Silent SMS Mode
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-red-400" /> GPS Auto-Share
              </span>
            </div>
          </div>

          {/* High-Contrast Display Cards for First Responders */}
          <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
              <h3 className="font-display text-base font-semibold text-[#F5F4F0] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#D4A874]" />
                <span>Display Cards for First Responders</span>
              </h3>
              <div className="flex items-center gap-1 bg-[#0B0B0D] p-1 rounded-full border border-white/[0.08]">
                <button
                  onClick={() => setActiveCardTab('deaf')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    activeCardTab === 'deaf' ? 'bg-[#F5F4F0] text-[#0B0B0D]' : 'text-[#A19FA8] hover:text-[#F5F4F0]'
                  }`}
                >
                  Deaf User
                </button>
                <button
                  onClick={() => setActiveCardTab('medical')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    activeCardTab === 'medical' ? 'bg-[#F5F4F0] text-[#0B0B0D]' : 'text-[#A19FA8] hover:text-[#F5F4F0]'
                  }`}
                >
                  Medical Note
                </button>
              </div>
            </div>

            {/* Maximum Contrast Card Frame */}
            <div className="p-7 rounded-2xl bg-black border-2 border-white text-center space-y-3">
              {activeCardTab === 'deaf' && (
                <>
                  <div className="inline-block px-3.5 py-1 rounded-full bg-amber-400 text-black font-mono font-bold text-[11px] uppercase tracking-[0.18em]">
                    Accessibility Notice
                  </div>
                  <h4 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                    I AM DEAF / HARD OF HEARING
                  </h4>
                  <p className="text-sm sm:text-base font-medium text-gray-200 max-w-md mx-auto">
                    Please communicate with me using WRITTEN TEXT or SIGN LANGUAGE on this screen.
                  </p>
                </>
              )}

              {activeCardTab === 'medical' && (
                <>
                  <div className="inline-block px-3.5 py-1 rounded-full bg-red-600 text-white font-mono font-bold text-[11px] uppercase tracking-[0.18em]">
                    Critical Medical Profile
                  </div>
                  <h4 className="font-display text-2xl font-bold text-white">
                    NAME: Alex Rivera
                  </h4>
                  <p className="text-sm sm:text-base font-bold text-red-300">
                    BLOOD TYPE: O-POSITIVE • CONDITIONS: Severe Asthma
                  </p>
                  <p className="text-xs sm:text-sm text-gray-200">
                    Emergency Medication in right backpack pocket.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: GPS Coordinates & Emergency Contacts */}
        <div className="lg:col-span-5 space-y-6">
          {/* GPS Location Card */}
          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#F5F4F0] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-red-400" /> Current GPS Coordinates
              </h3>
              <span className="font-mono text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full">
                Accuracy ±3m
              </span>
            </div>

            <div className="relative h-52 rounded-2xl overflow-hidden border border-white/10 bg-[#0B0B0D]">
              <img
                src={IMAGES.mapBackground}
                alt="Emergency Location Map"
                className="w-full h-full object-cover opacity-70"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/20 to-transparent flex items-end p-4">
                <div className="font-mono text-xs text-[#F5F4F0] space-y-0.5">
                  <div className="font-semibold">Lat: 37.7749° N, Lon: -122.4194° W</div>
                  <div className="text-[11px] text-[#A19FA8]">Market Street, San Francisco, CA</div>
                </div>
              </div>
            </div>
          </div>

          {/* Emergency Contacts */}
          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <h3 className="font-display text-sm font-semibold text-[#F5F4F0] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#D4A874]" /> Pre-Configured Emergency Contacts
            </h3>

            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F5F4F0]">Emergency Services (911)</h4>
                  <p className="text-[11px] text-[#A19FA8] mt-0.5">Auto Text &amp; TTY Dispatch</p>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-full">
                  Connected
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.08] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F5F4F0]">Sarah Rivera (Sister)</h4>
                  <p className="font-mono text-[11px] text-[#A19FA8] mt-0.5">+1 (555) 019-2834</p>
                </div>
                <button
                  aria-label="Call Sarah Rivera"
                  className="p-2.5 rounded-full bg-[#F5F4F0] text-[#0B0B0D] hover:bg-[#D4A874] transition-colors cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
