/**
 * Minispiel-Module bei Bedarf laden (CHAOS-86): je Spiel ein dynamischer Import, damit der
 * Host im Browser mit dem Katalog (~200 Spiele, CHAOS-80) nicht wächst. Vite legt jedes Spiel
 * in einen eigenen Chunk; `pnpm check:bundle` prüft, dass keines in Start oder Bühne rutscht.
 *
 * - **Keine Steckbriefe hier** (CHAOS-258): Der Host-Start braucht nur die Kennungen
 *   ({@link isKnownMinigame}, {@link MINIGAME_COUNT}). Titel und Anleitungen kommen mit dem
 *   Spiel-Modul (`module.info`) bzw. mit der Galerie (`./gallery.ts`). Deshalb stehen die
 *   Kennungen als Text im Register, und diese Datei importiert weder `./catalog.ts` noch
 *   `info.ts`; `pnpm check:bundle` prüft das am gebauten Start.
 * - `loadMinigameModule` lädt einmal je Spiel und merkt sich das Versprechen; ein
 *   fehlgeschlagener Import wird vergessen, damit ein späterer Versuch neu lädt.
 * - `loadedMinigameModule` liefert ein schon geladenes Modul synchron (kein Suspense-Flackern
 *   bei Wiederholung oder nach dem Vorladen).
 *
 * Neues Minispiel: hier eine Zeile `['<id>', () => import(…)]` in `MINIGAME_LOADERS`
 * (zusätzlich zu `./index.ts`). Der
 * Test `lazy.test.ts` prüft, dass beide Register zum Katalog passen.
 *
 * Der Apple-Host (ein JavaScriptCore-Bündel ohne Nachladen) und Werkzeuge in Node nutzen
 * weiter das synchrone Register aus `./index.ts`.
 */
import type { MinigameModule } from '@chaos-party/minigame-sdk/babylon';

export type MinigameLoader = () => Promise<MinigameModule>;

/** Lade-Funktion je Minispiel-Kennung, Reihenfolge wie `MINIGAME_INFOS`. */
export const MINIGAME_LOADERS: ReadonlyMap<string, MinigameLoader> = new Map<
  string,
  MinigameLoader
