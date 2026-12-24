/**
 * Hintergrundmusik (CHAOS-260): Welches Stück läuft in welcher Spielphase? Rein und ohne
 * `import.meta` – der Browser-Host spielt die Wahl mit `musicPlayer.ts`, der Apple-Host bündelt das
 * für JavaScriptCore und schickt sie als `renderState().music` an Swift (`app/MusicPlayer.swift`).
 *
 * Die Dateien liegen unter `packages/assets/music/` (Auswahl in `packages/assets/music.json`).
 * Brett und Minispiele haben mehrere Stücke; die Runde bestimmt, welches läuft. So wechselt die
 * Musik ohne Zufall und ist nach dem Neuladen des Hosts wieder dieselbe.
 */
import { MUSIC_FILES } from '@chaos-party/assets/music-files';
import type { BoardView } from '@chaos-party/protocol';

export const MUSIC_SCENES = ['lobby', 'board', 'minigame', 'finale'] as const;
export type MusicScene = (typeof MUSIC_SCENES)[number];

export interface MusicCue {
  /** Dateiname unter `packages/assets/music/` (z. B. `board-1.mp3`). */
  readonly file: string;
  /** Lautstärke 0…1 vor der Gesamtlautstärke. */
  readonly gain: number;
}

/** In der Pause läuft die Musik leise weiter: Die Partie steht, ist aber nicht abgebrochen. */
export const PAUSED_FACTOR = 0.35;
/** In der Anleitung leiser, damit man beim Lesen und Absprechen nicht dagegen anredet. */
export const INTRO_FACTOR = 0.6;

/** Stand der Partie, soweit ihn die Musik braucht; `null` = Lobby. */
export type MusicView = Pick<BoardView, 'gamePhase' | 'paused' | 'round'>;

export function musicScene(view: MusicView | null, minigameShown: boolean): MusicScene {
  if (view === null) return 'lobby';
  if (view.gamePhase === 'game-results') return 'finale';
  return minigameShown ? 'minigame' : 'board';
}

/** Stück und Lautstärke zum Stand; `null` nur, wenn es für die Szene keine Datei gibt. */
export function musicFor(view: MusicView | null, minigameShown: boolean): MusicCue | null {
  const scene = musicScene(view, minigameShown);
  const set = MUSIC_FILES[scene];
  if (!set || set.files.length === 0) return null;
  const round = Math.max(1, view?.round ?? 1);
  const file = set.files[(round - 1) % set.files.length];
  if (!file) return null;
  let gain = set.gain;
  if (view?.paused) gain *= PAUSED_FACTOR;
  else if (view?.gamePhase === 'minigame-intro' && minigameShown) gain *= INTRO_FACTOR;
  return { file: file.file, gain };
}
