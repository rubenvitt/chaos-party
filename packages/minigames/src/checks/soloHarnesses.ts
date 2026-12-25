/** Prüf-Anbindung der Spiele „Einer gegen alle“ (CHAOS-110); Gegenstück zu `harnesses.ts`. */
import { dauerDruecker } from '@chaos-party/minigame-kit';
import { CAT_BOT_ADAPTER, CAT_INTRUDERS } from '../katz-und-maeuse/bot.ts';
import { KATZ_UND_MAEUSE_INFO } from '../katz-und-maeuse/info.ts';
import { CatLogic } from '../katz-und-maeuse/logic.ts';
import { SCARE_BOT_ADAPTER, SCARE_INTRUDERS } from '../vogelscheuche/bot.ts';
import { VOGELSCHEUCHE_INFO } from '../vogelscheuche/info.ts';
import { ScareLogic } from '../vogelscheuche/logic.ts';
import { GHOST_BOT_ADAPTER, GHOST_INTRUDERS } from '../geist-im-schrank/bot.ts';
import { GEIST_IM_SCHRANK_INFO } from '../geist-im-schrank/info.ts';
import { GhostLogic } from '../geist-im-schrank/logic.ts';
import { PIN_BOT_ADAPTER, PIN_INTRUDERS } from '../kegelriese/bot.ts';
import { KEGELRIESE_INFO } from '../kegelriese/info.ts';
import { PinLogic } from '../kegelriese/logic.ts';
import { LIGHT_BOT_ADAPTER, LIGHT_INTRUDERS } from '../leuchtturmwaerter/bot.ts';
import { LEUCHTTURMWAERTER_INFO } from '../leuchtturmwaerter/info.ts';
import { LightLogic } from '../leuchtturmwaerter/logic.ts';
import { HEN_BOT_ADAPTER, HEN_INTRUDERS } from '../riesenhuhn/bot.ts';
import { RIESENHUHN_INFO } from '../riesenhuhn/info.ts';
import { HenLogic } from '../riesenhuhn/logic.ts';
import { BATON_BOT_ADAPTER, BATON_INTRUDERS } from '../taktstock/bot.ts';
import { TAKTSTOCK_INFO } from '../taktstock/info.ts';
import { BatonLogic } from '../taktstock/logic.ts';
import { SNOW_BOT_ADAPTER, SNOW_INTRUDERS } from '../schneefestung/bot.ts';
import { SCHNEEFESTUNG_INFO } from '../schneefestung/info.ts';
import { SnowLogic } from '../schneefestung/logic.ts';
import { BUSH_BOT_ADAPTER, BUSH_INTRUDERS } from '../busch-versteck/bot.ts';
import { BUSCH_VERSTECK_INFO } from '../busch-versteck/info.ts';
import { BushLogic } from '../busch-versteck/logic.ts';
import { ROOSTER_BOT_ADAPTER, ROOSTER_INTRUDERS } from '../hahn-auf-dem-mist/bot.ts';
import { HAHN_AUF_DEM_MIST_INFO } from '../hahn-auf-dem-mist/info.ts';
import { RoosterLogic } from '../hahn-auf-dem-mist/logic.ts';
import { soloHarness, type SoloHarness } from './soloFairness.ts';

const LIST: readonly SoloHarness[] = [
  soloHarness({
    info: KATZ_UND_MAEUSE_INFO,
    Logic: CatLogic,
    adapter: CAT_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...CAT_INTRUDERS],
  }),
  soloHarness({
    info: VOGELSCHEUCHE_INFO,
    Logic: ScareLogic,
    adapter: SCARE_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...SCARE_INTRUDERS],
  }),
  soloHarness({
    info: GEIST_IM_SCHRANK_INFO,
    Logic: GhostLogic,
    adapter: GHOST_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...GHOST_INTRUDERS],
  }),
  soloHarness({
    info: KEGELRIESE_INFO,
    Logic: PinLogic,
    adapter: PIN_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...PIN_INTRUDERS],
  }),
  soloHarness({
    info: LEUCHTTURMWAERTER_INFO,
    Logic: LightLogic,
    adapter: LIGHT_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...LIGHT_INTRUDERS],
  }),
  soloHarness({
    info: RIESENHUHN_INFO,
    Logic: HenLogic,
    adapter: HEN_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...HEN_INTRUDERS],
  }),
  soloHarness({
    info: TAKTSTOCK_INFO,
    Logic: BatonLogic,
    adapter: BATON_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...BATON_INTRUDERS],
  }),
  soloHarness({
    info: SCHNEEFESTUNG_INFO,
    Logic: SnowLogic,
    adapter: SNOW_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...SNOW_INTRUDERS],
  }),
  soloHarness({
    info: BUSCH_VERSTECK_INFO,
    Logic: BushLogic,
    adapter: BUSH_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...BUSH_INTRUDERS],
  }),
  soloHarness({
    info: HAHN_AUF_DEM_MIST_INFO,
    Logic: RoosterLogic,
    adapter: ROOSTER_BOT_ADAPTER,
    intruders: [dauerDruecker(), ...ROOSTER_INTRUDERS],
  }),
];

export const SOLO_HARNESSES: Readonly<Record<string, SoloHarness>> = Object.fromEntries(
  LIST.map((harness) => [harness.id, harness]),
);
