/**
 * Reiner Katalog aller Minispiele (nur Steckbriefe, kein Babylon). Server, game-core-
 * Konfiguration und Controller nutzen ihn; der Host im Browser lädt die Module je Spiel über
 * `./lazy.ts` (CHAOS-86), Apple-Host und Werkzeuge synchron über `./index.ts`.
 *
 * Neues Minispiel: Ordner `src/<id>/` mit `info.ts` (rein) und `index.ts` (Modul), hier in
 * `MINIGAME_INFOS` und – wenn es in Partien vorkommen soll – in `ROTATION` eintragen, in
 * `index.ts` das Modul registrieren, in `lazy.ts` eine Lade-Funktion ergänzen und in
 * `steckbriefe.ts` den Vielfalts-Steckbrief anlegen.
 * Bausteine dafür im Baukasten `@chaos-party/minigame-kit` (ADR-021); Muster: `hallo-baukasten/`.
 */
import type { MinigameInfo } from '@chaos-party/minigame-sdk';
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
import { FASSLAEUFER_INFO } from './fasslaeufer/info.ts';
import { HUETCHEN_HUHN_INFO } from './huetchen-huhn/info.ts';
import { SPUREN_IM_SCHNEE_INFO } from './spuren-im-schnee/info.ts';
import { MURMELBAHN_MERKEN_INFO } from './murmelbahn-merken/info.ts';
import { SEEROSEN_PAARE_INFO } from './seerosen-paare/info.ts';
import { REZEPT_REIHENFOLGE_INFO } from './rezept-reihenfolge/info.ts';
import { FARBRAUPE_INFO } from './farbraupe/info.ts';
import { LEUCHTTURM_BLINKEN_INFO } from './leuchtturm-blinken/info.ts';
import { VOGEL_MELODIE_INFO } from './vogel-melodie/info.ts';
import { WER_FEHLT_INFO } from './wer-fehlt/info.ts';
import { SCHATTENRATEN_INFO } from './schattenraten/info.ts';
import { EINKAUFSLISTE_INFO } from './einkaufsliste/info.ts';
import { SCHATZGRUBE_INFO } from './schatzgrube/info.ts';
import { GRILLMEISTER_INFO } from './grillmeister/info.ts';
import { KUEHLSCHRANK_GLUECK_INFO } from './kuehlschrank-glueck/info.ts';
import { BALLON_BALLAST_INFO } from './ballon-ballast/info.ts';
import { HENNE_IM_SCHLAF_INFO } from './henne-im-schlaf/info.ts';
import { KLIPPEN_BREMSE_INFO } from './klippen-bremse/info.ts';
import { BRUNNEN_EIMER_INFO } from './brunnen-eimer/info.ts';
import { PINATA_POKER_INFO } from './pinata-poker/info.ts';
import { NUSSKNACKER_INFO } from './nussknacker/info.ts';
import { WACKELSTEG_INFO } from './wackelsteg/info.ts';
import { KNOPFKANTE_INFO } from './knopfkante/info.ts';
import { SCHERE_STEIN_SOCKE_INFO } from './schere-stein-socke/info.ts';
import { EICHEL_AUKTION_INFO } from './eichel-auktion/info.ts';
import { FUCHS_UND_BAUE_INFO } from './fuchs-und-baue/info.ts';
import { KUCHENMARKT_INFO } from './kuchenmarkt/info.ts';
import { LUEGEN_KISTE_INFO } from './luegen-kiste/info.ts';
import { GLEICHE_ANTWORT_INFO } from './gleiche-antwort/info.ts';
import { HUEHNERLEITER_INFO } from './huehnerleiter/info.ts';
import { KUCHEN_SCHNAPPER_INFO } from './kuchen-schnapper/info.ts';
import { FLOSS_FRACHT_INFO } from './floss-fracht/info.ts';
import { RASENMAEHER_MUSTER_INFO } from './rasenmaeher-muster/info.ts';
import { SCHNEEENGEL_INFO } from './schneeengel/info.ts';
import { GARTENZAUN_INFO } from './gartenzaun/info.ts';
import { WENDEFLIESEN_INFO } from './wendefliesen/info.ts';
import { SPINNENNETZ_INFO } from './spinnennetz/info.ts';
import { LATERNEN_LICHTER_INFO } from './laternen-lichter/info.ts';
import { DOMINO_LINIEN_INFO } from './domino-linien/info.ts';
import { BEET_UND_GIESSKANNE_INFO } from './beet-und-giesskanne/info.ts';
import { SCHNEEWALZE_INFO } from './schneewalze/info.ts';
import { LICHTERKETTE_INFO } from './lichterkette/info.ts';
import { AUTOSCOOTER_MARKT_INFO } from './autoscooter-markt/info.ts';
import { EINKAUFSWAGEN_INFO } from './einkaufswagen/info.ts';
import { SEIFENKISTEN_HANG_INFO } from './seifenkisten-hang/info.ts';
import { SCHUBKARRE_INFO } from './schubkarre/info.ts';
import { SKATEBOARD_HUND_INFO } from './skateboard-hund/info.ts';
import { MINI_U_BOOT_INFO } from './mini-u-boot/info.ts';
import { DRACHENSTEIGEN_INFO } from './drachensteigen/info.ts';
import { HAMSTERKUGELN_INFO } from './hamsterkugeln/info.ts';
import { KETTENKARUSSELL_INFO } from './kettenkarussell/info.ts';
import { BLASEBALG_BOOT_INFO } from './blasebalg-boot/info.ts';
import { SCHAFE_ZAEHLEN_INFO } from './schafe-zaehlen/info.ts';
import { ABSURDE_WAAGE_INFO } from './absurde-waage/info.ts';
import { FEHLERBILD_INFO } from './fehlerbild/info.ts';
import { GROESSTER_KUERBIS_INFO } from './groesster-kuerbis/info.ts';
import { WO_KNACKT_ES_INFO } from './wo-knackt-es/info.ts';
import { PFEILWIRRWARR_INFO } from './pfeilwirrwarr/info.ts';
import { GERADE_LINIE_INFO } from './gerade-linie/info.ts';
import { EIN_LITER_INFO } from './ein-liter/info.ts';
import { KIPPPUNKT_INFO } from './kipppunkt/info.ts';
import { SCHNECKE_IM_BUSCH_INFO } from './schnecke-im-busch/info.ts';
import { PAUSENBROT_FABRIK_INFO } from './pausenbrot-fabrik/info.ts';
import { SCHNECKEN_POST_INFO } from './schnecken-post/info.ts';
import { EISWAGEN_INFO } from './eiswagen/info.ts';
import { SOCKENPAARE_INFO } from './sockenpaare/info.ts';
import { PIZZA_BAND_INFO } from './pizza-band/info.ts';
import { FUNDBUERO_INFO } from './fundbuero/info.ts';
import { SPIELZEUG_WASCHSTRASSE_INFO } from './spielzeug-waschstrasse/info.ts';
import { ZOOFUETTERUNG_INFO } from './zoofuetterung/info.ts';
import { KATZ_UND_MAEUSE_INFO } from './katz-und-maeuse/info.ts';
import { VOGELSCHEUCHE_INFO } from './vogelscheuche/info.ts';
import { GEIST_IM_SCHRANK_INFO } from './geist-im-schrank/info.ts';
import { KEGELRIESE_INFO } from './kegelriese/info.ts';
import { LEUCHTTURMWAERTER_INFO } from './leuchtturmwaerter/info.ts';
import { RIESENHUHN_INFO } from './riesenhuhn/info.ts';
import { TAKTSTOCK_INFO } from './taktstock/info.ts';
import { SCHNEEFESTUNG_INFO } from './schneefestung/info.ts';
import { BUSCH_VERSTECK_INFO } from './busch-versteck/info.ts';
import { HAHN_AUF_DEM_MIST_INFO } from './hahn-auf-dem-mist/info.ts';
import { PUDDING_TAUZIEHEN_INFO } from './pudding-tauziehen/info.ts';
import { SCHUBKARREN_PAAR_INFO } from './schubkarren-paar/info.ts';
import { MELONEN_VOLLEY_INFO } from './melonen-volley/info.ts';
import { LAKEN_SCHLEUDER_INFO } from './laken-schleuder/info.ts';
import { FASS_INS_TOR_INFO } from './fass-ins-tor/info.ts';
import { BRETTER_BRUECKE_INFO } from './bretter-bruecke/info.ts';
import { KISSEN_FUSSBALL_INFO } from './kissen-fussball/info.ts';
import { KAROTTENSTAFFEL_INFO } from './karottenstaffel/info.ts';
import { LEITER_TRAGEN_INFO } from './leiter-tragen/info.ts';
import { EIMERKETTE_INFO } from './eimerkette/info.ts';
import { ARCHE_ZIMMERN_INFO } from './arche-zimmern/info.ts';
import { SANDBURG_FLUT_INFO } from './sandburg-flut/info.ts';
import { AMEISEN_PICKNICK_INFO } from './ameisen-picknick/info.ts';
import { WAESCHE_GEWITTER_INFO } from './waesche-gewitter/info.ts';
import { SCHAFE_GATTER_INFO } from './schafe-gatter/info.ts';
import { BALLON_SEILE_INFO } from './ballon-seile/info.ts';
import { WEICHENSTELLER_INFO } from './weichensteller/info.ts';
import { HAENGEBRUECKE_INFO } from './haengebruecke/info.ts';
import { WURM_FUETTERUNG_INFO } from './wurm-fuetterung/info.ts';
import { RAKETENSTART_INFO } from './raketenstart/info.ts';
import { PIZZATEIG_WIRBEL_INFO } from './pizzateig-wirbel/info.ts';
import { SENF_ODER_KETCHUP_INFO } from './senf-oder-ketchup/info.ts';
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
import { DOSEN_ROBOTER_INFO } from './dosen-roboter/info.ts';
import { SCHNEEBALL_FORT_INFO } from './schneeball-fort/info.ts';
import { GIESSKANNEN_GARTEN_INFO } from './giesskannen-garten/info.ts';
import { FRISBEE_HUND_INFO } from './frisbee-hund/info.ts';
import { KAKTUS_DARTS_INFO } from './kaktus-darts/info.ts';
import { TOMATEN_TORWAND_INFO } from './tomaten-torwand/info.ts';
import { ANGEL_AUSWURF_INFO } from './angel-auswurf/info.ts';
import { PAPIERFLIEGER_POST_INFO } from './papierflieger-post/info.ts';
import { KIRSCHKERN_SPUCKEN_INFO } from './kirschkern-spucken/info.ts';
import { WUERSTCHENKANONE_INFO } from './wuerstchenkanone/info.ts';
import { TABLETT_KELLNER_INFO } from './tablett-kellner/info.ts';
import { STEINMAENNCHEN_INFO } from './steinmaennchen/info.ts';
import { SEILTANZ_INFO } from './seiltanz/info.ts';
import { KARTENHAUS_INFO } from './kartenhaus/info.ts';
import { VIER_ARM_WAAGE_INFO } from './vier-arm-waage/info.ts';
import { NEIGE_LABYRINTH_INFO } from './neige-labyrinth/info.ts';
import { JONGLIER_ROBO_INFO } from './jonglier-robo/info.ts';
import { STELZENLAUF_INFO } from './stelzenlauf/info.ts';
import { SPIELZEUGKRAN_INFO } from './spielzeugkran/info.ts';
import { KATZENBRETT_INFO } from './katzenbrett/info.ts';
import { SCHNECKENRENNEN_INFO } from './schneckenrennen/info.ts';
import { BACH_HUEPFEN_INFO } from './bach-huepfen/info.ts';
import { ROLLTREPPEN_CHAOS_INFO } from './rolltreppen-chaos/info.ts';
import { KLETTERBAUM_INFO } from './kletterbaum/info.ts';
import { AMEISENSTRASSE_INFO } from './ameisenstrasse/info.ts';
import { KLOPAPIER_ABHANG_INFO } from './klopapier-abhang/info.ts';
import { WASSERRUTSCHE_INFO } from './wasserrutsche/info.ts';
import { GARTENPARCOURS_INFO } from './gartenparcours/info.ts';
import { KREBSGANG_INFO } from './krebsgang/info.ts';
import { AUFZIEH_WETTLAUF_INFO } from './aufzieh-wettlauf/info.ts';
import { WACKELTURM_INFO } from './wackelturm/info.ts';

