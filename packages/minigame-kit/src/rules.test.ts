import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { describe, expect, it } from 'vitest';
import { arenaLayout, clampToZone, laneAt, offEdge, startPoints, zoneAt } from './arena.ts';
import { RiskBank } from './bank.ts';
import {
  arcPosition,
  clampToBounds,
  clampToRadius,
  headingOf,
  insideBounds,
  nearestWithin,
  polar,
  pushOutOf,
  randomInBounds,
  randomInCircle,
} from './geometry.ts';
import { HazardField, beamContains, shapeContains, timeToSweep } from './hazards.ts';
import { EventTally, type HighlightRule } from './highlights.ts';
import { Raster, countOwned } from './raster.ts';
import { MatchRules } from './rules.ts';
import { LeadTracker, Scoreboard, uniqueLeaderIndex, uniqueMax } from './scoreboard.ts';
import { SecretPicks } from './secret.ts';
import { StatusTimers, StunTracker, heartsText, loseHeart } from './status.ts';

describe('Geometrie', () => {
  it('hält Punkte im Kreis und im Rechteck', () => {
    expect(clampToRadius(3, 4, 10)).toEqual({ x: 3, z: 4 });
    const clamped = clampToRadius(6, 8, 5);
    expect(clamped.x).toBeCloseTo(3);
    expect(clamped.z).toBeCloseTo(4);
    expect(clampToBounds(9, -9, { kind: 'rect', halfX: 2, halfZ: 3 })).toEqual({ x: 2, z: -3 });
    expect(insideBounds(1, 1, { kind: 'circle', radius: 2 })).toBe(true);
    expect(insideBounds(1.9, 0, { kind: 'circle', radius: 2 }, 0.5)).toBe(false);
  });

  it('Wurfparabel beginnt am Start, endet am Ziel und steigt dazwischen', () => {
    const from = { x: 0, y: 2, z: 8 };
    const to = { x: 4, z: 0 };
    expect(arcPosition(from, to, 0, 5)).toEqual({ x: 0, y: 2, z: 8 });
    expect(arcPosition(from, to, 1, 5)).toEqual({ x: 4, y: 0, z: 0 });
    expect(arcPosition(from, to, 0.5, 5).y).toBeCloseTo(6);
    expect(headingOf(0, 1)).toBe(0);
    expect(headingOf(1, 0)).toBeCloseTo(Math.PI / 2);
  });

  it('nächstes Element in Reichweite, Zufallspunkt im Rechteck', () => {
    const items = [
      { x: 1, z: 0, ok: true },
      { x: 0.5, z: 0, ok: false },
      { x: 3, z: 0, ok: true },
    ];
    expect(nearestWithin(items, { x: 0, z: 0 }, 2)).toBe(items[1]);
    expect(nearestWithin(items, { x: 0, z: 0 }, 2, (item) => item.ok)).toBe(items[0]);
    expect(nearestWithin(items, { x: 0, z: 0 }, 0.2)).toBeNull();
    let state = 0.37;
    const next = () => (state = (state * 7.13 + 0.211) % 1);
    for (let i = 0; i < 50; i++) {
      const rect = randomInBounds(next, { kind: 'rect', halfX: 3, halfZ: 2 }, 0.5);
      expect(Math.abs(rect.x)).toBeLessThanOrEqual(2.5);
      expect(Math.abs(rect.z)).toBeLessThanOrEqual(1.5);
      const round = randomInBounds(next, { kind: 'circle', radius: 2 }, 0.5);
      expect(Math.hypot(round.x, round.z)).toBeLessThanOrEqual(1.5 + 1e-9);
    }
  });

  it('Zufallspunkte liegen im Kreis', () => {
    let state = 0.13;
    const next = () => (state = (state * 9301 + 0.4927) % 1);
    for (let i = 0; i < 100; i++) {
      const point = randomInCircle(next, 3);
      expect(Math.hypot(point.x, point.z)).toBeLessThanOrEqual(3 + 1e-9);
    }
  });
});

