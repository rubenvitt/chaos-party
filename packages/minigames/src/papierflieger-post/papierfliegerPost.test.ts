import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { leadAngle } from './bot.ts';
import { POST_RULES as R, PostLogic, type PostEvent } from './logic.ts';

const STEP = 1 / 60;

/** Fester Wind, der Zug fährt wie gewohnt. */
function game(wind = 0) {
  const logic = new PostLogic([1, 2], createMinigameRng(7), 45_000);
  const me = logic.sender(1);
  if (!me) throw new Error('Platz fehlt');
  logic.wind = wind;
  return { logic, me };
}
function wait(logic: PostLogic, seconds: number): PostEvent[] {
  const events: PostEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) events.push(...logic.step(STEP));
  return events;
}
/** Zielt mit Vorhalt auf einen Kasten und wirft. */
function send({ logic, me }: ReturnType<typeof game>) {
  const box = logic.boxes.find((each) => Math.abs(each.x - me.x) < 2 && !logic.isClosed(each));
  if (!box) throw new Error('kein Kasten');
  me.aim = leadAngle(logic, me, box) ?? 0;
  logic.throwPlane(1);
  return { box, events: wait(logic, 2) };
}

describe('Papierflieger-Post', () => {
  it('mit Vorhalt trifft der Flieger, auch bei Wind', () => {
    for (const wind of [0, R.wind, -R.wind]) {
      const setup = game(wind);
      const { box, events } = send(setup);
      const landed = events.find(({ type }) => type === 'hit' || type === 'centre');
      expect(landed).toBeDefined();
      expect(setup.logic.board.get(1)).toBe(box.value + (landed?.type === 'centre' ? 1 : 0));
    }
  });

  it('der Wind trägt den Flieger seitlich weg', () => {
    const drift = (wind: number) => {
      const { logic, me } = game(wind);
      me.aim = 0;
      logic.throwPlane(1);
      wait(logic, 1.2);
      return (logic.planes[0]?.x ?? 0) - me.x;
    };
    expect(drift(0)).toBeCloseTo(0);
    expect(drift(R.wind)).toBeGreaterThan(1);
    expect(drift(-R.wind)).toBeLessThan(-1);
  });

  it('ein voller Kasten ist eine Weile zu', () => {
    const { logic, me } = game();
    for (const box of logic.boxes) box.closedUntil = 9;
    const [box] = logic.boxes.filter(({ x }) => Math.abs(x - me.x) < 2);
    if (!box) throw new Error('kein Kasten');
    me.aim = leadAngle(logic, me, box) ?? 0;
    logic.throwPlane(1);
    expect(wait(logic, 2).map(({ type }) => type)).toEqual(['closed']);
    expect(logic.board.get(1)).toBe(0);
  });

  it('der Wind kündigt sich an, bevor er dreht', () => {
    const { logic } = game();
    const types = wait(logic, R.windS[1] + 0.1).map(({ type }) => type);
    expect(types.indexOf('warn')).toBeGreaterThanOrEqual(0);
    expect(types.indexOf('wind')).toBeGreaterThan(types.indexOf('warn'));
  });
});