/** Vielfalts-Steckbriefe (ADR-021): rein, auch für Server und Rotation (CHAOS-85). */
export { getSteckbrief, STECKBRIEFE } from './steckbriefe.ts';

export const MINIGAME_INFOS: readonly MinigameInfo[] = [
  PUMP_PARADE_INFO,
  SOCKENREGEN_INFO,
  PUDDING_GERANGEL_INFO,
  WACKELTURM_INFO,
  KUCKUCKS_KLATSCHE_INFO,
  KRUEMEL_KEHRAUS_INFO,
  HALLO_BAUKASTEN_INFO,
  // Pilotwelle der Minispiel-Fabrik (CHAOS-91).
  TOASTER_TIMING_INFO,
  NUSSREGEN_NETZ_INFO,
  MATSCHMALER_INFO,
  RASENSPRENGER_RODEO_INFO,
  SCHNAPP_DEN_KAESE_INFO,
  EISWUERFEL_SUMO_INFO,
  BIENENSTOCK_HONIG_INFO,
  // Spielbar, nicht in der Rotation: KI-Stärke schwer/leicht zu knapp (CHAOS-91).
  DREI_TUEREN_INFO,
  // Familien-Welle 1 „Fangen & Sammeln“ (CHAOS-94).
  GLUEHWUERMCHEN_GLAS_INFO,
  PILZPFLUECKER_INFO,
  KRUEMELKARUSSELL_INFO,
  MAGNET_MAEUSE_INFO,
  BEEREN_RALLY_INFO,
  SEIFENBLASEN_PLATZER_INFO,
  GOLDFISCH_TEICH_INFO,
  STERNSCHNUPPEN_INFO,
  KIRSCHBAUM_RUETTELN_INFO,
  // Familien-Welle 2 „Ausweichen & Überleben“ (CHAOS-95).
  KEGELKUGEL_ALLEE_INFO,
  PENDEL_PARADE_INFO,
  IGEL_KREUZUNG_INFO,
  PFANNKUCHEN_WENDE_INFO,
  BODEN_IST_BREI_INFO,
  GEWITTERWOLKE_INFO,
  SAUGROBOTER_SOG_INFO,
  EISZAPFEN_TAUWETTER_INFO,
  TORTENSCHLEUDER_INFO,
  // Familien-Welle 3 „Rempeln & Runterschubsen“ (CHAOS-96).
  WACKELFLOSS_INFO,
  KISSENBURG_INFO,
  HUEPFBURG_HOPPLA_INFO,
  PINGUIN_KEGELN_INFO,
  SPIELUHR_TANZFLAECHE_INFO,
  MELONEN_RODEO_INFO,
  WIPPEN_STREIT_INFO,
  TEPPICH_ZIEHER_INFO,
  BADEWANNEN_WELLEN_INFO,
  // Familien-Welle 4 „Timing & Rhythmus“ (CHAOS-97).
  SPECHT_TROMMEL_INFO,
  FROSCH_CHOR_INFO,
  SCHLANGEN_SEILSPRINGEN_INFO,
  WAESCHELEINE_INFO,
  RAUPEN_METRONOM_INFO,
  ZWOELF_UHR_STOPP_INFO,
  GLOCKENSPIEL_KETTE_INFO,
  KANU_PADDEL_INFO,
  EICHHOERNCHEN_SCHANZE_INFO,
  // Familien-Welle 5 „Reflex & Reaktion“ (CHAOS-98).
  MAULWURF_BEET_INFO,
  WASSERPISTOLEN_DUELL_INFO,
  AMPEL_RASER_INFO,
  FARBKLATSCH_INFO,
  FLIEGENKLATSCHE_INFO,
  POPCORN_TOPF_INFO,
  EULEN_STARREN_INFO,
  TIERFOTO_INFO,
  HEISSE_KARTOFFEL_INFO,
  LUFTMATRATZE_INFO,
  KURBELRADIO_INFO,
  MUEHLRAD_MEHL_INFO,
  MARSHMALLOW_FEUER_INFO,
  RUEBENZIEHEN_INFO,
  SCHAUMSCHLAEGER_INFO,
  ZAEHNEPUTZ_WETTE_INFO,
  HEISSLUFT_KORRIDOR_INFO,
  WASSERBOMBEN_INFO,
  KREISEL_KAMPF_INFO,
  DOSEN_ROBOTER_INFO,
  SCHNEEBALL_FORT_INFO,
  GIESSKANNEN_GARTEN_INFO,
  FRISBEE_HUND_INFO,
  KAKTUS_DARTS_INFO,
  TOMATEN_TORWAND_INFO,
  ANGEL_AUSWURF_INFO,
  PAPIERFLIEGER_POST_INFO,
  KIRSCHKERN_SPUCKEN_INFO,
  WUERSTCHENKANONE_INFO,
  TABLETT_KELLNER_INFO,
  STEINMAENNCHEN_INFO,
  SEILTANZ_INFO,
  KARTENHAUS_INFO,
  VIER_ARM_WAAGE_INFO,
  NEIGE_LABYRINTH_INFO,
  JONGLIER_ROBO_INFO,
  STELZENLAUF_INFO,
  SPIELZEUGKRAN_INFO,
  KATZENBRETT_INFO,
  SCHNECKENRENNEN_INFO,
  BACH_HUEPFEN_INFO,
  ROLLTREPPEN_CHAOS_INFO,
  KLETTERBAUM_INFO,
  AMEISENSTRASSE_INFO,
  KLOPAPIER_ABHANG_INFO,
  WASSERRUTSCHE_INFO,
  GARTENPARCOURS_INFO,
  KREBSGANG_INFO,
  AUFZIEH_WETTLAUF_INFO,
  FASSLAEUFER_INFO,
  HUETCHEN_HUHN_INFO,
  SPUREN_IM_SCHNEE_INFO,
  MURMELBAHN_MERKEN_INFO,
  SEEROSEN_PAARE_INFO,
  REZEPT_REIHENFOLGE_INFO,
  FARBRAUPE_INFO,
  LEUCHTTURM_BLINKEN_INFO,
  VOGEL_MELODIE_INFO,
  WER_FEHLT_INFO,
  SCHATTENRATEN_INFO,
  EINKAUFSLISTE_INFO,
  SCHATZGRUBE_INFO,
  GRILLMEISTER_INFO,
  KUEHLSCHRANK_GLUECK_INFO,
  BALLON_BALLAST_INFO,
  HENNE_IM_SCHLAF_INFO,
  KLIPPEN_BREMSE_INFO,
  BRUNNEN_EIMER_INFO,
  PINATA_POKER_INFO,
  NUSSKNACKER_INFO,
  WACKELSTEG_INFO,
  KNOPFKANTE_INFO,
  SCHERE_STEIN_SOCKE_INFO,
  EICHEL_AUKTION_INFO,
  FUCHS_UND_BAUE_INFO,
  KUCHENMARKT_INFO,
  LUEGEN_KISTE_INFO,
  GLEICHE_ANTWORT_INFO,
  HUEHNERLEITER_INFO,
  KUCHEN_SCHNAPPER_INFO,
  FLOSS_FRACHT_INFO,
  RASENMAEHER_MUSTER_INFO,
  SCHNEEENGEL_INFO,
  GARTENZAUN_INFO,
  WENDEFLIESEN_INFO,
  SPINNENNETZ_INFO,
  LATERNEN_LICHTER_INFO,
  DOMINO_LINIEN_INFO,
  BEET_UND_GIESSKANNE_INFO,
  SCHNEEWALZE_INFO,
  LICHTERKETTE_INFO,
  AUTOSCOOTER_MARKT_INFO,
  EINKAUFSWAGEN_INFO,
  SEIFENKISTEN_HANG_INFO,
  SCHUBKARRE_INFO,
  SKATEBOARD_HUND_INFO,
  MINI_U_BOOT_INFO,
  DRACHENSTEIGEN_INFO,
  HAMSTERKUGELN_INFO,
  KETTENKARUSSELL_INFO,
  BLASEBALG_BOOT_INFO,
  SCHAFE_ZAEHLEN_INFO,
  ABSURDE_WAAGE_INFO,
  FEHLERBILD_INFO,
  GROESSTER_KUERBIS_INFO,
  WO_KNACKT_ES_INFO,
  PFEILWIRRWARR_INFO,
  GERADE_LINIE_INFO,
  EIN_LITER_INFO,
  KIPPPUNKT_INFO,
  SCHNECKE_IM_BUSCH_INFO,
  PAUSENBROT_FABRIK_INFO,
  SCHNECKEN_POST_INFO,
  EISWAGEN_INFO,
  SOCKENPAARE_INFO,
  PIZZA_BAND_INFO,
  FUNDBUERO_INFO,
  SPIELZEUG_WASCHSTRASSE_INFO,
  ZOOFUETTERUNG_INFO,
  PIZZATEIG_WIRBEL_INFO,
  SENF_ODER_KETCHUP_INFO,
  KATZ_UND_MAEUSE_INFO,
  VOGELSCHEUCHE_INFO,
  GEIST_IM_SCHRANK_INFO,
  KEGELRIESE_INFO,
  LEUCHTTURMWAERTER_INFO,
  RIESENHUHN_INFO,
  TAKTSTOCK_INFO,
  SCHNEEFESTUNG_INFO,
  BUSCH_VERSTECK_INFO,
  HAHN_AUF_DEM_MIST_INFO,
  PUDDING_TAUZIEHEN_INFO,
  SCHUBKARREN_PAAR_INFO,
  MELONEN_VOLLEY_INFO,
  LAKEN_SCHLEUDER_INFO,
  FASS_INS_TOR_INFO,
  BRETTER_BRUECKE_INFO,
  KISSEN_FUSSBALL_INFO,
  KAROTTENSTAFFEL_INFO,
  LEITER_TRAGEN_INFO,
  EIMERKETTE_INFO,
  ARCHE_ZIMMERN_INFO,
  SANDBURG_FLUT_INFO,
  AMEISEN_PICKNICK_INFO,
  WAESCHE_GEWITTER_INFO,
  SCHAFE_GATTER_INFO,
  BALLON_SEILE_INFO,
  WEICHENSTELLER_INFO,
  HAENGEBRUECKE_INFO,
  WURM_FUETTERUNG_INFO,
  RAKETENSTART_INFO,
  // Testspiele der Spielformen (CHAOS-89), nicht in der Rotation.
  PUMP_DUELL_INFO,
  PUMP_SOLO_INFO,
  PUMP_RIESE_INFO,
  SCHNELLFEUER_INFO,
];

