/**
 * Eingabelatenz in Takt- und Reaktionsspielen (CHAOS-97, CHAOS-98, ADR-010): Drei gleich starke Bots, einer davon mit
 * 100 ms langsamerer Leitung. Mit Ausgleich (`LagTrim`) bleibt er im Rennen, ohne nicht. Das
 * beweist nichts über echte Geräte; die misst die Gerätecheckliste.
 */
import {
  BOT_PROFILES,
  LagTrim,
  runBotMatch,
  type BotAction,
  type BotMatchAdapter,
} from '@chaos-party/minigame-kit';
import type { MinigameInfo } from '@chaos-party/minigame-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SCHANZE_BOT_ADAPTER } from '../eichhoernchen-schanze/bot.ts';
import { EICHHOERNCHEN_SCHANZE_INFO } from '../eichhoernchen-schanze/info.ts';
import { MOW_BOT_ADAPTER } from '../rasenmaeher-muster/bot.ts';
import { RASENMAEHER_MUSTER_INFO } from '../rasenmaeher-muster/info.ts';
import { ENGEL_BOT_ADAPTER } from '../schneeengel/bot.ts';
import { SCHNEEENGEL_INFO } from '../schneeengel/info.ts';
import { ZAUN_BOT_ADAPTER } from '../gartenzaun/bot.ts';
import { GARTENZAUN_INFO } from '../gartenzaun/info.ts';
import { FLIESEN_BOT_ADAPTER } from '../wendefliesen/bot.ts';
import { WENDEFLIESEN_INFO } from '../wendefliesen/info.ts';
import { NETZ_BOT_ADAPTER } from '../spinnennetz/bot.ts';
import { SPINNENNETZ_INFO } from '../spinnennetz/info.ts';
import { LATERNEN_BOT_ADAPTER } from '../laternen-lichter/bot.ts';
import { LATERNEN_LICHTER_INFO } from '../laternen-lichter/info.ts';
import { DOMINO_BOT_ADAPTER } from '../domino-linien/bot.ts';
import { DOMINO_LINIEN_INFO } from '../domino-linien/info.ts';
import { GIESS_BOT_ADAPTER } from '../beet-und-giesskanne/bot.ts';
import { BEET_UND_GIESSKANNE_INFO } from '../beet-und-giesskanne/info.ts';
import { WALZE_BOT_ADAPTER } from '../schneewalze/bot.ts';
import { SCHNEEWALZE_INFO } from '../schneewalze/info.ts';
import { KETTE_BOT_ADAPTER } from '../lichterkette/bot.ts';
import { LICHTERKETTE_INFO } from '../lichterkette/info.ts';
import { SCOOTER_BOT_ADAPTER } from '../autoscooter-markt/bot.ts';
import { AUTOSCOOTER_MARKT_INFO } from '../autoscooter-markt/info.ts';
import { CART_BOT_ADAPTER } from '../einkaufswagen/bot.ts';
import { EINKAUFSWAGEN_INFO } from '../einkaufswagen/info.ts';
import { SOAPBOX_BOT_ADAPTER } from '../seifenkisten-hang/bot.ts';
import { SEIFENKISTEN_HANG_INFO } from '../seifenkisten-hang/info.ts';
import { BARROW_BOT_ADAPTER } from '../schubkarre/bot.ts';
import { SCHUBKARRE_INFO } from '../schubkarre/info.ts';
import { DOG_BOT_ADAPTER } from '../skateboard-hund/bot.ts';
import { SKATEBOARD_HUND_INFO } from '../skateboard-hund/info.ts';
import { SUB_BOT_ADAPTER } from '../mini-u-boot/bot.ts';
import { MINI_U_BOOT_INFO } from '../mini-u-boot/info.ts';
import { KITE_BOT_ADAPTER } from '../drachensteigen/bot.ts';
import { DRACHENSTEIGEN_INFO } from '../drachensteigen/info.ts';
import { RIDE_BOT_ADAPTER } from '../kettenkarussell/bot.ts';
import { KETTENKARUSSELL_INFO } from '../kettenkarussell/info.ts';
import { BOAT_BOT_ADAPTER } from '../blasebalg-boot/bot.ts';
import { BLASEBALG_BOOT_INFO } from '../blasebalg-boot/info.ts';
import { SCHAFE_BOT_ADAPTER } from '../schafe-zaehlen/bot.ts';
import { SCHAFE_ZAEHLEN_INFO } from '../schafe-zaehlen/info.ts';
import { ABSURD_BOT_ADAPTER } from '../absurde-waage/bot.ts';
import { ABSURDE_WAAGE_INFO } from '../absurde-waage/info.ts';
import { BILD_BOT_ADAPTER } from '../fehlerbild/bot.ts';
import { FEHLERBILD_INFO } from '../fehlerbild/info.ts';
import { KUERBIS_BOT_ADAPTER } from '../groesster-kuerbis/bot.ts';
import { GROESSTER_KUERBIS_INFO } from '../groesster-kuerbis/info.ts';
import { KNACK_BOT_ADAPTER } from '../wo-knackt-es/bot.ts';
import { WO_KNACKT_ES_INFO } from '../wo-knackt-es/info.ts';
import { PFEIL_BOT_ADAPTER } from '../pfeilwirrwarr/bot.ts';
import { PFEILWIRRWARR_INFO } from '../pfeilwirrwarr/info.ts';
import { LINIE_BOT_ADAPTER } from '../gerade-linie/bot.ts';
import { GERADE_LINIE_INFO } from '../gerade-linie/info.ts';
import { LITER_BOT_ADAPTER } from '../ein-liter/bot.ts';
import { EIN_LITER_INFO } from '../ein-liter/info.ts';
import { KIPP_BOT_ADAPTER } from '../kipppunkt/bot.ts';
import { KIPPPUNKT_INFO } from '../kipppunkt/info.ts';
import { SCHNECKE_BOT_ADAPTER } from '../schnecke-im-busch/bot.ts';
import { SCHNECKE_IM_BUSCH_INFO } from '../schnecke-im-busch/info.ts';
import { BROT_BOT_ADAPTER } from '../pausenbrot-fabrik/bot.ts';
import { PAUSENBROT_FABRIK_INFO } from '../pausenbrot-fabrik/info.ts';
import { SCHNECKENPOST_BOT_ADAPTER } from '../schnecken-post/bot.ts';
import { SCHNECKEN_POST_INFO } from '../schnecken-post/info.ts';
import { EIS_BOT_ADAPTER } from '../eiswagen/bot.ts';
import { EISWAGEN_INFO } from '../eiswagen/info.ts';
import { PAAR_BOT_ADAPTER } from '../sockenpaare/bot.ts';
import { SOCKENPAARE_INFO } from '../sockenpaare/info.ts';
import { PIZZA_BOT_ADAPTER } from '../pizza-band/bot.ts';
import { PIZZA_BAND_INFO } from '../pizza-band/info.ts';
import { FUND_BOT_ADAPTER } from '../fundbuero/bot.ts';
import { FUNDBUERO_INFO } from '../fundbuero/info.ts';
import { WASCH_BOT_ADAPTER } from '../spielzeug-waschstrasse/bot.ts';
import { SPIELZEUG_WASCHSTRASSE_INFO } from '../spielzeug-waschstrasse/info.ts';
import { ZOO_BOT_ADAPTER } from '../zoofuetterung/bot.ts';
import { ZOOFUETTERUNG_INFO } from '../zoofuetterung/info.ts';
import { TEIG_BOT_ADAPTER } from '../pizzateig-wirbel/bot.ts';
import { PIZZATEIG_WIRBEL_INFO } from '../pizzateig-wirbel/info.ts';
import { SENF_BOT_ADAPTER } from '../senf-oder-ketchup/bot.ts';
import { SENF_ODER_KETCHUP_INFO } from '../senf-oder-ketchup/info.ts';
import { BEET_BOT_ADAPTER } from '../maulwurf-beet/bot.ts';
import { MAULWURF_BEET_INFO } from '../maulwurf-beet/info.ts';
import { DUELL_BOT_ADAPTER } from '../wasserpistolen-duell/bot.ts';
import { WASSERPISTOLEN_DUELL_INFO } from '../wasserpistolen-duell/info.ts';
import { AMPEL_BOT_ADAPTER } from '../ampel-raser/bot.ts';
import { AMPEL_RASER_INFO } from '../ampel-raser/info.ts';
import { KLECKS_BOT_ADAPTER } from '../farbklatsch/bot.ts';
import { FARBKLATSCH_INFO } from '../farbklatsch/info.ts';
import { FLIEGEN_BOT_ADAPTER } from '../fliegenklatsche/bot.ts';
import { FLIEGENKLATSCHE_INFO } from '../fliegenklatsche/info.ts';
import { POPCORN_BOT_ADAPTER } from '../popcorn-topf/bot.ts';
import { POPCORN_TOPF_INFO } from '../popcorn-topf/info.ts';
import { EULEN_BOT_ADAPTER } from '../eulen-starren/bot.ts';
import { EULEN_STARREN_INFO } from '../eulen-starren/info.ts';
import { KARTOFFEL_BOT_ADAPTER } from '../heisse-kartoffel/bot.ts';
import { HEISSE_KARTOFFEL_INFO } from '../heisse-kartoffel/info.ts';
import { RADIO_BOT_ADAPTER } from '../kurbelradio/bot.ts';
import { KURBELRADIO_INFO } from '../kurbelradio/info.ts';
import { MATRATZE_BOT_ADAPTER } from '../luftmatratze/bot.ts';
import { LUFTMATRATZE_INFO } from '../luftmatratze/info.ts';
import { RUEBEN_BOT_ADAPTER } from '../ruebenziehen/bot.ts';
import { RUEBENZIEHEN_INFO } from '../ruebenziehen/info.ts';
import { BOMBEN_BOT_ADAPTER } from '../wasserbomben/bot.ts';
import { WASSERBOMBEN_INFO } from '../wasserbomben/info.ts';
import { DOSEN_BOT_ADAPTER } from '../dosen-roboter/bot.ts';
import { DOSEN_ROBOTER_INFO } from '../dosen-roboter/info.ts';
import { FORT_BOT_ADAPTER } from '../schneeball-fort/bot.ts';
import { SCHNEEBALL_FORT_INFO } from '../schneeball-fort/info.ts';
import { GARTEN_BOT_ADAPTER } from '../giesskannen-garten/bot.ts';
import { GIESSKANNEN_GARTEN_INFO } from '../giesskannen-garten/info.ts';
import { FRISBEE_BOT_ADAPTER } from '../frisbee-hund/bot.ts';
import { FRISBEE_HUND_INFO } from '../frisbee-hund/info.ts';
import { KAKTUS_BOT_ADAPTER } from '../kaktus-darts/bot.ts';
import { KAKTUS_DARTS_INFO } from '../kaktus-darts/info.ts';
import { TORWAND_BOT_ADAPTER } from '../tomaten-torwand/bot.ts';
import { TOMATEN_TORWAND_INFO } from '../tomaten-torwand/info.ts';
import { ANGEL_BOT_ADAPTER } from '../angel-auswurf/bot.ts';
import { ANGEL_AUSWURF_INFO } from '../angel-auswurf/info.ts';
import { POST_BOT_ADAPTER } from '../papierflieger-post/bot.ts';
import { PAPIERFLIEGER_POST_INFO } from '../papierflieger-post/info.ts';
import { KERN_BOT_ADAPTER } from '../kirschkern-spucken/bot.ts';
import { KIRSCHKERN_SPUCKEN_INFO } from '../kirschkern-spucken/info.ts';
import { KANONE_BOT_ADAPTER } from '../wuerstchenkanone/bot.ts';
import { WUERSTCHENKANONE_INFO } from '../wuerstchenkanone/info.ts';
import { KELLNER_BOT_ADAPTER } from '../tablett-kellner/bot.ts';
import { TABLETT_KELLNER_INFO } from '../tablett-kellner/info.ts';
import { STEIN_BOT_ADAPTER } from '../steinmaennchen/bot.ts';
import { STEINMAENNCHEN_INFO } from '../steinmaennchen/info.ts';
import { SEIL_TANZ_ADAPTER } from '../seiltanz/bot.ts';
import { SEILTANZ_INFO } from '../seiltanz/info.ts';
import { KARTEN_BOT_ADAPTER } from '../kartenhaus/bot.ts';
import { KARTENHAUS_INFO } from '../kartenhaus/info.ts';
import { WAAGE_BOT_ADAPTER } from '../vier-arm-waage/bot.ts';
import { VIER_ARM_WAAGE_INFO } from '../vier-arm-waage/info.ts';
import { NEIGE_BOT_ADAPTER } from '../neige-labyrinth/bot.ts';
import { NEIGE_LABYRINTH_INFO } from '../neige-labyrinth/info.ts';
import { JONGLIER_BOT_ADAPTER } from '../jonglier-robo/bot.ts';
import { JONGLIER_ROBO_INFO } from '../jonglier-robo/info.ts';
import { STELZEN_BOT_ADAPTER } from '../stelzenlauf/bot.ts';
import { STELZENLAUF_INFO } from '../stelzenlauf/info.ts';
import { KRAN_BOT_ADAPTER } from '../spielzeugkran/bot.ts';
import { SPIELZEUGKRAN_INFO } from '../spielzeugkran/info.ts';
import { KATZEN_BOT_ADAPTER } from '../katzenbrett/bot.ts';
import { KATZENBRETT_INFO } from '../katzenbrett/info.ts';
import { SCHNECKEN_BOT_ADAPTER } from '../schneckenrennen/bot.ts';
import { SCHNECKENRENNEN_INFO } from '../schneckenrennen/info.ts';
import { BACH_BOT_ADAPTER } from '../bach-huepfen/bot.ts';
import { BACH_HUEPFEN_INFO } from '../bach-huepfen/info.ts';
import { ROLL_BOT_ADAPTER } from '../rolltreppen-chaos/bot.ts';
import { ROLLTREPPEN_CHAOS_INFO } from '../rolltreppen-chaos/info.ts';
import { KLETTER_BOT_ADAPTER } from '../kletterbaum/bot.ts';
import { KLETTERBAUM_INFO } from '../kletterbaum/info.ts';
import { AMEISEN_BOT_ADAPTER } from '../ameisenstrasse/bot.ts';
import { AMEISENSTRASSE_INFO } from '../ameisenstrasse/info.ts';
import { KLO_BOT_ADAPTER } from '../klopapier-abhang/bot.ts';
import { KLOPAPIER_ABHANG_INFO } from '../klopapier-abhang/info.ts';
import { RUTSCH_BOT_ADAPTER } from '../wasserrutsche/bot.ts';
import { WASSERRUTSCHE_INFO } from '../wasserrutsche/info.ts';
import { PARCOURS_BOT_ADAPTER } from '../gartenparcours/bot.ts';
import { GARTENPARCOURS_INFO } from '../gartenparcours/info.ts';
import { KREBS_BOT_ADAPTER } from '../krebsgang/bot.ts';
import { KREBSGANG_INFO } from '../krebsgang/info.ts';
import { MURMEL_BOT_ADAPTER } from '../murmelbahn-merken/bot.ts';
import { MURMELBAHN_MERKEN_INFO } from '../murmelbahn-merken/info.ts';
import { ROSEN_BOT_ADAPTER } from '../seerosen-paare/bot.ts';
import { SEEROSEN_PAARE_INFO } from '../seerosen-paare/info.ts';
import { REZEPT_BOT_ADAPTER } from '../rezept-reihenfolge/bot.ts';
import { REZEPT_REIHENFOLGE_INFO } from '../rezept-reihenfolge/info.ts';
import { FRESS_BOT_ADAPTER } from '../farbraupe/bot.ts';
import { FARBRAUPE_INFO } from '../farbraupe/info.ts';
import { SCHATTEN_BOT_ADAPTER } from '../schattenraten/bot.ts';
import { SCHATTENRATEN_INFO } from '../schattenraten/info.ts';
import { GRUBEN_BOT_ADAPTER } from '../schatzgrube/bot.ts';
import { SCHATZGRUBE_INFO } from '../schatzgrube/info.ts';
import { GRILL_BOT_ADAPTER } from '../grillmeister/bot.ts';
import { GRILLMEISTER_INFO } from '../grillmeister/info.ts';
import { KUEHL_BOT_ADAPTER } from '../kuehlschrank-glueck/bot.ts';
import { KUEHLSCHRANK_GLUECK_INFO } from '../kuehlschrank-glueck/info.ts';
import { BALLON_BOT_ADAPTER } from '../ballon-ballast/bot.ts';
import { BALLON_BALLAST_INFO } from '../ballon-ballast/info.ts';
import { HENNE_BOT_ADAPTER } from '../henne-im-schlaf/bot.ts';
import { HENNE_IM_SCHLAF_INFO } from '../henne-im-schlaf/info.ts';
import { BREMS_BOT_ADAPTER } from '../klippen-bremse/bot.ts';
import { KLIPPEN_BREMSE_INFO } from '../klippen-bremse/info.ts';
import { BRUNNEN_BOT_ADAPTER } from '../brunnen-eimer/bot.ts';
import { BRUNNEN_EIMER_INFO } from '../brunnen-eimer/info.ts';
import { PINATA_BOT_ADAPTER } from '../pinata-poker/bot.ts';
import { PINATA_POKER_INFO } from '../pinata-poker/info.ts';
import { KNOPF_BOT_ADAPTER } from '../knopfkante/bot.ts';
import { KNOPFKANTE_INFO } from '../knopfkante/info.ts';
import { STEG_BOT_ADAPTER } from '../wackelsteg/bot.ts';
import { WACKELSTEG_INFO } from '../wackelsteg/info.ts';
import { FASS_BOT_ADAPTER } from '../fasslaeufer/bot.ts';
import { FASSLAEUFER_INFO } from '../fasslaeufer/info.ts';
import { AUFZIEH_BOT_ADAPTER } from '../aufzieh-wettlauf/bot.ts';
import { AUFZIEH_WETTLAUF_INFO } from '../aufzieh-wettlauf/info.ts';
import { HEISSLUFT_BOT_ADAPTER } from '../heissluft-korridor/bot.ts';
import { HEISSLUFT_KORRIDOR_INFO } from '../heissluft-korridor/info.ts';
import { FOTO_BOT_ADAPTER } from '../tierfoto/bot.ts';
import { TIERFOTO_INFO } from '../tierfoto/info.ts';
import { FROSCH_BOT_ADAPTER } from '../frosch-chor/bot.ts';
import { FROSCH_CHOR_INFO } from '../frosch-chor/info.ts';
import { GLOCKEN_BOT_ADAPTER } from '../glockenspiel-kette/bot.ts';
import { GLOCKENSPIEL_KETTE_INFO } from '../glockenspiel-kette/info.ts';
import { KANU_BOT_ADAPTER } from '../kanu-paddel/bot.ts';
import { KANU_PADDEL_INFO } from '../kanu-paddel/info.ts';
import { RAUPEN_BOT_ADAPTER } from '../raupen-metronom/bot.ts';
import { RAUPEN_METRONOM_INFO } from '../raupen-metronom/info.ts';
import { SEIL_BOT_ADAPTER } from '../schlangen-seilspringen/bot.ts';
import { SCHLANGEN_SEILSPRINGEN_INFO } from '../schlangen-seilspringen/info.ts';
import { SPECHT_BOT_ADAPTER } from '../specht-trommel/bot.ts';
import { SPECHT_TROMMEL_INFO } from '../specht-trommel/info.ts';
import { LEINE_BOT_ADAPTER } from '../waescheleine/bot.ts';
import { WAESCHELEINE_INFO } from '../waescheleine/info.ts';
import { ZWOELF_BOT_ADAPTER } from '../zwoelf-uhr-stopp/bot.ts';
import { ZWOELF_UHR_STOPP_INFO } from '../zwoelf-uhr-stopp/info.ts';
import { SCHNELLFEUER_BOT_ADAPTER } from '../schnellfeuer/bot.ts';
import { SCHNELLFEUER_INFO } from '../schnellfeuer/info.ts';

