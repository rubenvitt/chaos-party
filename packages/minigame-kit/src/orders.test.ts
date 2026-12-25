import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { OrderBook, OrderDesk, drawOrder, stationAt, type OrderPlan } from './orders.ts';

const PLAN: OrderPlan = { kinds: 5, size: (n) => (n < 2 ? 2 : 4), patienceS: 8 };

describe('Bestellungen', () => {
  it('zieht ohne `repeat` lauter verschiedene Sorten, nie mehr als es gibt', () => {
    for (let seed = 1; seed < 40; seed++) {
      const order = drawOrder(createMinigameRng(seed), { kinds: 3, size: () => 5 }, 0);
      expect([...order].sort()).toEqual([0, 1, 2]);
    }
  });

  it('gibt allen Theken dieselbe Folge und wiederholt sich nicht direkt', () => {
    const book = new OrderBook(createMinigameRng(4), { ...PLAN, kinds: 2, size: () => 1 });
    const [first, second] = [new OrderDesk(book), new OrderDesk(book)];
    for (let n = 0; n < 30; n++) {
      expect(second.wants).toEqual(first.wants);
      const before = first.wants;
      first.next(n);
      second.next(n + 5);
      expect(first.wants).not.toEqual(before);
    }
  });

  it('nimmt in beliebiger Reihenfolge an und meldet, wenn alles da ist', () => {
    const desk = new OrderDesk(new OrderBook(createMinigameRng(2), PLAN));
    const [a = 0, b = 0] = desk.wants;
    const other = [0, 1, 2, 3, 4].find((kind) => !desk.wants.includes(kind)) ?? 0;
    expect(desk.serve(other)).toBe('falsch');
    expect(desk.serve(b)).toBe('passt');
    expect(desk.serve(b)).toBe('falsch');
    expect(desk.open).toEqual([a]);
    expect(desk.serve(a)).toBe('fertig');
  });

  it('hält bei `strict` die Reihenfolge ein und nimmt das Oberste wieder weg', () => {
    const desk = new OrderDesk(new OrderBook(createMinigameRng(9), { ...PLAN, strict: true }));
    const [a = 0, b = 0] = desk.wants;
    expect(desk.serve(b)).toBe('falsch');
    expect(desk.serve(a)).toBe('passt');
    expect(desk.undo()).toBe(a);
    expect(desk.undo()).toBeNull();
    expect(desk.open).toEqual([a]);
  });

  it('verliert Geduld und fängt bei der Nächsten neu an', () => {
    const desk = new OrderDesk(new OrderBook(createMinigameRng(1), PLAN));
    expect(desk.patience(4)).toBeCloseTo(0.5);
    expect(desk.patience(20)).toBe(0);
    desk.next(20);
    expect(desk.patience(20)).toBe(1);
  });

  it('findet die nächste Station in Reichweite', () => {
    const stations = [
      { x: 0, z: 0, id: 'a' },
      { x: 2, z: 0, id: 'b' },
    ];
    expect(stationAt(stations, { x: 1.2, z: 0 }, 1.5)?.id).toBe('b');
    expect(stationAt(stations, { x: 5, z: 0 }, 1.5)).toBeNull();
  });
});
