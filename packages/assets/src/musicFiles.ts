/**
 * Musik-Dateien (CHAOS-260), erzeugt von `src/import/music.ts` aus `music.json` – nicht von Hand
 * ändern. Je Anlass: Lautstärke im Mix und die Dateien unter `music/` mit Dauer (s) und
 * Spitzenpegel (dBTP). Lizenz: Icons8 (siehe Manifest), nicht CC0.
 */
export interface MusicFile {
  readonly file: string;
  readonly duration: number;
  readonly peakDb: number;
}

export interface MusicFileSet {
  readonly gain: number;
  readonly files: readonly MusicFile[];
}

export const MUSIC_FILES: Readonly<Record<string, MusicFileSet>> = {
  lobby: {
    gain: 0.5,
    files: [
      {
        file: 'lobby-1.mp3',
        duration: 107.325,
        peakDb: -5.9,
      },
    ],
  },
  board: {
    gain: 0.5,
    files: [
      {
        file: 'board-1.mp3',
        duration: 97.572,
        peakDb: -3.3,
      },
      {
        file: 'board-2.mp3',
        duration: 95.898,
        peakDb: -5,
      },
    ],
  },
  minigame: {
    gain: 0.5,
    files: [
      {
        file: 'minigame-1.mp3',
        duration: 107.988,
        peakDb: -8.4,
      },
      {
        file: 'minigame-2.mp3',
        duration: 104.3,
        peakDb: -5.9,
      },
      {
        file: 'minigame-3.mp3',
        duration: 111.9,
        peakDb: -5.6,
      },
    ],
  },
  finale: {
    gain: 0.6,
    files: [
      {
        file: 'finale-1.mp3',
        duration: 104.699,
        peakDb: -5.7,
      },
    ],
  },
};
