/**
 * Minispiel-Module bei Bedarf laden (CHAOS-86): je Spiel ein dynamischer Import, damit der
 * Host im Browser mit dem Katalog (~200 Spiele, CHAOS-80) nicht wächst. Vite legt jedes Spiel
 * in einen eigenen Chunk; `pnpm check:bundle` prüft, dass keines in Start oder Bühne rutscht.
 *
 * - Steckbriefe bleiben synchron (`./catalog.ts`, hier mit exportiert).
 * - `loadMinigameModule` lädt einmal je Spiel und merkt sich das Versprechen; ein
 *   fehlgeschlagener Import wird vergessen, damit ein späterer Versuch neu lädt.
 * - `loadedMinigameModule` liefert ein schon geladenes Modul synchron (kein Suspense-Flackern
 *   bei Wiederholung oder nach dem Vorladen).
 *
 * Neues Minispiel: hier eine Zeile in `MINIGAME_LOADERS` (zusätzlich zu `./index.ts`). Der
 * Test `lazy.test.ts` prüft, dass beide Register zum Katalog passen.
 *
 * Der Apple-Host (ein JavaScriptCore-Bündel ohne Nachladen) und Werkzeuge in Node nutzen
 * weiter das synchrone Register aus `./index.ts`.
 */
import type { MinigameModule } from '@chaos-party/minigame-sdk/babylon';
import { HALLO_BAUKASTEN_INFO } from './hallo-baukasten/info.ts';
import { KRUEMEL_KEHRAUS_INFO } from './kruemel-kehraus/info.ts';
import { KUCKUCKS_KLATSCHE_INFO } from './kuckucks-klatsche/info.ts';
import { PUDDING_GERANGEL_INFO } from './pudding-gerangel/info.ts';
import { PUMP_DUELL_INFO } from './pump-duell/info.ts';
import { PUMP_PARADE_INFO } from './pump-parade/info.ts';
import { PUMP_RIESE_INFO } from './pump-riese/info.ts';
import { PUMP_SOLO_INFO } from './pump-solo/info.ts';
import { SCHNELLFEUER_INFO } from './schnellfeuer/info.ts';
import { SOCKENREGEN_INFO } from './sockenregen/info.ts';
import { TOASTER_TIMING_INFO } from './toaster-timing/info.ts';
import { NUSSREGEN_NETZ_INFO } from './nussregen-netz/info.ts';
import { MATSCHMALER_INFO } from './matschmaler/info.ts';
import { RASENSPRENGER_RODEO_INFO } from './rasensprenger-rodeo/info.ts';
import { SCHNAPP_DEN_KAESE_INFO } from './schnapp-den-kaese/info.ts';
import { EISWUERFEL_SUMO_INFO } from './eiswuerfel-sumo/info.ts';
import { BIENENSTOCK_HONIG_INFO } from './bienenstock-honig/info.ts';
import { DREI_TUEREN_INFO } from './drei-tueren/info.ts';
import { GLUEHWUERMCHEN_GLAS_INFO } from './gluehwuermchen-glas/info.ts';
import { PILZPFLUECKER_INFO } from './pilzpfluecker/info.ts';
import { KRUEMELKARUSSELL_INFO } from './kruemelkarussell/info.ts';
import { MAGNET_MAEUSE_INFO } from './magnet-maeuse/info.ts';
import { BEEREN_RALLY_INFO } from './beeren-rally/info.ts';
import { SEIFENBLASEN_PLATZER_INFO } from './seifenblasen-platzer/info.ts';
import { GOLDFISCH_TEICH_INFO } from './goldfisch-teich/info.ts';
import { STERNSCHNUPPEN_INFO } from './sternschnuppen/info.ts';
import { KIRSCHBAUM_RUETTELN_INFO } from './kirschbaum-ruetteln/info.ts';
import { KEGELKUGEL_ALLEE_INFO } from './kegelkugel-allee/info.ts';
import { PENDEL_PARADE_INFO } from './pendel-parade/info.ts';
import { IGEL_KREUZUNG_INFO } from './igel-kreuzung/info.ts';
import { PFANNKUCHEN_WENDE_INFO } from './pfannkuchen-wende/info.ts';
import { BODEN_IST_BREI_INFO } from './boden-ist-brei/info.ts';
import { GEWITTERWOLKE_INFO } from './gewitterwolke/info.ts';
import { SAUGROBOTER_SOG_INFO } from './saugroboter-sog/info.ts';
import { EISZAPFEN_TAUWETTER_INFO } from './eiszapfen-tauwetter/info.ts';
import { TORTENSCHLEUDER_INFO } from './tortenschleuder/info.ts';
import { WACKELFLOSS_INFO } from './wackelfloss/info.ts';
import { KISSENBURG_INFO } from './kissenburg/info.ts';
import { HUEPFBURG_HOPPLA_INFO } from './huepfburg-hoppla/info.ts';
import { PINGUIN_KEGELN_INFO } from './pinguin-kegeln/info.ts';
import { SPIELUHR_TANZFLAECHE_INFO } from './spieluhr-tanzflaeche/info.ts';
import { MELONEN_RODEO_INFO } from './melonen-rodeo/info.ts';
import { WIPPEN_STREIT_INFO } from './wippen-streit/info.ts';
import { TEPPICH_ZIEHER_INFO } from './teppich-zieher/info.ts';
import { BADEWANNEN_WELLEN_INFO } from './badewannen-wellen/info.ts';
import { SPECHT_TROMMEL_INFO } from './specht-trommel/info.ts';
import { FROSCH_CHOR_INFO } from './frosch-chor/info.ts';
import { SCHLANGEN_SEILSPRINGEN_INFO } from './schlangen-seilspringen/info.ts';
import { WAESCHELEINE_INFO } from './waescheleine/info.ts';
import { RAUPEN_METRONOM_INFO } from './raupen-metronom/info.ts';
import { ZWOELF_UHR_STOPP_INFO } from './zwoelf-uhr-stopp/info.ts';
import { GLOCKENSPIEL_KETTE_INFO } from './glockenspiel-kette/info.ts';
import { KANU_PADDEL_INFO } from './kanu-paddel/info.ts';
import { EICHHOERNCHEN_SCHANZE_INFO } from './eichhoernchen-schanze/info.ts';
import { MAULWURF_BEET_INFO } from './maulwurf-beet/info.ts';
import { WASSERPISTOLEN_DUELL_INFO } from './wasserpistolen-duell/info.ts';
import { AMPEL_RASER_INFO } from './ampel-raser/info.ts';
import { FARBKLATSCH_INFO } from './farbklatsch/info.ts';
import { FLIEGENKLATSCHE_INFO } from './fliegenklatsche/info.ts';
import { POPCORN_TOPF_INFO } from './popcorn-topf/info.ts';
import { EULEN_STARREN_INFO } from './eulen-starren/info.ts';
import { TIERFOTO_INFO } from './tierfoto/info.ts';
import { HEISSE_KARTOFFEL_INFO } from './heisse-kartoffel/info.ts';
import { LUFTMATRATZE_INFO } from './luftmatratze/info.ts';
import { KURBELRADIO_INFO } from './kurbelradio/info.ts';
import { MUEHLRAD_MEHL_INFO } from './muehlrad-mehl/info.ts';
import { MARSHMALLOW_FEUER_INFO } from './marshmallow-feuer/info.ts';
import { RUEBENZIEHEN_INFO } from './ruebenziehen/info.ts';
import { SCHAUMSCHLAEGER_INFO } from './schaumschlaeger/info.ts';
import { ZAEHNEPUTZ_WETTE_INFO } from './zaehneputz-wette/info.ts';
import { HEISSLUFT_KORRIDOR_INFO } from './heissluft-korridor/info.ts';
import { WASSERBOMBEN_INFO } from './wasserbomben/info.ts';
import { KREISEL_KAMPF_INFO } from './kreisel-kampf/info.ts';
import { WACKELTURM_INFO } from './wackelturm/info.ts';

