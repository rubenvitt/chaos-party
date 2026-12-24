/**
 * Musik-Ausgabe des Browser-Hosts (CHAOS-260): ein `<audio>`-Element je Stück, das der Browser
 * streamt. Anders als die Klänge werden Stücke nicht dekodiert vorgehalten: Zwei Minuten Stereo
 * belegen als Puffer rund 40 MB.
 *
 * Beim Wechsel blendet das alte Stück aus und das neue ein. Ein ausgeblendetes Stück hält an und
 * spielt später an derselben Stelle weiter, damit das Brett nach jedem Minispiel nicht wieder von
 * vorn beginnt. Die Musik geht am Kompressor der Klänge vorbei, sonst drückte jeder Treffer sie weg.
 */
import type { MusicCue } from './music.ts';

/** Zeitkonstante der Blende in s (nach etwa der dreifachen Zeit ist sie fertig). */
export const FADE_SECONDS = 0.4;
/** So lange nach dem Ausblenden hält ein Stück an. */
export const STOP_AFTER_MS = 2000;

/** Was der Spieler vom `<audio>`-Element braucht. */
export type MusicElement = Pick<
  HTMLAudioElement,
  'loop' | 'preload' | 'src' | 'play' | 'pause' | 'paused'
>;

export interface MusicPlayer {
  /** Gewünschtes Stück; `null` = Stille. Gleiches Stück mit anderer Lautstärke blendet nur. */
  set(cue: MusicCue | null): void;
}

export interface MusicPlayerOptions {
  readonly context: AudioContext;
  readonly output: AudioNode;
  readonly urls: Readonly<Record<string, string>>;
  readonly createElement?: () => MusicElement;
}

interface Track {
  readonly element: MusicElement;
  readonly level: GainNode;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

export function createMusicPlayer(options: MusicPlayerOptions): MusicPlayer {
  const { context, output, urls } = options;
  const createElement = options.createElement ?? (() => new Audio());
  const tracks = new Map<string, Track>();
  let current: string | null = null;

  function track(file: string): Track | null {
    const known = tracks.get(file);
    if (known) return known;
    const url = urls[file];
    if (url === undefined) {
      console.warn(`Musik ${file} fehlt`);
      return null;
    }
    const element = createElement();
    element.loop = true;
    element.preload = 'auto';
    element.src = url;
    const level = context.createGain();
    level.gain.value = 0;
    context.createMediaElementSource(element as HTMLAudioElement).connect(level);
    level.connect(output);
    const created: Track = { element, level, stopTimer: null };
    tracks.set(file, created);
    return created;
  }

  function fadeOut(file: string) {
    const old = tracks.get(file);
    if (!old) return;
    old.level.gain.setTargetAtTime(0, context.currentTime, FADE_SECONDS);
    old.stopTimer ??= setTimeout(() => {
      old.stopTimer = null;
      old.element.pause();
    }, STOP_AFTER_MS);
  }

  return {
    set(cue) {
      const file = cue?.file ?? null;
      if (current !== null && current !== file) fadeOut(current);
      current = file;
      if (!cue) return;
      const next = track(cue.file);
      if (!next) return;
      if (next.stopTimer !== null) {
        clearTimeout(next.stopTimer);
        next.stopTimer = null;
      }
      next.level.gain.setTargetAtTime(cue.gain, context.currentTime, FADE_SECONDS);
      if (next.element.paused) {
        next.element.play().catch((error: unknown) => {
          console.warn(`Musik ${cue.file} startet nicht`, error);
        });
      }
    },
  };
}
