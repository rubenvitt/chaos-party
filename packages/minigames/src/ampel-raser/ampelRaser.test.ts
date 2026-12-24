import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { AMPEL_RULES as R, AmpelLogic, type AmpelEvent, type Light } from './logic.ts';

const STEP = 1 / 60;
const game = () => new AmpelLogic([1, 2], createMinigameRng(5), 45_000);

function toLight(logic: AmpelLogic, light: Light, extra = 0): AmpelEvent[] {
  const events: AmpelEvent[] = [];
  while (logic.light !== light) events.push(...logic.step(STEP));
  const end = logic.clock.time + extra;
  while (logic.clock.time < end) events.push(...logic.step(STEP));
  return events;
}

describe('Ampel-Raser', () => {
  it('Gelb ist der Turbo', () => {
    const logic = game();
    logic.gas(1, true);
    toLight(logic, 'yellow');
    expect(logic.racer(1)?.speed).toBeCloseTo(R.speed.green, 0);
    toLight(logic, 'yellow', 0.5);
    expect(logic.racer(1)?.speed).toBeGreaterThan(R.speed.green * 1.4);
  });

  it('wer bei Rot noch rollt, wird geblitzt; wer rechtzeitig bremst, nicht', () => {
    const logic = game();
    logic.gas(1, true);
    logic.gas(2, true);
    toLight(logic, 'yellow', 0.1);
    logic.gas(2, false);
    const events = toLight(logic, 'red', 0.5);
    expect(events).toContainEqual({ type: 'flash', slot: 1 });
    expect(events).not.toContainEqual({ type: 'flash', slot: 2 });
    expect(logic.racer(1)?.speed).toBe(0);
  });

  it('eine kurze Schrecksekunde nach dem Umschalten ist erlaubt', () => {
    const logic = game();
    logic.gas(1, true);
    toLight(logic, 'yellow');
    logic.gas(1, false);
    toLight(logic, 'green');
    logic.gas(1, true);
    toLight(logic, 'yellow', 0.05);
    toLight(logic, 'red');
    expect(logic.tally.get(1, 'blitz')).toBe(0);
  });

  it('das Ziel beendet das Rennen, nur der Sieger bekommt die volle Strecke', () => {
    const logic = game();
    const [first, second] = logic.racers;
    if (!first || !second) throw new Error('fehlt');
    first.distance = R.course - 1;
    second.distance = R.course - 0.9;
    second.speed = 0;
    logic.gas(1, true);
    while (!logic.finished) logic.step(STEP);
    expect(logic.winner).toBe(1);
    expect([logic.board.get(1), logic.board.get(2)]).toEqual([R.course, R.course - 1]);
  });
});