export * from './catalog.ts';

export type MinigameLoader = () => Promise<MinigameModule>;

/** Lade-Funktion je Minispiel-Kennung, Reihenfolge wie `MINIGAME_INFOS`. */
export const MINIGAME_LOADERS: ReadonlyMap<string, MinigameLoader> = new Map<
  string,
  MinigameLoader
>([
  [PUMP_PARADE_INFO.id, () => import('./pump-parade/index.ts').then((m) => m.pumpParade)],
  [SOCKENREGEN_INFO.id, () => import('./sockenregen/index.ts').then((m) => m.sockenregen)],
  [
    PUDDING_GERANGEL_INFO.id,
    () => import('./pudding-gerangel/index.ts').then((m) => m.puddingGerangel),
  ],
  [WACKELTURM_INFO.id, () => import('./wackelturm/index.ts').then((m) => m.wackelturm)],
  [
    KUCKUCKS_KLATSCHE_INFO.id,
    () => import('./kuckucks-klatsche/index.ts').then((m) => m.kuckucksKlatsche),
  ],
  [
    KRUEMEL_KEHRAUS_INFO.id,
    () => import('./kruemel-kehraus/index.ts').then((m) => m.kruemelKehraus),
  ],
  [
    HALLO_BAUKASTEN_INFO.id,
    () => import('./hallo-baukasten/index.ts').then((m) => m.halloBaukasten),
  ],
  // Pilotwelle (CHAOS-91).
  [TOASTER_TIMING_INFO.id, () => import('./toaster-timing/index.ts').then((m) => m.toasterTiming)],
  [NUSSREGEN_NETZ_INFO.id, () => import('./nussregen-netz/index.ts').then((m) => m.nussregenNetz)],
  [MATSCHMALER_INFO.id, () => import('./matschmaler/index.ts').then((m) => m.matschmaler)],
  [
    RASENSPRENGER_RODEO_INFO.id,
    () => import('./rasensprenger-rodeo/index.ts').then((m) => m.rasensprengerRodeo),
  ],
  [
    SCHNAPP_DEN_KAESE_INFO.id,
    () => import('./schnapp-den-kaese/index.ts').then((m) => m.schnappDenKaese),
  ],
  [
    EISWUERFEL_SUMO_INFO.id,
    () => import('./eiswuerfel-sumo/index.ts').then((m) => m.eiswuerfelSumo),
  ],
  [
    BIENENSTOCK_HONIG_INFO.id,
    () => import('./bienenstock-honig/index.ts').then((m) => m.bienenstockHonig),
  ],
  [DREI_TUEREN_INFO.id, () => import('./drei-tueren/index.ts').then((m) => m.dreiTueren)],
  // Familien-Welle 1 (CHAOS-94).
  [
    GLUEHWUERMCHEN_GLAS_INFO.id,
    () => import('./gluehwuermchen-glas/index.ts').then((m) => m.gluehwuermchenGlas),
  ],
  [PILZPFLUECKER_INFO.id, () => import('./pilzpfluecker/index.ts').then((m) => m.pilzpfluecker)],
  [
    KRUEMELKARUSSELL_INFO.id,
    () => import('./kruemelkarussell/index.ts').then((m) => m.kruemelkarussell),
  ],
  [MAGNET_MAEUSE_INFO.id, () => import('./magnet-maeuse/index.ts').then((m) => m.magnetMaeuse)],
  [BEEREN_RALLY_INFO.id, () => import('./beeren-rally/index.ts').then((m) => m.beerenRally)],
  [
    SEIFENBLASEN_PLATZER_INFO.id,
    () => import('./seifenblasen-platzer/index.ts').then((m) => m.seifenblasenPlatzer),
  ],
  [
    GOLDFISCH_TEICH_INFO.id,
    () => import('./goldfisch-teich/index.ts').then((m) => m.goldfischTeich),
  ],
  [STERNSCHNUPPEN_INFO.id, () => import('./sternschnuppen/index.ts').then((m) => m.sternschnuppen)],
  [
    KIRSCHBAUM_RUETTELN_INFO.id,
    () => import('./kirschbaum-ruetteln/index.ts').then((m) => m.kirschbaumRuetteln),
  ],
  // Familien-Welle 2 (CHAOS-95).
  [
    KEGELKUGEL_ALLEE_INFO.id,
    () => import('./kegelkugel-allee/index.ts').then((m) => m.kegelkugelAllee),
  ],
  [PENDEL_PARADE_INFO.id, () => import('./pendel-parade/index.ts').then((m) => m.pendelParade)],
  [IGEL_KREUZUNG_INFO.id, () => import('./igel-kreuzung/index.ts').then((m) => m.igelKreuzung)],
  [
    PFANNKUCHEN_WENDE_INFO.id,
    () => import('./pfannkuchen-wende/index.ts').then((m) => m.pfannkuchenWende),
  ],
  [BODEN_IST_BREI_INFO.id, () => import('./boden-ist-brei/index.ts').then((m) => m.bodenIstBrei)],
  [GEWITTERWOLKE_INFO.id, () => import('./gewitterwolke/index.ts').then((m) => m.gewitterwolke)],
  [
    SAUGROBOTER_SOG_INFO.id,
    () => import('./saugroboter-sog/index.ts').then((m) => m.saugroboterSog),
  ],
  [
    EISZAPFEN_TAUWETTER_INFO.id,
    () => import('./eiszapfen-tauwetter/index.ts').then((m) => m.eiszapfenTauwetter),
  ],
  [
    TORTENSCHLEUDER_INFO.id,
    () => import('./tortenschleuder/index.ts').then((m) => m.tortenschleuder),
  ],
  // Familien-Welle 3 (CHAOS-96).
  [WACKELFLOSS_INFO.id, () => import('./wackelfloss/index.ts').then((m) => m.wackelfloss)],
  [KISSENBURG_INFO.id, () => import('./kissenburg/index.ts').then((m) => m.kissenburg)],
  [
    HUEPFBURG_HOPPLA_INFO.id,
    () => import('./huepfburg-hoppla/index.ts').then((m) => m.huepfburgHoppla),
  ],
  [PINGUIN_KEGELN_INFO.id, () => import('./pinguin-kegeln/index.ts').then((m) => m.pinguinKegeln)],
  [
    SPIELUHR_TANZFLAECHE_INFO.id,
    () => import('./spieluhr-tanzflaeche/index.ts').then((m) => m.spieluhrTanzflaeche),
  ],
  [MELONEN_RODEO_INFO.id, () => import('./melonen-rodeo/index.ts').then((m) => m.melonenRodeo)],
  [WIPPEN_STREIT_INFO.id, () => import('./wippen-streit/index.ts').then((m) => m.wippenStreit)],
  [TEPPICH_ZIEHER_INFO.id, () => import('./teppich-zieher/index.ts').then((m) => m.teppichZieher)],
  [
    BADEWANNEN_WELLEN_INFO.id,
    () => import('./badewannen-wellen/index.ts').then((m) => m.badewannenWellen),
  ],
  // Familien-Welle 4 (CHAOS-97).
  [SPECHT_TROMMEL_INFO.id, () => import('./specht-trommel/index.ts').then((m) => m.spechtTrommel)],
  [FROSCH_CHOR_INFO.id, () => import('./frosch-chor/index.ts').then((m) => m.froschChor)],
  [
    SCHLANGEN_SEILSPRINGEN_INFO.id,
    () => import('./schlangen-seilspringen/index.ts').then((m) => m.schlangenSeilspringen),
  ],
  [WAESCHELEINE_INFO.id, () => import('./waescheleine/index.ts').then((m) => m.waescheleine)],
  [
    RAUPEN_METRONOM_INFO.id,
    () => import('./raupen-metronom/index.ts').then((m) => m.raupenMetronom),
  ],
  [
    ZWOELF_UHR_STOPP_INFO.id,
    () => import('./zwoelf-uhr-stopp/index.ts').then((m) => m.zwoelfUhrStopp),
  ],
  [
    GLOCKENSPIEL_KETTE_INFO.id,
    () => import('./glockenspiel-kette/index.ts').then((m) => m.glockenspielKette),
  ],
  [KANU_PADDEL_INFO.id, () => import('./kanu-paddel/index.ts').then((m) => m.kanuPaddel)],
  [
    EICHHOERNCHEN_SCHANZE_INFO.id,
    () => import('./eichhoernchen-schanze/index.ts').then((m) => m.eichhoernchenSchanze),
  ],
  // Familien-Welle 5 (CHAOS-98).
  [MAULWURF_BEET_INFO.id, () => import('./maulwurf-beet/index.ts').then((m) => m.maulwurfBeet)],
  [
    WASSERPISTOLEN_DUELL_INFO.id,
    () => import('./wasserpistolen-duell/index.ts').then((m) => m.wasserpistolenDuell),
  ],
  [AMPEL_RASER_INFO.id, () => import('./ampel-raser/index.ts').then((m) => m.ampelRaser)],
  [FARBKLATSCH_INFO.id, () => import('./farbklatsch/index.ts').then((m) => m.farbklatsch)],
  [
    FLIEGENKLATSCHE_INFO.id,
    () => import('./fliegenklatsche/index.ts').then((m) => m.fliegenklatsche),
  ],
  [POPCORN_TOPF_INFO.id, () => import('./popcorn-topf/index.ts').then((m) => m.popcornTopf)],
  [EULEN_STARREN_INFO.id, () => import('./eulen-starren/index.ts').then((m) => m.eulenStarren)],
  [TIERFOTO_INFO.id, () => import('./tierfoto/index.ts').then((m) => m.tierfoto)],
  [
    HEISSE_KARTOFFEL_INFO.id,
    () => import('./heisse-kartoffel/index.ts').then((m) => m.heisseKartoffel),
  ],
  [LUFTMATRATZE_INFO.id, () => import('./luftmatratze/index.ts').then((m) => m.luftmatratze)],
  [KURBELRADIO_INFO.id, () => import('./kurbelradio/index.ts').then((m) => m.kurbelradio)],
  [MUEHLRAD_MEHL_INFO.id, () => import('./muehlrad-mehl/index.ts').then((m) => m.muehlradMehl)],
  [
    MARSHMALLOW_FEUER_INFO.id,
    () => import('./marshmallow-feuer/index.ts').then((m) => m.marshmallowFeuer),
  ],
  [RUEBENZIEHEN_INFO.id, () => import('./ruebenziehen/index.ts').then((m) => m.ruebenziehen)],
  [
    SCHAUMSCHLAEGER_INFO.id,
    () => import('./schaumschlaeger/index.ts').then((m) => m.schaumschlaeger),
  ],
  [
    ZAEHNEPUTZ_WETTE_INFO.id,
    () => import('./zaehneputz-wette/index.ts').then((m) => m.zaehneputzWette),
  ],
  [
    HEISSLUFT_KORRIDOR_INFO.id,
    () => import('./heissluft-korridor/index.ts').then((m) => m.heissluftKorridor),
  ],
  [WASSERBOMBEN_INFO.id, () => import('./wasserbomben/index.ts').then((m) => m.wasserbomben)],
  [KREISEL_KAMPF_INFO.id, () => import('./kreisel-kampf/index.ts').then((m) => m.kreiselKampf)],
  // Testspiele der Spielformen (CHAOS-89).
  [PUMP_DUELL_INFO.id, () => import('./pump-duell/index.ts').then((m) => m.pumpDuell)],
  [PUMP_SOLO_INFO.id, () => import('./pump-solo/index.ts').then((m) => m.pumpSolo)],
  [PUMP_RIESE_INFO.id, () => import('./pump-riese/index.ts').then((m) => m.pumpRiese)],
  // Rundenart Schnellfeuer (CHAOS-90), nicht in der Rotation.
  [SCHNELLFEUER_INFO.id, () => import('./schnellfeuer/index.ts').then((m) => m.schnellfeuer)],
]);