/** 100 ms bei 60 Schritten je Sekunde. */
const DELAY_STEPS = 6;
const SEEDS = 150;
/** 150 ganze Partien brauchen auf langsamen CI-Rechnern mehr als die üblichen 5 s. */
const TIMEOUT_MS = 20_000;
/** Anteil am fairen Drittel, den der langsame Platz mindestens behält. */
const MIN_FACTOR = 0.4;

/** Wie oft gewinnt der verzögerte Platz, gemessen am fairen Drittel (1 = kein Nachteil)? */
function slowSeatFactor<G>(info: MinigameInfo, adapter: BotMatchAdapter<G>): number {
  let wins = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const seat = seed % 3;
    const delayed: BotMatchAdapter<G> = {
      ...adapter,
      bot: (slot, profile, rng) => {
        const bot = adapter.bot(slot, profile, rng);
        if (slot - 1 !== seat) return bot;
        const queue: { readonly at: number; readonly action: BotAction }[] = [];
        let step = 0;
        return {
          slot,
          profile,
          act: (game) => {
            const action = bot.act(game);
            step++;
            if (action) queue.push({ at: step + DELAY_STEPS, action });
            return (queue[0]?.at ?? Infinity) <= step ? (queue.shift()?.action ?? null) : null;
          },
        };
      },
    };
    const { normal } = BOT_PROFILES;
    const { scores } = runBotMatch(delayed, seed, [normal, normal, normal], info.durationMs);
    const best = Math.max(...scores);
    if (scores[seat] === best) wins += 1 / scores.filter((score) => score === best).length;
  }
  return (wins / SEEDS) * 3;
}

