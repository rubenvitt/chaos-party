import { describe, expect, it } from 'vitest';
import { leanAhead, stepLean, upright } from './balance.ts';
import { balanceStack, landingY, restingOn, stackTop, type StackBlock } from './stack.ts';

const RULES = { pull: 3, damping: 0.4 };

describe('Neige-Modell', () => {
  it('aufrecht bleibt aufrecht, ein Stups kippt immer schneller', () => {
    const calm = upright();
    for (let n = 0; n < 300; n++) stepLean(calm, 0, 1 / 60, RULES);
    expect(calm.lean).toBe(0);
    const nudged = { lean: 0.05, rate: 0 };
    let steps = 0;
    while (!stepLean(nudged, 0, 1 / 60, RULES)) steps++;
    expect(steps).toBeGreaterThan(60);
    expect(steps).toBeLessThan(300);
    expect(nudged.lean).toBe(1);
  });

  it('Gegenhalten richtet wieder auf', () => {
    const state = { lean: 0.3, rate: 0 };
    for (let n = 0; n < 60; n++) {
      stepLean(state, leanAhead(state, 0.4) > 0 ? -3 : 3, 1 / 60, RULES);
    }
    expect(Math.abs(state.lean)).toBeLessThan(0.15);
  });
});

const block = (x: number, y: number, w = 1, h = 0.5): StackBlock => ({ x, y, w, h });

describe('Stapel', () => {
  it('ein Kasten kommt auf dem höchsten unter ihm auf', () => {
    const blocks = [block(0, 0, 3), block(0, 0.5)];
    expect(landingY(blocks, 0.4, 1)).toBe(1);
    expect(landingY(blocks, 1.2, 1)).toBe(0.5);
    expect(landingY(blocks, 4, 1)).toBeNull();
    expect(stackTop(blocks)).toBe(1);
  });

  it('gerade gestapelt hält, mehr als halb über der Kante kippt', () => {
    expect(balanceStack([block(0, 0), block(0.3, 0.5)]).topples).toBeNull();
    const tipping = balanceStack([block(0, 0), block(0.6, 0.5)]);
    expect(tipping.topples?.side).toBe(1);
    expect(tipping.slack).toBeCloseTo(-0.1);
  });

  it('kleine Fehler zur selben Seite summieren sich, Ausgleich hält', () => {
    const stairs = [0, 1, 2, 3].map((n) => block(n * 0.3, n * 0.5));
    const { topples } = balanceStack(stairs);
    expect(topples?.block).toBe(stairs[1]);
    expect(topples && restingOn(stairs, topples.block)).toHaveLength(3);
    const zigzag = [0, 1, 2, 3].map((n) => block((n % 2) * 0.3, n * 0.5));
    expect(balanceStack(zigzag).topples).toBeNull();
  });

  it('zwei Stützen tragen eine Brücke, ohne die zweite kippt sie', () => {
    const [left, right] = [block(-0.8, 0), block(0.8, 0)];
    const bridge = block(0, 0.5, 2.4);
    expect(balanceStack([left, right, bridge]).topples).toBeNull();
    expect(balanceStack([left, bridge]).topples?.block).toBe(bridge);
  });

  it('Wind kippt hohe Stapel eher als niedrige', () => {
    const tower = (n: number) => Array.from({ length: n }, (_, i) => block(0, i * 0.5));
    expect(balanceStack(tower(3), 0.2).topples).toBeNull();
    expect(balanceStack(tower(12), 0.2).topples).not.toBeNull();
  });
});
