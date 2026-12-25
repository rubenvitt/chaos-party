import { createMinigameRng } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { EIS_RULES as R, EisLogic } from './logic.ts';

const STEP = 1 / 60;
const make = (seed = 3) => new EisLogic([1, 2], createMinigameRng(seed), 45_000);

/** Drückt, sobald der Portionierer frei ist. */
function press(logic: EisLogic, button: 'a' | 'b', pick = 0) {
  const wagon = logic.wagon(1);
  while (wagon && logic.clock.time < wagon.readyAt) logic.step(STEP);
  logic.point(1, pick - 1);
  return logic.press(1, button);
}
function fill(logic: EisLogic): number {
  const wants = [...(logic.wagon(1)?.desk.wants ?? [])];
  for (const kind of wants) expect(press(logic, 'a', kind)?.type).toBe('scoop');
  return wants.length;
}

describe('Eiswagen', () => {
  it('ein frisches, ganzes Eis bringt alles, die falsche Kugel kostet', () => {
    const logic = make();
    logic.board.add(1, 10);
    const next = logic.wagon(1)?.desk.wants[0] ?? 0;
    expect(press(logic, 'a', (next + 1) % R.flavors)?.type).toBe('wrong');
    const scoops = fill(logic);
    expect(press(logic, 'b')).toMatchObject({ type: 'serve', whole: true });
    expect(logic.board.get(1)).toBe(10 + scoops * R.freshPoints + R.whole - R.wrong);
  });

  it('in der Sonne schmelzen die Kugeln, bis nichts mehr übrig ist', () => {
    const logic = make();
    fill(logic);
    logic.sunny = true;
    logic.turnAt = 99;
    const drips: string[] = [];
    for (let n = 0; n < 60 / R.sun; n++) drips.push(...logic.step(STEP).map(({ type }) => type));
    expect(drips).toContain('drip');
    while (logic.wagon(1)?.cone.some(({ ice }) => ice > 0) ?? false) logic.step(STEP);
    expect(press(logic, 'b')).toMatchObject({ points: 0, whole: false });
  });

  it('Geburtstagskinder zahlen den Aufschlag', () => {
    const logic = make();
    const wagon = logic.wagon(1);
    if (!wagon) throw new Error('Wagen fehlt');
    wagon.party = true;
    const scoops = fill(logic);
    press(logic, 'b');
    expect(logic.board.get(1)).toBe(scoops * R.freshPoints + R.whole + R.partyExtra);
  });

  it('ein kurz zu früher Druck zählt trotzdem', () => {
    const logic = make();
    const wagon = logic.wagon(1);
    if (!wagon) throw new Error('Wagen fehlt');
    press(logic, 'a', wagon.desk.wants[0]);
    while (logic.clock.time < wagon.readyAt - R.graceS / 2) logic.step(STEP);
    logic.point(1, (wagon.desk.wants[1] ?? 0) - 1);
    expect(logic.press(1, 'a')).toBeNull();
    while (logic.clock.time < wagon.readyAt + STEP && wagon.cone.length < 2) logic.step(STEP);
    expect(wagon.cone).toHaveLength(2);
  });
});