const GAMES: readonly (readonly [string, () => number])[] = [
  ['Specht-Trommel', () => slowSeatFactor(SPECHT_TROMMEL_INFO, SPECHT_BOT_ADAPTER)],
  ['Frosch-Chor', () => slowSeatFactor(FROSCH_CHOR_INFO, FROSCH_BOT_ADAPTER)],
  ['Seilspringen', () => slowSeatFactor(SCHLANGEN_SEILSPRINGEN_INFO, SEIL_BOT_ADAPTER)],
  ['Wäscheleine', () => slowSeatFactor(WAESCHELEINE_INFO, LEINE_BOT_ADAPTER)],
  ['Raupen-Metronom', () => slowSeatFactor(RAUPEN_METRONOM_INFO, RAUPEN_BOT_ADAPTER)],
  ['Zwölf-Uhr-Stopp', () => slowSeatFactor(ZWOELF_UHR_STOPP_INFO, ZWOELF_BOT_ADAPTER)],
  ['Glockenspiel-Kette', () => slowSeatFactor(GLOCKENSPIEL_KETTE_INFO, GLOCKEN_BOT_ADAPTER)],
  ['Kanu-Paddel', () => slowSeatFactor(KANU_PADDEL_INFO, KANU_BOT_ADAPTER)],
  ['Eichhörnchen-Schanze', () => slowSeatFactor(EICHHOERNCHEN_SCHANZE_INFO, SCHANZE_BOT_ADAPTER)],
  // Welle 5: Nur Tierfoto braucht den Ausgleich, die übrigen haben Fenster statt Zeitpunkte.
  ['Tierfoto', () => slowSeatFactor(TIERFOTO_INFO, FOTO_BOT_ADAPTER)],
  ['Maulwurf-Beet', () => slowSeatFactor(MAULWURF_BEET_INFO, BEET_BOT_ADAPTER)],
  ['Wasserpistolen-Duell', () => slowSeatFactor(WASSERPISTOLEN_DUELL_INFO, DUELL_BOT_ADAPTER)],
  ['Ampel-Raser', () => slowSeatFactor(AMPEL_RASER_INFO, AMPEL_BOT_ADAPTER)],
  ['Farbklatsch', () => slowSeatFactor(FARBKLATSCH_INFO, KLECKS_BOT_ADAPTER)],
  ['Fliegenklatsche', () => slowSeatFactor(FLIEGENKLATSCHE_INFO, FLIEGEN_BOT_ADAPTER)],
  ['Popcorn-Topf', () => slowSeatFactor(POPCORN_TOPF_INFO, POPCORN_BOT_ADAPTER)],
  ['Eulen-Starren', () => slowSeatFactor(EULEN_STARREN_INFO, EULEN_BOT_ADAPTER)],
  ['Heiße Kartoffel', () => slowSeatFactor(HEISSE_KARTOFFEL_INFO, KARTOFFEL_BOT_ADAPTER)],
  ['Kurbelradio', () => slowSeatFactor(KURBELRADIO_INFO, RADIO_BOT_ADAPTER)],
  ['Luftmatratze', () => slowSeatFactor(LUFTMATRATZE_INFO, MATRATZE_BOT_ADAPTER)],
  ['Rübenziehen', () => slowSeatFactor(RUEBENZIEHEN_INFO, RUEBEN_BOT_ADAPTER)],
  ['Wasserbomben-Füllen', () => slowSeatFactor(WASSERBOMBEN_INFO, BOMBEN_BOT_ADAPTER)],
  ['Heißluft-Korridor', () => slowSeatFactor(HEISSLUFT_KORRIDOR_INFO, HEISSLUFT_BOT_ADAPTER)],
  // Welle 7: Zielen über die Leitung. Nur die Torwand braucht den Ausgleich.
  ['Dosen-Roboter', () => slowSeatFactor(DOSEN_ROBOTER_INFO, DOSEN_BOT_ADAPTER)],
  ['Schneeball-Fort', () => slowSeatFactor(SCHNEEBALL_FORT_INFO, FORT_BOT_ADAPTER)],
  ['Gießkannen-Garten', () => slowSeatFactor(GIESSKANNEN_GARTEN_INFO, GARTEN_BOT_ADAPTER)],
  ['Frisbee-Hund', () => slowSeatFactor(FRISBEE_HUND_INFO, FRISBEE_BOT_ADAPTER)],
  ['Kaktus-Darts', () => slowSeatFactor(KAKTUS_DARTS_INFO, KAKTUS_BOT_ADAPTER)],
  ['Tomaten-Torwand', () => slowSeatFactor(TOMATEN_TORWAND_INFO, TORWAND_BOT_ADAPTER)],
  ['Angel-Auswurf', () => slowSeatFactor(ANGEL_AUSWURF_INFO, ANGEL_BOT_ADAPTER)],
  ['Papierflieger-Post', () => slowSeatFactor(PAPIERFLIEGER_POST_INFO, POST_BOT_ADAPTER)],
  ['Kirschkern-Spucken', () => slowSeatFactor(KIRSCHKERN_SPUCKEN_INFO, KERN_BOT_ADAPTER)],
  ['Würstchenkanone', () => slowSeatFactor(WUERSTCHENKANONE_INFO, KANONE_BOT_ADAPTER)],
  // Welle 8: Balancieren über die Leitung. Nur der Jonglier-Robo braucht den Ausgleich.
  ['Tablett-Kellner', () => slowSeatFactor(TABLETT_KELLNER_INFO, KELLNER_BOT_ADAPTER)],
  ['Steinmännchen', () => slowSeatFactor(STEINMAENNCHEN_INFO, STEIN_BOT_ADAPTER)],
  ['Seiltanz', () => slowSeatFactor(SEILTANZ_INFO, SEIL_TANZ_ADAPTER)],
  ['Kartenhaus', () => slowSeatFactor(KARTENHAUS_INFO, KARTEN_BOT_ADAPTER)],
  ['Vier-Arm-Waage', () => slowSeatFactor(VIER_ARM_WAAGE_INFO, WAAGE_BOT_ADAPTER)],
  ['Neige-Labyrinth', () => slowSeatFactor(NEIGE_LABYRINTH_INFO, NEIGE_BOT_ADAPTER)],
  ['Jonglier-Robo', () => slowSeatFactor(JONGLIER_ROBO_INFO, JONGLIER_BOT_ADAPTER)],
  ['Stelzenlauf', () => slowSeatFactor(STELZENLAUF_INFO, STELZEN_BOT_ADAPTER)],
  ['Spielzeugkran', () => slowSeatFactor(SPIELZEUGKRAN_INFO, KRAN_BOT_ADAPTER)],
  ['Katzenbrett', () => slowSeatFactor(KATZENBRETT_INFO, KATZEN_BOT_ADAPTER)],
  // Welle 9: Bei Rennen gewinnt sonst die schnellere Leitung.
  ['Schneckenrennen', () => slowSeatFactor(SCHNECKENRENNEN_INFO, SCHNECKEN_BOT_ADAPTER)],
  ['Bach-Hüpfen', () => slowSeatFactor(BACH_HUEPFEN_INFO, BACH_BOT_ADAPTER)],
  ['Rolltreppen-Chaos', () => slowSeatFactor(ROLLTREPPEN_CHAOS_INFO, ROLL_BOT_ADAPTER)],
  ['Kletterbaum', () => slowSeatFactor(KLETTERBAUM_INFO, KLETTER_BOT_ADAPTER)],
  ['Ameisenstraße', () => slowSeatFactor(AMEISENSTRASSE_INFO, AMEISEN_BOT_ADAPTER)],
  ['Klopapier-Abhang', () => slowSeatFactor(KLOPAPIER_ABHANG_INFO, KLO_BOT_ADAPTER)],
  ['Wasserrutsche', () => slowSeatFactor(WASSERRUTSCHE_INFO, RUTSCH_BOT_ADAPTER)],
  ['Gartenparcours', () => slowSeatFactor(GARTENPARCOURS_INFO, PARCOURS_BOT_ADAPTER)],
  ['Krebsgang', () => slowSeatFactor(KREBSGANG_INFO, KREBS_BOT_ADAPTER)],
  ['Aufzieh-Wettlauf', () => slowSeatFactor(AUFZIEH_WETTLAUF_INFO, AUFZIEH_BOT_ADAPTER)],
  ['Fassläufer', () => slowSeatFactor(FASSLAEUFER_INFO, FASS_BOT_ADAPTER)],
  // Welle 10: Gezeigt und gefragt wird für alle gleichzeitig, gelaufen und gezielt trotzdem.
  ['Murmelbahn-Merken', () => slowSeatFactor(MURMELBAHN_MERKEN_INFO, MURMEL_BOT_ADAPTER)],
  ['Seerosen-Paare', () => slowSeatFactor(SEEROSEN_PAARE_INFO, ROSEN_BOT_ADAPTER)],
  ['Rezept-Reihenfolge', () => slowSeatFactor(REZEPT_REIHENFOLGE_INFO, REZEPT_BOT_ADAPTER)],
  ['Farbraupe', () => slowSeatFactor(FARBRAUPE_INFO, FRESS_BOT_ADAPTER)],
  ['Schattenraten', () => slowSeatFactor(SCHATTENRATEN_INFO, SCHATTEN_BOT_ADAPTER)],
  // Welle 11: Flut, Henne und Tischkante sind für alle da, gebremst wird mit der eigenen Leitung.
  ['Schatzgrube', () => slowSeatFactor(SCHATZGRUBE_INFO, GRUBEN_BOT_ADAPTER)],
  ['Grillmeister', () => slowSeatFactor(GRILLMEISTER_INFO, GRILL_BOT_ADAPTER)],
  ['Kühlschrank-Glück', () => slowSeatFactor(KUEHLSCHRANK_GLUECK_INFO, KUEHL_BOT_ADAPTER)],
  ['Ballon-Ballast', () => slowSeatFactor(BALLON_BALLAST_INFO, BALLON_BOT_ADAPTER)],
  ['Henne im Schlaf', () => slowSeatFactor(HENNE_IM_SCHLAF_INFO, HENNE_BOT_ADAPTER)],
  ['Klippen-Bremse', () => slowSeatFactor(KLIPPEN_BREMSE_INFO, BREMS_BOT_ADAPTER)],
  ['Brunnen-Eimer', () => slowSeatFactor(BRUNNEN_EIMER_INFO, BRUNNEN_BOT_ADAPTER)],
  ['Piñata-Poker', () => slowSeatFactor(PINATA_POKER_INFO, PINATA_BOT_ADAPTER)],
  ['Knopfkante', () => slowSeatFactor(KNOPFKANTE_INFO, KNOPF_BOT_ADAPTER)],
  ['Wackelsteg', () => slowSeatFactor(WACKELSTEG_INFO, STEG_BOT_ADAPTER)],
  // Welle 13: Gebiet nimmt, wer zuerst da ist; Lichterkette braucht dazu den Ausgleich.
  ['Rasenmäher-Muster', () => slowSeatFactor(RASENMAEHER_MUSTER_INFO, MOW_BOT_ADAPTER)],
  ['Schneeengel', () => slowSeatFactor(SCHNEEENGEL_INFO, ENGEL_BOT_ADAPTER)],
  ['Gartenzaun', () => slowSeatFactor(GARTENZAUN_INFO, ZAUN_BOT_ADAPTER)],
  ['Wendefliesen', () => slowSeatFactor(WENDEFLIESEN_INFO, FLIESEN_BOT_ADAPTER)],
  ['Spinnennetz', () => slowSeatFactor(SPINNENNETZ_INFO, NETZ_BOT_ADAPTER)],
  ['Laternen-Lichter', () => slowSeatFactor(LATERNEN_LICHTER_INFO, LATERNEN_BOT_ADAPTER)],
  ['Domino-Linien', () => slowSeatFactor(DOMINO_LINIEN_INFO, DOMINO_BOT_ADAPTER)],
  ['Beet und Gießkanne', () => slowSeatFactor(BEET_UND_GIESSKANNE_INFO, GIESS_BOT_ADAPTER)],
  ['Schneewalze', () => slowSeatFactor(SCHNEEWALZE_INFO, WALZE_BOT_ADAPTER)],
  ['Lichterkette', () => slowSeatFactor(LICHTERKETTE_INFO, KETTE_BOT_ADAPTER)],
  // Welle 14: Schwung verzeiht wenig, darum alle Fahrzeuge ohne Havok.
  ['Autoscooter-Markt', () => slowSeatFactor(AUTOSCOOTER_MARKT_INFO, SCOOTER_BOT_ADAPTER)],
  ['Einkaufswagen', () => slowSeatFactor(EINKAUFSWAGEN_INFO, CART_BOT_ADAPTER)],
  ['Seifenkisten-Hang', () => slowSeatFactor(SEIFENKISTEN_HANG_INFO, SOAPBOX_BOT_ADAPTER)],
  ['Schubkarre', () => slowSeatFactor(SCHUBKARRE_INFO, BARROW_BOT_ADAPTER)],
  ['Skateboard-Hund', () => slowSeatFactor(SKATEBOARD_HUND_INFO, DOG_BOT_ADAPTER)],
  ['Mini-U-Boot', () => slowSeatFactor(MINI_U_BOOT_INFO, SUB_BOT_ADAPTER)],
  ['Drachensteigen', () => slowSeatFactor(DRACHENSTEIGEN_INFO, KITE_BOT_ADAPTER)],
  ['Kettenkarussell', () => slowSeatFactor(KETTENKARUSSELL_INFO, RIDE_BOT_ADAPTER)],
  ['Blasebalg-Boot', () => slowSeatFactor(BLASEBALG_BOOT_INFO, BOAT_BOT_ADAPTER)],
  // Welle 15: Schätzen verzeiht die Leitung; Kipppunkt lernt sie, die Schnecke zieht sie pauschal ab.
  ['Schafe zählen', () => slowSeatFactor(SCHAFE_ZAEHLEN_INFO, SCHAFE_BOT_ADAPTER)],
  ['Absurde Waage', () => slowSeatFactor(ABSURDE_WAAGE_INFO, ABSURD_BOT_ADAPTER)],
  ['Fehlerbild', () => slowSeatFactor(FEHLERBILD_INFO, BILD_BOT_ADAPTER)],
  ['Größter Kürbis', () => slowSeatFactor(GROESSTER_KUERBIS_INFO, KUERBIS_BOT_ADAPTER)],
  ['Wo knackt es?', () => slowSeatFactor(WO_KNACKT_ES_INFO, KNACK_BOT_ADAPTER)],
  ['Pfeilwirrwarr', () => slowSeatFactor(PFEILWIRRWARR_INFO, PFEIL_BOT_ADAPTER)],
  ['Gerade Linie', () => slowSeatFactor(GERADE_LINIE_INFO, LINIE_BOT_ADAPTER)],
  ['Ein Liter', () => slowSeatFactor(EIN_LITER_INFO, LITER_BOT_ADAPTER)],
  ['Kipppunkt', () => slowSeatFactor(KIPPPUNKT_INFO, KIPP_BOT_ADAPTER)],
  ['Schnecke im Busch', () => slowSeatFactor(SCHNECKE_IM_BUSCH_INFO, SCHNECKE_BOT_ADAPTER)],
  // Welle 16: Hektik gehört dazu, deshalb zählen Drücke knapp daneben noch; der Senf lernt die Leitung.
  ['Pausenbrot-Fabrik', () => slowSeatFactor(PAUSENBROT_FABRIK_INFO, BROT_BOT_ADAPTER)],
  ['Schnecken-Post', () => slowSeatFactor(SCHNECKEN_POST_INFO, SCHNECKENPOST_BOT_ADAPTER)],
  ['Eiswagen', () => slowSeatFactor(EISWAGEN_INFO, EIS_BOT_ADAPTER)],
  ['Sockenpaare', () => slowSeatFactor(SOCKENPAARE_INFO, PAAR_BOT_ADAPTER)],
  ['Pizza-Band', () => slowSeatFactor(PIZZA_BAND_INFO, PIZZA_BOT_ADAPTER)],
  ['Fundbüro', () => slowSeatFactor(FUNDBUERO_INFO, FUND_BOT_ADAPTER)],
  ['Spielzeug-Waschstraße', () => slowSeatFactor(SPIELZEUG_WASCHSTRASSE_INFO, WASCH_BOT_ADAPTER)],
  ['Zoofütterung', () => slowSeatFactor(ZOOFUETTERUNG_INFO, ZOO_BOT_ADAPTER)],
  ['Pizzateig-Wirbel', () => slowSeatFactor(PIZZATEIG_WIRBEL_INFO, TEIG_BOT_ADAPTER)],
  ['Senf oder Ketchup', () => slowSeatFactor(SENF_ODER_KETCHUP_INFO, SENF_BOT_ADAPTER)],
  // Welle 20: die ganze Kette mit allen zehn Mikro-Spielen.
  ['Schnellfeuer', () => slowSeatFactor(SCHNELLFEUER_INFO, SCHNELLFEUER_BOT_ADAPTER)],
];

describe('Eingabelatenz in Takt- und Reaktionsspielen', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(GAMES)(
    '%s: 100 ms langsamere Leitung bleibt im Rennen',
    (_name, factor) => {
      expect(factor()).toBeGreaterThan(MIN_FACTOR);
    },
    TIMEOUT_MS,
  );

  it('ohne Ausgleich wäre dieselbe Leitung chancenlos (Gegenprobe)', () => {
    vi.spyOn(LagTrim.prototype, 'learn').mockImplementation(() => undefined);
    expect(slowSeatFactor(SPECHT_TROMMEL_INFO, SPECHT_BOT_ADAPTER)).toBeLessThan(0.2);
  });
});
