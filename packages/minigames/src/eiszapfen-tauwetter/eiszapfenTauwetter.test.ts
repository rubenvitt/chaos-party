import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { HOEHLE_RULES as R, HoehleLogic, cellAt, cellCenter, neighbours } from './logic.ts';

const STEP = 1 / 60;

function game(count: 2 | 4 = 2) {
  const slots = ([1, 2, 3, 4] as const).slice(0, count);
  const logic = new HoehleLogic(slots, createMinigameRng(6), 35_000);
  const [who, other] = logic.cavers;
  if (!who || !other) throw new Error('Spieler fehlen');
  return { logic, who, other };
}

/** Lässt sofort einen Zapfen auf Feld `index` einschlagen. */
function strike(logic: HoehleLogic, index: number) {
  const shape = { kind: 'circle', ...cellCenter(index), radius: 0.7 } as const;
  logic.falling.add(`${index}`, shape, logic.clock.time, 0, 0.05);
  return logic.step(STEP);
}

describe('Eiszapfen-Tauwetter', () => {
  it('Feldnummern und Positionen passen zusammen, Ränder haben weniger Nachbarn', () => {
    for (let index = 0; index < R.cols * R.rows; index++) {
      expect(cellAt(cellCenter(index))).toBe(index);
    }
    expect(neighbours(0)).toHaveLength(2);
    expect(neighbours(R.cols + 1)).toHaveLength(4);
  });

  it('ein Treffer kostet ein Herz und schubst auf ein freies Feld', () => {
    const { logic, who } = game();
    const own = cellAt(who);
    expect(strike(logic, own).map((event) => event.type)).toEqual(
      expect.arrayContaining(['impact', 'hit']),
    );
    expect(who.hearts).toBe(R.hearts - 1);
    expect(logic.isBlocked(own)).toBe(true);
    expect(cellAt(who)).not.toBe(own);
  });

  it('steckende Zapfen versperren den Weg', () => {
    const { logic, who } = game();
    Object.assign(who, cellCenter(R.cols + 1));
    logic.blocks.push({ index: R.cols + 2, since: 0 });
    logic.setStick(1, 1, 0);
    for (let i = 0; i < 40; i++) {
      logic.falling.clear();
      logic.step(STEP);
    }
    expect(who.x).toBeLessThan(cellCenter(R.cols + 2).x - R.cell / 2);
  });

  it('es bleiben immer genug Felder frei, der älteste Zapfen taut zuerst', () => {
    const { logic } = game();
    let melted = 0;
    let oldest = -1;
    while (!logic.finished) {
      for (const event of logic.step(STEP)) {
        if (event.type !== 'melt') continue;
        expect(event.index).toBe(oldest);
        melted++;
      }
      oldest = logic.blocks[0]?.index ?? -1;
      expect(logic.blocks.length).toBeLessThanOrEqual(R.cols * R.rows - R.minFree);
    }
    expect(melted).toBeGreaterThan(0);
  });

  it('Kristalle bringen Punkte, Überleben zählt je Zehntelsekunde', () => {
    const { logic, who } = game();
    Object.assign(who, cellCenter(4));
    logic.crystals.push({ index: 4, bornAt: 0 });
    logic.step(STEP);
    expect(logic.board.get(1)).toBe(R.crystalPoints);
    while (logic.clock.time < 0.5) logic.step(STEP);
    expect(logic.board.get(2)).toBe(5);
  });
});
