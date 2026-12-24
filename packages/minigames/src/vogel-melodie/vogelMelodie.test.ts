import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { VOGEL_RULES as R, VogelLogic, type Tone, type VogelEvent } from './logic.ts';

const STEP = 1 / 60;
const PUSH: Record<Tone, readonly [number, number]> = {
  hoch: [0, 1],
  rechts: [1, 0],
  tief: [0, -1],
  links: [-1, 0],
};

function until(logic: VogelLogic, phase: string): VogelEvent[] {
  const events: VogelEvent[] = [];
  while (logic.rounds.phase !== phase && !logic.finished) events.push(...logic.step(STEP));
  return events;
}
function sing(logic: VogelLogic, slot: Slot, tones: readonly Tone[]): void {
  for (const tone of tones) {
    logic.setStick(slot, ...PUSH[tone]);
    logic.setStick(slot, 0, 0);
  }
}
const other = (tone: Tone | undefined): Tone => (tone === 'hoch' ? 'tief' : 'hoch');

describe('Vogel-Melodie', () => {
  it('die Lieder werden länger, und der Kuckuck gehört nicht zur Melodie', () => {
    const logic = new VogelLogic([1, 2], createMinigameRng(5), 60_000);
    for (const { tones, cuckoos } of R.rounds) {
      const notes = until(logic, 'fragen').filter(({ type }) => type === 'note');
      expect(notes).toHaveLength(tones + cuckoos);
      expect(logic.notes.filter(({ cuckoo }) => !cuckoo).map(({ tone }) => tone)).toEqual(
        logic.melody,
      );
      expect([logic.notes[0]?.cuckoo, logic.notes.at(-1)?.cuckoo]).toEqual([false, false]);
      until(logic, 'loesen');
      until(logic, 'zeigen');
    }
  });

  it('ein gehaltener Stick singt nur einen Ton', () => {
    const logic = new VogelLogic([1, 2], createMinigameRng(5), 60_000);
    until(logic, 'fragen');
    logic.setStick(1, 0, 1);
    logic.setStick(1, 0.2, 0.9);
    expect(logic.singer(1)?.sung).toEqual(['hoch']);
  });

  it('zählt bis zum ersten Patzer, die Katze rupft die schlechteste Stimme', () => {
    const logic = new VogelLogic([1, 2, 3], createMinigameRng(8), 60_000);
    logic.board.set(3, 5);
    until(logic, 'fragen');
    const { melody } = logic;
    sing(logic, 1, melody);
    sing(logic, 2, [...melody.slice(0, 2), other(melody[2]), ...melody.slice(3)]);
    sing(logic, 3, [other(melody[0]), ...melody.slice(1)]);
    until(logic, 'zeigen');
    expect(logic.board.get(1)).toBe(melody.length);
    expect(logic.board.get(2)).toBe(2);
    expect(logic.board.get(3)).toBe(5 - R.feathers);
  });

  it('singen alle gleich gut, geht die Katze leer aus', () => {
    const logic = new VogelLogic([1, 2], createMinigameRng(8), 60_000);
    until(logic, 'fragen');
    for (const slot of [1, 2] as const) sing(logic, slot, logic.melody);
    expect(until(logic, 'zeigen').some(({ type }) => type === 'cat')).toBe(false);
  });

  it('ist rechtzeitig vor dem Zeitlimit fertig', () => {
    const logic = new VogelLogic([1, 2], createMinigameRng(1), 60_000);
    while (!logic.finished) logic.step(STEP);
    expect(logic.rounds.phase).toBe('ende');
  });
});
