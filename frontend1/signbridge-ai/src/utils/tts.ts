/**
 * tts.ts — Centralized Text-to-Speech utility
 *
 * Fixes voice-loading race conditions, respects persisted user voiceSpeed,
 * prefers a locale matching the active SignBridge dialect, and provides
 * completion/error callbacks so UI states never fake playback timing.
 */

import { loadSettings } from './settings';

let pendingTimerId: number | null = null;
let pendingVoicesListener: (() => void) | null = null;

function getPreferredLangFromStorage(): string {
  try {
    const d = (window.localStorage.getItem('signbridge_dialect') || '').toUpperCase();
    if (d.includes('INDIAN') || (d.includes('ISL') && !d.includes('INTERNATIONAL'))) return 'en-IN';
    if (d.includes('BRITISH') || d.includes('BSL')) return 'en-GB';
    if (d.includes('JAPANESE') || d.includes('JSL')) return 'ja-JP';
  } catch {
    // Fallback below
  }
  return 'en-US';
}

function pickVoice(preferredLang?: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const target = preferredLang || getPreferredLangFromStorage();
  const baseLang = target.split('-')[0].toLowerCase();

  return (
    voices.find((v) => v.lang.toLowerCase() === target.toLowerCase() && v.localService) ||
    voices.find((v) => v.lang.toLowerCase() === target.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`) && v.localService) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(baseLang)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    voices[0] ||
    null
  );
}

function clearPendingSpeech() {
  if (typeof window === 'undefined') return;
  if (pendingTimerId !== null) {
    window.clearTimeout(pendingTimerId);
    pendingTimerId = null;
  }
  if (pendingVoicesListener && 'speechSynthesis' in window) {
    window.speechSynthesis.removeEventListener('voiceschanged', pendingVoicesListener);
    pendingVoicesListener = null;
  }
}

export interface SpeakOptions {
  rate?: number;
  pitch?: number;
  cancelFirst?: boolean;
  lang?: string;
  onEnd?: () => void;
  onError?: () => void;
}

/**
 * Speak a piece of text using the best available voice.
 * Backward compatible with positional signature OR options object as 2nd arg.
 */
export function speak(
  text: string,
  rateOrOptions: number | SpeakOptions = {},
  pitchArg = 1.0,
  cancelFirstArg = true
): void {
  if (typeof window === 'undefined' || !text || !('speechSynthesis' in window)) {
    if (typeof rateOrOptions === 'object') rateOrOptions.onError?.();
    return;
  }

  const opts: SpeakOptions =
    typeof rateOrOptions === 'object'
      ? rateOrOptions
      : { rate: rateOrOptions, pitch: pitchArg, cancelFirst: cancelFirstArg };

  const settings = loadSettings();
  const rate = opts.rate ?? settings.voiceSpeed ?? 1.05;
  const pitch = opts.pitch ?? 1.0;
  const cancelFirst = opts.cancelFirst ?? true;

  clearPendingSpeech();
  if (cancelFirst) {
    window.speechSynthesis.cancel();
  }

  const doSpeak = () => {
    clearPendingSpeech();
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = rate;
    utt.pitch = pitch;
    const voice = pickVoice(opts.lang);
    if (voice) {
      utt.voice = voice;
      utt.lang = voice.lang;
    } else if (opts.lang) {
      utt.lang = opts.lang;
    }
    if (opts.onEnd) utt.onend = () => opts.onEnd?.();
    if (opts.onError) utt.onerror = () => opts.onError?.();
    window.speechSynthesis.speak(utt);
  };

  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    doSpeak();
  } else {
    pendingVoicesListener = doSpeak;
    window.speechSynthesis.addEventListener('voiceschanged', doSpeak, { once: true });
    pendingTimerId = window.setTimeout(() => {
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        doSpeak();
      }
    }, 450);
  }
}

/** Cancel any currently playing speech and clear queued listeners */
export function cancelSpeech(): void {
  clearPendingSpeech();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

/** Returns true if speech synthesis is supported */
export function isTTSSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