export interface MinigameModuleCache {
  /** Lädt das Modul (einmal je Kennung) oder `undefined` bei unbekannter Kennung. */
  load(id: string): Promise<MinigameModule> | undefined;
  /** Schon geladenes Modul oder `undefined` (lädt nichts). */
  loaded(id: string): MinigameModule | undefined;
  /** Im Hintergrund laden; Fehler meldet erst der echte `load` beim Anzeigen. */
  preload(id: string): void;
}

/** Zwischenspeicher über beliebige Lade-Funktionen (für Tests mit eigenen Ladern). */
export function createMinigameModuleCache(
  loaders: ReadonlyMap<string, MinigameLoader>,
): MinigameModuleCache {
  const pending = new Map<string, Promise<MinigameModule>>();
  const ready = new Map<string, MinigameModule>();
  const load = (id: string): Promise<MinigameModule> | undefined => {
    const existing = pending.get(id);
    if (existing) return existing;
    const loader = loaders.get(id);
    if (!loader) return undefined;
    const promise = loader().then(
      (module) => {
        ready.set(id, module);
        return module;
      },
      (error: unknown) => {
        pending.delete(id);
        throw error;
      },
    );
    pending.set(id, promise);
    return promise;
  };
  return {
    load,
    loaded: (id) => ready.get(id),
    preload: (id) => {
      load(id)?.catch(() => undefined);
    },
  };
}

const cache = createMinigameModuleCache(MINIGAME_LOADERS);

export function loadMinigameModule(id: string): Promise<MinigameModule> | undefined {
  return cache.load(id);
}

export function loadedMinigameModule(id: string): MinigameModule | undefined {
  return cache.loaded(id);
}

export function preloadMinigameModule(id: string): void {
  cache.preload(id);
}
