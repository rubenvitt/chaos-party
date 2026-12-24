import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TORTEN_RULES as R, TortenLogic, type Cake, type Guest } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new TortenLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.guests;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

/** Eine Torte, die in `s` Sekunden bei `to` landet. */
function throwAt(logic: TortenLogic, to: Guest, s: number, by: Cake['by'] = null) {
  const now = logic.clock.time;
  const from = { x: 0, z: 0 };
  logic.cakes.push({ id: 900, from, to, by, bounces: 0, thrownAt: now, landsAt: now + s });
}

function run(logic: TortenLogic, s: number) {
  const events = [];
  for (let i = 0; i < Math.round(s * 60); i++) events.push(...logic.step(STEP));
  return events;
}

describe('Tortenschleuder', () => {
  it('ohne Deckel klatscht es ins Gesicht', () => {
    const { logic, who } = game();
    logic.board.set(1, 5);
    throwAt(logic, who, 0.1);
    expect(run(logic, 0.15).map((event) => event.type)).toContain('face');
    expect(logic.board.get(1)).toBe(5 - R.facePoints);
    expect(logic.isUp(who)).toBe(false);
  });

  it('im letzten Moment gehoben: mehr Punkte, keine Delle', () => {
    const { logic, who } = game();
    throwAt(logic, who, 0.2);
    run(logic, 0.05);
    logic.lift(1);
    const block = run(logic, 0.2).find((event) => event.type === 'block');
    expect(block).toMatchObject({ who, perfect: true });
    expect(who.lid).toBe(R.lidHolds);
    expect(logic.board.get(1)).toBe(R.perfectPoints);
  });

  it('dauernd oben zerbeult der Deckel, später gibt es einen neuen', () => {
    const { logic, who, other } = game();
    logic.lift(1);
    run(logic, 0.5);
    for (let n = 0; n < R.lidHolds; n++) {
      throwAt(logic, who, 0);
      run(logic, STEP);
      logic.cakes.length = 0;
    }
    expect(who.lid).toBe(0);
    expect(logic.isUp(who)).toBe(false);
    other.lid = 0;
    while (logic.clock.time < who.lidAt + 0.05) logic.step(STEP);
    expect(who.lid).toBeGreaterThan(0);
  });

  it('Abpraller fliegen dorthin, wohin der Stick zeigt, und bringen Punkte', () => {
    const { logic, who } = game(4);
    const goal = logic.guests[2];
    if (!goal) throw new Error('Ziel fehlt');
    logic.setStick(1, (goal.x - who.x) / 9, (goal.z - who.z) / 9);
    expect(logic.aimOf(who)).toBe(goal);
    logic.setStick(1, 0, 0);
    expect(logic.aimOf(who)).toBe(logic.guests[1]);
    throwAt(logic, goal, 0, 1);
    run(logic, STEP);
    expect(logic.board.get(1)).toBe(R.hitPoints);
  });

  it('ein kurzer Tipp hält den Deckel nur einen Augenblick', () => {
    const { logic, who } = game();
    logic.lift(1);
    logic.lower(1);
    expect(logic.isUp(who)).toBe(true);
    run(logic, R.tapS + 0.05);
    expect(logic.isUp(who)).toBe(false);
  });

  it('der Roboter zielt sichtbar und nie zweimal nacheinander auf dieselbe Person', () => {
    const { logic } = game(4);
    let last = 0;
    let throws = 0;
    while (!logic.finished) {
      for (const event of logic.step(STEP)) {
        if (event.type !== 'aim') continue;
        expect(event.to.slot).not.toBe(last);
        last = event.to.slot;
        throws++;
      }
    }
    expect(throws).toBeGreaterThan(15);
  });
});
