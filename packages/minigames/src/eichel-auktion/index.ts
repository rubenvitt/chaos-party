/**
 * Eichel-Auktion (MG-114) – Ansicht: Versteigerung auf dem Baumstumpf im Wald. In der Mitte liegt der
 * Beerenhaufen (jede Beere ein Punkt), vor jedem sein Eichelvorrat. Beim Aufdecken kullern die Gebote
 * zum Stumpf, der Sieger springt auf die Beute.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { arenaLayout } from '@chaos-party/minigame-kit';
import {
  buildArena,
  buildProp,
  createCamera,
  mergedPool,
  VoteMinigame,
  type MinigameStage,
  type NodePool,
  type PropPart,
} from '@chaos-party/minigame-kit/babylon';
import type * as Sdk from '@chaos-party/minigame-sdk/babylon';
import { AuktionBot } from './bot.ts';
import { EICHEL_AUKTION_INFO as INFO } from './info.ts';
import { AUKTION_RULES, AuktionLogic, type AuktionEvent } from './logic.ts';

const GLADE = arenaLayout({ form: 'rund', radius: 6 });
const MATT = { finish: 'matt', detail: 12 } as const;
const LACK = { finish: 'lack', detail: 10, emissive: 0.15 } as const;
const STUMP: readonly PropPart[] = [
  ['cyl', [2.9, 3.3, 1], '#8a5a3c', [0, 0.5, 0], { ...MATT, detail: 24 }],
  ['cyl', [2.7, 2.7, 0.06], '#e8c08a', [0, 1.02, 0], { ...MATT, detail: 24 }],
  ['ring', [1.7, 0.06], '#c98b4f', [0, 1.05, 0], { ...MATT, detail: 24 }],
];
const BERRY: readonly PropPart[] = [['ball', [0.46], '#e0233d', [0, 0, 0], LACK]];
const ACORN: readonly PropPart[] = [
  ['ball', [0.26, 0.36, 0.26], '#a8672a', [0, 0.16, 0], MATT],
  ['cyl', [0.12, 0.32, 0.14], '#a8672a', [0, 0.34, 0], MATT],
];
const HAMMER: readonly PropPart[] = [
  ['cyl', [0.5, 0.5, 0.9], '#7a5230', [0, 1.1, 0], { ...MATT, rot: [0, 0, Math.PI / 2] }],
  ['cyl', [0.14, 0.14, 1.1], '#c98b4f', [0, 0.55, 0], MATT],
];
/** Höchstens so viele Beeren liegen sichtbar auf dem Stumpf. */
const BERRIES = 24;

/** Platz der n-ten Beere: von der Mitte nach außen, dann die nächste Lage obendrauf. */
function berrySpot(n: number): { x: number; y: number; z: number } {
  const rings = [
    [1, 0, 0],
    [6, 0.46, 0],
    [10, 0.9, 0],
    [6, 0.46, 0.36],
    [1, 0, 0.36],
  ] as const;
  let rest = n;
  for (const [size, reach, up] of rings) {
    if (rest < size) {
      const angle = (rest / size) * Math.PI * 2 - Math.PI / 2;
      return { x: Math.cos(angle) * reach, y: 1.26 + up, z: Math.sin(angle) * reach };
    }
    rest -= size;
  }
  return { x: 0, y: 1.98, z: 0 };
}

class EichelAuktion extends VoteMinigame<'bieten' | 'zeigen', AuktionEvent, AuktionLogic> {
  private berries: NodePool<TransformNode> | null = null;
  private acorns: NodePool<TransformNode> | null = null;
  private laid = '';
  private hammer: TransformNode | null = null;

  constructor() {
    super(INFO, 'auktion', AuktionLogic, AuktionBot);
  }

