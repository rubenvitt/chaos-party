/**
 * Klang-Dateien (CHAOS-223), erzeugt von `src/import/sounds.ts` aus `sounds.json` – nicht von Hand
 * ändern. Je Klang: Lautstärke im Mix, Tonhöhen-Streuung und die Dateien unter `sounds/` mit Dauer
 * (s) und Spitzenpegel (dBFS). Browser-Host und Apple-Host wählen daraus (`apps/host/src/fx/samples.ts`).
 */
export interface SoundFile {
  readonly file: string;
  readonly duration: number;
  readonly peakDb: number;
}

export interface SoundFileSet {
  readonly gain: number;
  readonly jitter: number;
  readonly files: readonly SoundFile[];
}

export const SOUND_FILES: Readonly<Record<string, SoundFileSet>> = {
  tick: {
    gain: 0.8,
    jitter: 0,
    files: [
      {
        file: 'tick-1.mp3',
        duration: 0.263,
        peakDb: -1,
      },
    ],
  },
  go: {
    gain: 0.7,
    jitter: 0.02,
    files: [
      {
        file: 'go-1.mp3',
        duration: 0.484,
        peakDb: -10.9,
      },
    ],
  },
  hit: {
    gain: 0.9,
    jitter: 0.06,
    files: [
      {
        file: 'hit-1.mp3',
        duration: 0.289,
        peakDb: -3.7,
      },
      {
        file: 'hit-2.mp3',
        duration: 0.292,
        peakDb: -3.7,
      },
      {
        file: 'hit-3.mp3',
        duration: 0.305,
        peakDb: -2.5,
      },
    ],
  },
  bump: {
    gain: 0.75,
    jitter: 0.08,
    files: [
      {
        file: 'bump-1.mp3',
        duration: 0.203,
        peakDb: -1,
      },
      {
        file: 'bump-2.mp3',
        duration: 0.156,
        peakDb: -1,
      },
      {
        file: 'bump-3.mp3',
        duration: 0.211,
        peakDb: -7.4,
      },
      {
        file: 'bump-4.mp3',
        duration: 0.36,
        peakDb: -7.1,
      },
      {
        file: 'bump-5.mp3',
        duration: 0.33,
        peakDb: -0.8,
      },
    ],
  },
  coin: {
    gain: 0.7,
    jitter: 0.05,
    files: [
      {
        file: 'coin-1.mp3',
        duration: 0.191,
        peakDb: -0.2,
      },
      {
        file: 'coin-2.mp3',
        duration: 0.144,
        peakDb: -8,
      },
      {
        file: 'coin-3.mp3',
        duration: 0.274,
        peakDb: -1,
      },
      {
        file: 'coin-4.mp3',
        duration: 0.164,
        peakDb: -2.5,
      },
    ],
  },
  score: {
    gain: 0.8,
    jitter: 0.03,
    files: [
      {
        file: 'score-1.mp3',
        duration: 0.492,
        peakDb: -1,
      },
      {
        file: 'score-2.mp3',
        duration: 0.473,
        peakDb: -0.9,
      },
      {
        file: 'score-3.mp3',
        duration: 0.473,
        peakDb: -1,
      },
    ],
  },
  fall: {
    gain: 0.75,
    jitter: 0.04,
    files: [
      {
        file: 'fall-1.mp3',
        duration: 1.174,
        peakDb: -9.3,
      },
    ],
  },
  splash: {
    gain: 0.85,
    jitter: 0.05,
    files: [
      {
        file: 'splash-1.mp3',
        duration: 0.865,
        peakDb: -1.1,
      },
      {
        file: 'splash-2.mp3',
        duration: 0.66,
        peakDb: -1.1,
      },
      {
        file: 'splash-3.mp3',
        duration: 1.331,
        peakDb: -0.7,
      },
      {
        file: 'splash-4.mp3',
        duration: 1.2,
        peakDb: -0.7,
      },
    ],
  },
  whoosh: {
    gain: 0.6,
    jitter: 0.08,
    files: [
      {
        file: 'whoosh-1.mp3',
        duration: 0.426,
        peakDb: -1.7,
      },
      {
        file: 'whoosh-2.mp3',
        duration: 0.277,
        peakDb: -1,
      },
      {
        file: 'whoosh-3.mp3',
        duration: 0.169,
        peakDb: -1.8,
      },
      {
        file: 'whoosh-4.mp3',
        duration: 0.319,
        peakDb: -1.8,
      },
      {
        file: 'whoosh-5.mp3',
        duration: 0.244,
        peakDb: -2.5,
      },
    ],
  },
  pop: {
    gain: 0.7,
    jitter: 0.1,
    files: [
      {
        file: 'pop-1.mp3',
        duration: 0.243,
        peakDb: -0.9,
      },
      {
        file: 'pop-2.mp3',
        duration: 0.133,
        peakDb: -6,
      },
      {
        file: 'pop-3.mp3',
        duration: 0.277,
        peakDb: -1,
      },
      {
        file: 'pop-4.mp3',
        duration: 0.206,
        peakDb: -1,
      },
      {
        file: 'pop-5.mp3',
        duration: 0.14,
        peakDb: -2.3,
      },
    ],
  },
  buzz: {
    gain: 0.6,
    jitter: 0,
    files: [
      {
        file: 'buzz-1.mp3',
        duration: 0.503,
        peakDb: -3.8,
      },
    ],
  },
  cheer: {
    gain: 0.7,
    jitter: 0,
    files: [
      {
        file: 'cheer-1.mp3',
        duration: 1.91,
        peakDb: -6.9,
      },
      {
        file: 'cheer-2.mp3',
        duration: 1.796,
        peakDb: -7.8,
      },
      {
        file: 'cheer-3.mp3',
        duration: 1.846,
        peakDb: -4.8,
      },
    ],
  },
  win: {
    gain: 0.75,
    jitter: 0,
    files: [
      {
        file: 'win-1.mp3',
        duration: 1.703,
        peakDb: -1,
      },
      {
        file: 'win-2.mp3',
        duration: 1.691,
        peakDb: -1.9,
      },
      {
        file: 'win-3.mp3',
        duration: 1.739,
        peakDb: -1.7,
      },
    ],
  },
  lose: {
    gain: 0.65,
    jitter: 0.03,
    files: [
      {
        file: 'lose-1.mp3',
        duration: 1.072,
        peakDb: -7.5,
      },
      {
        file: 'lose-2.mp3',
        duration: 0.952,
        peakDb: -7.5,
      },
    ],
  },
  dice: {
    gain: 0.9,
    jitter: 0.04,
    files: [
      {
        file: 'dice-1.mp3',
        duration: 0.601,
        peakDb: -1,
      },
      {
        file: 'dice-2.mp3',
        duration: 0.388,
        peakDb: -1.1,
      },
      {
        file: 'dice-3.mp3',
        duration: 0.575,
        peakDb: -1,
      },
      {
        file: 'dice-4.mp3',
        duration: 0.379,
        peakDb: -1,
      },
      {
        file: 'dice-5.mp3',
        duration: 0.645,
        peakDb: -1,
      },
    ],
  },
  'coin-gain': {
    gain: 0.8,
    jitter: 0.04,
    files: [
      {
        file: 'coin-gain-1.mp3',
        duration: 0.717,
        peakDb: -1.2,
      },
      {
        file: 'coin-gain-2.mp3',
        duration: 0.304,
        peakDb: -0.8,
      },
    ],
  },
  'coin-loss': {
    gain: 0.7,
    jitter: 0,
    files: [
      {
        file: 'coin-loss-1.mp3',
        duration: 0.53,
        peakDb: -7.6,
      },
    ],
  },
  steal: {
    gain: 0.8,
    jitter: 0.03,
    files: [
      {
        file: 'steal-1.mp3',
        duration: 0.424,
        peakDb: -0.9,
      },
    ],
  },
  trap: {
    gain: 0.85,
    jitter: 0.03,
    files: [
      {
        file: 'trap-1.mp3',
        duration: 0.397,
        peakDb: -1,
      },
    ],
  },
  shield: {
    gain: 0.7,
    jitter: 0.02,
    files: [
      {
        file: 'shield-1.mp3',
        duration: 0.973,
        peakDb: -5.2,
      },
    ],
  },
  trophy: {
    gain: 0.8,
    jitter: 0,
    files: [
      {
        file: 'trophy-1.mp3',
        duration: 1.789,
        peakDb: -1.5,
      },
    ],
  },
  turn: {
    gain: 0.8,
    jitter: 0,
    files: [
      {
        file: 'turn-1.mp3',
        duration: 0.909,
        peakDb: -3.8,
      },
    ],
  },
  'minigame-start': {
    gain: 0.7,
    jitter: 0,
    files: [
      {
        file: 'minigame-start-1.mp3',
        duration: 0.949,
        peakDb: -7.2,
      },
    ],
  },
  pause: {
    gain: 0.6,
    jitter: 0,
    files: [
      {
        file: 'pause-1.mp3',
        duration: 0.69,
        peakDb: -6,
      },
    ],
  },
  resume: {
    gain: 0.6,
    jitter: 0,
    files: [
      {
        file: 'resume-1.mp3',
        duration: 0.684,
        peakDb: -5.1,
      },
    ],
  },
  'voice-robot-cheer': {
    gain: 0.75,
    jitter: 0.04,
    files: [
      {
        file: 'voice-robot-cheer-1.mp3',
        duration: 0.653,
        peakDb: -4.3,
      },
      {
        file: 'voice-robot-cheer-2.mp3',
        duration: 0.601,
        peakDb: -7.1,
      },
    ],
  },
  'voice-robot-sad': {
    gain: 0.6,
    jitter: 0.04,
    files: [
      {
        file: 'voice-robot-sad-1.mp3',
        duration: 0.836,
        peakDb: -5.6,
      },
      {
        file: 'voice-robot-sad-2.mp3',
        duration: 0.784,
        peakDb: -5.2,
      },
    ],
  },
  'voice-robot-ouch': {
    gain: 0.7,
    jitter: 0.04,
    files: [
      {
        file: 'voice-robot-ouch-1.mp3',
        duration: 0.313,
        peakDb: -7.5,
      },
      {
        file: 'voice-robot-ouch-2.mp3',
        duration: 0.34,
        peakDb: -9.3,
      },
    ],
  },
  'voice-cactus-cheer': {
    gain: 0.75,
    jitter: 0.04,
    files: [
      {
        file: 'voice-cactus-cheer-1.mp3',
        duration: 0.81,
        peakDb: -5.5,
      },
      {
        file: 'voice-cactus-cheer-2.mp3',
        duration: 0.705,
        peakDb: -6.6,
      },
    ],
  },
  'voice-cactus-sad': {
    gain: 0.6,
    jitter: 0.04,
    files: [
      {
        file: 'voice-cactus-sad-1.mp3',
        duration: 0.836,
        peakDb: -7.2,
      },
      {
        file: 'voice-cactus-sad-2.mp3',
        duration: 0.862,
        peakDb: -6,
      },
    ],
  },
  'voice-cactus-ouch': {
    gain: 0.7,
    jitter: 0.04,
    files: [
      {
        file: 'voice-cactus-ouch-1.mp3',
        duration: 0.366,
        peakDb: -6.4,
      },
      {
        file: 'voice-cactus-ouch-2.mp3',
        duration: 0.313,
        peakDb: -6.5,
      },
    ],
  },
  'voice-raccoon-cheer': {
    gain: 0.75,
    jitter: 0.04,
    files: [
      {
        file: 'voice-raccoon-cheer-1.mp3',
        duration: 0.653,
        peakDb: -6.1,
      },
      {
        file: 'voice-raccoon-cheer-2.mp3',
        duration: 0.601,
        peakDb: -3.9,
      },
    ],
  },
  'voice-raccoon-sad': {
    gain: 0.6,
    jitter: 0.04,
    files: [
      {
        file: 'voice-raccoon-sad-1.mp3',
        duration: 0.731,
        peakDb: -6.5,
      },
      {
        file: 'voice-raccoon-sad-2.mp3',
        duration: 0.705,
        peakDb: -11.1,
      },
    ],
  },
  'voice-raccoon-ouch': {
    gain: 0.7,
    jitter: 0.04,
    files: [
      {
        file: 'voice-raccoon-ouch-1.mp3',
        duration: 0.287,
        peakDb: -8.8,
      },
      {
        file: 'voice-raccoon-ouch-2.mp3',
        duration: 0.313,
        peakDb: -8.5,
      },
    ],
  },
  'voice-sock-cheer': {
    gain: 0.75,
    jitter: 0.04,
    files: [
      {
        file: 'voice-sock-cheer-1.mp3',
        duration: 0.627,
        peakDb: -1.8,
      },
      {
        file: 'voice-sock-cheer-2.mp3',
        duration: 0.627,
        peakDb: -4.7,
      },
    ],
  },
  'voice-sock-sad': {
    gain: 0.6,
    jitter: 0.04,
    files: [
      {
        file: 'voice-sock-sad-1.mp3',
        duration: 0.731,
        peakDb: -8.1,
      },
      {
        file: 'voice-sock-sad-2.mp3',
        duration: 0.836,
        peakDb: -9.7,
      },
    ],
  },
  'voice-sock-ouch': {
    gain: 0.7,
    jitter: 0.04,
    files: [
      {
        file: 'voice-sock-ouch-1.mp3',
        duration: 0.287,
        peakDb: -6,
      },
      {
        file: 'voice-sock-ouch-2.mp3',
        duration: 0.313,
        peakDb: -9.6,
      },
    ],
  },
};
