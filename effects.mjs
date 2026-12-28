const storageKeys = { audio: 'ranking-audio', vibration: 'ranking-vibration', motion: 'yonayona-motion' };
const systemMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

function preference(key, fallback) {
  try {
    const stored = localStorage.getItem(storageKeys[key]);
    return stored === null ? fallback : stored === 'on';
  } catch {
    return fallback;
  }
}

const enabled = {
  audio: preference('audio', true),
  vibration: preference('vibration', true),
  motion: preference('motion', false)
};

let audio;
const sounds = {
  tap: [.045, 540, 83, .10],
  lock: [.09, 430, 37, .14],
  start: [.12, 810, 31, .14],
  flip: [.09, 700, 41, .13],
  perfect: [.24, 1750, 21, .13],
  result: [.14, 1180, 25, .15],
  end: [.11, 350, 34, .12]
};

export const reducedMotion = () => enabled.motion || Boolean(systemMotion?.matches);

export function unlockAudio() {
  if (!enabled.audio) return;
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  try {
    audio ??= new Audio();
    if (audio.state !== 'running') void audio.resume().catch(() => {});
  } catch {
    // The game is playable on devices without Web Audio.
  }
}

export function playEffect(kind) {
  if (!sounds[kind] || document.hidden) return;
  if (enabled.vibration && kind !== 'start' && kind !== 'tap') {
    navigator.vibrate?.(kind === 'perfect' ? [40, 55, 65] : kind === 'lock' ? 18 : 24);
  }
  if (!enabled.audio || audio?.state !== 'running') return;
  const [duration, pitch, decay, volume] = sounds[kind];
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * duration), audio.sampleRate);
  const wave = buffer.getChannelData(0);
  for (let index = 0; index < wave.length; index++) {
    const time = index / audio.sampleRate;
    wave[index] = (Math.random() * 2 - 1) * Math.exp(-time * decay) * volume;
  }
  const sound = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  sound.buffer = buffer;
  sound.connect(filter).connect(audio.destination);
  sound.start();
}

export function setupEffects() {
  const updateMotion = () => {
    document.documentElement.classList.toggle('reduce-motion', reducedMotion());
  };
  updateMotion();
  systemMotion?.addEventListener?.('change', updateMotion);
  for (const input of document.querySelectorAll('[data-effect]')) {
    const key = input.dataset.effect;
    input.checked = enabled[key];
    input.addEventListener('change', () => {
      enabled[key] = input.checked;
      try { localStorage.setItem(storageKeys[key], input.checked ? 'on' : 'off'); } catch {}
      if (key === 'motion') updateMotion();
      if (key === 'audio' && input.checked) unlockAudio();
    });
  }
  for (const type of ['pointerdown', 'keydown']) {
    document.addEventListener(type, unlockAudio, { passive: true });
  }
  document.addEventListener('click', event => {
    if (event.target.closest('button:not(:disabled), .title-actions a')) playEffect('tap');
  });
}
