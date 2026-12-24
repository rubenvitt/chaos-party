import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import {
  countGlasses,
  KELLNER_RULES as R,
  KellnerLogic,
  trayRoom,
  type KellnerEvent,
} from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KellnerLogic([1, 2], createMinigameRng(5), 50_000);
  const [me, other] = logic.waiters;
  if (!me || !other) throw new Error('Kellner fehlt');
  Object.assign(me, { x: -3, z: 0 });
  Object.assign(other, { x: 7, z: 0 });
  for (const table of logic.tables) table.waving = false;
  return { logic, me, other };
}
function run(logic: KellnerLogic, seconds: number): KellnerEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Tablett-Kellner', () => {
  it('weich anlaufen hält alle Gläser, Zickzack wirft sie vom Tablett', () => {
    const soft = game();
    for (let n = 1; n <= 40; n++) {
      soft.logic.setStick(1, 0, (n / 40) * 0.8);
      run(soft.logic, 0.03);
    }
    expect(countGlasses(soft.me)).toBe(R.glasses);

    const wild = game();
    for (let n = 0; n < 6; n++) {
      wild.logic.setStick(1, 0, n % 2 ? -1 : 1);
      run(wild.logic, 0.6);
    }
    expect(countGlasses(wild.me)).toBeLessThan(R.glasses);
  });

  it('wer anhält, rückt die Gläser wieder zurecht', () => {
    const { logic, me } = game();
    me.tray.x = 0.45;
    const before = trayRoom(me);
    run(logic, 0.5);
    expect(trayRoom(me)).toBeGreaterThan(before + 0.3);
    expect(countGlasses(me)).toBe(R.glasses);
  });

  it('ein winkender Tisch nimmt alles, was noch steht; Nachschub gibt es am Tresen', () => {
    const { logic, me } = game();
    const [table] = logic.tables;
    if (!table) throw new Error('Tisch fehlt');
    me.glasses[2] = false;
    Object.assign(me, { x: table.x + 1.4, z: table.z });
    expect(run(logic, 0.1)).toEqual([]);
    table.waving = true;
    expect(run(logic, STEP)).toMatchObject([{ type: 'serve', slot: 1, count: R.glasses - 1 }]);
    expect(logic.board.get(1)).toBe(R.glasses - 1);
    expect(table.waving).toBe(false);
    Object.assign(me, { x: -1.7, z: 0 });
    expect(run(logic, STEP).map(({ type }) => type)).toContain('load');
    expect(countGlasses(me)).toBe(R.glasses);
  });

  it('ein Rempler rüttelt an beiden Tabletts und zählt für den Schnelleren', () => {
    const { logic, me, other } = game();
    Object.assign(me, { x: -4, z: 0, vx: 5 });
    Object.assign(other, { x: -3, z: 0 });
    logic.setStick(1, 1, 0);
    const events = run(logic, 0.1);
    expect(events).toContainEqual({ type: 'bump', slot: 1, count: 0 });
    for (const { tray } of [me, other]) expect(Math.abs(tray.x)).toBeGreaterThan(0.05);
  });
});
