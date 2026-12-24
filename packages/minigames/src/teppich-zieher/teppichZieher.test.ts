import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TEPPICH_RULES as R, TeppichLogic } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new TeppichLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.tuggers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

function run(logic: TeppichLogic, seconds: number) {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) events.push(...logic.step(STEP));
  return events;
}

/** Person 1 steht mitten auf dem einzigen Teppich in der Raummitte. */
function onRug() {
  const all = game();
  const [rug] = all.logic.rugs;
  if (!rug) throw new Error('Teppich fehlt');
  Object.assign(rug, { x: 0, z: 0 });
  Object.assign(all.who, { x: 0, z: 0 });
  all.other.pullReadyAt = 0;
  return { ...all, rug };
}

describe('Teppich-Zieher', () => {
  it('es liegt ein Teppich weniger als Personen, er zählt nur für eine', () => {
    const { logic, who, other, rug } = onRug();
    expect(logic.rugs).toHaveLength(1);
    Object.assign(other, { x: rug.x + 0.95, z: rug.z });
    run(logic, R.payS + 0.02);
    expect(logic.ownerOf(rug)).toBe(who);
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([1, 0]);
  });

  it('wer lange genug zieht, wirft um und bekommt den Teppich vor die Füße', () => {
    const { logic, who, other, rug } = onRug();
    Object.assign(other, { x: rug.x + 2.6, z: rug.z });
    expect(logic.grab(2)).toEqual({ type: 'grab', who: other });
    const events = run(logic, R.pull.seconds + 0.05);
    expect(events).toContainEqual({ type: 'yank', who: other, fallen: [who] });
    expect(logic.board.get(2)).toBe(R.tumblePoints);
    expect(Math.hypot(rug.x - other.x, rug.z - other.z)).toBeLessThan(R.layAt + 0.1);
  });

  it('loslassen bricht das Ziehen ab', () => {
    const { logic, other, rug } = onRug();
    Object.assign(other, { x: rug.x + 2.6, z: rug.z });
    logic.grab(2);
    run(logic, 0.3);
    logic.release(2);
    expect(run(logic, 1).some((event) => event.type === 'yank')).toBe(false);
  });

  it('wer zieht, wird beim Hineinrennen umgeworfen', () => {
    const { logic, who, other, rug } = onRug();
    Object.assign(other, { x: rug.x + 1.6, z: rug.z });
    logic.grab(2);
    logic.setStick(1, 1, 0);
    expect(run(logic, 0.4)).toContainEqual({ type: 'bowl', who: other, by: who });
    expect(logic.board.get(1)).toBeGreaterThanOrEqual(R.tumblePoints);
    expect(other.pulling).toBeNull();
  });
});
