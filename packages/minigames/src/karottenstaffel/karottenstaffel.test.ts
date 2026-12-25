import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { RELAY_RULES as R, RelayLogic } from './logic.ts';

const STEP = 1 / 60;
// Ohne Aufstellung spielen 1 und 4 gegen 2 und 3.
const make = (seed = 3) => new RelayLogic([1, 2, 3, 4], createMinigameRng(seed), 45_000);
function run(logic: RelayLogic, seconds: number) {
  return Array.from({ length: Math.round(seconds * 60) }, () => logic.step(STEP)).flat();
}

/** Hase weit weg und satt, damit er nicht stört. */
function calm(logic: RelayLogic, lane: 0 | 1 = 1) {
  Object.assign(logic.hare, { lane, state: 'rest', until: 99, x: 0 });
  return logic;
}

describe('Karottenstaffel', () => {
  it('am Ende übernimmt die andere Person und läuft zurück', () => {
    const logic = calm(make());
    const [team] = logic.teams;
    team.x = R.half - 0.3;
    logic.setStick(1, 1);
    expect(run(logic, 0.2).map(({ type }) => type)).toContain('pass');
    expect([team.runner, team.dir]).toEqual([4, -1]);
    expect(logic.sides).toEqual([R.pieces, 0]);
  });

  it('ohne Sprung fällt man über die Hürde, danach liegt sie', () => {
    const logic = calm(make());
    const [team] = logic.teams;
    team.x = R.hurdles[0] - 1;
    logic.setStick(1, 1);
    expect(run(logic, 0.4).map(({ type }) => type)).toContain('trip');
    run(logic, R.tripS + 0.6);
    expect(team.x).toBeGreaterThan(R.hurdles[0]);
  });

  it('mit Sprung geht es glatt drüber', () => {
    const logic = calm(make());
    const [team] = logic.teams;
    team.x = R.hurdles[0] - 0.9;
    logic.setStick(1, 1);
    logic.press(1);
    expect(run(logic, 0.5).map(({ type }) => type)).not.toContain('trip');
    expect(team.x).toBeGreaterThan(R.hurdles[0]);
  });

  it('der Hase beißt ab, wenn niemand springt', () => {
    const bites = (jump: boolean) => {
      const logic = make();
      const [team] = logic.teams;
      Object.assign(logic.hare, { lane: 0, state: 'wind', until: 0.3, x: 0.6 });
      team.x = 0;
      run(logic, 0.1);
      if (jump) logic.press(1);
      run(logic, 0.25);
      return R.pieces - team.pieces;
    };
    expect([bites(false), bites(true)]).toEqual([1, 0]);
  });

  it('wer wartet, lockt den Hasen auf die andere Bahn', () => {
    const logic = calm(make(), 0);
    expect(logic.press(4)).toEqual({ type: 'leaf', slot: 4, lane: 1 });
    expect(logic.hare.lane).toBe(1);
    expect(logic.leafReady(4)).toBe(false);
  });

  it('bleibt jemand mit der Karotte stehen, läuft die andere Person los', () => {
    const logic = calm(make());
    logic.setStick(4, 1);
    run(logic, R.napS + 0.1);
    expect(logic.teams[0].runner).toBe(4);
  });
});