describe('Punktestand', () => {
  it('uniqueMax: kein Spitzenreiter bei Gleichstand', () => {
    expect(uniqueMax([1, 5, 3], (v) => v)).toBe(5);
    expect(uniqueMax([5, 5, 3], (v) => v)).toBeNull();
    expect(uniqueMax([3, 3, 5], (v) => v)).toBe(5);
    expect(uniqueMax([], (v: number) => v)).toBeNull();
    expect(uniqueLeaderIndex([0, 0, 0])).toBeNull();
    expect(uniqueLeaderIndex([0, 2, 1])).toBe(1);
  });

  it('zählt, kennt die Führung und wertet mit Gleichstand', () => {
    const board = new Scoreboard([1, 2, 3]);
    expect(board.leader()).toBeNull();
    board.add(1, 3);
    board.add(2, 3);
    board.add(3, -5);
    expect(board.get(3)).toBe(0);
    expect(board.leader()).toBeNull();
    board.add(2, 1);
    expect(board.leader()).toBe(2);
    expect(board.placements()).toEqual([
      { slot: 2, place: 1, score: 4 },
      { slot: 1, place: 2, score: 3 },
      { slot: 3, place: 3, score: 0 },
    ]);
    expect(board.hud((slot) => (slot === 3 ? 'raus' : undefined))).toEqual([
      { slot: 1, score: 3 },
      { slot: 2, score: 4 },
      { slot: 3, score: 0, status: 'raus' },
    ]);
  });

  it('bei „weniger ist besser“ führt der mit den wenigsten Punkten', () => {
    const board = new Scoreboard([1, 2], 'lower');
    board.set(1, 12);
    board.set(2, 9);
    expect(board.leader()).toBe(2);
    expect(board.placements()[0]?.slot).toBe(2);
  });

  it('LeadTracker zählt Führungswechsel und merkt die Führung nach 2/3', () => {
    const lead = new LeadTracker(2000);
    lead.update([1, 0], 0);
    lead.update([1, 2], 1000);
    lead.update([3, 2], 2500);
    lead.update([3, 3], 2600);
    expect(lead.changes).toBe(2);
    expect(lead.leaderAtTwoThirds).toBe(0);
  });
});

describe('Gefahrenzonen', () => {
  it('Formen erkennen Treffer', () => {
    expect(shapeContains({ kind: 'circle', x: 1, z: 1, radius: 1 }, { x: 1.5, z: 1 })).toBe(true);
    expect(shapeContains({ kind: 'rect', x: 0, z: 0, halfX: 1, halfZ: 2 }, { x: 1.2, z: 0 })).toBe(
      false,
    );
    const ring = { kind: 'ring', x: 0, z: 0, inner: 2, outer: 3 } as const;
    expect(shapeContains(ring, { x: 0, z: 1 })).toBe(false);
    expect(shapeContains(ring, { x: 0, z: 2.5 })).toBe(true);
  });

  it('warnen, werden scharf und verschwinden', () => {
    const field = new HazardField<'pfuetze'>();
    const hazard = field.add('pfuetze', { kind: 'circle', x: 0, z: 0, radius: 1 }, 0, 1, 2);
    expect(field.warnedAt({ x: 0, z: 0 })).toEqual([hazard]);
    expect(field.activeAt({ x: 0, z: 0 })).toEqual([]);
    expect(field.update(0.5)).toEqual([]);
    expect(field.update(1).map((e) => e.type)).toEqual(['active']);
    expect(field.activeAt({ x: 0.5, z: 0 })).toEqual([hazard]);
    expect(field.update(3).map((e) => e.type)).toEqual(['over']);
    expect(field.hazards).toHaveLength(0);
    field.add('pfuetze', { kind: 'circle', x: 0, z: 0, radius: 1 }, 0, 0, 0);
    expect(field.update(0).map((e) => e.type)).toEqual(['active', 'over']);
    field.clear();
    expect(field.hazards).toHaveLength(0);
  });
});

describe('Benommenheit und Zustände', () => {
  it('Zustände laufen ab und werden nur verlängert', () => {
    const timers = new StatusTimers<'schub'>();
    timers.set(1, 'schub', 0, 2);
    timers.set(1, 'schub', 0.5, 0.5);
    expect(timers.remaining(1, 'schub', 1)).toBe(1);
    expect(timers.has(1, 'schub', 2)).toBe(false);
    timers.set(2, 'schub', 0, 1);
    timers.clear(2, 'schub');
    expect(timers.has(2, 'schub', 0)).toBe(false);
  });

  it('Benommen nur einmal gleichzeitig, danach Schonfrist', () => {
    const stun = new StunTracker({ stunS: 1, immuneS: 0.5 });
    expect(stun.stun(1, 0)).toBe(true);
    expect(stun.stun(1, 0.5)).toBe(false);
    expect(stun.isStunned(1, 0.9)).toBe(true);
    expect(stun.remaining(1, 0.25)).toBe(0.75);
    expect(stun.stun(1, 1.2)).toBe(false);
    expect(stun.stun(1, 1.6)).toBe(true);
    expect(stun.hits(1)).toBe(2);
    expect(stun.hits(2)).toBe(0);
  });
});