>([
  ['pump-parade', () => import('./pump-parade/index.ts').then((m) => m.pumpParade)],
  ['sockenregen', () => import('./sockenregen/index.ts').then((m) => m.sockenregen)],
  ['pudding-gerangel', () => import('./pudding-gerangel/index.ts').then((m) => m.puddingGerangel)],
  ['wackelturm', () => import('./wackelturm/index.ts').then((m) => m.wackelturm)],
  [
    'kuckucks-klatsche',
    () => import('./kuckucks-klatsche/index.ts').then((m) => m.kuckucksKlatsche),
  ],
  ['kruemel-kehraus', () => import('./kruemel-kehraus/index.ts').then((m) => m.kruemelKehraus)],
  ['hallo-baukasten', () => import('./hallo-baukasten/index.ts').then((m) => m.halloBaukasten)],
  // Pilotwelle (CHAOS-91).
  ['toaster-timing', () => import('./toaster-timing/index.ts').then((m) => m.toasterTiming)],
  ['nussregen-netz', () => import('./nussregen-netz/index.ts').then((m) => m.nussregenNetz)],
  ['matschmaler', () => import('./matschmaler/index.ts').then((m) => m.matschmaler)],
  [
    'rasensprenger-rodeo',
    () => import('./rasensprenger-rodeo/index.ts').then((m) => m.rasensprengerRodeo),
  ],
  [
    'schnapp-den-kaese',
    () => import('./schnapp-den-kaese/index.ts').then((m) => m.schnappDenKaese),
  ],
  ['eiswuerfel-sumo', () => import('./eiswuerfel-sumo/index.ts').then((m) => m.eiswuerfelSumo)],
  [
    'bienenstock-honig',
    () => import('./bienenstock-honig/index.ts').then((m) => m.bienenstockHonig),
  ],
  ['drei-tueren', () => import('./drei-tueren/index.ts').then((m) => m.dreiTueren)],
  // Familien-Welle 1 (CHAOS-94).
  [
    'gluehwuermchen-glas',
    () => import('./gluehwuermchen-glas/index.ts').then((m) => m.gluehwuermchenGlas),
  ],
  ['pilzpfluecker', () => import('./pilzpfluecker/index.ts').then((m) => m.pilzpfluecker)],
  ['kruemelkarussell', () => import('./kruemelkarussell/index.ts').then((m) => m.kruemelkarussell)],
  ['magnet-maeuse', () => import('./magnet-maeuse/index.ts').then((m) => m.magnetMaeuse)],
  ['beeren-rally', () => import('./beeren-rally/index.ts').then((m) => m.beerenRally)],
  [
    'seifenblasen-platzer',
    () => import('./seifenblasen-platzer/index.ts').then((m) => m.seifenblasenPlatzer),
  ],
  ['goldfisch-teich', () => import('./goldfisch-teich/index.ts').then((m) => m.goldfischTeich)],
  ['sternschnuppen', () => import('./sternschnuppen/index.ts').then((m) => m.sternschnuppen)],
  [
    'kirschbaum-ruetteln',
    () => import('./kirschbaum-ruetteln/index.ts').then((m) => m.kirschbaumRuetteln),
  ],
  // Familien-Welle 2 (CHAOS-95).
  ['kegelkugel-allee', () => import('./kegelkugel-allee/index.ts').then((m) => m.kegelkugelAllee)],
  ['pendel-parade', () => import('./pendel-parade/index.ts').then((m) => m.pendelParade)],
  ['igel-kreuzung', () => import('./igel-kreuzung/index.ts').then((m) => m.igelKreuzung)],
  [
    'pfannkuchen-wende',
    () => import('./pfannkuchen-wende/index.ts').then((m) => m.pfannkuchenWende),
  ],
  ['boden-ist-brei', () => import('./boden-ist-brei/index.ts').then((m) => m.bodenIstBrei)],
  ['gewitterwolke', () => import('./gewitterwolke/index.ts').then((m) => m.gewitterwolke)],
  ['saugroboter-sog', () => import('./saugroboter-sog/index.ts').then((m) => m.saugroboterSog)],
  [
    'eiszapfen-tauwetter',
    () => import('./eiszapfen-tauwetter/index.ts').then((m) => m.eiszapfenTauwetter),
  ],
  ['tortenschleuder', () => import('./tortenschleuder/index.ts').then((m) => m.tortenschleuder)],
  // Familien-Welle 3 (CHAOS-96).
  ['wackelfloss', () => import('./wackelfloss/index.ts').then((m) => m.wackelfloss)],
  ['kissenburg', () => import('./kissenburg/index.ts').then((m) => m.kissenburg)],
  ['huepfburg-hoppla', () => import('./huepfburg-hoppla/index.ts').then((m) => m.huepfburgHoppla)],
  ['pinguin-kegeln', () => import('./pinguin-kegeln/index.ts').then((m) => m.pinguinKegeln)],
  [
    'spieluhr-tanzflaeche',
    () => import('./spieluhr-tanzflaeche/index.ts').then((m) => m.spieluhrTanzflaeche),
  ],
  ['melonen-rodeo', () => import('./melonen-rodeo/index.ts').then((m) => m.melonenRodeo)],
  ['wippen-streit', () => import('./wippen-streit/index.ts').then((m) => m.wippenStreit)],
  ['teppich-zieher', () => import('./teppich-zieher/index.ts').then((m) => m.teppichZieher)],
  [
    'badewannen-wellen',
    () => import('./badewannen-wellen/index.ts').then((m) => m.badewannenWellen),
  ],
  // Familien-Welle 4 (CHAOS-97).
  ['specht-trommel', () => import('./specht-trommel/index.ts').then((m) => m.spechtTrommel)],
  ['frosch-chor', () => import('./frosch-chor/index.ts').then((m) => m.froschChor)],
  [
    'schlangen-seilspringen',
    () => import('./schlangen-seilspringen/index.ts').then((m) => m.schlangenSeilspringen),
  ],
  ['waescheleine', () => import('./waescheleine/index.ts').then((m) => m.waescheleine)],
  ['raupen-metronom', () => import('./raupen-metronom/index.ts').then((m) => m.raupenMetronom)],
  ['zwoelf-uhr-stopp', () => import('./zwoelf-uhr-stopp/index.ts').then((m) => m.zwoelfUhrStopp)],
  [
    'glockenspiel-kette',
    () => import('./glockenspiel-kette/index.ts').then((m) => m.glockenspielKette),
  ],
  ['kanu-paddel', () => import('./kanu-paddel/index.ts').then((m) => m.kanuPaddel)],
  [
    'eichhoernchen-schanze',
    () => import('./eichhoernchen-schanze/index.ts').then((m) => m.eichhoernchenSchanze),
  ],
  // Familien-Welle 5 (CHAOS-98).
  ['maulwurf-beet', () => import('./maulwurf-beet/index.ts').then((m) => m.maulwurfBeet)],
  [
    'wasserpistolen-duell',
    () => import('./wasserpistolen-duell/index.ts').then((m) => m.wasserpistolenDuell),
  ],
  ['ampel-raser', () => import('./ampel-raser/index.ts').then((m) => m.ampelRaser)],
  ['farbklatsch', () => import('./farbklatsch/index.ts').then((m) => m.farbklatsch)],
  ['fliegenklatsche', () => import('./fliegenklatsche/index.ts').then((m) => m.fliegenklatsche)],
  ['popcorn-topf', () => import('./popcorn-topf/index.ts').then((m) => m.popcornTopf)],
  ['eulen-starren', () => import('./eulen-starren/index.ts').then((m) => m.eulenStarren)],
  ['tierfoto', () => import('./tierfoto/index.ts').then((m) => m.tierfoto)],
  ['heisse-kartoffel', () => import('./heisse-kartoffel/index.ts').then((m) => m.heisseKartoffel)],
  ['luftmatratze', () => import('./luftmatratze/index.ts').then((m) => m.luftmatratze)],
  ['kurbelradio', () => import('./kurbelradio/index.ts').then((m) => m.kurbelradio)],
  ['muehlrad-mehl', () => import('./muehlrad-mehl/index.ts').then((m) => m.muehlradMehl)],
  [
    'marshmallow-feuer',
    () => import('./marshmallow-feuer/index.ts').then((m) => m.marshmallowFeuer),
  ],
  ['ruebenziehen', () => import('./ruebenziehen/index.ts').then((m) => m.ruebenziehen)],
  ['schaumschlaeger', () => import('./schaumschlaeger/index.ts').then((m) => m.schaumschlaeger)],
  ['zaehneputz-wette', () => import('./zaehneputz-wette/index.ts').then((m) => m.zaehneputzWette)],
  [
    'heissluft-korridor',
    () => import('./heissluft-korridor/index.ts').then((m) => m.heissluftKorridor),
  ],
  ['wasserbomben', () => import('./wasserbomben/index.ts').then((m) => m.wasserbomben)],
  ['kreisel-kampf', () => import('./kreisel-kampf/index.ts').then((m) => m.kreiselKampf)],
  ['dosen-roboter', () => import('./dosen-roboter/index.ts').then((m) => m.dosenRoboter)],
  ['schneeball-fort', () => import('./schneeball-fort/index.ts').then((m) => m.schneeballFort)],
  [
    'giesskannen-garten',
    () => import('./giesskannen-garten/index.ts').then((m) => m.giesskannenGarten),
  ],
  ['frisbee-hund', () => import('./frisbee-hund/index.ts').then((m) => m.frisbeeHund)],
  ['kaktus-darts', () => import('./kaktus-darts/index.ts').then((m) => m.kaktusDarts)],
  ['tomaten-torwand', () => import('./tomaten-torwand/index.ts').then((m) => m.tomatenTorwand)],
  ['angel-auswurf', () => import('./angel-auswurf/index.ts').then((m) => m.angelAuswurf)],
  [
    'papierflieger-post',
    () => import('./papierflieger-post/index.ts').then((m) => m.papierfliegerPost),
  ],
  [
    'kirschkern-spucken',
    () => import('./kirschkern-spucken/index.ts').then((m) => m.kirschkernSpucken),
  ],
  ['wuerstchenkanone', () => import('./wuerstchenkanone/index.ts').then((m) => m.wuerstchenkanone)],
  ['tablett-kellner', () => import('./tablett-kellner/index.ts').then((m) => m.tablettKellner)],
  ['steinmaennchen', () => import('./steinmaennchen/index.ts').then((m) => m.steinmaennchen)],
  ['seiltanz', () => import('./seiltanz/index.ts').then((m) => m.seiltanz)],
  ['kartenhaus', () => import('./kartenhaus/index.ts').then((m) => m.kartenhaus)],
  ['vier-arm-waage', () => import('./vier-arm-waage/index.ts').then((m) => m.vierArmWaage)],
  ['neige-labyrinth', () => import('./neige-labyrinth/index.ts').then((m) => m.neigeLabyrinth)],
  ['jonglier-robo', () => import('./jonglier-robo/index.ts').then((m) => m.jonglierRobo)],
  ['stelzenlauf', () => import('./stelzenlauf/index.ts').then((m) => m.stelzenlauf)],
  ['spielzeugkran', () => import('./spielzeugkran/index.ts').then((m) => m.spielzeugkran)],
  ['katzenbrett', () => import('./katzenbrett/index.ts').then((m) => m.katzenbrett)],
  ['schneckenrennen', () => import('./schneckenrennen/index.ts').then((m) => m.schneckenrennen)],
  ['bach-huepfen', () => import('./bach-huepfen/index.ts').then((m) => m.bachHuepfen)],
  [
    'rolltreppen-chaos',
    () => import('./rolltreppen-chaos/index.ts').then((m) => m.rolltreppenChaos),
  ],
  ['kletterbaum', () => import('./kletterbaum/index.ts').then((m) => m.kletterbaum)],
  ['ameisenstrasse', () => import('./ameisenstrasse/index.ts').then((m) => m.ameisenstrasse)],
  ['klopapier-abhang', () => import('./klopapier-abhang/index.ts').then((m) => m.klopapierAbhang)],
  ['wasserrutsche', () => import('./wasserrutsche/index.ts').then((m) => m.wasserrutsche)],
  ['gartenparcours', () => import('./gartenparcours/index.ts').then((m) => m.gartenparcours)],
  ['krebsgang', () => import('./krebsgang/index.ts').then((m) => m.krebsgang)],
  ['aufzieh-wettlauf', () => import('./aufzieh-wettlauf/index.ts').then((m) => m.aufziehWettlauf)],
  ['fasslaeufer', () => import('./fasslaeufer/index.ts').then((m) => m.fasslaeufer)],
  ['huetchen-huhn', () => import('./huetchen-huhn/index.ts').then((m) => m.huetchenHuhn)],
  ['spuren-im-schnee', () => import('./spuren-im-schnee/index.ts').then((m) => m.spurenImSchnee)],
  [
    'murmelbahn-merken',
    () => import('./murmelbahn-merken/index.ts').then((m) => m.murmelbahnMerken),
  ],
  ['seerosen-paare', () => import('./seerosen-paare/index.ts').then((m) => m.seerosenPaare)],
  [
    'rezept-reihenfolge',
    () => import('./rezept-reihenfolge/index.ts').then((m) => m.rezeptReihenfolge),
  ],
  ['farbraupe', () => import('./farbraupe/index.ts').then((m) => m.farbraupe)],
  [
    'leuchtturm-blinken',
    () => import('./leuchtturm-blinken/index.ts').then((m) => m.leuchtturmBlinken),
  ],
  ['vogel-melodie', () => import('./vogel-melodie/index.ts').then((m) => m.vogelMelodie)],
  ['wer-fehlt', () => import('./wer-fehlt/index.ts').then((m) => m.werFehlt)],
  ['schattenraten', () => import('./schattenraten/index.ts').then((m) => m.schattenraten)],
  ['einkaufsliste', () => import('./einkaufsliste/index.ts').then((m) => m.einkaufsliste)],
  ['schatzgrube', () => import('./schatzgrube/index.ts').then((m) => m.schatzgrube)],
  ['grillmeister', () => import('./grillmeister/index.ts').then((m) => m.grillmeister)],
  [
    'kuehlschrank-glueck',
    () => import('./kuehlschrank-glueck/index.ts').then((m) => m.kuehlschrankGlueck),
  ],
  ['ballon-ballast', () => import('./ballon-ballast/index.ts').then((m) => m.ballonBallast)],
  ['henne-im-schlaf', () => import('./henne-im-schlaf/index.ts').then((m) => m.henneImSchlaf)],
  ['klippen-bremse', () => import('./klippen-bremse/index.ts').then((m) => m.klippenBremse)],
  ['brunnen-eimer', () => import('./brunnen-eimer/index.ts').then((m) => m.brunnenEimer)],
  ['pinata-poker', () => import('./pinata-poker/index.ts').then((m) => m.pinataPoker)],
  ['nussknacker', () => import('./nussknacker/index.ts').then((m) => m.nussknacker)],
  ['wackelsteg', () => import('./wackelsteg/index.ts').then((m) => m.wackelsteg)],
  ['knopfkante', () => import('./knopfkante/index.ts').then((m) => m.knopfkante)],
  [
    'schere-stein-socke',
    () => import('./schere-stein-socke/index.ts').then((m) => m.schereSteinSocke),
  ],
  ['eichel-auktion', () => import('./eichel-auktion/index.ts').then((m) => m.eichelAuktion)],
  ['fuchs-und-baue', () => import('./fuchs-und-baue/index.ts').then((m) => m.fuchsUndBaue)],
  ['kuchenmarkt', () => import('./kuchenmarkt/index.ts').then((m) => m.kuchenmarkt)],
  ['luegen-kiste', () => import('./luegen-kiste/index.ts').then((m) => m.luegenKiste)],
  ['gleiche-antwort', () => import('./gleiche-antwort/index.ts').then((m) => m.gleicheAntwort)],
  ['huehnerleiter', () => import('./huehnerleiter/index.ts').then((m) => m.huehnerleiter)],
  ['kuchen-schnapper', () => import('./kuchen-schnapper/index.ts').then((m) => m.kuchenSchnapper)],
  ['floss-fracht', () => import('./floss-fracht/index.ts').then((m) => m.flossFracht)],
  // Familien-Welle 13 (CHAOS-106).
  [
    'rasenmaeher-muster',
    () => import('./rasenmaeher-muster/index.ts').then((m) => m.rasenmaeherMuster),
  ],
  ['schneeengel', () => import('./schneeengel/index.ts').then((m) => m.schneeengel)],
  ['gartenzaun', () => import('./gartenzaun/index.ts').then((m) => m.gartenzaun)],
  ['wendefliesen', () => import('./wendefliesen/index.ts').then((m) => m.wendefliesen)],
  ['spinnennetz', () => import('./spinnennetz/index.ts').then((m) => m.spinnennetz)],
  ['laternen-lichter', () => import('./laternen-lichter/index.ts').then((m) => m.laternenLichter)],
  ['domino-linien', () => import('./domino-linien/index.ts').then((m) => m.dominoLinien)],
  [
    'beet-und-giesskanne',
    () => import('./beet-und-giesskanne/index.ts').then((m) => m.beetUndGiesskanne),
  ],
  ['schneewalze', () => import('./schneewalze/index.ts').then((m) => m.schneewalze)],
  ['lichterkette', () => import('./lichterkette/index.ts').then((m) => m.lichterkette)],
  // Familien-Welle 14 (CHAOS-107).
  [
    'autoscooter-markt',
    () => import('./autoscooter-markt/index.ts').then((m) => m.autoscooterMarkt),
  ],
  ['einkaufswagen', () => import('./einkaufswagen/index.ts').then((m) => m.einkaufswagen)],
  [
    'seifenkisten-hang',
    () => import('./seifenkisten-hang/index.ts').then((m) => m.seifenkistenHang),
  ],
  ['schubkarre', () => import('./schubkarre/index.ts').then((m) => m.schubkarre)],
  ['skateboard-hund', () => import('./skateboard-hund/index.ts').then((m) => m.skateboardHund)],
  ['mini-u-boot', () => import('./mini-u-boot/index.ts').then((m) => m.miniUBoot)],
  ['drachensteigen', () => import('./drachensteigen/index.ts').then((m) => m.drachensteigen)],
  ['hamsterkugeln', () => import('./hamsterkugeln/index.ts').then((m) => m.hamsterkugeln)],
  ['kettenkarussell', () => import('./kettenkarussell/index.ts').then((m) => m.kettenkarussell)],
  ['blasebalg-boot', () => import('./blasebalg-boot/index.ts').then((m) => m.blasebalgBoot)],
  // Familien-Welle 15 (CHAOS-108).
  ['schafe-zaehlen', () => import('./schafe-zaehlen/index.ts').then((m) => m.schafeZaehlen)],
  ['absurde-waage', () => import('./absurde-waage/index.ts').then((m) => m.absurdeWaage)],
  ['fehlerbild', () => import('./fehlerbild/index.ts').then((m) => m.fehlerbild)],
  [
    'groesster-kuerbis',
    () => import('./groesster-kuerbis/index.ts').then((m) => m.groessterKuerbis),
  ],
  ['wo-knackt-es', () => import('./wo-knackt-es/index.ts').then((m) => m.woKnacktEs)],
  ['pfeilwirrwarr', () => import('./pfeilwirrwarr/index.ts').then((m) => m.pfeilwirrwarr)],
  ['gerade-linie', () => import('./gerade-linie/index.ts').then((m) => m.geradeLinie)],
  ['ein-liter', () => import('./ein-liter/index.ts').then((m) => m.einLiter)],
  ['kipppunkt', () => import('./kipppunkt/index.ts').then((m) => m.kipppunkt)],
  [
    'schnecke-im-busch',
    () => import('./schnecke-im-busch/index.ts').then((m) => m.schneckeImBusch),
  ],
  // Familien-Welle 16 (CHAOS-109).
  [
    'pausenbrot-fabrik',
    () => import('./pausenbrot-fabrik/index.ts').then((m) => m.pausenbrotFabrik),
  ],
  ['schnecken-post', () => import('./schnecken-post/index.ts').then((m) => m.schneckenPost)],
  ['eiswagen', () => import('./eiswagen/index.ts').then((m) => m.eiswagen)],
  ['sockenpaare', () => import('./sockenpaare/index.ts').then((m) => m.sockenpaare)],
  ['pizza-band', () => import('./pizza-band/index.ts').then((m) => m.pizzaBand)],
  ['fundbuero', () => import('./fundbuero/index.ts').then((m) => m.fundbuero)],
  [
    'spielzeug-waschstrasse',
    () => import('./spielzeug-waschstrasse/index.ts').then((m) => m.spielzeugWaschstrasse),
  ],
  ['zoofuetterung', () => import('./zoofuetterung/index.ts').then((m) => m.zoofuetterung)],
  ['pizzateig-wirbel', () => import('./pizzateig-wirbel/index.ts').then((m) => m.pizzateigWirbel)],
  [
    'senf-oder-ketchup',
    () => import('./senf-oder-ketchup/index.ts').then((m) => m.senfOderKetchup),
  ],
  ['katz-und-maeuse', () => import('./katz-und-maeuse/index.ts').then((m) => m.katzUndMaeuse)],
  ['vogelscheuche', () => import('./vogelscheuche/index.ts').then((m) => m.vogelscheuche)],
  ['geist-im-schrank', () => import('./geist-im-schrank/index.ts').then((m) => m.geistImSchrank)],
  ['kegelriese', () => import('./kegelriese/index.ts').then((m) => m.kegelriese)],
  [
    'leuchtturmwaerter',
    () => import('./leuchtturmwaerter/index.ts').then((m) => m.leuchtturmwaerter),
  ],
  ['riesenhuhn', () => import('./riesenhuhn/index.ts').then((m) => m.riesenhuhn)],
  ['taktstock', () => import('./taktstock/index.ts').then((m) => m.taktstock)],
  ['schneefestung', () => import('./schneefestung/index.ts').then((m) => m.schneefestung)],
  ['busch-versteck', () => import('./busch-versteck/index.ts').then((m) => m.buschVersteck)],
  ['hahn-auf-dem-mist', () => import('./hahn-auf-dem-mist/index.ts').then((m) => m.hahnAufDemMist)],
  [
    'pudding-tauziehen',
    () => import('./pudding-tauziehen/index.ts').then((m) => m.puddingTauziehen),
  ],
  ['schubkarren-paar', () => import('./schubkarren-paar/index.ts').then((m) => m.schubkarrenPaar)],
  ['melonen-volley', () => import('./melonen-volley/index.ts').then((m) => m.melonenVolley)],
  ['laken-schleuder', () => import('./laken-schleuder/index.ts').then((m) => m.lakenSchleuder)],
  ['fass-ins-tor', () => import('./fass-ins-tor/index.ts').then((m) => m.fassInsTor)],
  ['bretter-bruecke', () => import('./bretter-bruecke/index.ts').then((m) => m.bretterBruecke)],
  ['kissen-fussball', () => import('./kissen-fussball/index.ts').then((m) => m.kissenFussball)],
  ['karottenstaffel', () => import('./karottenstaffel/index.ts').then((m) => m.karottenstaffel)],
  ['leiter-tragen', () => import('./leiter-tragen/index.ts').then((m) => m.leiterTragen)],
  ['eimerkette', () => import('./eimerkette/index.ts').then((m) => m.eimerkette)],
  ['arche-zimmern', () => import('./arche-zimmern/index.ts').then((m) => m.archeZimmern)],
  ['sandburg-flut', () => import('./sandburg-flut/index.ts').then((m) => m.sandburgFlut)],
  ['ameisen-picknick', () => import('./ameisen-picknick/index.ts').then((m) => m.ameisenPicknick)],
  ['waesche-gewitter', () => import('./waesche-gewitter/index.ts').then((m) => m.waescheGewitter)],
  ['schafe-gatter', () => import('./schafe-gatter/index.ts').then((m) => m.schafeGatter)],
  ['ballon-seile', () => import('./ballon-seile/index.ts').then((m) => m.ballonSeile)],
  ['weichensteller', () => import('./weichensteller/index.ts').then((m) => m.weichensteller)],
  ['haengebruecke', () => import('./haengebruecke/index.ts').then((m) => m.haengebruecke)],
  ['wurm-fuetterung', () => import('./wurm-fuetterung/index.ts').then((m) => m.wurmFuetterung)],
  ['raketenstart', () => import('./raketenstart/index.ts').then((m) => m.raketenstart)],
  // Testspiele der Spielformen (CHAOS-89).
  ['pump-duell', () => import('./pump-duell/index.ts').then((m) => m.pumpDuell)],
  ['pump-solo', () => import('./pump-solo/index.ts').then((m) => m.pumpSolo)],
  ['pump-riese', () => import('./pump-riese/index.ts').then((m) => m.pumpRiese)],
  // Rundenart Schnellfeuer (CHAOS-90), nicht in der Rotation.
  ['schnellfeuer', () => import('./schnellfeuer/index.ts').then((m) => m.schnellfeuer)],
]);

/** Zahl der startbaren Minispiele (wie `MINIGAME_INFOS`, aber ohne die Steckbriefe zu laden). */
export const MINIGAME_COUNT = MINIGAME_LOADERS.size;

/** Gibt es das Minispiel in diesem Build? */
export function isKnownMinigame(id: string): boolean {
  return MINIGAME_LOADERS.has(id);
}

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
