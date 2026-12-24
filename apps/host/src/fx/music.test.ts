import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MUSIC_FILES } from '@chaos-party/assets/music-files';
import { describe, expect, it } from 'vitest';
import {
  INTRO_FACTOR,
  MUSIC_SCENES,
  musicFor,
  musicScene,
  PAUSED_FACTOR,
  type MusicView,
} from './music.ts';

const musicDir = fileURLToPath(new URL('../../../../packages/assets/music/', import.meta.url));
const view = (patch: Partial<MusicView> = {}): MusicView => ({
  gamePhase: 'roll',
  paused: false,
  round: 1,
  ...patch,
});

describe('Musik je Spielphase (CHAOS-260)', () => {
  it('Lobby, Brett, Minispiel und Finale haben eigene Musik', () => {
    expect(musicScene(null, false)).toBe('lobby');
    expect(musicScene(view(), false)).toBe('board');
    expect(musicScene(view({ gamePhase: 'minigame-play' }), true)).toBe('minigame');
    expect(musicScene(view({ gamePhase: 'game-results' }), false)).toBe('finale');
  });

  it('jede Szene hat Dateien, die im Repository liegen, mit Lautstärke unter den Klängen', () => {
    expect(Object.keys(MUSIC_FILES).sort()).toEqual([...MUSIC_SCENES].sort());
    for (const [scene, set] of Object.entries(MUSIC_FILES)) {
      expect(set.files.length, scene).toBeGreaterThan(0);
      expect(set.gain, scene).toBeGreaterThan(0);
      expect(set.gain, scene).toBeLessThanOrEqual(0.7);
      for (const file of set.files) {
        expect(existsSync(`${musicDir}${file.file}`), file.file).toBe(true);
        expect(file.duration, file.file).toBeGreaterThan(10);
        expect(file.peakDb, file.file).toBeLessThanOrEqual(0);
      }
    }
  });

  it('die Runde wechselt das Stück, derselbe Stand gibt dasselbe Stück', () => {
    const files = MUSIC_FILES.board?.files.map((f) => f.file) ?? [];
    const played = files.map((_, i) => musicFor(view({ round: i + 1 }), false)?.file);
    expect(played).toEqual(files);
    expect(musicFor(view({ round: files.length + 1 }), false)?.file).toBe(files[0]);
    expect(musicFor(view({ round: 0 }), false)?.file).toBe(files[0]);
  });

  it('Pause und Anleitung sind leiser, das Stück bleibt', () => {
    const play = musicFor(view({ gamePhase: 'minigame-play' }), true);
    const intro = musicFor(view({ gamePhase: 'minigame-intro' }), true);
    const paused = musicFor(view({ gamePhase: 'minigame-play', paused: true }), true);
    expect(intro?.file).toBe(play?.file);
    expect(paused?.file).toBe(play?.file);
    expect(intro?.gain).toBeCloseTo((play?.gain ?? 0) * INTRO_FACTOR);
    expect(paused?.gain).toBeCloseTo((play?.gain ?? 0) * PAUSED_FACTOR);
  });
});