describe('Sichern/Riskieren-Konto', () => {
  it('sichert, platzt und wertet', () => {
    const bank = new RiskBank([1, 2]);
    bank.add(1, 5);
    expect(bank.bank(1)).toBe(5);
    expect(bank.bank(1)).toBe(0);
    bank.add(1, 7);
    expect(bank.bust(1, 0.5)).toBe(3);
    expect(bank.pot(1)).toBe(4);
    expect(bank.total(1)).toBe(9);
    bank.add(2, 4);
    expect(bank.bust(2)).toBe(4);
    expect(bank.account(2)).toMatchObject({ busts: 1, biggestLoss: 4, banked: 0 });
    expect(bank.scores()).toEqual([
      { slot: 1, score: 5 },
      { slot: 2, score: 0 },
    ]);
    expect(bank.scores(true)[0]?.score).toBe(9);
    expect(bank.add(3, 1)).toBe(0);
  });

  it('schreibt Gesichertes auf die Punktetafel, Geplatztes nicht', () => {
    const board = new Scoreboard([1, 2]);
    const bank = new RiskBank([1, 2], board);
    bank.add(1, 6);
    expect(board.get(1)).toBe(0);
    bank.bank(1);
    bank.add(1, 4);
    bank.bust(1);
    expect(board.get(1)).toBe(6);
  });
});

describe('Arena-Grundrisse', () => {
  it('Bahnen liegen nebeneinander und decken die Breite ab', () => {
    const arena = arenaLayout({ form: 'bahnen', lanes: 4, laneWidth: 2, length: 12 });
    expect(arena.lanes.map((lane) => lane.x)).toEqual([-3, -1, 1, 3]);
    expect(arena.bounds).toEqual({ kind: 'rect', halfX: 4, halfZ: 6 });
    expect(laneAt(arena, -2.5)?.index).toBe(0);
    expect(laneAt(arena, 9)).toBeNull();
    const lane = arena.lanes[1];
    if (!lane) throw new Error('keine Bahn');
    const clamped = clampToZone(lane, 5, 9, 0.2);
    expect(clamped.x).toBeCloseTo(-0.2);
    expect(clamped.z).toBeCloseTo(5.8);
  });

  it('vier Eigenbereiche mit Spalt, Punkt bleibt im eigenen Feld', () => {
    const arena = arenaLayout({ form: 'eigenbereiche', zoneHalf: 2, gap: 1 });
    expect(arena.zones).toHaveLength(4);
    expect(zoneAt(arena, -2.5, 2.5)?.index).toBe(0);
    expect(zoneAt(arena, 0, 0)).toBeNull();
    const zone = arena.zones[3];
    if (!zone) throw new Error('kein Bereich');
    expect(clampToZone(zone, 0, 0)).toEqual({ x: 0.5, z: -0.5 });
    expect(startPoints(arena, 2)).toEqual([
      { x: -2.5, z: 2.5 },
      { x: 2.5, z: 2.5 },
    ]);
  });

  it('Insel hat eine Kante, rund und eckig nicht', () => {
    const island = arenaLayout({ form: 'insel', radius: 4 });
    expect(island.edge).toBe(true);
    expect(island.surfaceY).toBeGreaterThan(0);
    expect(offEdge(island, 0, 4.1)).toBe(true);
    expect(offEdge(island, 0, 3.9)).toBe(false);
    expect(offEdge(arenaLayout({ form: 'rund', radius: 4 }), 9, 9)).toBe(false);
    const rect = arenaLayout({ form: 'eckig', halfX: 5, halfZ: 3 });
    expect(rect.area).toEqual({ halfX: 6.5, halfZ: 4.5 });
    for (const point of startPoints(rect, 4)) {
      expect(Math.abs(point.x)).toBeLessThanOrEqual(5);
      expect(Math.abs(point.z)).toBeLessThanOrEqual(3);
    }
    expect(
      startPoints(arenaLayout({ form: 'bahnen', lanes: 2, laneWidth: 2, length: 10 }), 2),
    ).toEqual([
      { x: -1, z: -4 },
      { x: 1, z: -4 },
    ]);
  });

  it('eckige Insel: Kante an den Seiten, auch über die Ecke (CHAOS-241)', () => {
    const block = arenaLayout({ form: 'insel', halfX: 3, halfZ: 2, height: 0 });
    expect(block.edge).toBe(true);
    expect(block.surfaceY).toBe(0);
    expect(block.bounds).toEqual({ kind: 'rect', halfX: 3, halfZ: 2 });
    expect(block.area).toEqual({ halfX: 4.5, halfZ: 3.5 });
    expect(offEdge(block, 2.9, 1.9)).toBe(false);
    expect(offEdge(block, 3.1, 0)).toBe(true);
    expect(offEdge(block, 0, -2.1)).toBe(true);
    // Rund wäre (2.9, 1.9) bei Radius 3 schon draußen; eckig zählt die Ecke mit.
    expect(offEdge(arenaLayout({ form: 'insel', radius: 3 }), 2.9, 1.9)).toBe(true);
    expect(arenaLayout({ form: 'insel', halfX: 1, halfZ: 1 }).surfaceY).toBe(0.6);
  });
});

