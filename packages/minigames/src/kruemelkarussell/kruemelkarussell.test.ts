import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { KARUSSELL_RULES as R, KarussellLogic, drift, type Crumb } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new KarussellLogic([1, 2], createMinigameRng(6), 30_000);
  const [who, other] = logic.riders;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

describe('Krümelkarussell', () => {
  it('die Fliehkraft wächst mit Drehtempo und Abstand und zeigt immer nach außen', () => {
    const out = (r: number, omega: number) => drift({ x: r, z: 0 }, omega, R.slideFigure).x;
    expect(out(4, 0.8)).toBeGreaterThan(out(4, 0.4));
    expect(out(4, 0.8)).toBeGreaterThan(out(2, 0.8));
    expect(out(4, -0.8)).toBeCloseTo(out(4, 0.8));
    // Mitgetragen wird man in Drehrichtung.
    expect(Math.sign(drift({ x: 4, z: 0 }, 0.8, 0).z)).toBe(1);
    // Nach innen laufen geht auch im Schleudergang am Rand noch.
    expect(drift({ x: R.radius, z: 0 }, R.finaleSpin, R.slideFigure).x).toBeLessThan(R.speed);
  });

  it('Krümel zählen 1, Kirschen 4', () => {
    const { logic, who } = game();
    for (const cherry of [false, true]) {
      const crumb: Crumb = { id: cherry ? 901 : 900, x: who.x, z: who.z, cherry, bornAt: 0 };
      logic.crumbs.push(crumb);
      expect(logic.step(STEP)).toContainEqual({ type: 'collect', crumb, slot: 1 });
    }
    expect(logic.board.get(1)).toBe(5);
  });

  it('Krümel rutschen von selbst hinunter', () => {
    const { logic, who, other } = game();
    who.outUntil = other.outUntil = 99;
    const crumb: Crumb = { id: 900, x: 5, z: 0, cherry: false, bornAt: 0 };
    logic.crumbs.push(crumb);
    let lost = false;
    for (let i = 0; i < 240 && !lost; i++) {
      lost = logic.step(STEP).some((event) => event.type === 'lost' && event.crumb === crumb);
    }
    expect(lost).toBe(true);
  });

  it('wer hinunterrutscht, verliert Punkte und Zeit und kommt auf der Torte zurück', () => {
    const { logic, who } = game();
    logic.board.set(1, 5);
    Object.assign(who, { x: R.radius - 0.01, z: 0 });
    logic.setStick(1, 1, 0);
    expect(logic.step(STEP).map((event) => event.type)).toContain('fall');
    expect(logic.board.get(1)).toBe(5 - R.fallPoints);
    expect(logic.isOut(who)).toBe(true);
    logic.setStick(1, 0, 0);
    for (let i = 0; i < (R.fallS + 0.1) * 60; i++) logic.step(STEP);
    expect(logic.isOut(who)).toBe(false);
    expect(Math.hypot(who.x, who.z)).toBeLessThan(R.radius);
  });

  it('jeder Tempowechsel ist vorher angesagt', () => {
    const { logic } = game();
    let last = logic.target;
    let warned = false;
    let changes = 0;
    while (!logic.finished) {
      const events = logic.step(STEP);
      if (events.some((event) => event.type === 'warn')) warned = true;
      if (logic.target === last) continue;
      expect(warned).toBe(true);
      [last, warned] = [logic.target, false];
      changes++;
    }
    expect(changes).toBeGreaterThanOrEqual(3);
    expect(Math.abs(logic.target)).toBe(R.finaleSpin);
  });
});
