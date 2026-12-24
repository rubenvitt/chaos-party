import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from './audio.ts';
import { createMusicPlayer, STOP_AFTER_MS } from './musicPlayer.ts';

class FakeElement {
  loop = false;
  preload = '' as HTMLAudioElement['preload'];
  src = '';
  paused = true;
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
}

function setup() {
  const elements: FakeElement[] = [];
  const levels: { value: number }[] = [];
  const node = { connect: () => undefined, disconnect: () => undefined };
  const context = {
    state: 'running',
    currentTime: 0,
    sampleRate: 10,
    destination: node,
    createGain: () => {
      const gain = {
        value: 1,
        setTargetAtTime(value: number) {
          this.value = value;
        },
      };
      levels.push(gain);
      return { ...node, gain };
    },
    createMediaElementSource: () => node,
    createDynamicsCompressor: () => ({ ...node, threshold: { value: 0 }, ratio: { value: 0 } }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(10) }),
  } as unknown as AudioContext;
  const createElement = () => {
    const element = new FakeElement();
    elements.push(element);
    return element;
  };
  const urls = { 'a.mp3': '/a.mp3', 'b.mp3': '/b.mp3' };
  return { elements, levels, context, createElement, urls };
}

describe('Musik-Ausgabe (CHAOS-260)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function player() {
    const s = setup();
    const music = createMusicPlayer({ ...s, output: s.context.destination });
    return { ...s, music };
  }

  it('spielt in Schleife und blendet beim Wechsel über', () => {
    const { music, elements, levels } = player();
    music.set({ file: 'a.mp3', gain: 0.5 });
    expect(elements[0]).toMatchObject({ loop: true, src: '/a.mp3', paused: false });
    expect(levels[0]?.value).toBe(0.5);

    music.set({ file: 'b.mp3', gain: 0.4 });
    expect(levels.map((l) => l.value)).toEqual([0, 0.4]);
    expect(elements[0]?.paused).toBe(false);
    vi.advanceTimersByTime(STOP_AFTER_MS);
    expect(elements.map((e) => e.paused)).toEqual([true, false]);
  });

  it('kommt ein Stück zurück, spielt dasselbe Element weiter, auch mitten in der Blende', () => {
    const { music, elements } = player();
    music.set({ file: 'a.mp3', gain: 0.5 });
    music.set({ file: 'b.mp3', gain: 0.5 });
    music.set({ file: 'a.mp3', gain: 0.5 });
    vi.advanceTimersByTime(STOP_AFTER_MS);
    expect(elements).toHaveLength(2);
    expect(elements.map((e) => e.paused)).toEqual([false, true]);
    expect(elements[0]?.play).toHaveBeenCalledTimes(1);
  });

  it('andere Lautstärke blendet nur, Stille hält an, fehlende Datei stört nicht', () => {
    const { music, elements, levels } = player();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    music.set({ file: 'a.mp3', gain: 0.5 });
    music.set({ file: 'a.mp3', gain: 0.2 });
    expect(elements[0]?.play).toHaveBeenCalledTimes(1);
    expect(levels[0]?.value).toBe(0.2);
    music.set({ file: 'fehlt.mp3', gain: 0.5 });
    vi.advanceTimersByTime(STOP_AFTER_MS);
    expect(elements).toHaveLength(1);
    expect(elements[0]?.paused).toBe(true);
    music.set(null);
  });

  it('Engine: Wunsch vor der Nutzer-Geste läuft nach unlock(), stumm oder ohne Musik nie', () => {
    const start = (options: { muted?: boolean; musicEnabled?: boolean }) => {
      const s = setup();
      const engine = createSoundEngine({
        muted: options.muted ?? false,
        musicEnabled: options.musicEnabled ?? true,
        createContext: () => s.context,
        sampleUrls: {},
        musicUrls: s.urls,
        createMusicElement: s.createElement,
      });
      engine.setMusic({ file: 'a.mp3', gain: 0.5 });
      expect(s.elements).toHaveLength(0);
      engine.unlock();
      expect(engine.music?.file).toBe('a.mp3');
      return s.elements;
    };
    expect(start({})).toHaveLength(1);
    expect(start({ muted: true })).toHaveLength(0);
    expect(start({ musicEnabled: false })).toHaveLength(0);
  });
});