/**
 * Minispiele, die in echten Partien vorkommen (Reihenfolge egal; game-core mischt per Seed).
 * Solange keines eingetragen ist, läuft die Pump-Parade als Rückfall.
 */
export const ROTATION: readonly string[] = [
  SOCKENREGEN_INFO.id,
  PUDDING_GERANGEL_INFO.id,
  WACKELTURM_INFO.id,
  KUCKUCKS_KLATSCHE_INFO.id,
  KRUEMEL_KEHRAUS_INFO.id,
  // Pilotwelle (CHAOS-91), hinten angehängt: Integrationstests nutzen ROTATION[0]/[1].
  TOASTER_TIMING_INFO.id,
  NUSSREGEN_NETZ_INFO.id,
  MATSCHMALER_INFO.id,
  RASENSPRENGER_RODEO_INFO.id,
  SCHNAPP_DEN_KAESE_INFO.id,
  EISWUERFEL_SUMO_INFO.id,
  BIENENSTOCK_HONIG_INFO.id,
  // CHAOS-243: nach Umbau der KI-Stärke (EXP-043)
  DREI_TUEREN_INFO.id,
  // Familien-Welle 1 „Fangen & Sammeln“ (CHAOS-94)
  GLUEHWUERMCHEN_GLAS_INFO.id,
  PILZPFLUECKER_INFO.id,
  KRUEMELKARUSSELL_INFO.id,
  MAGNET_MAEUSE_INFO.id,
  BEEREN_RALLY_INFO.id,
  SEIFENBLASEN_PLATZER_INFO.id,
  GOLDFISCH_TEICH_INFO.id,
  STERNSCHNUPPEN_INFO.id,
  KIRSCHBAUM_RUETTELN_INFO.id,
  // Familien-Welle 2 „Ausweichen & Überleben“ (CHAOS-95)
  KEGELKUGEL_ALLEE_INFO.id,
  PENDEL_PARADE_INFO.id,
  IGEL_KREUZUNG_INFO.id,
  PFANNKUCHEN_WENDE_INFO.id,
  BODEN_IST_BREI_INFO.id,
  GEWITTERWOLKE_INFO.id,
  SAUGROBOTER_SOG_INFO.id,
  EISZAPFEN_TAUWETTER_INFO.id,
  TORTENSCHLEUDER_INFO.id,
  // Familien-Welle 3 „Rempeln & Runterschubsen“ (CHAOS-96)
  WACKELFLOSS_INFO.id,
  KISSENBURG_INFO.id,
  HUEPFBURG_HOPPLA_INFO.id,
  PINGUIN_KEGELN_INFO.id,
  SPIELUHR_TANZFLAECHE_INFO.id,
  MELONEN_RODEO_INFO.id,
  WIPPEN_STREIT_INFO.id,
  TEPPICH_ZIEHER_INFO.id,
  BADEWANNEN_WELLEN_INFO.id,
  // Familien-Welle 4 „Timing & Rhythmus“ (CHAOS-97)
  SPECHT_TROMMEL_INFO.id,
  FROSCH_CHOR_INFO.id,
  SCHLANGEN_SEILSPRINGEN_INFO.id,
  WAESCHELEINE_INFO.id,
  RAUPEN_METRONOM_INFO.id,
  ZWOELF_UHR_STOPP_INFO.id,
  GLOCKENSPIEL_KETTE_INFO.id,
  KANU_PADDEL_INFO.id,
  EICHHOERNCHEN_SCHANZE_INFO.id,
  // Familien-Welle 5 „Reflex & Reaktion“ (CHAOS-98)
  MAULWURF_BEET_INFO.id,
  WASSERPISTOLEN_DUELL_INFO.id,
  AMPEL_RASER_INFO.id,
  FARBKLATSCH_INFO.id,
  FLIEGENKLATSCHE_INFO.id,
  POPCORN_TOPF_INFO.id,
  EULEN_STARREN_INFO.id,
  TIERFOTO_INFO.id,
  HEISSE_KARTOFFEL_INFO.id,
  LUFTMATRATZE_INFO.id,
  KURBELRADIO_INFO.id,
  MUEHLRAD_MEHL_INFO.id,
  MARSHMALLOW_FEUER_INFO.id,
  RUEBENZIEHEN_INFO.id,
  SCHAUMSCHLAEGER_INFO.id,
  ZAEHNEPUTZ_WETTE_INFO.id,
  HEISSLUFT_KORRIDOR_INFO.id,
  WASSERBOMBEN_INFO.id,
  KREISEL_KAMPF_INFO.id,
  DOSEN_ROBOTER_INFO.id,
  SCHNEEBALL_FORT_INFO.id,
  GIESSKANNEN_GARTEN_INFO.id,
  FRISBEE_HUND_INFO.id,
  KAKTUS_DARTS_INFO.id,
  TOMATEN_TORWAND_INFO.id,
  ANGEL_AUSWURF_INFO.id,
  PAPIERFLIEGER_POST_INFO.id,
  KIRSCHKERN_SPUCKEN_INFO.id,
  WUERSTCHENKANONE_INFO.id,
  TABLETT_KELLNER_INFO.id,
  STEINMAENNCHEN_INFO.id,
  SEILTANZ_INFO.id,
  KARTENHAUS_INFO.id,
  VIER_ARM_WAAGE_INFO.id,
  NEIGE_LABYRINTH_INFO.id,
  JONGLIER_ROBO_INFO.id,
  STELZENLAUF_INFO.id,
  SPIELZEUGKRAN_INFO.id,
  KATZENBRETT_INFO.id,
  SCHNECKENRENNEN_INFO.id,
  BACH_HUEPFEN_INFO.id,
  ROLLTREPPEN_CHAOS_INFO.id,
  KLETTERBAUM_INFO.id,
  AMEISENSTRASSE_INFO.id,
  KLOPAPIER_ABHANG_INFO.id,
  WASSERRUTSCHE_INFO.id,
  GARTENPARCOURS_INFO.id,
  KREBSGANG_INFO.id,
  AUFZIEH_WETTLAUF_INFO.id,
  FASSLAEUFER_INFO.id,
  HUETCHEN_HUHN_INFO.id,
  SPUREN_IM_SCHNEE_INFO.id,
  MURMELBAHN_MERKEN_INFO.id,
  SEEROSEN_PAARE_INFO.id,
  REZEPT_REIHENFOLGE_INFO.id,
  FARBRAUPE_INFO.id,
  LEUCHTTURM_BLINKEN_INFO.id,
  VOGEL_MELODIE_INFO.id,
  WER_FEHLT_INFO.id,
  SCHATTENRATEN_INFO.id,
  EINKAUFSLISTE_INFO.id,
  SCHATZGRUBE_INFO.id,
  GRILLMEISTER_INFO.id,
  KUEHLSCHRANK_GLUECK_INFO.id,
  BALLON_BALLAST_INFO.id,
  HENNE_IM_SCHLAF_INFO.id,
  KLIPPEN_BREMSE_INFO.id,
  BRUNNEN_EIMER_INFO.id,
  PINATA_POKER_INFO.id,
  NUSSKNACKER_INFO.id,
  WACKELSTEG_INFO.id,
  KNOPFKANTE_INFO.id,
  SCHERE_STEIN_SOCKE_INFO.id,
  EICHEL_AUKTION_INFO.id,
  FUCHS_UND_BAUE_INFO.id,
  KUCHENMARKT_INFO.id,
  LUEGEN_KISTE_INFO.id,
  GLEICHE_ANTWORT_INFO.id,
  HUEHNERLEITER_INFO.id,
  KUCHEN_SCHNAPPER_INFO.id,
  FLOSS_FRACHT_INFO.id,
  // Familien-Welle 13 (CHAOS-106).
  RASENMAEHER_MUSTER_INFO.id,
  SCHNEEENGEL_INFO.id,
  GARTENZAUN_INFO.id,
  WENDEFLIESEN_INFO.id,
  SPINNENNETZ_INFO.id,
  LATERNEN_LICHTER_INFO.id,
  DOMINO_LINIEN_INFO.id,
  BEET_UND_GIESSKANNE_INFO.id,
  SCHNEEWALZE_INFO.id,
  LICHTERKETTE_INFO.id,
  // Familien-Welle 14 (CHAOS-107).
  AUTOSCOOTER_MARKT_INFO.id,
  EINKAUFSWAGEN_INFO.id,
  SEIFENKISTEN_HANG_INFO.id,
  SCHUBKARRE_INFO.id,
  SKATEBOARD_HUND_INFO.id,
  MINI_U_BOOT_INFO.id,
  DRACHENSTEIGEN_INFO.id,
  HAMSTERKUGELN_INFO.id,
  KETTENKARUSSELL_INFO.id,
  BLASEBALG_BOOT_INFO.id,
  // Familien-Welle 15 (CHAOS-108).
  SCHAFE_ZAEHLEN_INFO.id,
  ABSURDE_WAAGE_INFO.id,
  FEHLERBILD_INFO.id,
  GROESSTER_KUERBIS_INFO.id,
  WO_KNACKT_ES_INFO.id,
  PFEILWIRRWARR_INFO.id,
  GERADE_LINIE_INFO.id,
  EIN_LITER_INFO.id,
  KIPPPUNKT_INFO.id,
  SCHNECKE_IM_BUSCH_INFO.id,
  // Familien-Welle 16 (CHAOS-109).
  PAUSENBROT_FABRIK_INFO.id,
  SCHNECKEN_POST_INFO.id,
  EISWAGEN_INFO.id,
  SOCKENPAARE_INFO.id,
  PIZZA_BAND_INFO.id,
  FUNDBUERO_INFO.id,
  SPIELZEUG_WASCHSTRASSE_INFO.id,
  ZOOFUETTERUNG_INFO.id,
  PIZZATEIG_WIRBEL_INFO.id,
  SENF_ODER_KETCHUP_INFO.id,
  // Familien-Welle 17 (CHAOS-110)
  KATZ_UND_MAEUSE_INFO.id,
  VOGELSCHEUCHE_INFO.id,
  GEIST_IM_SCHRANK_INFO.id,
  KEGELRIESE_INFO.id,
  LEUCHTTURMWAERTER_INFO.id,
  RIESENHUHN_INFO.id,
  TAKTSTOCK_INFO.id,
  SCHNEEFESTUNG_INFO.id,
  BUSCH_VERSTECK_INFO.id,
  HAHN_AUF_DEM_MIST_INFO.id,
  // Familien-Welle 18 (CHAOS-111)
  PUDDING_TAUZIEHEN_INFO.id,
  SCHUBKARREN_PAAR_INFO.id,
  MELONEN_VOLLEY_INFO.id,
  LAKEN_SCHLEUDER_INFO.id,
  FASS_INS_TOR_INFO.id,
  BRETTER_BRUECKE_INFO.id,
  KISSEN_FUSSBALL_INFO.id,
  KAROTTENSTAFFEL_INFO.id,
  LEITER_TRAGEN_INFO.id,
  EIMERKETTE_INFO.id,
  // Familien-Welle 19 (CHAOS-112)
  ARCHE_ZIMMERN_INFO.id,
  SANDBURG_FLUT_INFO.id,
  AMEISEN_PICKNICK_INFO.id,
  WAESCHE_GEWITTER_INFO.id,
  SCHAFE_GATTER_INFO.id,
  BALLON_SEILE_INFO.id,
  WEICHENSTELLER_INFO.id,
  HAENGEBRUECKE_INFO.id,
  WURM_FUETTERUNG_INFO.id,
  RAKETENSTART_INFO.id,
];

/**
 * Schnellfeuer (CHAOS-90): eigene Rundenart, **nicht** in `ROTATION`. game-core setzt es statt
 * des gezogenen Minispiels ein, wenn der Auslöser `rules.rapidFire` greift.
 */
export const RAPID_FIRE_ID = SCHNELLFEUER_INFO.id;
export { SCHNELLFEUER_INFO };

export function getMinigameInfo(id: string): MinigameInfo | undefined {
  return MINIGAME_INFOS.find((info) => info.id === id);
}

/** Steckbriefe der Rotation (oder der Rückfall). */
export function rotationInfos(): MinigameInfo[] {
  const infos = ROTATION.map((id) => getMinigameInfo(id)).filter(
    (info): info is MinigameInfo => info !== undefined,
  );
  return infos.length > 0 ? infos : [PUMP_PARADE_INFO];
}
