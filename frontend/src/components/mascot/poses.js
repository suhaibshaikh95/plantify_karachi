// Mascot poses and animations: single source of truth for the soil-cube character.
// Pages only ever pass <Mascot pose="..." /> (or hook up useMascotFlow), keeping pose assets decoupled.

export const MASCOT_NAME = 'Sprout';

export const MASCOT_STATES = ['wave', 'idle', 'listen', 'think', 'point', 'celebrate'];

/** Body animation presets. Any pose can override its default motion via the `animation` prop. */
export const MASCOT_ANIMATIONS = ['wave', 'idle', 'listen', 'think', 'point', 'celebrate', 'float', 'bounce', 'hop', 'none'];

export const MASCOT_AVATAR = '/mascot/avatar.png';

export const MASCOT_POSES = {
  wave: {
    src: '/mascot/wave.png',
    animation: 'wave',
    dashes: 'right',
    label: 'Plantify mascot waving hello',
  },
  idle: {
    src: '/mascot/idle.png',
    animation: 'idle',
    dashes: null,
    label: 'Plantify mascot waiting patiently',
  },
  listen: {
    src: '/mascot/listen.png',
    animation: 'listen',
    dashes: 'topRight',
    label: 'Plantify mascot listening closely',
  },
  think: {
    src: '/mascot/think.png',
    animation: 'think',
    dashes: 'top',
    label: 'Plantify mascot thinking',
  },
  point: {
    src: '/mascot/point.png',
    animation: 'point',
    dashes: 'top',
    label: 'Plantify mascot pointing toward the button',
  },
  celebrate: {
    src: '/mascot/celebrate.png',
    animation: 'celebrate',
    dashes: 'left',
    label: 'Plantify mascot celebrating',
  },
  // Legacy pose aliases so older call sites keep working seamlessly
  water: { src: '/mascot/think.png', animation: 'think', dashes: 'top', label: 'Plantify mascot checking your plot' },
  sad: { src: '/mascot/idle.png', animation: 'idle', dashes: null, label: 'Plantify mascot waiting' },
  lost: { src: '/mascot/think.png', animation: 'think', dashes: 'top', label: 'Plantify mascot looking puzzled' },
  talk: { src: '/mascot/listen.png', animation: 'listen', dashes: null, label: 'Plantify mascot responding' },
};

let preloaded = false;

/** Preload all 6 pose PNGs + avatar once so state transitions never flicker. */
export function preloadMascotImages() {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;
  const srcs = new Set([MASCOT_AVATAR, ...MASCOT_STATES.map((k) => MASCOT_POSES[k].src)]);
  srcs.forEach((src) => {
    const img = new Image();
    img.src = src;
  });
}
