import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PENDEL_RULES as R, PendelLogic, bobZ, sweeps } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new PendelLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.crossers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

/** Alle Pendel ganz außen festhalten, damit der Steg frei ist. */
function park(logic: PendelLogic) {
  for (const pendulum of logic.pendulums) {
    Object.assign(pendulum, { phase: Math.PI / 2, holdUntil: 999, next: null });
  }
}

describe('Pendel-Parade', () => {
  it('die Kugel fegt nur in der Mitte ihrer Schwingung über den Steg', () => {
    expect(bobZ(Math.PI / 2)).toBeCloseTo(R.amplitude);
    expect(sweeps(0, 0)).toBe(true);
    expect(sweeps(Math.PI / 2, 0)).toBe(false);
  });

  it('jedes passierte Pendel zählt einmal, das Ufer extra, dann geht es zurück', () => {
    const { logic, who } = game();
    logic.setStick(1, 1);
    let banked = false;
    for (let i = 0; i < 300 && !banked; i++) {
      park(logic);
      banked = logic.step(STEP).some((event) => event.type === 'bank');
    }
    expect(banked).toBe(true);
    expect(logic.board.get(1)).toBe(R.pendulums.length * R.passPoints + R.bankPoints);
    expect(who.goal).toBe(-1);
    // Hin und her vor demselben Ufer bringt nichts.
    for (let i = 0; i < 30; i++) logic.step(STEP);
    expect(logic.board.get(1)).toBe(R.pendulums.length * R.passPoints + R.bankPoints);
  });

  it('getroffen heißt Wasser und zurück ans letzte Ufer, Punkte bleiben', () => {
    const { logic, who } = game();
    park(logic);
    logic.board.set(1, 4);
    const [pendulum] = logic.pendulums;
    if (!pendulum) throw new Error('Pendel fehlt');
    pendulum.phase = 0;
    who.x = pendulum.x;
    expect(logic.step(STEP).map((event) => event.type)).toContain('splash');
    expect(logic.isOut(who)).toBe(true);
    expect(who.x).toBeLessThan(-R.bankX);
    expect(logic.board.get(1)).toBe(4);
  });

  it('ein neuer Takt ist vorher angesagt und beginnt am Umkehrpunkt', () => {
    const { logic } = game();
    let changes = 0;
    const before = logic.pendulums.map(({ period, next }) => ({ period, next }));
    while (logic.clock.time < 20) {
      logic.step(STEP);
      for (const [n, { period, next, phase }] of logic.pendulums.entries()) {
        const old = before[n];
        if (old && old.period !== period) {
          expect(period).toBe(old.next);
          expect(Math.abs(bobZ(phase))).toBeCloseTo(R.amplitude, 1);
          changes++;
        }
        before[n] = { period, next };
      }
    }
    expect(changes).toBeGreaterThan(3);
  });
});
