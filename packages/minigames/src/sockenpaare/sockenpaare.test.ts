import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { PAAR_RULES as R, PaarLogic, type Sock } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new PaarLogic([1, 2], createMinigameRng(seed), 55_000);

function person(logic: PaarLogic, slot: 1 | 2) {
  const found = logic.person(slot);
  if (!found) throw new Error('Figur fehlt');
  return found;
}
/** Stellt Slot 1 genau auf eine Socke. */
function reach(logic: PaarLogic, sock: Sock | undefined): void {
  if (!sock) throw new Error('Socke fehlt');
  Object.assign(person(logic, 1), { x: sock.x, z: sock.z });
}
const twin = (logic: PaarLogic, sock: Sock) =>
  logic.socks.find(({ id, pattern }) => id !== sock.id && pattern === sock.pattern);

describe('Sockenpaare', () => {
  it('jedes Muster liegt genau zweimal da', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const logic = make(seed);
      expect(logic.socks).toHaveLength(R.pairs * 2);
      for (const sock of logic.socks) expect(twin(logic, sock)).toBeDefined();
    }
  });

  it('zwei gleiche ergeben ein Paar, Glitzer zählt mehr', () => {
    const logic = make();
    const [sock] = logic.socks;
    reach(logic, sock);
    expect(logic.grab(1)?.type).toBe('take');
    const { held } = person(logic, 1);
    if (!held) throw new Error('Hand leer');
    reach(logic, twin(logic, held));
    expect(logic.grab(1)?.type).toBe('pair');
    expect(logic.board.get(1)).toBe(held.glitter ? R.glitterWorth : 1);
    expect(logic.socks).toHaveLength(R.pairs * 2);
  });

  it('daneben gegriffen: beide Socken fliegen weg, und du guckst kurz dumm', () => {
    const logic = make();
    reach(logic, logic.socks[0]);
    logic.grab(1);
    const { held } = person(logic, 1);
    const wrong = logic.socks.find(({ pattern }) => pattern !== held?.pattern);
    reach(logic, wrong);
    expect(logic.grab(1)?.type).toBe('wrong');
    expect(person(logic, 1).held).toBeNull();
    expect(logic.grab(1)).toBeNull();
    expect(logic.socks).toHaveLength(R.pairs * 2);
  });

  it('wer den Zwilling hält, dem wird er weggeschnappt', () => {
    const logic = make();
    const [me, rival] = [person(logic, 1), person(logic, 2)];
    const mine = logic.socks[0];
    const theirs = mine && twin(logic, mine);
    if (!mine || !theirs) throw new Error('Paar fehlt');
    logic.socks.splice(logic.socks.indexOf(mine), 1);
    logic.socks.splice(logic.socks.indexOf(theirs), 1);
    Object.assign(me, { held: mine, x: 0, z: 0 });
    Object.assign(rival, { held: theirs, x: 1, z: 0 });
    expect(logic.grab(1)?.type).toBe('snatch');
    expect(rival.held).toBeNull();
    expect(logic.board.get(1)).toBeGreaterThan(0);
  });

  it('Wumms warnt und schleudert dann alles durcheinander', () => {
    const logic = make();
    const before = logic.socks.map(({ x }) => x);
    const seen: string[] = [];
    while (logic.spins === 0) seen.push(...logic.step(STEP).map(({ type }) => type));
    expect(seen).toEqual(['warn', 'spin']);
    expect(logic.socks.map(({ x }) => x)).not.toEqual(before);
  });
});
