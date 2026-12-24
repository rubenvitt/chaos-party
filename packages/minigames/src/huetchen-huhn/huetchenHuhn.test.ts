import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HUHN_RULES as R, HuhnLogic, type Content } from './logic.ts';

const STEP = 1 / 60;

function until(logic: HuhnLogic, phase: string) {
  for (let i = 0; i < 1200 && logic.rounds.phase !== phase; i++) logic.step(STEP);
  return logic;
}

const start = () => until(new HuhnLogic([1, 2, 3], createMinigameRng(5), 46_300), 'fragen');

/** Stellt einen Platz vor den Topf mit diesem Inhalt. */
function stand(logic: HuhnLogic, slot: 1 | 2 | 3, content: Content, away = 1) {
  const pot = logic.pots.find((entry) => entry.content === content);
  const runner = logic.runner(slot);
  if (!pot || !runner) throw new Error('fehlt');
  const { x, z } = logic.spot(pot);
  Object.assign(runner, { x, z: z - away });
}

describe('Hütchen-Huhn', () => {
  it('das Mischen vertauscht nur Plätze, jeder Topf behält sein Ei', () => {
    const logic = until(new HuhnLogic([1, 2], createMinigameRng(3), 46_300), 'zeigen');
    const before = logic.pots.map(({ content, id, place }) => ({ content, id, place }));
    until(logic, 'fragen');
    const same = logic.pots.map(({ content, id }) => ({ content, id }));
    expect(same).toEqual(before.map(({ content, id }) => ({ content, id })));
    expect(logic.pots.map(({ place }) => place).sort()).toEqual([0, 1, 2, 3]);
    expect(logic.pots.map(({ place }) => place)).not.toEqual(before.map(({ place }) => place));
  });

  it('wer allein am Goldei steht, bekommt alles, zu zweit wird geteilt', () => {
    const alone = start();
    stand(alone, 1, 'gold');
    until(alone, 'loesen');
    expect(alone.board.get(1)).toBe(R.points.gold + R.chick);

    const shared = start();
    stand(shared, 1, 'gold', 1);
    stand(shared, 2, 'gold', -1.2);
    until(shared, 'loesen');
    expect([shared.board.get(1), shared.board.get(2)]).toEqual([R.points.gold / 2 + R.chick, 6]);
  });

  it('das faule Ei kostet Punkte, ein leerer Platz nichts', () => {
    const logic = start();
    logic.board.add(1, 10);
    stand(logic, 1, 'faul');
    until(logic, 'loesen');
    expect(logic.board.get(1)).toBe(10 + R.points.faul);
    expect(logic.runner(3)?.gain).toBeNull();
  });

  it('beim Mischen kommt niemand an die Töpfe', () => {
    const logic = until(new HuhnLogic([1], createMinigameRng(1), 46_300), 'zeigen');
    logic.setStick(1, 0, 1);
    for (let i = 0; i < 120; i++) logic.step(STEP);
    expect(logic.runner(1)?.z).toBeLessThan(-1.6);
  });

  it('spielt fünf Runden und passt in die Spielzeit', () => {
    const logic = until(new HuhnLogic([1], createMinigameRng(1), 46_300), 'fragen');
    while (!logic.finished) logic.step(STEP);
    expect(logic.rounds.phase).toBe('ende');
    expect(logic.rounds.round).toBe(4);
  });
});