describe('Bausteine aus der Pilotwelle (CHAOS-245)', () => {
  it('polar und pushOutOf: Punkt auf dem Kreis, raus aus runden Hindernissen', () => {
    expect(polar(0, 3)).toEqual({ x: 3, z: 0 });
    expect(polar(Math.PI / 2, 2).z).toBeCloseTo(2);
    const point = { x: 1.3, z: 0.4 };
    pushOutOf(point, [{ x: 1, z: 0 }], 1);
    expect(Math.hypot(point.x - 1, point.z)).toBeCloseTo(1);
    // Richtung bleibt, fremde Hindernisse und die exakte Mitte ändern nichts.
    expect(point.z / (point.x - 1)).toBeCloseTo(0.4 / 0.3);
    const free = { x: 5, z: 5 };
    pushOutOf(free, [{ x: 1, z: 0 }], 1);
    expect(free).toEqual({ x: 5, z: 5 });
    const center = { x: 1, z: 0 };
    pushOutOf(center, [{ x: 1, z: 0 }], 1);
    expect(center).toEqual({ x: 1, z: 0 });
  });

  it('Raster: Mitte und Feld passen zusammen, außerhalb gilt das Randfeld', () => {
    const raster = new Raster(6, 4);
    expect(raster.size).toBe(24);
    for (let index = 0; index < raster.size; index++) {
      const { x, z } = raster.center(index);
      expect(raster.at(x, z)).toBe(index);
    }
    expect(raster.center(0)).toEqual({ x: -2.5, z: -1.5 });
    expect(raster.at(-99, -99)).toBe(0);
    expect(raster.at(99, 99)).toBe(23);
  });

  it('Raster: Felder im Umkreis, nach Bedingung und je Besitzer', () => {
    const raster = new Raster(3, 3);
    expect(raster.within(0, 0, 1)).toEqual([1, 3, 4, 5, 7]);
    expect(raster.within(0, 0, 0.1)).toEqual([4]);
    expect(raster.where((center) => center.x < -0.5)).toEqual([0, 3, 6]);
    expect(countOwned([1, 2, 1, null], 1)).toBe(2);
    expect(countOwned([1, 2, 1, null], null)).toBe(1);
  });

  it('Strahl: trifft nach vorn in Länge und Breite, nicht nach hinten', () => {
    const beam = { x: 1, z: 1, angle: Math.PI / 2, reach: 4, halfWidth: 0.3 };
    expect(beamContains(beam, { x: 1.2, z: 3 })).toBe(true);
    expect(beamContains(beam, { x: 1.5, z: 3 })).toBe(false);
    expect(beamContains(beam, { x: 1.5, z: 3 }, 0.4)).toBe(true);
    expect(beamContains(beam, { x: 1, z: 5.2 })).toBe(false);
    expect(beamContains(beam, { x: 1, z: -1 })).toBe(false);
  });

  it('timeToSweep: Drehsinn, Reichweite, stehender Strahl, trifft schon', () => {
    const beam = { x: 0, z: 0, angle: 0, reach: 4, halfWidth: 0, spin: 1 };
    const side = { x: 0, z: 2 };
    expect(timeToSweep(beam, side)).toBeCloseTo(Math.PI / 2);
    expect(timeToSweep({ ...beam, spin: -2 }, side)).toBeCloseTo((Math.PI * 1.5) / 2);
    expect(timeToSweep(beam, { x: 0, z: 5 })).toBe(Infinity);
    expect(timeToSweep(beam, { x: 0, z: 5 }, 0, 1.5)).toBeCloseTo(Math.PI / 2);
    expect(timeToSweep({ ...beam, spin: 0 }, side)).toBe(Infinity);
    expect(timeToSweep({ ...beam, halfWidth: 0.3 }, { x: 2, z: 0.1 })).toBe(0);
  });

  it('timeToSweep: stimmt auch nach vielen Umdrehungen in beide Richtungen', () => {
    const at = { x: 0, z: 0, reach: 4, halfWidth: 0.2 };
    const point = { x: 0, z: 2 };
    for (const spin of [1.4, -1.4]) {
      const fresh = timeToSweep({ ...at, angle: 0.3, spin }, point, 0.4);
      expect(fresh).toBeGreaterThan(0.5);
      for (const turns of [-9, -3, 2, 3, 9]) {
        const turned = { ...at, angle: 0.3 + turns * Math.PI * 2, spin };
        expect(timeToSweep(turned, point, 0.4)).toBeCloseTo(fresh);
      }
    }
  });

  it('Herzen: ein Treffer je Schonzeit, bei 0 ist Schluss', () => {
    const state = { hearts: 2, safeUntil: 0 };
    expect(loseHeart(state, 1, 1.5)).toBe(true);
    expect(state).toEqual({ hearts: 1, safeUntil: 2.5 });
    expect(loseHeart(state, 2.4, 1.5)).toBe(false);
    expect(heartsText(state)).toBe('♥');
    expect(loseHeart(state, 2.5, 1.5)).toBe(true);
    expect(loseHeart(state, 9, 1.5)).toBe(false);
    expect(state.hearts).toBe(0);
    expect(heartsText(state)).toBe('');
  });

  it('Höchstwert: behält den größten Wert und wer ihn zuletzt gehoben hat', () => {
    const tally = new EventTally<'turm'>();
    tally.peak(1, 'turm', 4);
    tally.peak(1, 'turm', 2);
    expect(tally.get(1, 'turm')).toBe(4);
    tally.peak(2, 'turm', 5);
    tally.peak(1, 'turm', 4);
    expect(tally.last('turm')).toBe(2);
  });

  it('Geheime Wahl: einmal festlegen, erst beim Aufdecken sichtbar', () => {
    const picks = new SecretPicks<0 | 1>([1, 2]);
    expect(picks.pick(1)).toBe(false);
    picks.aim(1, 0);
    expect(picks.has(1)).toBe(false);
    expect(picks.pick(1)).toBe(true);
    picks.aim(1, 1);
    expect(picks.pick(1)).toBe(false);
    expect(picks.ofSlot(1)).toEqual({ aim: 1, pick: 0 });
    picks.aim(3, 1);
    expect(picks.pick(3)).toBe(false);
    // Kein Weg an der Wahl vorbei: weder als Eigenschaft noch beim Ausgeben.
    expect(JSON.stringify(picks)).toBe('{"slots":[1,2]}');
    expect([...picks.reveal()]).toEqual([
      [1, 0],
      [2, null],
    ]);
    expect(picks.has(1)).toBe(false);
    // Der Stick steht noch: Nächste Runde genügt ein Druck.
    expect(picks.pick(1)).toBe(true);
    // Antippen (CHAOS-244) braucht keinen Stick und gilt auch nur einmal.
    expect(picks.pick(2, 1)).toBe(true);
    expect(picks.pick(2, 0)).toBe(false);
    expect(picks.ofSlot(2)).toEqual({ aim: null, pick: 1 });
  });

  it('MatchRules: Uhr, Punkte, Ende und Höhepunkte samt eigener Merkmale', () => {
    class Demo extends MatchRules<'treffer'> {
      protected readonly highlightRules: readonly HighlightRule[] = [
        { kind: 'top', stat: 'treffer', min: 2, text: (name, n) => `${name} trifft ${n}×.` },
        { kind: 'top', stat: 'ruhe', text: (name) => `${name} bleibt ruhig.` },
      ];
      protected override facts() {
        return { ruhe: (slot: Slot) => (this.tally.get(slot, 'treffer') === 0 ? 1 : 0) };
      }
    }
    const names = new Map<Slot, string>([
      [1, 'Ada'],
      [2, 'Bo'],
    ]);
    const demo = new Demo([1, 2], createMinigameRng(1), 2_000, 0.5);
    demo.board.add(1, 3);
    demo.tally.count(1, 'treffer');
    demo.tally.count(1, 'treffer');
    demo.clock.tick(1.6);
    expect(demo.clock.finale).toBe(true);
    expect(demo.finished).toBe(false);
    demo.clock.tick(0.5);
    expect(demo.finished).toBe(true);
    expect(demo.board.get(1)).toBe(3);
    expect(demo.highlights(names).sort()).toEqual(['Ada trifft 2×.', 'Bo bleibt ruhig.']);
  });
});
