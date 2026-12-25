/**
 * Prüf-Anbindung der Spiele „Gemeinsam gegen das Chaos“ (CHAOS-112): dieselben Bots für das
 * gemeinsame Ziel (`coopFairness.ts`) und für die Einzelwertung (`fairness.ts`).
 */
import { dauerDruecker, type CoopRules } from '@chaos-party/minigame-kit';
import { ARK_BOT_ADAPTER, ARK_INTRUDERS } from '../arche-zimmern/bot.ts';
import { ARCHE_ZIMMERN_INFO } from '../arche-zimmern/info.ts';
import { SAND_BOT_ADAPTER, SAND_INTRUDERS } from '../sandburg-flut/bot.ts';
import { SANDBURG_FLUT_INFO } from '../sandburg-flut/info.ts';
import { PICNIC_BOT_ADAPTER, PICNIC_INTRUDERS } from '../ameisen-picknick/bot.ts';
import { AMEISEN_PICKNICK_INFO } from '../ameisen-picknick/info.ts';
import { LAUNDRY_BOT_ADAPTER, LAUNDRY_INTRUDERS } from '../waesche-gewitter/bot.ts';
import { WAESCHE_GEWITTER_INFO } from '../waesche-gewitter/info.ts';
import { FLOCK_BOT_ADAPTER, FLOCK_INTRUDERS } from '../schafe-gatter/bot.ts';
import { SCHAFE_GATTER_INFO } from '../schafe-gatter/info.ts';
import { ROPE_BOT_ADAPTER, ROPE_INTRUDERS } from '../ballon-seile/bot.ts';
import { BALLON_SEILE_INFO } from '../ballon-seile/info.ts';
import { RAIL_BOT_ADAPTER, RAIL_INTRUDERS } from '../weichensteller/bot.ts';
import { WEICHENSTELLER_INFO } from '../weichensteller/info.ts';
import { BRIDGE_BOT_ADAPTER, BRIDGE_INTRUDERS } from '../haengebruecke/bot.ts';
import { HAENGEBRUECKE_INFO } from '../haengebruecke/info.ts';
import { WORM_BOT_ADAPTER, WORM_INTRUDERS } from '../wurm-fuetterung/bot.ts';
import { WURM_FUETTERUNG_INFO } from '../wurm-fuetterung/info.ts';
import { LAUNCH_BOT_ADAPTER, LAUNCH_INTRUDERS } from '../raketenstart/bot.ts';
import { RAKETENSTART_INFO } from '../raketenstart/info.ts';
import { coopHarness, type CoopHarness, type CoopHarnessOptions } from './coopFairness.ts';
import type { FairnessHarness } from './fairness.ts';
import { kitHarness } from './kitHarness.ts';

/**
 * Der Eindringling-Test in Siegen misst nur das Dauerdrücken: Wer die Gruppe hängen lässt, darf
 * Erster werden, solange es sich in Münzen nicht lohnt. Das prüft `coopFairness.ts`.
 */
const both = <G extends CoopRules>(options: CoopHarnessOptions<G>) => ({
  coop: coopHarness(options),
  single: kitHarness({ ...options, intruders: options.intruders.slice(0, 1) }),
});

const LIST = [
  both({
    info: ARCHE_ZIMMERN_INFO,
    adapter: ARK_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...ARK_INTRUDERS],
  }),
  both({
    info: SANDBURG_FLUT_INFO,
    adapter: SAND_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...SAND_INTRUDERS],
  }),
  both({
    info: AMEISEN_PICKNICK_INFO,
    adapter: PICNIC_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...PICNIC_INTRUDERS],
  }),
  both({
    info: WAESCHE_GEWITTER_INFO,
    adapter: LAUNDRY_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...LAUNDRY_INTRUDERS],
  }),
  both({
    info: SCHAFE_GATTER_INFO,
    adapter: FLOCK_BOT_ADAPTER,
    intruders: [...FLOCK_INTRUDERS],
  }),
  both({
    info: BALLON_SEILE_INFO,
    adapter: ROPE_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...ROPE_INTRUDERS],
  }),
  both({
    info: WEICHENSTELLER_INFO,
    adapter: RAIL_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...RAIL_INTRUDERS],
  }),
  both({
    info: HAENGEBRUECKE_INFO,
    adapter: BRIDGE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...BRIDGE_INTRUDERS],
  }),
  both({
    info: WURM_FUETTERUNG_INFO,
    adapter: WORM_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...WORM_INTRUDERS],
  }),
  both({
    info: RAKETENSTART_INFO,
    adapter: LAUNCH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...LAUNCH_INTRUDERS],
  }),
] as const;

export const COOP_HARNESSES: Readonly<Record<string, CoopHarness>> = Object.fromEntries(
  LIST.map(({ coop }) => [coop.id, coop]),
);

/** Einzelwertung derselben Spiele (Teil von `FAIRNESS_HARNESSES`). */
export const COOP_SINGLES: Readonly<Record<string, FairnessHarness>> = Object.fromEntries(
  LIST.map(({ single }) => [single.id, single]),
);
