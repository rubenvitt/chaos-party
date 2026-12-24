import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { TORWAND_RULES as R, TorwandLogic, type TorwandEvent } from './logic.ts';

const STEP = 1 / 60;

/** Der erste Mund zuckt genau ab 1 s, die anderen bleiben zu. */
function game(kind: { fake?: boolean; gold?: boolean } = {}) {
  const logic = new TorwandLogic([1, 2], createMinigameRng(6), 40_000);
  const [mouth] = logic.mouths;
  const me = logic.shooter(1);
  if (!mouth || !me) throw new Error('Aufbau fehlt');
  for (const each of logic.mouths) each.twitchAt = 90;
  Object.assign(mouth, { twitchAt: 1, holdS: 0.8, fake: false, gold: false, ...kind });
  me.mouth = 0;
  return { logic, me, mouth };
}
function wait(logic: TorwandLogic, seconds: number): TorwandEvent[] {
  const events: TorwandEvent[] = [];
  for (let n = 0; n < Math.round(seconds / STEP); n++) events.push(...logic.step(STEP));
  return events;
}
/** Wirft auf das Zucken, sodass die Tomate in den offenen Mund fällt. */
function feed(logic: TorwandLogic): TorwandEvent[] {
  wait(logic, 1 + R.twitchS + R.openS + R.idealS - R.flightS);
  logic.throwTomato(1);
  return wait(logic, R.flightS + 0.05);
}

describe('Tomaten-Torwand', () => {
  it('auf das Zucken geworfen, trifft die Tomate den offenen Mund', () => {
    const { logic, mouth } = game();
    expect(feed(logic)).toContainEqual({ type: 'wide', slot: 1, mouth: 0 });
    expect(logic.board.get(1)).toBe(R.widePoints);
    expect(logic.isChewing(mouth)).toBe(true);
  });

  it('goldene Münder zählen mehr, Finten nur einen Punkt', () => {
    const { logic: golden } = game({ gold: true });
    feed(golden);
    expect(golden.board.get(1)).toBe(R.widePoints + R.goldBonus);
    const { logic: fake } = game({ fake: true });
    feed(fake);
    expect(fake.board.get(1)).toBe(R.halfPoints);
  });

  it('ein geschlossener Mund spuckt die Tomate zurück', () => {
    const { logic, me } = game();
    logic.throwTomato(1);
    expect(wait(logic, 0.6)).toContainEqual({ type: 'spat', slot: 1, mouth: 0 });
    expect(me.splatUntil).toBeGreaterThan(logic.clock.time);
    expect(logic.throwTomato(1)).toBeNull();
  });

  it('der Stick springt von Mund zu Mund und nicht über den Rand', () => {
    const { logic, me } = game();
    logic.setStick(1, 1, 0);
    wait(logic, 0.05);
    expect(me.mouth).toBe(1);
    logic.setStick(1, 0, 0);
    logic.setStick(1, 0, 1);
    wait(logic, 1);
    expect(me.mouth).toBe(1 + R.cols);
  });
});
