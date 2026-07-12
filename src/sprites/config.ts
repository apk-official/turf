// All sprite/sound assets and their per-animation timing, in one place.
import type { SpriteConfig } from './types';
import { getDrawableSource } from '../lib/spriteLoader';

import idleSrc from './idle.png';
import goalSrc from './goal.png';
import redcardSrc from './redcard.png';
import dribbleSrc from './dribble.png';
import talkSrc from './talk.png';
import foulSrc from './yellocard.png';
import goalSound from '../sounds/goal.mp3';
import redcardSound from '../sounds/redcard.mp3';
import yellowcardSound from '../sounds/yellowcard.mp3';

export const DISPLAY_SIZE = 120;

export const SPRITES: Record<string, SpriteConfig> = {
  idle: {
    src: idleSrc,
    frameCount: 8,
    frameDuration: 260,
    loop: true,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
  },
  goal: {
    src: goalSrc,
    frameCount: 15,
    frameDuration: 90,
    loop: false,
    // hold the last celebration frame a little longer before onDone fires
    sequence: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 14, 14],
    chromaKeyBlack: true,
    sound: goalSound,
  },
  redcard: {
    src: redcardSrc,
    frameCount: 8,
    frameDuration: 220,
    loop: false,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
    sound: redcardSound,
  },
  foul: {
    src: foulSrc,
    frameCount: 8,
    frameDuration: 250,
    loop: false,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
    sound: yellowcardSound,
  },
  dribble: {
    src: dribbleSrc,
    frameCount: 16,
    frameDuration: 45,
    loop: true,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  },
  talk: {
    src: talkSrc,
    frameCount: 8,
    frameDuration: 150,
    loop: true,
    sequence: [0, 1, 2, 3, 4, 5, 6, 7],
  },
};

/** Maps a watcher.ts pet-event to the sprite state it should trigger. */
export const EVENT_TO_STATE: Record<string, string> = {
  created: 'goal',
  deleted: 'redcard',
  bulk: 'foul', // note: watcher.ts doesn't currently ever send 'bulk' — this is unreachable for now
};

// Kick off preloading (and chroma-keying) for every sprite up front, so the
// first time an animation is needed it's already decoded and ready.
Object.values(SPRITES).forEach((config) => {
  getDrawableSource(config, () => {});
});