  protected async build(stage: MinigameStage, _logic: AuktionLogic, ctx: Sdk.MinigameContext) {
    createCamera(stage, 'fest', GLADE, {
      position: { x: 0, y: 9.4, z: -11.6 },
      target: { x: 0, y: 1.1, z: -0.4 },
    });
    await buildArena(stage, GLADE, { ort: 'wald', kulisse: true });
    buildProp(stage, 'baumstumpf', STUMP, 0);
    this.hammer = buildProp(stage, 'hammer', HAMMER, 0, { x: 1.8, y: 0.9, z: -0.4 });
    this.berries = await mergedPool(stage, 'beere', BERRY, BERRIES);
    this.acorns = await mergedPool(
      stage,
      'eichel',
      ACORN,
      ctx.players.length * AUKTION_RULES.purse,
    );
    await this.seat(stage, ctx, (index, count) => {
      const angle = Math.PI * (count === 1 ? 1.5 : 1.08 + (0.84 * index) / (count - 1));
      const wide = count > 2 && (index === 0 || index === count - 1);
      return {
        x: Math.cos(angle) * 4.6,
        z: Math.sin(angle) * (wide ? 0.4 : 2.7) + (wide ? 0.6 : 0),
      };
    });
    this.buildTimer(stage, 4, { y: 0.4, z: -5.4 });
  }

  protected override banner(logic: AuktionLogic) {
    if (logic.phase === 'bieten') {
      const piles = logic.stale > 0 ? 'Der Haufen wächst' : 'Zu haben';
      return `${piles}: ${String(logic.prize)} Beeren`;
    }
    if (logic.phase === 'zeigen' && logic.winner === null)
      return 'Gleichstand, alles bleibt liegen!';
    return undefined;
  }

  protected show(event: AuktionEvent | { type: 'phase' }, fx: Sdk.MinigameFx, logic: AuktionLogic) {
    const top = { x: 0, y: 2, z: 0 };
    if (event.type === 'prize') {
      fx.sound('pop', { pitch: 0.8 + event.value / 30 });
      fx.burst('sparkle', top);
      for (const slot of logic.slots) this.send(slot, logic);
    } else if (event.type === 'sold') {
      fx.sound('hit');
      fx.sound('coin', { pitch: 0.9 + event.value / 40 });
      fx.burst('confetti', top);
      this.send(event.slot, logic, { x: 0, y: 1.05, z: -0.3 });
    } else if (event.type === 'tie') {
      fx.sound('buzz');
      fx.burst('dust', top);
    } else if (event.type === 'unsold') fx.sound('lose', { volume: 0.4 });
  }

  protected sync(dt: number, logic: AuktionLogic): void {
    const showing = logic.phase === 'zeigen';
    const roll = showing ? Math.min(1, logic.since / 0.5) : 0;
    for (const slot of logic.slots) this.stand(slot, logic, dt);
    // Neu gelegt wird nur, wenn sich etwas bewegt: Bei 96 Eicheln zählt jeder gesparte Schritt.
    const scene = `${String(logic.round)} ${logic.phase} ${String(roll)}`;
    if (scene !== this.laid) this.lay(logic, showing, roll);
    this.laid = scene;
    if (this.hammer) this.hammer.rotation.z = showing && logic.winner !== null ? -roll * 1.2 : 0;
    this.syncTimer(logic);
  }

  /** Beeren auf den Stumpf, Eicheln in den Vorrat, gebotene Eicheln auf dem Weg zum Stumpf. */
  private lay(logic: AuktionLogic, showing: boolean, roll: number): void {
    const count = Math.min(BERRIES, logic.prize);
    this.berries?.recycle();
    this.acorns?.recycle();
    for (let n = 0; n < count; n++) {
      const { x, y, z } = berrySpot(n);
      this.berries?.acquire(n).position.set(x, y, z);
    }
    for (const slot of logic.slots) {
      const home = this.homes.get(slot) ?? { x: 0, z: 0 };
      const purse = logic.purse(slot);
      const offer = showing ? (logic.offers.get(slot) ?? 0) : 0;
      const reach = 1.75 / Math.max(1, Math.hypot(home.x, home.z));
      for (let n = 0; n < purse + offer; n++) {
        const acorn = this.acorns?.acquire(slot * 100 + n);
        const x = home.x + ((n % 5) - 2) * 0.34;
        const z = home.z - 0.95 - Math.floor(n / 5) * 0.36;
        const way = n < purse ? 0 : roll;
        const goalX = home.x * reach + (n - purse - offer / 2) * 0.3;
        const goalZ = home.z * reach - 0.4;
        acorn?.position.set(x + (goalX - x) * way, 0, z + (goalZ - z) * way);
      }
    }
    this.berries?.sweep();
    this.acorns?.sweep();
  }
}

export const eichelAuktion: Sdk.MinigameModule = {
  info: INFO,
  create: () => new EichelAuktion(),
};
