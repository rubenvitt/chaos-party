/**
 * Bot für Sockenpaare: Suchen kostet Zeit. Erst nach einem Suchblick kennt er den Zwilling, und wer
 * schlecht hinsieht, hält eine ähnliche Socke dafür. Könner merken, wenn jemand den Zwilling trägt.
 */
import {
  KitBot,
  distance,
  kitBotAdapter,
  kitIntruder,
  reactionSample,
  stationAt,
  stickOnto,
  type BotAction,
  type Point,
} from '@chaos-party/minigame-kit';
import { PAAR_RULES as R, PaarLogic, type Matcher, type Sock } from './logic.ts';

export class PaarBot extends KitBot<PaarLogic> {
  private state = '';
  private knowAt = 0;
  private target = -1;

  act(game: PaarLogic): BotAction | null {
    const me = game.person(this.slot);
    if (!me || !this.looks()) return null;
    const { profile, rng } = this;
    const now = game.clock.time;
    const state = `${me.held?.id ?? 'leer'} ${game.spins}`;
    if (state !== this.state) {
      this.state = state;
      const look = reactionSample(rng, profile.reactionMs, 0.4) / 1000;
      // Den Zwilling finden ist vor allem Glück: Wohin schaut man zuerst?
      this.knowAt = now + look * 0.7 + (me.held ? 0.3 + rng.next() * 1.5 : 0);
      this.target = -1;
    }
    if (now < this.knowAt) return { stick: { x: 0, y: 0 } };
    const goal = me.held ? this.twin(game, me, me.held) : this.first(game, me);
    if (!goal) return me.held && rng.next() < 0.04 ? { press: ['b'] } : { stick: { x: 0, y: 0 } };
    const stick = stickOnto(me, goal, profile, rng, R.walk.speed);
    const reach = 'held' in goal ? R.snatch : R.reach;
    const free = game.socks.filter((sock) => game.landed(sock));
    const ready = 'held' in goal || stationAt(free, me, R.reach) === goal;
    if (!ready || distance(me, goal) > reach * 0.9) return { stick };
    this.decisions++;
    return { stick, press: ['a'] };
  }

  private first(game: PaarLogic, me: Matcher): Sock | null {
    const known = game.socks.find(({ id }) => id === this.target);
    if (known) return known;
    const { profile, rng } = this;
    const twinGap = (sock: Sock) => {
      const other = game.socks.find((o) => o !== sock && o.pattern === sock.pattern);
      return other ? distance(sock, other) : 9;
    };
    const best = game.socks
      .map((sock) => {
        const plan = twinGap(sock) * profile.judgement * 0.8;
        const cost =
          distance(me, sock) +
          plan -
          (sock.glitter ? 4 * profile.awareness : 0) +
          rng.next() * (1 - profile.judgement) * 5;
        return { sock, cost };
      })
      .sort((a, b) => a.cost - b.cost)[0]?.sock;
    this.target = best?.id ?? -1;
    return best ?? null;
  }

  private twin(game: PaarLogic, me: Matcher, held: Sock): Sock | Matcher | null {
    const known = game.socks.find(({ id }) => id === this.target);
    if (known) return known;
    const { profile, rng } = this;
    const color = (sock: Sock) => Math.floor(sock.pattern / R.prints);
    const alike = game.socks.filter((o) => o.pattern !== held.pattern && color(o) === color(held));
    const slip = alike.length > 0 && rng.next() < (1 - profile.awareness) * 0.35;
    const lying = slip ? alike[0] : game.socks.find(({ pattern }) => pattern === held.pattern);
    if (lying) {
      this.target = lying.id;
      return lying;
    }
    const thief = game.people.find((o) => o !== me && o.held?.pattern === held.pattern);
    return thief && rng.next() < profile.awareness ? thief : null;
  }
}

export const PAAR_BOT_ADAPTER = kitBotAdapter(PaarLogic, PaarBot, {
  apply: (game, slot, { press, stick }) => {
    if (stick) game.steer(slot, stick.x, stick.y);
    if (press?.includes('a')) game.grab(slot);
    if (press?.includes('b')) game.drop(slot);
  },
});

export const PAAR_INTRUDERS = [
  kitIntruder<PaarLogic>('raten', 'Nimmt einfach die nächsten zwei', (game, slot, normal) => {
    const me = game.person(slot);
    if (!me) return null;
    const next: Point | null = stationAt(game.socks, me, 99);
    if (!next) return null;
    const stick = stickOnto(me, next, normal.profile, { next: () => 0.5 } as never, R.walk.speed);
    return distance(me, next) < R.reach ? { stick, press: ['a'] } : { stick };
  }),
];
