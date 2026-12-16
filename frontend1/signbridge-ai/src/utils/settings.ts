export interface AppSettings {
  confidenceThreshold: number;
  autoSpeak: boolean;
  voiceSpeed: number;
  haptics: boolean;
  profileName: string;
}

const STORAGE_KEY = 'signbridge_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  confidenceThreshold: 0.45,
  autoSpeak: true,
  voiceSpeed: 1.05,
  haptics: true,
  profileName: 'SignBridge User',
};

export function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      confidenceThreshold:
        typeof parsed.confidenceThreshold === 'number'
          ? Math.max(0.3, Math.min(0.95, parsed.confidenceThreshold))
          : DEFAULT_SETTINGS.confidenceThreshold,
      autoSpeak: typeof parsed.autoSpeak === 'boolean' ? parsed.autoSpeak : DEFAULT_SETTINGS.autoSpeak,
      voiceSpeed:
        typeof parsed.voiceSpeed === 'number'
          ? Math.max(0.7, Math.min(1.5, parsed.voiceSpeed))
          : DEFAULT_SETTINGS.voiceSpeed,
      haptics: typeof parsed.haptics === 'boolean' ? parsed.haptics : DEFAULT_SETTINGS.haptics,
      profileName:
        typeof parsed.profileName === 'string' && parsed.profileName.trim()
          ? parsed.profileName.trim()
          : DEFAULT_SETTINGS.profileName,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(next: AppSettings): AppSettings {
  const clean: AppSettings = {
    confidenceThreshold: Math.max(0.3, Math.min(0.95, Number(next.confidenceThreshold) || 0.45)),
    autoSpeak: Boolean(next.autoSpeak),
    voiceSpeed: Math.max(0.7, Math.min(1.5, Number(next.voiceSpeed) || 1.05)),
    haptics: Boolean(next.haptics),
    profileName: (next.profileName || DEFAULT_SETTINGS.profileName).trim(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent('signbridge-settings-updated', { detail: clean }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}
