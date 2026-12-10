/**
 * tts.ts — Centralized Text-to-Speech utility
 *
 * Fixes the common race condition where getVoices() returns [] on first call
 * because the browser hasn't loaded the voice list yet. Uses voiceschanged
 * event + retry loop to ensure speech always fires.
 */

let voicesReady = false;
let voiceList: SpeechSynthesisVoice[] = [];

function loadVoices() {
  voiceList = window.speechSynthesis.getVoices();
  if (voiceList.length > 0) voicesReady = true;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    loadVoices();
  });
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  // Prefer a natural English voice
  return (
    voices.find(v => v.lang === 'en-US' && v.localService) ||
    voices.find(v => v.lang === 'en-US') ||
    voices.find(v => v.lang.startsWith('en')) ||
    voices[0] ||
    null
  );
}

/**
 * Speak a piece of text using the best available voice.
 * Safe to call at any time — handles voice-loading delays automatically.
 *
 * @param text        Text to speak
 * @param rate        Speech rate (default 1.05 — slightly brisk but natural)
 * @param pitch       Pitch (default 1.0)
 * @param cancelFirst Whether to cancel current speech before speaking (default true)
 */
export function speak(
  text: string,
  rate = 1.05,
  pitch = 1.0,
  cancelFirst = true,
): void {
  if (!text || !('speechSynthesis' in window)) return;
  if (cancelFirst) window.speechSynthesis.cancel();

  const doSpeak = () => {
    const utt = new SpeechSynthesisUtterance(text);
    utt.rate  = rate;
    utt.pitch = pitch;
    const voice = pickVoice();
    if (voice) utt.voice = voice;
    window.speechSynthesis.speak(utt);
  };

  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    doSpeak();
  } else {
    // Wait for voiceschanged, then speak
    window.speechSynthesis.addEventListener('voiceschanged', doSpeak, { once: true });
    // Fallback: if voiceschanged never fires (some browsers), try after 500ms
    setTimeout(() => {
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        doSpeak();
      }
    }, 500);
  }
}

/** Cancel any currently playing speech */
export function cancelSpeech(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

/** Returns true if speech synthesis is supported */
export function isTTSSupported(): boolean {
  return 'speechSynthesis' in window;
}
