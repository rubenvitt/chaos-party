/**
 * Wind sichtbar machen (CHAOS-100): Windsack, der sich in den Wind legt, und weiße Striche, die mit
 * ihm durchs Bild ziehen. Was der Wind bewirkt, rechnet das Spiel. Rollen `windsack`, `windstrich`.
 */
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { PropPart } from './parts.ts';
import { buildProp } from './props.ts';
import type { MinigameStage } from './stage.ts';

const LACK = { finish: 'lack', detail: 12 } as const;
const POLE: readonly PropPart[] = [['cyl', [0.12, 0.16, 2.4], '#8a5a3c', [0, 1.2, 0], LACK]];
/** Hängt schlaff nach unten und wird bei Wind zur Seite gedreht. */
const SOCK: readonly PropPart[] = [
  ['cyl', [0.62, 0.52, 0.5], '#ff6b6b', [0, -0.3, 0], LACK],
  ['cyl', [0.52, 0.42, 0.5], '#ffffff', [0, -0.8, 0], LACK],
  ['cyl', [0.42, 0.3, 0.5], '#ff6b6b', [0, -1.3, 0], LACK],
];
const STREAK: readonly PropPart[] = [
  ['box', [1.5, 0.05, 0.09], '#ffffff', [0, 0, 0], { alpha: 0.75, emissive: 0.6 }],
];

export interface WindOptions {
  /** Halbe Breite, durch die die Striche ziehen. */
  readonly halfX: number;
  /** Höhe und Tiefe der Striche. */
  readonly streaks: readonly { readonly y: number; readonly z: number }[];
  readonly socks: readonly { readonly x: number; readonly z: number }[];
}

export class WindView {
  private readonly socks: TransformNode[];
  private readonly streaks: TransformNode[];
  private lean = 0;

  constructor(
    stage: MinigameStage,
    private readonly options: WindOptions,
  ) {
    this.socks = options.socks.map((at, n) => {
      const pole = buildProp(stage, 'windmast', POLE, n, at);
      return buildProp(stage, 'windsack', SOCK, n, { parent: pole, y: 2.4 });
    });
    this.streaks = options.streaks.map((at, n) =>
      buildProp(stage, 'windstrich', STREAK, n, { ...at, hidden: true }),
    );
  }

  /** `strength` von −1 (nach links) bis 1 (nach rechts). */
  sync(strength: number, now: number, dt: number): void {
    this.lean += (strength - this.lean) * Math.min(1, dt * 4);
    const flutter = Math.sin(now * 9) * 0.08 * Math.abs(this.lean);
    for (const sock of this.socks) sock.rotation.z = this.lean * 1.45 + flutter;
    const { halfX } = this.options;
    for (const [n, streak] of this.streaks.entries()) {
      streak.setEnabled(Math.abs(strength) > 0.1);
      const run = (now * (1.4 + Math.abs(strength) * 3) + n * 2.7) % (halfX * 2);
      streak.position.x = Math.sign(strength) * (run - halfX);
      streak.scaling.x = 0.5 + Math.abs(strength) * 0.7;
    }
  }
}
