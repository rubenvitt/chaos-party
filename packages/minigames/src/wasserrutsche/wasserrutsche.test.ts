import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RUTSCH_RULES as R, RutschLogic, type RutschEvent } from './logic.ts';

const STEP = 1 / 60;

function game() {
  const logic = new RutschLogic([1, 2], createMinigameRng(7), 60_000);
  const me = logic.slider(1);
  const other = logic.slider(2);
  if (!me || !other) throw new Error('Spieler fehlt');
  return { logic, me, other };
}
function run(logic: RutschLogic, seconds: number): RutschEvent[] {
  return Array.from({ length: Math.round(seconds / STEP) }, () => logic.step(STEP)).flat();
}

describe('Wasserrutsche', () => {
  /** Setzt den ersten Platz an den Anfang des passenden Abschnitts. */
  function at(kind: string, level = 0) {
    const all = game();
    const section = all.logic.sections.find((one) => one.kind === kind && one.level === level);
    if (!section) throw new Error('Abschnitt fehlt');
    Object.assign(all.me, { resting: false, distance: section.from + 0.1, speed: R.speed.lie });
    return { ...all, section };
  }

  it('liegend ist man schneller als sitzend, bremsen geht auch', () => {
    const speed = (y: number) => {
      const { logic, me } = game();
      logic.sections.length = 0;
      logic.steer(1, 0, 1);
      logic.steer(1, 0, y);
      run(logic, 4);
      return me.speed;
    };
    expect(speed(1)).toBeGreaterThan(speed(0) + 3);
    expect(speed(-1)).toBeLessThan(speed(0) - 2);
  });

  it('sitzt oben, bis man sich abstößt', () => {
    const { logic, me, other } = game();
    logic.steer(1, 0, 1);
    run(logic, 1);
    expect(me.distance).toBeGreaterThan(3);
    expect(other.distance).toBe(0);
  });

  it('eine scharfe Kurve wirft hinaus, wer mit vollem Tempo nicht gegenlehnt', () => {
    const { logic, me, section } = at('kurve', 3);
    logic.steer(1, 0, 1);
    expect(run(logic, 1)).toContainEqual({ type: 'out', slot: 1 });
    expect(me.outSide).toBe(Math.sign(section.bend));
    expect(run(logic, R.out.airS)).toContainEqual({ type: 'back', slot: 1 });
  });

  it('gebremst und gegengelehnt bleibt man auch in der schärfsten Kurve drin', () => {
    const { logic, me, section } = at('kurve', 3);
    me.speed = R.speed.sit;
    logic.steer(1, -Math.sign(section.bend), 0);
    const events = run(logic, (section.to - section.from) / R.speed.sit);
    expect(events.map(({ type }) => type)).not.toContain('out');
  });

  it('in der Röhre kann nichts passieren', () => {
    const { logic, section } = at('roehre');
    logic.steer(1, 1, 1);
    const events = run(logic, (section.to - section.from) / R.speed.lie - 0.1);
    expect(events.map(({ type }) => type)).not.toContain('out');
  });

  it('Spritzwasser gibt Schwung, wenn man an seiner Seite rutscht', () => {
    const { logic, me } = game();
    logic.sections.length = 0;
    logic.splashes.splice(0, 99, { id: 0, at: 0.1, side: 1 });
    Object.assign(me, { resting: false, phi: R.splash.at });
    expect(run(logic, 0.3).map(({ type }) => type)).toContain('splash');
    expect(me.boost).toBeGreaterThan(0);
  });
});
