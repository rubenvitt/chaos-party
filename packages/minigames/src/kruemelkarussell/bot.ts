/**
 * Bot für Krümelkarussell: wählt den Krümel mit dem besten Wert je Laufzeit, zielt dorthin, wo
 * die Torte ihn bis dahin hinträgt, und hält gegen die eigene Drift. Gutes Urteil rechnet die
 * Drehung ein, schlechtes läuft dem Krümel hinterher. Am Rand geht es zuerst zurück zur Mitte.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  stickTo,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { KARUSSELL_RULES as R, KarussellLogic, drift, type Crumb } from './logic.ts';

/** Wo ein Krümel nach `seconds` ist (in groben Schritten vorausgerechnet). */
function ahead(crumb: Crumb, omega: number, seconds: number): Point {
  let at: Point = crumb;
  for (let left = seconds; left > 0; left -= 0.1) {
    const flow = drift(at, omega, R.slideCrumb, R.crumbCreep);
    at = { x: at.x + flow.x * 0.1, z: at.z + flow.z * 0.1 };
  }
  return at;
}

export class KarussellBot extends KitBot<KarussellLogic> {
  act(game: KarussellLogic): BotAction | null {
    const me = game.rider(this.slot);
    const now = game.clock.time;
    if (!me || !this.looks() || game.isOut(me)) return null;
    const smart = this.rng.next() < this.profile.judgement;
    const flow = drift(me, game.omega, R.slideFigure);
    const safe = smart ? 1.1 : 0.5;
    if (Math.hypot(me.x, me.z) > R.radius - safe) return this.go(me, { x: 0, z: 0 }, flow);
    const options = game.crumbs
      .filter((crumb) => {
        this.senses.see(crumb.id, crumb.bornAt);
        return this.senses.noticed(crumb.id, now);
      })
      .map((crumb) => {
        const eta = distance(me, crumb) / R.speed;
        const at = smart ? ahead(crumb, game.omega, Math.min(1.2, eta)) : crumb;
        const rival = game.riders.some((o) => o !== me && distance(o, at) < distance(me, at) - 0.3);
        const edge = Math.hypot(at.x, at.z) > R.radius - 0.7;
        const time = distance(me, at) / R.speed + 0.35;
        const value = (crumb.cherry ? R.cherryPoints : 1) * (rival ? 0.45 : 1) * (edge ? 0.1 : 1);
        return { at, worth: value / time };
      })
      .sort((a, b) => b.worth - a.worth);
    this.decisions++;
    const pick = options[smart ? 0 : Math.floor(this.rng.next() * Math.min(3, options.length))];
    return this.go(me, pick?.at ?? { x: me.x * 0.4, z: me.z * 0.4 }, flow);
  }

  /** Zum Ziel laufen und dabei die eigene Drift ausgleichen. */
  private go(me: Point, to: Point, flow: Point): BotAction {
    const lead = 0.35 * this.profile.awareness;
    const aim = { x: to.x - flow.x * lead, z: to.z - flow.z * lead };
    return { stick: stickTo(me, aim, this.profile, this.rng, 0.1) };
  }
}

/** Krümelkarussell für `runBotMatch` und die Fairness-Prüfung (`kitHarness`). */
export const KARUSSELL_BOT_ADAPTER = kitBotAdapter(KarussellLogic, KarussellBot, {
  apply: (game, slot, action) => {
    if (action.stick) game.setStick(slot, action.stick.x, action.stick.y);
  },
});

/** Störer: bleibt in der Mitte, wo die Krümel entstehen. */
export const KARUSSELL_INTRUDERS = [
  kitIntruder<KarussellLogic>('mitte', 'Mittelsteher', (game, slot) => {
    const me = game.rider(slot) ?? { x: 0, z: 0 };
    const gap = Math.hypot(me.x, me.z);
    return { stick: gap < 0.2 ? { x: 0, y: 0 } : { x: -me.x / gap, y: -me.z / gap } };
  }),
];
