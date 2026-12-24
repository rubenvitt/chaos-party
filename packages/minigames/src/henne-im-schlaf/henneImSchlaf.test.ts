import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { fuhre, HENNE_RULES as R, HenneLogic, type HenneEvent, type Thief } from './logic.ts';

const STEP = 1 / 60;
const make = () => new HenneLogic([1, 2], createMinigameRng(3), 50_000);
function thief(logic: HenneLogic): Thief {
  const found = logic.thief(1);
  if (!found) throw new Error('kein Dieb');
  return found;
}
function until(logic: HenneLogic, type: HenneEvent['type']): HenneEvent[] {
  while (!logic.finished) {
    const events = logic.step(STEP);
    if (events.some((event) => event.type === type)) return events;
  }
  return [];
}

describe('Henne im Schlaf', () => {
  it('mehr Eier auf einmal zählen überproportional', () => {
    expect([1, 2, 3, 4].map(fuhre)).toEqual([1, 3, 6, 10]);
  });

  it('Rennen weckt sie viel früher als Schleichen', () => {
    const nap = (stick: number) => {
      const logic = make();
      logic.setStick(1, stick, 0);
      until(logic, 'blink');
      return logic.clock.time;
    };
    expect(nap(1)).toBeLessThan(nap(0.5) * 0.4);
  });

  it('wer beim Aufwachen läuft, verliert die Eier; wer steht, bleibt unbemerkt', () => {
    const logic = make();
    const me = thief(logic);
    Object.assign(me, { x: 2, z: 0 });
    logic.take(1);
    expect(logic.eggs(1)).toBe(1);
    // Beide gleich laut, sonst pickt sie den Lautesten.
    for (const other of logic.thieves) other.noise = 5;
    while (logic.hen !== 'wach' && !logic.finished) {
      if (logic.hen === 'schlaf') logic.unrest = 1;
      logic.step(STEP);
    }
    expect(logic.hen).toBe('wach');
    for (let n = 0; n < (R.graceS + 0.1) * 60; n++) logic.step(STEP);
    expect(logic.eggs(1)).toBe(1);
    logic.setStick(1, 0, 1);
    until(logic, 'peck');
    expect(logic.eggs(1)).toBe(0);
  });

  it('den mit Abstand Lautesten pickt sie, auch wenn er stillsteht', () => {
    const logic = make();
    thief(logic).noise = 5;
    const events = until(logic, 'wake');
    expect(events.some((e) => e.type === 'peck' && e.thief.slot === 1)).toBe(true);
  });

  it('im eigenen Nest zählt die Fuhre, goldene Eier bringen mehr', () => {
    const logic = make();
    const me = thief(logic);
    logic.bank.add(1, 3);
    me.gold = 1;
    const [home] = logic.step(STEP);
    expect(home?.type === 'home' && home.points).toBe(6 + R.gold);
    expect(logic.board.get(1)).toBe(6 + R.gold);
    expect(me.gold).toBe(0);
  });
});
