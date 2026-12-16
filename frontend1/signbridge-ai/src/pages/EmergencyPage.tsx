import React, { useState, useEffect, useCallback } from 'react';
import { AppLayout } from '../layouts/AppLayout';
import {
  ShieldAlert,
  MapPin,
  PhoneCall,
  UserCheck,
  FileText,
  Copy,
  Check,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  MessageSquare,
} from 'lucide-react';
import { API_BASE_URL } from '../config';
import { loadSettings } from '../utils/settings';

interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
}

interface EmergencyProfile {
  full_name: string;
  blood_type: string;
  medical_conditions: string;
  emergency_notes: string;
  contacts: EmergencyContact[];
}

interface LocationState {
  status: 'idle' | 'locating' | 'ready' | 'error';
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  error: string | null;
}

const LOCAL_EMERGENCY_KEY = 'signbridge_emergency_profile_v1';

const EMPTY_PROFILE: EmergencyProfile = {
  full_name: '',
  blood_type: '',
  medical_conditions: '',
  emergency_notes: '',
  contacts: [{ name: '', relation: '', phone: '' }],
};

export const EmergencyPage: React.FC = () => {
  const [sosActivated, setSosActivated] = useState(false);
  const [activeCardTab, setActiveCardTab] = useState<'deaf' | 'medical' | 'police'>('deaf');
  const [profile, setProfile] = useState<EmergencyProfile>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_EMERGENCY_KEY);
      return saved ? JSON.parse(saved) : EMPTY_PROFILE;
    } catch {
      return EMPTY_PROFILE;
    }
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [copiedAlert, setCopiedAlert] = useState(false);
  const [alertStatusNotice, setAlertStatusNotice] = useState<string | null>(null);

  const [location, setLocation] = useState<LocationState>({
    status: 'idle',
    latitude: null,
    longitude: null,
    accuracyMeters: null,
    error: null,
  });

  const fetchGeolocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocation({
        status: 'error',
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error: 'Geolocation API is unavailable in this browser.',
      });
      return;
    }
    setLocation((prev) => ({ ...prev, status: 'locating', error: null }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          status: 'ready',
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
          accuracyMeters: Math.round(pos.coords.accuracy),
          error: null,
        });
      },
      (err) => {
        setLocation({
          status: 'error',
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          error:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied. Enable browser location to include live coordinates.'
              : 'Could not read GPS location from device.',
        });
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    fetchGeolocation();
    fetch(`${API_BASE_URL}/emergency/profile`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.profile && data.profile.configured) {
          const loaded: EmergencyProfile = {
            full_name: data.profile.full_name || '',
            blood_type: data.profile.blood_type || '',
            medical_conditions: data.profile.medical_conditions || '',
            emergency_notes: data.profile.emergency_notes || '',
            contacts:
              data.profile.contacts?.length > 0
                ? data.profile.contacts
                : [{ name: '', relation: '', phone: '' }],
          };
          setProfile(loaded);
          localStorage.setItem(LOCAL_EMERGENCY_KEY, JSON.stringify(loaded));
        }
      })
      .catch(() => {});
  }, [fetchGeolocation]);

  const buildSosMessage = () => {
    const coords =
      location.latitude !== null && location.longitude !== null
        ? `Location: ${location.latitude}, ${location.longitude} (https://maps.google.com/?q=${location.latitude},${location.longitude})`
        : 'Location: Unavailable (share verbally/visually)';
    const identity = profile.full_name ? `Name: ${profile.full_name}. ` : '';
    const med = profile.medical_conditions ? `Medical: ${profile.medical_conditions}. ` : '';
    return `EMERGENCY SOS (Deaf/Hard-of-Hearing User): ${identity}${med}Please text or use visual sign language. ${coords}`;
  };

  const handleSOS = async () => {
    setSosActivated(true);
    setAlertStatusNotice(null);
    if (loadSettings().haptics && 'vibrate' in navigator) {
      navigator.vibrate([200, 100, 200, 100, 400]);
    }

    const msg = buildSosMessage();
    try {
      const res = await fetch(`${API_BASE_URL}/emergency/alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alert_type: 'sos',
          message: msg,
          latitude: location.latitude,
          longitude: location.longitude,
          location_label:
            location.latitude !== null ? `Accuracy ±${location.accuracyMeters ?? '?'}m` : 'Location not available',
        }),
      });
      if (res.ok) {
        setAlertStatusNotice(
          'SOS alert logged locally with your saved profile. Use Call / SMS buttons below or copy the message to contact emergency responders.'
        );
      } else {
        throw new Error('Backend error');
      }
    } catch {
      setAlertStatusNotice(
        'Backend unreachable — local high-contrast SOS mode active. Use direct Call/SMS links or show the responder card below.'
      );
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    const cleanedContacts = profile.contacts.filter((c) => c.name.trim() || c.phone.trim());
    const cleanProfile: EmergencyProfile = {
      ...profile,
      contacts: cleanedContacts.length ? cleanedContacts : [{ name: '', relation: '', phone: '' }],
    };

    try {
      localStorage.setItem(LOCAL_EMERGENCY_KEY, JSON.stringify(cleanProfile));
    } catch {
      // ignore storage errors
    }

    try {
      const res = await fetch(`${API_BASE_URL}/emergency/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...cleanProfile, contacts: cleanedContacts }),
      });
      if (!res.ok) throw new Error('Save failed');
      setProfileNotice('Medical ID and emergency contacts saved to backend database.');
    } catch {
      setProfileNotice('Saved locally in browser storage (backend offline).');
    } finally {
      setProfile(cleanProfile);
      setSavingProfile(false);
      setEditingProfile(false);
    }
  };

  const handleCopySosText = async () => {
    try {
      await navigator.clipboard.writeText(buildSosMessage());
      setCopiedAlert(true);
      window.setTimeout(() => setCopiedAlert(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const validContacts = profile.contacts.filter((c) => c.name.trim() || c.phone.trim());

  return (
    <AppLayout
      title="Emergency Assistance"
      description="High-contrast responder cards, live device GPS coordinates, and direct contact links."
    >
      {/* Active Alert Banner (Honest messaging — never claims auto-dispatch to 911/112) */}
      {sosActivated && (
        <div
          role="alert"
          className="p-5 sm:p-6 rounded-3xl bg-[#B83B33]/12 border-2 border-[#B83B33] mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#B83B33] flex items-center justify-center text-[#FAF3E8] shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#9E2A22] uppercase tracking-wider">
                High-Contrast SOS Mode Active
              </h2>
              <p className="text-xs text-[#573D32] mt-1 leading-relaxed">
                {alertStatusNotice ||
                  'Use the direct dial/SMS triggers below or present the full-contrast screen card to nearby responders. Web apps cannot dial emergency services automatically.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySosText}
              className="px-4 py-2.5 rounded-full bg-[#BC6C4C] text-[#FAF3E8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedAlert ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedAlert ? 'Copied SOS Text' : 'Copy SOS Text'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSosActivated(false)}
              className="px-5 py-2.5 rounded-full bg-[#FAF3E8] border border-[#B83B33]/35 text-[#9E2A22] font-semibold text-xs hover:bg-[#EADBC8] transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: SOS Trigger & High-Contrast Responder Cards */}
        <div className="lg:col-span-7 space-y-6">
          <div className="atelier-panel p-7 sm:p-9 rounded-3xl border-[#B83B33]/30 bg-gradient-to-b from-[#B83B33]/[0.06] to-transparent text-center space-y-5">
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-semibold text-[#9E2A22] uppercase tracking-[0.2em] block">
                Emergency Communication Aid
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#573D32]">
                Activate Visual SOS &amp; Location Share
              </h2>
              <p className="text-xs sm:text-sm text-[#7C6255] max-w-md mx-auto leading-relaxed">
                Activates urgent responder mode, attaches live GPS coordinates if permitted, and prepares an instant SMS/clipboard message for your contacts.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSOS}
              aria-pressed={sosActivated}
              aria-label={sosActivated ? 'Emergency SOS mode active' : 'Activate Emergency SOS'}
              className={`w-36 h-36 mx-auto rounded-full flex flex-col items-center justify-center text-[#FAF3E8] transition-all cursor-pointer shadow-xl ${
                sosActivated
                  ? 'bg-[#B83B33] animate-pulse border-8 border-[#F2B8B5]'
                  : 'bg-gradient-to-br from-[#B83B33] to-[#9E2A22] hover:scale-105 border-4 border-[#E07A73]/55'
              }`}
            >
              <ShieldAlert className="w-11 h-11" />
              <span className="font-mono text-xs font-bold uppercase tracking-[0.18em] mt-2">
                {sosActivated ? 'SOS Active' : 'Activate SOS'}
              </span>
            </button>
          </div>

          {/* High-Contrast Display Cards for First Responders */}
          <div className="atelier-panel p-6 sm:p-7 rounded-3xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#573D32]/10">
              <h2 className="font-display text-base font-semibold text-[#573D32] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#BC6C4C]" />
                <span>Responder Communication Cards</span>
              </h2>
              <div role="tablist" aria-label="Responder Card Types" className="flex items-center gap-1 bg-[#EADBC8]/75 p-1 rounded-full border border-[#573D32]/12">
                {(
                  [
                    { id: 'deaf', label: 'Deaf User' },
                    { id: 'medical', label: 'Medical ID' },
                    { id: 'police', label: 'Safety / Police' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeCardTab === t.id}
                    onClick={() => setActiveCardTab(t.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                      activeCardTab === t.id ? 'bg-[#573D32] text-[#FAF3E8]' : 'text-[#7C6255] hover:text-[#573D32]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-7 rounded-2xl bg-[#211713] border-2 border-[#573D32] text-center space-y-3 shadow-md">
              {activeCardTab === 'deaf' && (
                <>
                  <div className="inline-block px-3.5 py-1 rounded-full bg-[#D4A373] text-[#211713] font-mono font-bold text-[11px] uppercase tracking-[0.18em]">
                    Communication Notice
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF3E8] leading-tight">
                    I AM DEAF / HARD OF HEARING
                  </h3>
                  <p className="text-sm sm:text-base font-medium text-[#EADBC8] max-w-md mx-auto">
                    Please communicate with me using WRITTEN TEXT or SIGN LANGUAGE. Do not assume I can hear spoken instructions.
                  </p>
                </>
              )}

              {activeCardTab === 'medical' && (
                <>
                  <div className="inline-block px-3.5 py-1 rounded-full bg-[#B83B33] text-[#FAF3E8] font-mono font-bold text-[11px] uppercase tracking-[0.18em]">
                    Medical Profile
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#FAF3E8]">
                    {profile.full_name || 'Name Not Configured (Edit Right Panel)'}
                  </h3>
                  <p className="text-sm font-bold text-[#F2B8B5]">
                    BLOOD TYPE: {profile.blood_type || 'Not specified'} · CONDITIONS:{' '}
                    {profile.medical_conditions || 'None listed'}
                  </p>
                  {profile.emergency_notes && (
                    <p className="text-xs sm:text-sm text-[#EADBC8]">{profile.emergency_notes}</p>
                  )}
                </>
              )}

              {activeCardTab === 'police' && (
                <>
                  <div className="inline-block px-3.5 py-1 rounded-full bg-[#BC6C4C] text-[#FAF3E8] font-mono font-bold text-[11px] uppercase tracking-[0.18em]">
                    Safety &amp; Accessibility Card
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#FAF3E8]">
                    NON-VERBAL / ISL COMMUNICATOR
                  </h3>
                  <p className="text-sm text-[#EADBC8] max-w-md mx-auto">
                    I use Indian Sign Language or written text. Please point clearly or type messages on screen before touching or restraining.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Geolocation, Medical Profile Editor & Working Contacts */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Geolocation Card */}
          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#573D32] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#B83B33]" /> Device Location
              </h2>
              <button
                type="button"
                onClick={fetchGeolocation}
                className="inline-flex items-center gap-1 font-mono text-[10px] text-[#573D32] bg-[#EADBC8]/70 hover:bg-[#DEC8AD] px-2.5 py-1 rounded-full cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${location.status === 'locating' ? 'animate-spin' : ''}`} />
                <span>Refresh GPS</span>
              </button>
            </div>

            {location.status === 'ready' && location.latitude !== null && location.longitude !== null ? (
              <div className="p-4 rounded-2xl bg-[#344E41]/10 border border-[#344E41]/25 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#344E41]">Live GPS Acquired</span>
                  <span className="font-mono text-[11px] text-[#573D32]">±{location.accuracyMeters}m</span>
                </div>
                <p className="font-mono text-[#573D32]">
                  {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                </p>
                <a
                  href={`https://maps.google.com/?q=${location.latitude},${location.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-[#BC6C4C] font-semibold hover:underline"
                >
                  Open Coordinates in Maps ↗
                </a>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#EADBC8]/45 border border-[#D4A373]/30 text-xs text-[#7C6255]">
                {location.status === 'locating'
                  ? 'Requesting device GPS coordinates...'
                  : location.error || 'Location unavailable.'}
              </div>
            )}
          </div>

          {/* Direct Emergency Call & Personal Contacts */}
          <div className="atelier-panel p-6 rounded-3xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#573D32] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#BC6C4C]" /> Medical Profile &amp; Contacts
              </h2>
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="text-xs font-semibold text-[#BC6C4C] hover:underline cursor-pointer"
              >
                {editingProfile ? 'Cancel Edit' : 'Edit Profile'}
              </button>
            </div>

            {profileNotice && (
              <div className="p-3 rounded-xl bg-[#344E41]/10 border border-[#344E41]/25 text-xs text-[#344E41]">
                {profileNotice}
              </div>
            )}

            {editingProfile ? (
              <form onSubmit={handleSaveProfile} className="space-y-3 text-xs">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={profile.full_name}
                  onChange={(e) => setProfile((p) => ({ ...p, full_name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF3E8] border border-[#573D32]/15 text-[#573D32]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Blood Type (e.g. O+)"
                    value={profile.blood_type}
                    onChange={(e) => setProfile((p) => ({ ...p, blood_type: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF3E8] border border-[#573D32]/15 text-[#573D32]"
                  />
                  <input
                    type="text"
                    placeholder="Medical Conditions"
                    value={profile.medical_conditions}
                    onChange={(e) => setProfile((p) => ({ ...p, medical_conditions: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF3E8] border border-[#573D32]/15 text-[#573D32]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Responder Note (e.g. medication location)"
                  value={profile.emergency_notes}
                  onChange={(e) => setProfile((p) => ({ ...p, emergency_notes: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF3E8] border border-[#573D32]/15 text-[#573D32]"
                />

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#7C6255]">
                      Trusted Contacts
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setProfile((p) => ({
                          ...p,
                          contacts: [...p.contacts.slice(0, 4), { name: '', relation: '', phone: '' }],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[#BC6C4C] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Add
                    </button>
                  </div>
                  {profile.contacts.map((c, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="text"
                        placeholder="Name"
                        value={c.name}
                        onChange={(e) =>
                          setProfile((p) => ({
                            ...p,
                            contacts: p.contacts.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            ),
                          }))
                        }
                        className="col-span-4 px-2.5 py-2 rounded-lg bg-[#FAF3E8] border border-[#573D32]/15"
                      />
                      <input
                        type="text"
                        placeholder="Relation"
                        value={c.relation}
                        onChange={(e) =>
                          setProfile((p) => ({
                            ...p,
                            contacts: p.contacts.map((item, i) =>
                              i === idx ? { ...item, relation: e.target.value } : item
                            ),
                          }))
                        }
                        className="col-span-3 px-2.5 py-2 rounded-lg bg-[#FAF3E8] border border-[#573D32]/15"
                      />
                      <input
                        type="tel"
                        placeholder="Phone"
                        value={c.phone}
                        onChange={(e) =>
                          setProfile((p) => ({
                            ...p,
                            contacts: p.contacts.map((item, i) =>
                              i === idx ? { ...item, phone: e.target.value } : item
                            ),
                          }))
                        }
                        className="col-span-4 px-2.5 py-2 rounded-lg bg-[#FAF3E8] border border-[#573D32]/15"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setProfile((p) => ({
                            ...p,
                            contacts: p.contacts.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label="Remove contact"
                        className="col-span-1 text-[#9E2A22] flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full py-2.5 rounded-full bg-[#BC6C4C] text-[#FAF3E8] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingProfile ? 'Saving...' : 'Save Emergency Profile'}</span>
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                {/* Direct Public Emergency Dial Links (User-initiated tel: links) */}
                <div className="p-3.5 rounded-2xl bg-[#FAF3E8]/90 border border-[#573D32]/12 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#573D32]">Emergency Helpline (India 112 / Global)</h3>
                    <p className="text-[11px] text-[#7C6255] mt-0.5">Opens your device phone dialer cleanly</p>
                  </div>
                  <a
                    href="tel:112"
                    className="px-3.5 py-2 rounded-full bg-[#B83B33] text-[#FAF3E8] font-mono text-[11px] font-bold hover:bg-[#9E2A22] transition-colors shrink-0"
                  >
                    Dial 112
                  </a>
                </div>

                {validContacts.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-[#EADBC8]/45 border border-[#D4A373]/30 text-xs text-[#7C6255]">
                    No personal emergency contacts saved yet. Click <strong>Edit Profile</strong> above to configure your medical card and trusted contacts.
                  </div>
                ) : (
                  validContacts.map((c, idx) => {
                    const telHref = `tel:${c.phone.replace(/[^\d+]/g, '')}`;
                    const smsHref = `sms:${c.phone.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(buildSosMessage())}`;
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-2xl bg-[#FAF3E8]/90 border border-[#573D32]/12 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <h3 className="text-xs font-semibold text-[#573D32] truncate">
                            {c.name} {c.relation ? `(${c.relation})` : ''}
                          </h3>
                          <p className="font-mono text-[11px] text-[#7C6255] mt-0.5">{c.phone}</p>
                        </div>
                        {c.phone && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <a
                              href={smsHref}
                              aria-label={`Send SOS SMS to ${c.name}`}
                              className="p-2 rounded-full bg-[#EADBC8] text-[#573D32] hover:bg-[#D4A373]/50 transition-colors"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </a>
                            <a
                              href={telHref}
                              aria-label={`Call ${c.name}`}
                              className="p-2 rounded-full bg-[#BC6C4C] text-[#FAF3E8] hover:bg-[#A65A3C] transition-colors"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
};
