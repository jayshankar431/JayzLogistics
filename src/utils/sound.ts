/**
 * Audio and Haptic feedback synthesized via Web Audio API & Navigator Vibrate
 * Works reliably across all browsers without external audio asset downloads.
 */

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

const SUCCESS_SOUND_URL = 'https://res.cloudinary.com/dsfcu9y1h/video/upload/v1791809928/fahhh_KcgAXfs_tkpbnt.mp3';
const LOCAL_SUCCESS_SOUND_URL = '/sounds/scan-success.mp3';

let successAudio: HTMLAudioElement | null = null;

function getSuccessAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!successAudio) {
    try {
      successAudio = new Audio(LOCAL_SUCCESS_SOUND_URL);
      successAudio.preload = 'auto';
      successAudio.onerror = () => {
        if (successAudio && successAudio.src !== SUCCESS_SOUND_URL) {
          successAudio.src = SUCCESS_SOUND_URL;
          successAudio.load();
        }
      };
    } catch (_) {}
  }
  return successAudio;
}

/**
 * Play synthesized chime fallback
 */
function playSyntheticSuccessChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    // 1760 Hz -> 2637 Hz (A6 -> E7 cheerful logistics beep)
    osc.frequency.setValueAtTime(1760, now);
    osc.frequency.exponentialRampToValueAtTime(2637, now + 0.08);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  } catch (e) {
    console.debug('Audio play prevented:', e);
  }
}

/**
 * Play scan success sound requested by user (MP3 with fallback)
 */
export function playSuccessSound(enabled = true) {
  if (!enabled) return;

  try {
    const audio = getSuccessAudio();
    if (audio) {
      audio.currentTime = 0;
      const promise = audio.play();
      if (promise !== undefined) {
        promise.catch((err) => {
          console.debug('Audio play blocked or error, fallback to chime:', err);
          playSyntheticSuccessChime();
        });
      }
      return;
    }
  } catch (e) {
    console.debug('HTMLAudio playback failed:', e);
  }

  playSyntheticSuccessChime();
}

/**
 * Play error / alert chime
 */
export function playErrorSound(enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.setValueAtTime(330, now + 0.09);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.23);
  } catch (e) {
    console.debug('Audio play prevented:', e);
  }
}

/**
 * Trigger haptic feedback on supported mobile devices
 */
export function triggerHaptic(enabled = true, pattern: number | number[] = 50) {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch (_) {
      // Ignore vibration error
    }
  }
}
