/**
 * Fairness-Harnesses der Minispiele in der Rotation (CHAOS-84): verbinden die Bots aus den
 * Experimenten (EXP-005/006/007/016/023) mit der gemeinsamen Vorlage in `fairness.ts`.
 *
 * Jedes Spiel der Rotation braucht hier einen Eintrag, sonst schlägt `checks.test.ts` fehl
 * (Definition of Done, README §5.3). Neue Spiele auf dem Baukasten (CHAOS-83) sollen ihre Bots
 * über dessen Bot-Profile anbinden; diese Adapter bleiben für die Bestandsspiele.
 *
 * Können-Stufen je Spiel: Arcade-Spiele nutzen die Profile aus EXP-005 (Profi/Normal/Neuling),
 * Wackelturm die Geschicklichkeit aus EXP-007 (0,9/0,6/0,2) mit dem Kippgefühl aus EXP-039
 * (CHAOS-215), Havok-Spiele die `SKILLS` aus EXP-006 plus eine Profi-Stufe (schneller planen,
 * genauer zielen).
 */
import { PAWN_BOT_SKILLS, dauerDruecker } from '@chaos-party/minigame-kit';
import { createMinigameRng, type Slot } from '@chaos-party/minigame-sdk';
import { KRUEMEL_KEHRAUS_INFO } from '../kruemel-kehraus/info.ts';
import { TOASTER_BOT_ADAPTER } from '../toaster-timing/bot.ts';
import { TOASTER_TIMING_INFO } from '../toaster-timing/info.ts';
import { NUSS_BOT_ADAPTER } from '../nussregen-netz/bot.ts';
import { NUSSREGEN_NETZ_INFO } from '../nussregen-netz/info.ts';
import { MATSCH_BOT_ADAPTER } from '../matschmaler/bot.ts';
import { MATSCHMALER_INFO } from '../matschmaler/info.ts';
import { RODEO_BOT_ADAPTER, RODEO_INTRUDERS } from '../rasensprenger-rodeo/bot.ts';
import { RASENSPRENGER_RODEO_INFO } from '../rasensprenger-rodeo/info.ts';
import { KAESE_BOT_ADAPTER, KAESE_INTRUDERS } from '../schnapp-den-kaese/bot.ts';
import { SCHNAPP_DEN_KAESE_INFO } from '../schnapp-den-kaese/info.ts';
import { sumoDecision, type SumoStrategy } from '../eiswuerfel-sumo/bot.ts';
import { EiswuerfelSumo } from '../eiswuerfel-sumo/index.ts';
import { EISWUERFEL_SUMO_INFO } from '../eiswuerfel-sumo/info.ts';
import { HoneyBot, HONEY_BOT_ADAPTER } from '../bienenstock-honig/bot.ts';
import { BIENENSTOCK_HONIG_INFO } from '../bienenstock-honig/info.ts';
import { DoorBot, DOOR_BOT_ADAPTER } from '../drei-tueren/bot.ts';
import { DREI_TUEREN_INFO } from '../drei-tueren/info.ts';
import { KUCKUCKS_KLATSCHE_INFO } from '../kuckucks-klatsche/info.ts';
import { PUDDING_GERANGEL_INFO } from '../pudding-gerangel/info.ts';
import { SOCKENREGEN_INFO } from '../sockenregen/info.ts';
import { SockenregenLogic } from '../sockenregen/logic.ts';
import { GLAS_BOT_ADAPTER, GLAS_INTRUDERS } from '../gluehwuermchen-glas/bot.ts';
import { GLUEHWUERMCHEN_GLAS_INFO } from '../gluehwuermchen-glas/info.ts';
import { PILZ_BOT_ADAPTER, PILZ_INTRUDERS } from '../pilzpfluecker/bot.ts';
import { PILZPFLUECKER_INFO } from '../pilzpfluecker/info.ts';
import { KARUSSELL_BOT_ADAPTER, KARUSSELL_INTRUDERS } from '../kruemelkarussell/bot.ts';
import { KRUEMELKARUSSELL_INFO } from '../kruemelkarussell/info.ts';
import { MAGNET_BOT_ADAPTER, MAGNET_INTRUDERS } from '../magnet-maeuse/bot.ts';
import { MAGNET_MAEUSE_INFO } from '../magnet-maeuse/info.ts';
import { RALLY_BOT_ADAPTER, RALLY_INTRUDERS } from '../beeren-rally/bot.ts';
import { BEEREN_RALLY_INFO } from '../beeren-rally/info.ts';
import { BLASEN_BOT_ADAPTER, BLASEN_INTRUDERS } from '../seifenblasen-platzer/bot.ts';
import { SEIFENBLASEN_PLATZER_INFO } from '../seifenblasen-platzer/info.ts';
import { TEICH_BOT_ADAPTER, TEICH_INTRUDERS } from '../goldfisch-teich/bot.ts';
import { GOLDFISCH_TEICH_INFO } from '../goldfisch-teich/info.ts';
import { STERN_BOT_ADAPTER, STERN_INTRUDERS } from '../sternschnuppen/bot.ts';
import { STERNSCHNUPPEN_INFO } from '../sternschnuppen/info.ts';
import { KIRSCH_BOT_ADAPTER, KIRSCH_INTRUDERS } from '../kirschbaum-ruetteln/bot.ts';
import { KIRSCHBAUM_RUETTELN_INFO } from '../kirschbaum-ruetteln/info.ts';
import { KEGEL_BOT_ADAPTER, KEGEL_INTRUDERS } from '../kegelkugel-allee/bot.ts';
import { KEGELKUGEL_ALLEE_INFO } from '../kegelkugel-allee/info.ts';
import { PENDEL_BOT_ADAPTER, PENDEL_INTRUDERS } from '../pendel-parade/bot.ts';
import { PENDEL_PARADE_INFO } from '../pendel-parade/info.ts';
import { IGEL_BOT_ADAPTER, IGEL_INTRUDERS } from '../igel-kreuzung/bot.ts';
import { IGEL_KREUZUNG_INFO } from '../igel-kreuzung/info.ts';
import { PFANNE_BOT_ADAPTER, PFANNE_INTRUDERS } from '../pfannkuchen-wende/bot.ts';
import { PFANNKUCHEN_WENDE_INFO } from '../pfannkuchen-wende/info.ts';
import { BREI_BOT_ADAPTER, BREI_INTRUDERS } from '../boden-ist-brei/bot.ts';
import { BODEN_IST_BREI_INFO } from '../boden-ist-brei/info.ts';
import { WOLKE_BOT_ADAPTER, WOLKE_INTRUDERS } from '../gewitterwolke/bot.ts';
import { GEWITTERWOLKE_INFO } from '../gewitterwolke/info.ts';
import { SAUG_BOT_ADAPTER, SAUG_INTRUDERS } from '../saugroboter-sog/bot.ts';
import { SAUGROBOTER_SOG_INFO } from '../saugroboter-sog/info.ts';
import { HOEHLE_BOT_ADAPTER, HOEHLE_INTRUDERS } from '../eiszapfen-tauwetter/bot.ts';
import { EISZAPFEN_TAUWETTER_INFO } from '../eiszapfen-tauwetter/info.ts';
import { TORTEN_BOT_ADAPTER, TORTEN_INTRUDERS } from '../tortenschleuder/bot.ts';
import { TORTENSCHLEUDER_INFO } from '../tortenschleuder/info.ts';
import { FLOSS_BOT_ADAPTER, FLOSS_INTRUDERS } from '../wackelfloss/bot.ts';
import { WACKELFLOSS_INFO } from '../wackelfloss/info.ts';
import { KISSEN_BOT_ADAPTER, KISSEN_INTRUDERS } from '../kissenburg/bot.ts';
import { KISSENBURG_INFO } from '../kissenburg/info.ts';
import { BURG_BOT_ADAPTER, BURG_INTRUDERS } from '../huepfburg-hoppla/bot.ts';
import { HUEPFBURG_HOPPLA_INFO } from '../huepfburg-hoppla/info.ts';
import { PINGUIN_BOT_ADAPTER, PINGUIN_INTRUDERS } from '../pinguin-kegeln/bot.ts';
import { PINGUIN_KEGELN_INFO } from '../pinguin-kegeln/info.ts';
import { UHR_BOT_ADAPTER, UHR_INTRUDERS } from '../spieluhr-tanzflaeche/bot.ts';
import { SPIELUHR_TANZFLAECHE_INFO } from '../spieluhr-tanzflaeche/info.ts';
import { MELONEN_BOT_ADAPTER, MELONEN_INTRUDERS } from '../melonen-rodeo/bot.ts';
import { MELONEN_RODEO_INFO } from '../melonen-rodeo/info.ts';
import { WIPPE_BOT_ADAPTER, WIPPE_INTRUDERS } from '../wippen-streit/bot.ts';
import { WIPPEN_STREIT_INFO } from '../wippen-streit/info.ts';
import { TEPPICH_BOT_ADAPTER, TEPPICH_INTRUDERS } from '../teppich-zieher/bot.ts';
import { TEPPICH_ZIEHER_INFO } from '../teppich-zieher/info.ts';
import { WANNE_BOT_ADAPTER, WANNE_INTRUDERS } from '../badewannen-wellen/bot.ts';
import { BADEWANNEN_WELLEN_INFO } from '../badewannen-wellen/info.ts';
import { SPECHT_BOT_ADAPTER, SPECHT_INTRUDERS } from '../specht-trommel/bot.ts';
import { SPECHT_TROMMEL_INFO } from '../specht-trommel/info.ts';
import { FROSCH_BOT_ADAPTER, FROSCH_INTRUDERS } from '../frosch-chor/bot.ts';
import { FROSCH_CHOR_INFO } from '../frosch-chor/info.ts';
import { SEIL_BOT_ADAPTER, SEIL_INTRUDERS } from '../schlangen-seilspringen/bot.ts';
import { SCHLANGEN_SEILSPRINGEN_INFO } from '../schlangen-seilspringen/info.ts';
import { LEINE_BOT_ADAPTER, LEINE_INTRUDERS } from '../waescheleine/bot.ts';
import { WAESCHELEINE_INFO } from '../waescheleine/info.ts';
import { RAUPEN_BOT_ADAPTER, RAUPEN_INTRUDERS } from '../raupen-metronom/bot.ts';
import { RAUPEN_METRONOM_INFO } from '../raupen-metronom/info.ts';
import { ZWOELF_BOT_ADAPTER, ZWOELF_INTRUDERS } from '../zwoelf-uhr-stopp/bot.ts';
import { ZWOELF_UHR_STOPP_INFO } from '../zwoelf-uhr-stopp/info.ts';
import { GLOCKEN_BOT_ADAPTER, GLOCKEN_INTRUDERS } from '../glockenspiel-kette/bot.ts';
import { GLOCKENSPIEL_KETTE_INFO } from '../glockenspiel-kette/info.ts';
import { KANU_BOT_ADAPTER, KANU_INTRUDERS } from '../kanu-paddel/bot.ts';
import { KANU_PADDEL_INFO } from '../kanu-paddel/info.ts';
import { SCHANZE_BOT_ADAPTER, SCHANZE_INTRUDERS } from '../eichhoernchen-schanze/bot.ts';
import { EICHHOERNCHEN_SCHANZE_INFO } from '../eichhoernchen-schanze/info.ts';
import { BEET_BOT_ADAPTER, BEET_INTRUDERS } from '../maulwurf-beet/bot.ts';
import { MAULWURF_BEET_INFO } from '../maulwurf-beet/info.ts';
import { DUELL_BOT_ADAPTER, DUELL_INTRUDERS } from '../wasserpistolen-duell/bot.ts';
import { WASSERPISTOLEN_DUELL_INFO } from '../wasserpistolen-duell/info.ts';
import { AMPEL_BOT_ADAPTER, AMPEL_INTRUDERS } from '../ampel-raser/bot.ts';
import { AMPEL_RASER_INFO } from '../ampel-raser/info.ts';
import { KLECKS_BOT_ADAPTER, KLECKS_INTRUDERS } from '../farbklatsch/bot.ts';
import { FARBKLATSCH_INFO } from '../farbklatsch/info.ts';
import { FLIEGEN_BOT_ADAPTER, FLIEGEN_INTRUDERS } from '../fliegenklatsche/bot.ts';
import { FLIEGENKLATSCHE_INFO } from '../fliegenklatsche/info.ts';
import { POPCORN_BOT_ADAPTER, POPCORN_INTRUDERS } from '../popcorn-topf/bot.ts';
import { POPCORN_TOPF_INFO } from '../popcorn-topf/info.ts';
import { EULEN_BOT_ADAPTER, EULEN_INTRUDERS } from '../eulen-starren/bot.ts';
import { EULEN_STARREN_INFO } from '../eulen-starren/info.ts';
import { FOTO_BOT_ADAPTER, FOTO_INTRUDERS } from '../tierfoto/bot.ts';
import { TIERFOTO_INFO } from '../tierfoto/info.ts';
import { KARTOFFEL_BOT_ADAPTER, KARTOFFEL_INTRUDERS } from '../heisse-kartoffel/bot.ts';
import { HEISSE_KARTOFFEL_INFO } from '../heisse-kartoffel/info.ts';
import { MATRATZE_BOT_ADAPTER, MATRATZE_INTRUDERS } from '../luftmatratze/bot.ts';
import { LUFTMATRATZE_INFO } from '../luftmatratze/info.ts';
import { RADIO_BOT_ADAPTER, RADIO_INTRUDERS } from '../kurbelradio/bot.ts';
import { KURBELRADIO_INFO } from '../kurbelradio/info.ts';
import { MEHL_BOT_ADAPTER, MEHL_INTRUDERS } from '../muehlrad-mehl/bot.ts';
import { MUEHLRAD_MEHL_INFO } from '../muehlrad-mehl/info.ts';
import { GLUT_BOT_ADAPTER, GLUT_INTRUDERS } from '../marshmallow-feuer/bot.ts';
import { MARSHMALLOW_FEUER_INFO } from '../marshmallow-feuer/info.ts';
import { RUEBEN_BOT_ADAPTER, RUEBEN_INTRUDERS } from '../ruebenziehen/bot.ts';
import { RUEBENZIEHEN_INFO } from '../ruebenziehen/info.ts';
import { SCHAUM_BOT_ADAPTER, SCHAUM_INTRUDERS } from '../schaumschlaeger/bot.ts';
import { SCHAUMSCHLAEGER_INFO } from '../schaumschlaeger/info.ts';
import { GEBISS_BOT_ADAPTER, GEBISS_INTRUDERS } from '../zaehneputz-wette/bot.ts';
import { ZAEHNEPUTZ_WETTE_INFO } from '../zaehneputz-wette/info.ts';
import { HEISSLUFT_BOT_ADAPTER, HEISSLUFT_INTRUDERS } from '../heissluft-korridor/bot.ts';
import { HEISSLUFT_KORRIDOR_INFO } from '../heissluft-korridor/info.ts';
import { BOMBEN_BOT_ADAPTER, BOMBEN_INTRUDERS } from '../wasserbomben/bot.ts';
import { WASSERBOMBEN_INFO } from '../wasserbomben/info.ts';
import { KREISEL_BOT_ADAPTER, KREISEL_INTRUDERS } from '../kreisel-kampf/bot.ts';
import { KREISEL_KAMPF_INFO } from '../kreisel-kampf/info.ts';
import { DOSEN_BOT_ADAPTER, DOSEN_INTRUDERS } from '../dosen-roboter/bot.ts';
import { DOSEN_ROBOTER_INFO } from '../dosen-roboter/info.ts';
import { FORT_BOT_ADAPTER, FORT_INTRUDERS } from '../schneeball-fort/bot.ts';
import { SCHNEEBALL_FORT_INFO } from '../schneeball-fort/info.ts';
import { GARTEN_BOT_ADAPTER, GARTEN_INTRUDERS } from '../giesskannen-garten/bot.ts';
import { GIESSKANNEN_GARTEN_INFO } from '../giesskannen-garten/info.ts';
import { FRISBEE_BOT_ADAPTER, FRISBEE_INTRUDERS } from '../frisbee-hund/bot.ts';
import { FRISBEE_HUND_INFO } from '../frisbee-hund/info.ts';
import { KAKTUS_BOT_ADAPTER, KAKTUS_INTRUDERS } from '../kaktus-darts/bot.ts';
import { KAKTUS_DARTS_INFO } from '../kaktus-darts/info.ts';
import { TORWAND_BOT_ADAPTER, TORWAND_INTRUDERS } from '../tomaten-torwand/bot.ts';
import { TOMATEN_TORWAND_INFO } from '../tomaten-torwand/info.ts';
import { ANGEL_BOT_ADAPTER, ANGEL_INTRUDERS } from '../angel-auswurf/bot.ts';
import { ANGEL_AUSWURF_INFO } from '../angel-auswurf/info.ts';
import { POST_BOT_ADAPTER, POST_INTRUDERS } from '../papierflieger-post/bot.ts';
import { PAPIERFLIEGER_POST_INFO } from '../papierflieger-post/info.ts';
import { KERN_BOT_ADAPTER, KERN_INTRUDERS } from '../kirschkern-spucken/bot.ts';
import { KIRSCHKERN_SPUCKEN_INFO } from '../kirschkern-spucken/info.ts';
import { KANONE_BOT_ADAPTER, KANONE_INTRUDERS } from '../wuerstchenkanone/bot.ts';
import { KELLNER_BOT_ADAPTER, KELLNER_INTRUDERS } from '../tablett-kellner/bot.ts';
import { TABLETT_KELLNER_INFO } from '../tablett-kellner/info.ts';
import { STEIN_BOT_ADAPTER, STEIN_INTRUDERS } from '../steinmaennchen/bot.ts';
import { STEINMAENNCHEN_INFO } from '../steinmaennchen/info.ts';
import { SEIL_TANZ_ADAPTER, SEIL_TANZ_INTRUDERS } from '../seiltanz/bot.ts';
import { SEILTANZ_INFO } from '../seiltanz/info.ts';
import { KARTEN_BOT_ADAPTER, KARTEN_INTRUDERS } from '../kartenhaus/bot.ts';
import { KARTENHAUS_INFO } from '../kartenhaus/info.ts';
import { WAAGE_BOT_ADAPTER, WAAGE_INTRUDERS } from '../vier-arm-waage/bot.ts';
import { VIER_ARM_WAAGE_INFO } from '../vier-arm-waage/info.ts';
import { NEIGE_BOT_ADAPTER, NEIGE_INTRUDERS } from '../neige-labyrinth/bot.ts';
import { NEIGE_LABYRINTH_INFO } from '../neige-labyrinth/info.ts';
import { JONGLIER_BOT_ADAPTER, JONGLIER_INTRUDERS } from '../jonglier-robo/bot.ts';
import { JONGLIER_ROBO_INFO } from '../jonglier-robo/info.ts';
import { STELZEN_BOT_ADAPTER, STELZEN_INTRUDERS } from '../stelzenlauf/bot.ts';
import { STELZENLAUF_INFO } from '../stelzenlauf/info.ts';
import { KRAN_BOT_ADAPTER, KRAN_INTRUDERS } from '../spielzeugkran/bot.ts';
import { SPIELZEUGKRAN_INFO } from '../spielzeugkran/info.ts';
import { KATZEN_BOT_ADAPTER, KATZEN_INTRUDERS } from '../katzenbrett/bot.ts';
import { KATZENBRETT_INFO } from '../katzenbrett/info.ts';
import { SCHNECKEN_BOT_ADAPTER, SCHNECKEN_INTRUDERS } from '../schneckenrennen/bot.ts';
import { SCHNECKENRENNEN_INFO } from '../schneckenrennen/info.ts';
import { BACH_BOT_ADAPTER, BACH_INTRUDERS } from '../bach-huepfen/bot.ts';
import { BACH_HUEPFEN_INFO } from '../bach-huepfen/info.ts';
import { ROLL_BOT_ADAPTER, ROLL_INTRUDERS } from '../rolltreppen-chaos/bot.ts';
import { ROLLTREPPEN_CHAOS_INFO } from '../rolltreppen-chaos/info.ts';
import { KLETTER_BOT_ADAPTER, KLETTER_INTRUDERS } from '../kletterbaum/bot.ts';
import { KLETTERBAUM_INFO } from '../kletterbaum/info.ts';
import { AMEISEN_BOT_ADAPTER, AMEISEN_INTRUDERS } from '../ameisenstrasse/bot.ts';
import { AMEISENSTRASSE_INFO } from '../ameisenstrasse/info.ts';
import { KLO_BOT_ADAPTER, KLO_INTRUDERS } from '../klopapier-abhang/bot.ts';
import { KLOPAPIER_ABHANG_INFO } from '../klopapier-abhang/info.ts';
import { RUTSCH_BOT_ADAPTER, RUTSCH_INTRUDERS } from '../wasserrutsche/bot.ts';
import { WASSERRUTSCHE_INFO } from '../wasserrutsche/info.ts';
import { PARCOURS_BOT_ADAPTER, PARCOURS_INTRUDERS } from '../gartenparcours/bot.ts';
import { GARTENPARCOURS_INFO } from '../gartenparcours/info.ts';
import { KREBS_BOT_ADAPTER, KREBS_INTRUDERS } from '../krebsgang/bot.ts';
import { KREBSGANG_INFO } from '../krebsgang/info.ts';
import { AUFZIEH_BOT_ADAPTER, AUFZIEH_INTRUDERS } from '../aufzieh-wettlauf/bot.ts';
import { FASS_BOT_ADAPTER, FASS_INTRUDERS } from '../fasslaeufer/bot.ts';
import { HUHN_BOT_ADAPTER, HUHN_INTRUDERS } from '../huetchen-huhn/bot.ts';
import { HUETCHEN_HUHN_INFO } from '../huetchen-huhn/info.ts';
import { SPUREN_BOT_ADAPTER, SPUREN_INTRUDERS } from '../spuren-im-schnee/bot.ts';
import { SPUREN_IM_SCHNEE_INFO } from '../spuren-im-schnee/info.ts';
import { MURMEL_BOT_ADAPTER, MURMEL_INTRUDERS } from '../murmelbahn-merken/bot.ts';
import { MURMELBAHN_MERKEN_INFO } from '../murmelbahn-merken/info.ts';
import { ROSEN_BOT_ADAPTER, ROSEN_INTRUDERS } from '../seerosen-paare/bot.ts';
import { SEEROSEN_PAARE_INFO } from '../seerosen-paare/info.ts';
import { REZEPT_BOT_ADAPTER, REZEPT_INTRUDERS } from '../rezept-reihenfolge/bot.ts';
import { REZEPT_REIHENFOLGE_INFO } from '../rezept-reihenfolge/info.ts';
import { FRESS_BOT_ADAPTER, FRESS_INTRUDERS } from '../farbraupe/bot.ts';
import { FARBRAUPE_INFO } from '../farbraupe/info.ts';
import { TURM_BOT_ADAPTER, TURM_INTRUDERS } from '../leuchtturm-blinken/bot.ts';
import { LEUCHTTURM_BLINKEN_INFO } from '../leuchtturm-blinken/info.ts';
import { VOGEL_BOT_ADAPTER, VOGEL_INTRUDERS } from '../vogel-melodie/bot.ts';
import { VOGEL_MELODIE_INFO } from '../vogel-melodie/info.ts';
import { FEHLT_BOT_ADAPTER, FEHLT_INTRUDERS } from '../wer-fehlt/bot.ts';
import { WER_FEHLT_INFO } from '../wer-fehlt/info.ts';
import { SCHATTEN_BOT_ADAPTER, SCHATTEN_INTRUDERS } from '../schattenraten/bot.ts';
import { SCHATTENRATEN_INFO } from '../schattenraten/info.ts';
import { LISTE_BOT_ADAPTER, LISTE_INTRUDERS } from '../einkaufsliste/bot.ts';
import { EINKAUFSLISTE_INFO } from '../einkaufsliste/info.ts';
import { GRUBEN_BOT_ADAPTER, GRUBEN_INTRUDERS } from '../schatzgrube/bot.ts';
import { SCHATZGRUBE_INFO } from '../schatzgrube/info.ts';
import { GRILL_BOT_ADAPTER, GRILL_INTRUDERS } from '../grillmeister/bot.ts';
import { GRILLMEISTER_INFO } from '../grillmeister/info.ts';
import { KUEHL_BOT_ADAPTER, KUEHL_INTRUDERS } from '../kuehlschrank-glueck/bot.ts';
import { KUEHLSCHRANK_GLUECK_INFO } from '../kuehlschrank-glueck/info.ts';
import { BALLON_BOT_ADAPTER, BALLON_INTRUDERS } from '../ballon-ballast/bot.ts';
import { BALLON_BALLAST_INFO } from '../ballon-ballast/info.ts';
import { HENNE_BOT_ADAPTER, HENNE_INTRUDERS } from '../henne-im-schlaf/bot.ts';
import { HENNE_IM_SCHLAF_INFO } from '../henne-im-schlaf/info.ts';
import { BREMS_BOT_ADAPTER, BREMS_INTRUDERS } from '../klippen-bremse/bot.ts';
import { KLIPPEN_BREMSE_INFO } from '../klippen-bremse/info.ts';
import { BRUNNEN_BOT_ADAPTER, BRUNNEN_INTRUDERS } from '../brunnen-eimer/bot.ts';
import { BRUNNEN_EIMER_INFO } from '../brunnen-eimer/info.ts';
import { PINATA_BOT_ADAPTER, PINATA_INTRUDERS } from '../pinata-poker/bot.ts';
import { PINATA_POKER_INFO } from '../pinata-poker/info.ts';
import { KNACKER_BOT_ADAPTER, KNACKER_INTRUDERS } from '../nussknacker/bot.ts';
import { NUSSKNACKER_INFO } from '../nussknacker/info.ts';
import { STEG_BOT_ADAPTER, STEG_INTRUDERS } from '../wackelsteg/bot.ts';
import { WACKELSTEG_INFO } from '../wackelsteg/info.ts';
import { KNOPF_BOT_ADAPTER, KNOPF_INTRUDERS } from '../knopfkante/bot.ts';
import { KNOPFKANTE_INFO } from '../knopfkante/info.ts';
import { SOCKE_BOT_ADAPTER, SOCKE_INTRUDERS } from '../schere-stein-socke/bot.ts';
import { SCHERE_STEIN_SOCKE_INFO } from '../schere-stein-socke/info.ts';
import { AUKTION_BOT_ADAPTER, AUKTION_INTRUDERS } from '../eichel-auktion/bot.ts';
import { EICHEL_AUKTION_INFO } from '../eichel-auktion/info.ts';
import { FUCHS_BOT_ADAPTER, FUCHS_INTRUDERS } from '../fuchs-und-baue/bot.ts';
import { FUCHS_UND_BAUE_INFO } from '../fuchs-und-baue/info.ts';
import { MARKT_BOT_ADAPTER, MARKT_INTRUDERS } from '../kuchenmarkt/bot.ts';
import { KUCHENMARKT_INFO } from '../kuchenmarkt/info.ts';
import { KISTE_BOT_ADAPTER, KISTE_INTRUDERS } from '../luegen-kiste/bot.ts';
import { LUEGEN_KISTE_INFO } from '../luegen-kiste/info.ts';
import { ANTWORT_BOT_ADAPTER, ANTWORT_INTRUDERS } from '../gleiche-antwort/bot.ts';
import { GLEICHE_ANTWORT_INFO } from '../gleiche-antwort/info.ts';
import { LEITER_BOT_ADAPTER, LEITER_INTRUDERS } from '../huehnerleiter/bot.ts';
import { HUEHNERLEITER_INFO } from '../huehnerleiter/info.ts';
import { SCHNAPPER_BOT_ADAPTER, SCHNAPPER_INTRUDERS } from '../kuchen-schnapper/bot.ts';
import { KUCHEN_SCHNAPPER_INFO } from '../kuchen-schnapper/info.ts';
import { FRACHT_BOT_ADAPTER, FRACHT_INTRUDERS } from '../floss-fracht/bot.ts';
import { FLOSS_FRACHT_INFO } from '../floss-fracht/info.ts';
import { MOW_BOT_ADAPTER, MOW_INTRUDERS } from '../rasenmaeher-muster/bot.ts';
import { RASENMAEHER_MUSTER_INFO } from '../rasenmaeher-muster/info.ts';
import { ENGEL_BOT_ADAPTER, ENGEL_INTRUDERS } from '../schneeengel/bot.ts';
import { SCHNEEENGEL_INFO } from '../schneeengel/info.ts';
import { ZAUN_BOT_ADAPTER, ZAUN_INTRUDERS } from '../gartenzaun/bot.ts';
import { GARTENZAUN_INFO } from '../gartenzaun/info.ts';
import { FLIESEN_BOT_ADAPTER, FLIESEN_INTRUDERS } from '../wendefliesen/bot.ts';
import { WENDEFLIESEN_INFO } from '../wendefliesen/info.ts';
import { NETZ_BOT_ADAPTER, NETZ_INTRUDERS } from '../spinnennetz/bot.ts';
import { SPINNENNETZ_INFO } from '../spinnennetz/info.ts';
import { LATERNEN_BOT_ADAPTER, LATERNEN_INTRUDERS } from '../laternen-lichter/bot.ts';
import { LATERNEN_LICHTER_INFO } from '../laternen-lichter/info.ts';
import { DOMINO_BOT_ADAPTER, DOMINO_INTRUDERS } from '../domino-linien/bot.ts';
import { DOMINO_LINIEN_INFO } from '../domino-linien/info.ts';
import { GIESS_BOT_ADAPTER, GIESS_INTRUDERS } from '../beet-und-giesskanne/bot.ts';
import { BEET_UND_GIESSKANNE_INFO } from '../beet-und-giesskanne/info.ts';
import { WALZE_BOT_ADAPTER, WALZE_INTRUDERS } from '../schneewalze/bot.ts';
import { SCHNEEWALZE_INFO } from '../schneewalze/info.ts';
import { KETTE_BOT_ADAPTER, KETTE_INTRUDERS } from '../lichterkette/bot.ts';
import { LICHTERKETTE_INFO } from '../lichterkette/info.ts';
import { SCOOTER_BOT_ADAPTER, SCOOTER_INTRUDERS } from '../autoscooter-markt/bot.ts';
import { AUTOSCOOTER_MARKT_INFO } from '../autoscooter-markt/info.ts';
import { CART_BOT_ADAPTER, CART_INTRUDERS } from '../einkaufswagen/bot.ts';
import { EINKAUFSWAGEN_INFO } from '../einkaufswagen/info.ts';
import { SOAPBOX_BOT_ADAPTER, SOAPBOX_INTRUDERS } from '../seifenkisten-hang/bot.ts';
import { SEIFENKISTEN_HANG_INFO } from '../seifenkisten-hang/info.ts';
import { BARROW_BOT_ADAPTER, BARROW_INTRUDERS } from '../schubkarre/bot.ts';
import { SCHUBKARRE_INFO } from '../schubkarre/info.ts';
import { DOG_BOT_ADAPTER, DOG_INTRUDERS } from '../skateboard-hund/bot.ts';
import { SKATEBOARD_HUND_INFO } from '../skateboard-hund/info.ts';
import { SUB_BOT_ADAPTER, SUB_INTRUDERS } from '../mini-u-boot/bot.ts';
import { MINI_U_BOOT_INFO } from '../mini-u-boot/info.ts';
import { KITE_BOT_ADAPTER, KITE_INTRUDERS } from '../drachensteigen/bot.ts';
import { DRACHENSTEIGEN_INFO } from '../drachensteigen/info.ts';
import { RIDE_BOT_ADAPTER, RIDE_INTRUDERS } from '../kettenkarussell/bot.ts';
import { KETTENKARUSSELL_INFO } from '../kettenkarussell/info.ts';
import { BOAT_BOT_ADAPTER, BOAT_INTRUDERS } from '../blasebalg-boot/bot.ts';
import { BLASEBALG_BOOT_INFO } from '../blasebalg-boot/info.ts';
import { SCHAFE_BOT_ADAPTER, SCHAFE_INTRUDERS } from '../schafe-zaehlen/bot.ts';
import { SCHAFE_ZAEHLEN_INFO } from '../schafe-zaehlen/info.ts';
import { ABSURD_BOT_ADAPTER, ABSURD_INTRUDERS } from '../absurde-waage/bot.ts';
import { ABSURDE_WAAGE_INFO } from '../absurde-waage/info.ts';
import { BILD_BOT_ADAPTER, BILD_INTRUDERS } from '../fehlerbild/bot.ts';
import { FEHLERBILD_INFO } from '../fehlerbild/info.ts';
import { KUERBIS_BOT_ADAPTER, KUERBIS_INTRUDERS } from '../groesster-kuerbis/bot.ts';
import { GROESSTER_KUERBIS_INFO } from '../groesster-kuerbis/info.ts';
import { KNACK_BOT_ADAPTER, KNACK_INTRUDERS } from '../wo-knackt-es/bot.ts';
import { WO_KNACKT_ES_INFO } from '../wo-knackt-es/info.ts';
import { PFEIL_BOT_ADAPTER, PFEIL_INTRUDERS } from '../pfeilwirrwarr/bot.ts';
import { PFEILWIRRWARR_INFO } from '../pfeilwirrwarr/info.ts';
import { LINIE_BOT_ADAPTER, LINIE_INTRUDERS } from '../gerade-linie/bot.ts';
import { GERADE_LINIE_INFO } from '../gerade-linie/info.ts';
import { LITER_BOT_ADAPTER, LITER_INTRUDERS } from '../ein-liter/bot.ts';
import { EIN_LITER_INFO } from '../ein-liter/info.ts';
import { KIPP_BOT_ADAPTER, KIPP_INTRUDERS } from '../kipppunkt/bot.ts';
import { KIPPPUNKT_INFO } from '../kipppunkt/info.ts';
import { SCHNECKE_BOT_ADAPTER, SCHNECKE_INTRUDERS } from '../schnecke-im-busch/bot.ts';
import { SCHNECKE_IM_BUSCH_INFO } from '../schnecke-im-busch/info.ts';
import { BROT_BOT_ADAPTER, BROT_INTRUDERS } from '../pausenbrot-fabrik/bot.ts';
import { PAUSENBROT_FABRIK_INFO } from '../pausenbrot-fabrik/info.ts';
import { SCHNECKENPOST_BOT_ADAPTER, SCHNECKENPOST_INTRUDERS } from '../schnecken-post/bot.ts';
import { SCHNECKEN_POST_INFO } from '../schnecken-post/info.ts';
import { EIS_BOT_ADAPTER, EIS_INTRUDERS } from '../eiswagen/bot.ts';
import { EISWAGEN_INFO } from '../eiswagen/info.ts';
import { PAAR_BOT_ADAPTER, PAAR_INTRUDERS } from '../sockenpaare/bot.ts';
import { SOCKENPAARE_INFO } from '../sockenpaare/info.ts';
import { PIZZA_BOT_ADAPTER, PIZZA_INTRUDERS } from '../pizza-band/bot.ts';
import { PIZZA_BAND_INFO } from '../pizza-band/info.ts';
import { FUND_BOT_ADAPTER, FUND_INTRUDERS } from '../fundbuero/bot.ts';
import { FUNDBUERO_INFO } from '../fundbuero/info.ts';
import { WASCH_BOT_ADAPTER, WASCH_INTRUDERS } from '../spielzeug-waschstrasse/bot.ts';
import { SPIELZEUG_WASCHSTRASSE_INFO } from '../spielzeug-waschstrasse/info.ts';
import { ZOO_BOT_ADAPTER, ZOO_INTRUDERS } from '../zoofuetterung/bot.ts';
import { ZOOFUETTERUNG_INFO } from '../zoofuetterung/info.ts';
import { TEIG_BOT_ADAPTER, TEIG_INTRUDERS } from '../pizzateig-wirbel/bot.ts';
import { PIZZATEIG_WIRBEL_INFO } from '../pizzateig-wirbel/info.ts';
import { SENF_BOT_ADAPTER, SENF_INTRUDERS } from '../senf-oder-ketchup/bot.ts';
import { SENF_ODER_KETCHUP_INFO } from '../senf-oder-ketchup/info.ts';
import { HAMSTER_INTRUDERS, hamsterDecision, type HamsterStrategy } from '../hamsterkugeln/bot.ts';
import { Hamsterkugeln } from '../hamsterkugeln/index.ts';
import { HAMSTERKUGELN_INFO } from '../hamsterkugeln/info.ts';
import { FASSLAEUFER_INFO } from '../fasslaeufer/info.ts';
import { AUFZIEH_WETTLAUF_INFO } from '../aufzieh-wettlauf/info.ts';
import { WUERSTCHENKANONE_INFO } from '../wuerstchenkanone/info.ts';
import { WACKELTURM_INFO } from '../wackelturm/info.ts';
import { BOT_PROFILES, type BotProfile, type PlayerCount } from '../prototypes/arcade/common.ts';
import {
  simulateKuckucksKlatsche,
  type KuckuckStrategy,
} from '../prototypes/arcade/kuckucksKlatscheBot.ts';
import { SockenregenBot } from '../prototypes/arcade/sockenregenBot.ts';
import type { Strategy as WackelturmStrategy } from '../prototypes/hybrid/common.ts';
import {
  KIPPGEFUEHL_BOT_MODEL,
  playWackelturm,
  type WackelturmBotModel,
} from '../prototypes/hybrid/wackelturm-sim.ts';
import { KRUEMEL_VARIANTS, simulateKruemel } from '../prototypes/physics/experimentKruemel.ts';
import type { KruemelStrategy } from '../kruemel-kehraus/bot.ts';
import { PuddingGerangel } from '../pudding-gerangel/index.ts';
import { puddingView } from '../prototypes/physics/puddingGerangelView.ts';
import { SKILLS, type BotSkill } from '../prototypes/physics/shared.ts';
import { wackelBot } from '../prototypes/physics/wackel.ts';
import {
  LeadCounter,
  type FairnessHarness,
  type FairnessMatch,
  type FairnessSeat,
  type FairnessSkill,
} from './fairness.ts';
import { COOP_SINGLES } from './coopHarnesses.ts';
import { havokHarness } from './havokHarness.ts';
import { kitHarness } from './kitHarness.ts';

const ARCADE_PROFILES: Record<FairnessSkill, BotProfile> = {
  profi: BOT_PROFILES.profi,
  normal: BOT_PROFILES.normal,
  neuling: BOT_PROFILES.neuling,
};

/** Havok-Spiele: Profi plant alle 6 Schritte neu, zielt genauer und rempelt gezielter. */
const PHYSICS_SKILLS: Record<FairnessSkill, BotSkill> = {
  profi: PAWN_BOT_SKILLS.profi,
  normal: SKILLS.normal,
  neuling: SKILLS.weak,
};

const DAUER = { id: 'dauer', label: 'Dauerdrücken' } as const;

function slotsFor(count: number): Slot[] {
  return ([1, 2, 3, 4] as const).slice(0, count);
}

// --- Sockenregen (EXP-005, echte Logik) -------------------------------------------------

/**
 * Wie `simulateSockenregenLogic`, aber mit Dauerdrücker: lenkt wie ein normaler Bot und
 * hechtet, sobald der Hechtsprung wieder bereit ist.
 */
function playSockenregen(seats: readonly FairnessSeat[], seed: number): FairnessMatch {
  const slots = slotsFor(seats.length);
  const durationMs = SOCKENREGEN_INFO.durationMs;
  const game = new SockenregenLogic(slots, createMinigameRng(seed), durationMs);
  const bots = slots.map(
    (slot, index) =>
      new SockenregenBot(
        slot,
        ARCADE_PROFILES[seats[index]?.skill ?? 'normal'],
        createMinigameRng(seed * 31 + slot),
      ),
  );
  const lead = new LeadCounter();
  while (!game.finished) {
    bots.forEach((bot, index) => {
      const action = bot.decide(game);
      if (action) {
        game.setStick(bot.slot, action.x, action.y);
        if (action.dash) game.dash(bot.slot);
      }
      if (seats[index]?.strategy === DAUER.id) game.dash(bot.slot);
    });
    game.step(1 / 60);
    lead.update(game.runners.map((runner) => runner.score));
  }
  return { scores: game.runners.map((runner) => runner.score), leadChanges: lead.changes };
}

// --- Kuckucks-Klatsche (EXP-016, echte Logik) --------------------------------------------

function playKuckuck(seats: readonly FairnessSeat[], seed: number): FairnessMatch {
  const record = simulateKuckucksKlatsche(seats.length as PlayerCount, seed, {
    profiles: seats.map((seat) => ARCADE_PROFILES[seat.skill]),
    strategies: seats.map((seat) => (seat.strategy ?? 'normal') as KuckuckStrategy),
  });
  return { scores: record.scores, leadChanges: record.leadChanges };
}

// --- Wackelturm (EXP-007, echte Logik; Bot-Modell CHAOS-215/EXP-039) -------------------

const WACKELTURM_SKILL: Record<FairnessSkill, number> = { profi: 0.9, normal: 0.6, neuling: 0.2 };

/**
 * Wackelturm-Harness mit wählbarem Bot-Modell (Kippgefühl), damit EXP-039 Modelle vergleichen
 * kann. Normale Spielweise: „zufällig“ (mal flach, mal hoch stapeln, gelegentlich rempeln).
 */
export function createWackelturmHarness(
  model: WackelturmBotModel = KIPPGEFUEHL_BOT_MODEL,
): FairnessHarness {
  return {
    id: WACKELTURM_INFO.id,
    scoring: WACKELTURM_INFO.scoring,
    intruders: [
      { id: 'raufbold', label: 'Raufbold (rempelt immer)' },
      { id: 'gierig', label: 'gierig (7–10 Törtchen)' },
      { id: 'vorsichtig', label: 'vorsichtig (2–4 Törtchen)' },
    ] satisfies { id: WackelturmStrategy; label: string }[],
    ciSeeds: 60,
    play: (seats, seed) => {
      const record = playWackelturm(
        seats.map((seat) => ({
          strategy: (seat.strategy ?? 'zufaellig') as WackelturmStrategy,
          skill: WACKELTURM_SKILL[seat.skill],
        })),
        seed,
        undefined,
        undefined,
        model,
      );
      return { scores: record.scores, leadChanges: record.leadChanges };
    },
  };
}

// --- Havok-Spiele über `havokHarness` (CHAOS-241): echtes Modul, Bots über die sichtbare Lage --

const PUDDING_HARNESS = havokHarness({
  info: PUDDING_GERANGEL_INFO,
  create: () => new PuddingGerangel(),
  view: puddingView,
  pawns: (view) => view.pawns,
  // Dauerdrücken: rempelt, sobald es geht, in die gewählte Richtung.
  decide: (me, view, skill, rng, strategy) => {
    const decision = wackelBot(me, view, skill, rng);
    return { ...decision, dash: decision.dash || (strategy === DAUER.id && me.canDash) };
  },
  intruders: [{ ...DAUER, label: 'Dauerrempler' }],
  ciSeeds: 12,
});

const EISWUERFEL_HARNESS = havokHarness({
  info: EISWUERFEL_SUMO_INFO,
  create: () => new EiswuerfelSumo(),
  view: (game) => game.view(),
  pawns: (view) => view.pawns,
  decide: (me, view, skill, rng, strategy) =>
    sumoDecision(me, view, skill, rng, strategy as SumoStrategy),
  intruders: [
    { id: 'dauer', label: 'Dauerrempler' },
    { id: 'mitte', label: 'Mittelsteher (rempelt nie)' },
  ] satisfies { id: SumoStrategy; label: string }[],
});

const HAMSTER_HARNESS = havokHarness({
  info: HAMSTERKUGELN_INFO,
  create: () => new Hamsterkugeln(),
  view: (game) => game.view(),
  pawns: (view) => view.pawns,
  decide: (me, view, skill, rng, strategy) =>
    hamsterDecision(me, view, skill, rng, strategy as HamsterStrategy),
  intruders: HAMSTER_INTRUDERS,
  ciSeeds: 12,
});

// --- Krümel-Kehraus (EXP-023, echte Umsetzung mit Havok) -----------------------------------

const KRUEMEL_R3 = (() => {
  const variant = KRUEMEL_VARIANTS.find((entry) => entry.id === 'R3');
  if (!variant) throw new Error('Krümel-Kehraus: gewählte Fassung R3 fehlt');
  return variant;
})();

async function playKruemel(seats: readonly FairnessSeat[], seed: number): Promise<FairnessMatch> {
  const record = await simulateKruemel(
    KRUEMEL_R3,
    seed,
    seats.map((seat) => ({
      skill: PHYSICS_SKILLS[seat.skill],
      strategy: (seat.strategy ?? 'normal') as KruemelStrategy,
    })),
  );
  return { scores: record.seats.map((seat) => seat.score), leadChanges: record.leadChanges };
}

export const FAIRNESS_HARNESSES: Readonly<Record<string, FairnessHarness>> = {
  [SOCKENREGEN_INFO.id]: {
    id: SOCKENREGEN_INFO.id,
    scoring: SOCKENREGEN_INFO.scoring,
    intruders: [{ ...DAUER, label: 'Dauerdrücken (Hechtsprung)' }],
    ciSeeds: 60,
    play: playSockenregen,
  },
  [KUCKUCKS_KLATSCHE_INFO.id]: {
    id: KUCKUCKS_KLATSCHE_INFO.id,
    scoring: KUCKUCKS_KLATSCHE_INFO.scoring,
    intruders: [
      { ...DAUER, label: 'Dauerklatscher' },
      { id: 'raffzahn', label: 'Raffzahn (klaut alles)' },
      { id: 'brav', label: 'brav (klaut nie)' },
    ] satisfies { id: KuckuckStrategy; label: string }[],
    ciSeeds: 60,
    play: playKuckuck,
  },
  // Keine Ausnahme mehr: Die alte Neuling-/Profi-Abweichung war ein Bot-Artefakt (CHAOS-215, EXP-039).
  [WACKELTURM_INFO.id]: createWackelturmHarness(),
  [PUDDING_GERANGEL_INFO.id]: PUDDING_HARNESS,
  [KRUEMEL_KEHRAUS_INFO.id]: {
    id: KRUEMEL_KEHRAUS_INFO.id,
    scoring: KRUEMEL_KEHRAUS_INFO.scoring,
    intruders: [
      { id: 'dauerrempler', label: 'Dauerrempler' },
      { id: 'torsteher', label: 'Torsteher' },
      { id: 'raufbold', label: 'Raufbold (jagt die Führung)' },
    ] satisfies { id: KruemelStrategy; label: string }[],
    ciSeeds: 8,
    play: playKruemel,
  },
  // Pilotwelle (CHAOS-91): Baukasten-Spiele über `kitHarness`.
  [TOASTER_TIMING_INFO.id]: kitHarness({
    info: TOASTER_TIMING_INFO,
    adapter: TOASTER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Toast sofort raus)')],
  }),
  [NUSSREGEN_NETZ_INFO.id]: kitHarness({
    info: NUSSREGEN_NETZ_INFO,
    adapter: NUSS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (immer weit schwingen)')],
  }),
  [MATSCHMALER_INFO.id]: kitHarness({
    info: MATSCHMALER_INFO,
    adapter: MATSCH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Bauchplatscher, sobald bereit)')],
  }),
  [RASENSPRENGER_RODEO_INFO.id]: kitHarness({
    info: RASENSPRENGER_RODEO_INFO,
    adapter: RODEO_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (A ist ohne Wirkung)'), ...RODEO_INTRUDERS],
  }),
  [SCHNAPP_DEN_KAESE_INFO.id]: kitHarness({
    info: SCHNAPP_DEN_KAESE_INFO,
    adapter: KAESE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (greift sofort)'), ...KAESE_INTRUDERS],
  }),
  [EISWUERFEL_SUMO_INFO.id]: EISWUERFEL_HARNESS,
  [BIENENSTOCK_HONIG_INFO.id]: kitHarness({
    info: BIENENSTOCK_HONIG_INFO,
    adapter: HONEY_BOT_ADAPTER,
    intruders: [
      dauerDruecker(['a'], 'Dauerdrücken (nur zapfen)'),
      {
        id: 'gierhals',
        label: 'Gierhals (sichert spät)',
        bot: (slot, rng, normal) => new HoneyBot(slot, normal.profile, rng, 'gierig'),
      },
      {
        id: 'angsthase',
        label: 'Angsthase (sichert jeden Zapfer)',
        bot: (slot, rng, normal) => new HoneyBot(slot, normal.profile, rng, 'aengstlich'),
      },
    ],
  }),
  [DREI_TUEREN_INFO.id]: kitHarness({
    info: DREI_TUEREN_INFO,
    adapter: DOOR_BOT_ADAPTER,
    intruders: [
      dauerDruecker(['a'], 'Dauerdrücken (A sofort)'),
      {
        id: 'zufall',
        label: 'Zufall (würfelt die Tür)',
        bot: (slot, rng, normal) => DoorBot.habitual(slot, normal.profile, rng, 'bunt'),
      },
      {
        id: 'gierhals',
        label: 'Gierhals (immer höchste Tür)',
        bot: (slot, rng, normal) => DoorBot.habitual(slot, normal.profile, rng, 'gierig'),
      },
      {
        id: 'stur',
        label: 'Stur (immer dieselbe Tür)',
        bot: (slot, rng, normal) => DoorBot.habitual(slot, normal.profile, rng, 'treu'),
      },
    ],
  }),
  // Familien-Welle 1 (CHAOS-94).
  [GLUEHWUERMCHEN_GLAS_INFO.id]: kitHarness({
    info: GLUEHWUERMCHEN_GLAS_INFO,
    adapter: GLAS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Deckel)'), ...GLAS_INTRUDERS],
  }),
  [PILZPFLUECKER_INFO.id]: kitHarness({
    info: PILZPFLUECKER_INFO,
    adapter: PILZ_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Pflücken)'), ...PILZ_INTRUDERS],
  }),
  [KRUEMELKARUSSELL_INFO.id]: kitHarness({
    info: KRUEMELKARUSSELL_INFO,
    adapter: KARUSSELL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...KARUSSELL_INTRUDERS],
  }),
  [MAGNET_MAEUSE_INFO.id]: kitHarness({
    info: MAGNET_MAEUSE_INFO,
    adapter: MAGNET_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Umpolen)'), ...MAGNET_INTRUDERS],
  }),
  [BEEREN_RALLY_INFO.id]: kitHarness({
    info: BEEREN_RALLY_INFO,
    adapter: RALLY_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (Werfen und Leeren)'), ...RALLY_INTRUDERS],
  }),
  [SEIFENBLASEN_PLATZER_INFO.id]: kitHarness({
    info: SEIFENBLASEN_PLATZER_INFO,
    adapter: BLASEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Pieksen)'), ...BLASEN_INTRUDERS],
  }),
  [GOLDFISCH_TEICH_INFO.id]: kitHarness({
    info: GOLDFISCH_TEICH_INFO,
    adapter: TEICH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Ducken und Schnappen)'), ...TEICH_INTRUDERS],
  }),
  [STERNSCHNUPPEN_INFO.id]: kitHarness({
    info: STERNSCHNUPPEN_INFO,
    adapter: STERN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...STERN_INTRUDERS],
  }),
  [KIRSCHBAUM_RUETTELN_INFO.id]: kitHarness({
    info: KIRSCHBAUM_RUETTELN_INFO,
    adapter: KIRSCH_BOT_ADAPTER,
    intruders: [
      dauerDruecker(['a', 'b'], 'Dauerdrücken (Rütteln und Strecken)'),
      ...KIRSCH_INTRUDERS,
    ],
    ciSeeds: 30,
  }),
  [KEGELKUGEL_ALLEE_INFO.id]: kitHarness({
    info: KEGELKUGEL_ALLEE_INFO,
    adapter: KEGEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Hüpfen)'), ...KEGEL_INTRUDERS],
  }),
  [PENDEL_PARADE_INFO.id]: kitHarness({
    info: PENDEL_PARADE_INFO,
    adapter: PENDEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...PENDEL_INTRUDERS],
  }),
  [IGEL_KREUZUNG_INFO.id]: kitHarness({
    info: IGEL_KREUZUNG_INFO,
    adapter: IGEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Einrollen)'), ...IGEL_INTRUDERS],
  }),
  [PFANNKUCHEN_WENDE_INFO.id]: kitHarness({
    info: PFANNKUCHEN_WENDE_INFO,
    adapter: PFANNE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Springen)'), ...PFANNE_INTRUDERS],
  }),
  [BODEN_IST_BREI_INFO.id]: kitHarness({
    info: BODEN_IST_BREI_INFO,
    adapter: BREI_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Satz)'), ...BREI_INTRUDERS],
  }),
  [GEWITTERWOLKE_INFO.id]: kitHarness({
    info: GEWITTERWOLKE_INFO,
    adapter: WOLKE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Blitz)'), ...WOLKE_INTRUDERS],
  }),
  [SAUGROBOTER_SOG_INFO.id]: kitHarness({
    info: SAUGROBOTER_SOG_INFO,
    adapter: SAUG_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...SAUG_INTRUDERS],
  }),
  [EISZAPFEN_TAUWETTER_INFO.id]: kitHarness({
    info: EISZAPFEN_TAUWETTER_INFO,
    adapter: HOEHLE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...HOEHLE_INTRUDERS],
  }),
  [TORTENSCHLEUDER_INFO.id]: kitHarness({
    info: TORTENSCHLEUDER_INFO,
    adapter: TORTEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Deckel tippen)'), ...TORTEN_INTRUDERS],
  }),
  [WACKELFLOSS_INFO.id]: kitHarness({
    info: WACKELFLOSS_INFO,
    adapter: FLOSS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Festkrallen antippen)'), ...FLOSS_INTRUDERS],
  }),
  [KISSENBURG_INFO.id]: kitHarness({
    info: KISSENBURG_INFO,
    adapter: KISSEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (schwache Würfe)'), ...KISSEN_INTRUDERS],
  }),
  [HUEPFBURG_HOPPLA_INFO.id]: kitHarness({
    info: HUEPFBURG_HOPPLA_INFO,
    adapter: BURG_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Plumps)'), ...BURG_INTRUDERS],
  }),
  [PINGUIN_KEGELN_INFO.id]: kitHarness({
    info: PINGUIN_KEGELN_INFO,
    adapter: PINGUIN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...PINGUIN_INTRUDERS],
  }),
  [SPIELUHR_TANZFLAECHE_INFO.id]: kitHarness({
    info: SPIELUHR_TANZFLAECHE_INFO,
    adapter: UHR_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Rempeln)'), ...UHR_INTRUDERS],
  }),
  [MELONEN_RODEO_INFO.id]: kitHarness({
    info: MELONEN_RODEO_INFO,
    adapter: MELONEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Schub)'), ...MELONEN_INTRUDERS],
  }),
  [WIPPEN_STREIT_INFO.id]: kitHarness({
    info: WIPPEN_STREIT_INFO,
    adapter: WIPPE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Schubsen)'), ...WIPPE_INTRUDERS],
  }),
  [TEPPICH_ZIEHER_INFO.id]: kitHarness({
    info: TEPPICH_ZIEHER_INFO,
    adapter: TEPPICH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Ziehen antippen)'), ...TEPPICH_INTRUDERS],
  }),
  [BADEWANNEN_WELLEN_INFO.id]: kitHarness({
    info: BADEWANNEN_WELLEN_INFO,
    adapter: WANNE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Bauchklatscher)'), ...WANNE_INTRUDERS],
  }),
  [SPECHT_TROMMEL_INFO.id]: kitHarness({
    info: SPECHT_TROMMEL_INFO,
    adapter: SPECHT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (falsche Töne)'), ...SPECHT_INTRUDERS],
  }),
  [FROSCH_CHOR_INFO.id]: kitHarness({
    info: FROSCH_CHOR_INFO,
    adapter: FROSCH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (heiser)'), ...FROSCH_INTRUDERS],
  }),
  [SCHLANGEN_SEILSPRINGEN_INFO.id]: kitHarness({
    info: SCHLANGEN_SEILSPRINGEN_INFO,
    adapter: SEIL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (dauernd hüpfen)'), ...SEIL_INTRUDERS],
  }),
  [WAESCHELEINE_INFO.id]: kitHarness({
    info: WAESCHELEINE_INFO,
    adapter: LEINE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Klammern ins Leere)'), ...LEINE_INTRUDERS],
  }),
  [RAUPEN_METRONOM_INFO.id]: kitHarness({
    info: RAUPEN_METRONOM_INFO,
    adapter: RAUPEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (beide Seiten)'), ...RAUPEN_INTRUDERS],
  }),
  [ZWOELF_UHR_STOPP_INFO.id]: kitHarness({
    info: ZWOELF_UHR_STOPP_INFO,
    adapter: ZWOELF_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (sofort stoppen)'), ...ZWOELF_INTRUDERS],
  }),
  [GLOCKENSPIEL_KETTE_INFO.id]: kitHarness({
    info: GLOCKENSPIEL_KETTE_INFO,
    adapter: GLOCKEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (wildes Läuten)'), ...GLOCKEN_INTRUDERS],
  }),
  [KANU_PADDEL_INFO.id]: kitHarness({
    info: KANU_PADDEL_INFO,
    adapter: KANU_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (Platschen)'), ...KANU_INTRUDERS],
  }),
  [EICHHOERNCHEN_SCHANZE_INFO.id]: kitHarness({
    info: EICHHOERNCHEN_SCHANZE_INFO,
    adapter: SCHANZE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (zu früher Absprung)'), ...SCHANZE_INTRUDERS],
  }),
  [MAULWURF_BEET_INFO.id]: kitHarness({
    info: MAULWURF_BEET_INFO,
    adapter: BEET_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (haut blind)'), ...BEET_INTRUDERS],
  }),
  [WASSERPISTOLEN_DUELL_INFO.id]: kitHarness({
    info: WASSERPISTOLEN_DUELL_INFO,
    adapter: DUELL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (nur Tropfen)'), ...DUELL_INTRUDERS],
  }),
  [AMPEL_RASER_INFO.id]: kitHarness({
    info: AMPEL_RASER_INFO,
    adapter: AMPEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (stottert)'), ...AMPEL_INTRUDERS],
  }),
  [FARBKLATSCH_INFO.id]: kitHarness({
    info: FARBKLATSCH_INFO,
    adapter: KLECKS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (A und B zugleich)'), ...KLECKS_INTRUDERS],
  }),
  [FLIEGENKLATSCHE_INFO.id]: kitHarness({
    info: FLIEGENKLATSCHE_INFO,
    adapter: FLIEGEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (haut ständig)'), ...FLIEGEN_INTRUDERS],
  }),
  [POPCORN_TOPF_INFO.id]: kitHarness({
    info: POPCORN_TOPF_INFO,
    adapter: POPCORN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Deckel klappert)'), ...POPCORN_INTRUDERS],
  }),
  [EULEN_STARREN_INFO.id]: kitHarness({
    info: EULEN_STARREN_INFO,
    adapter: EULEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (blinzelt ständig)'), ...EULEN_INTRUDERS],
  }),
  [TIERFOTO_INFO.id]: kitHarness({
    info: TIERFOTO_INFO,
    adapter: FOTO_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Film sofort leer)'), ...FOTO_INTRUDERS],
  }),
  [HEISSE_KARTOFFEL_INFO.id]: kitHarness({
    info: HEISSE_KARTOFFEL_INFO,
    adapter: KARTOFFEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (verbrennt sich)'), ...KARTOFFEL_INTRUDERS],
  }),
  [LUFTMATRATZE_INFO.id]: kitHarness({
    info: LUFTMATRATZE_INFO,
    adapter: MATRATZE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (halbe Hübe)'), ...MATRATZE_INTRUDERS],
  }),
  [KURBELRADIO_INFO.id]: kitHarness({
    info: KURBELRADIO_INFO,
    adapter: RADIO_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...RADIO_INTRUDERS],
  }),
  [MUEHLRAD_MEHL_INFO.id]: kitHarness({
    info: MUEHLRAD_MEHL_INFO,
    adapter: MEHL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (bindet nie zu)'), ...MEHL_INTRUDERS],
  }),
  [MARSHMALLOW_FEUER_INFO.id]: kitHarness({
    info: MARSHMALLOW_FEUER_INFO,
    adapter: GLUT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (kein Atem)'), ...GLUT_INTRUDERS],
  }),
  [RUEBENZIEHEN_INFO.id]: kitHarness({
    info: RUEBENZIEHEN_INFO,
    adapter: RUEBEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (fällt um)'), ...RUEBEN_INTRUDERS],
  }),
  [SCHAUMSCHLAEGER_INFO.id]: kitHarness({
    info: SCHAUMSCHLAEGER_INFO,
    adapter: SCHAUM_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...SCHAUM_INTRUDERS],
  }),
  [ZAEHNEPUTZ_WETTE_INFO.id]: kitHarness({
    info: ZAEHNEPUTZ_WETTE_INFO,
    adapter: GEBISS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...GEBISS_INTRUDERS],
  }),
  [HEISSLUFT_KORRIDOR_INFO.id]: kitHarness({
    info: HEISSLUFT_KORRIDOR_INFO,
    adapter: HEISSLUFT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Brenner stottert)'), ...HEISSLUFT_INTRUDERS],
  }),
  [WASSERBOMBEN_INFO.id]: kitHarness({
    info: WASSERBOMBEN_INFO,
    adapter: BOMBEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (nur Pfft)'), ...BOMBEN_INTRUDERS],
  }),
  [KREISEL_KAMPF_INFO.id]: kitHarness({
    info: KREISEL_KAMPF_INFO,
    adapter: KREISEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...KREISEL_INTRUDERS],
  }),
  [DOSEN_ROBOTER_INFO.id]: kitHarness({
    info: DOSEN_ROBOTER_INFO,
    adapter: DOSEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (zielt nie)'), ...DOSEN_INTRUDERS],
  }),
  [SCHNEEBALL_FORT_INFO.id]: kitHarness({
    info: SCHNEEBALL_FORT_INFO,
    adapter: FORT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (nur Pulver)'), ...FORT_INTRUDERS],
  }),
  [GIESSKANNEN_GARTEN_INFO.id]: kitHarness({
    info: GIESSKANNEN_GARTEN_INFO,
    adapter: GARTEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (zielt nie)'), ...GARTEN_INTRUDERS],
  }),
  [FRISBEE_HUND_INFO.id]: kitHarness({
    info: FRISBEE_HUND_INFO,
    adapter: FRISBEE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (nie eine Kurve)'), ...FRISBEE_INTRUDERS],
  }),
  [KAKTUS_DARTS_INFO.id]: kitHarness({
    info: KAKTUS_DARTS_INFO,
    adapter: KAKTUS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (trifft besetzte Felder)'), ...KAKTUS_INTRUDERS],
  }),
  [TOMATEN_TORWAND_INFO.id]: kitHarness({
    info: TOMATEN_TORWAND_INFO,
    adapter: TORWAND_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (Tomate im Gesicht)'), ...TORWAND_INTRUDERS],
  }),
  [ANGEL_AUSWURF_INFO.id]: kitHarness({
    info: ANGEL_AUSWURF_INFO,
    adapter: ANGEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (wirft zu kurz)'), ...ANGEL_INTRUDERS],
  }),
  [PAPIERFLIEGER_POST_INFO.id]: kitHarness({
    info: PAPIERFLIEGER_POST_INFO,
    adapter: POST_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (zielt nie)'), ...POST_INTRUDERS],
  }),
  [KIRSCHKERN_SPUCKEN_INFO.id]: kitHarness({
    info: KIRSCHKERN_SPUCKEN_INFO,
    adapter: KERN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (flach und schwach)'), ...KERN_INTRUDERS],
  }),
  [WUERSTCHENKANONE_INFO.id]: kitHarness({
    info: WUERSTCHENKANONE_INFO,
    adapter: KANONE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (stellt nie nach)'), ...KANONE_INTRUDERS],
  }),
  [TABLETT_KELLNER_INFO.id]: kitHarness({
    info: TABLETT_KELLNER_INFO,
    adapter: KELLNER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...KELLNER_INTRUDERS],
  }),
  [STEINMAENNCHEN_INFO.id]: kitHarness({
    info: STEINMAENNCHEN_INFO,
    adapter: STEIN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (lässt sofort los)'), ...STEIN_INTRUDERS],
  }),
  [SEILTANZ_INFO.id]: kitHarness({
    info: SEILTANZ_INFO,
    adapter: SEIL_TANZ_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (rüttelt ständig)'), ...SEIL_TANZ_INTRUDERS],
  }),
  [KARTENHAUS_INFO.id]: kitHarness({
    info: KARTENHAUS_INFO,
    adapter: KARTEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (zittert und niest)'), ...KARTEN_INTRUDERS],
  }),
  [VIER_ARM_WAAGE_INFO.id]: kitHarness({
    info: VIER_ARM_WAAGE_INFO,
    adapter: WAAGE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (erste Schale am Weg)'), ...WAAGE_INTRUDERS],
  }),
  [NEIGE_LABYRINTH_INFO.id]: kitHarness({
    info: NEIGE_LABYRINTH_INFO,
    adapter: NEIGE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...NEIGE_INTRUDERS],
  }),
  [JONGLIER_ROBO_INFO.id]: kitHarness({
    info: JONGLIER_ROBO_INFO,
    adapter: JONGLIER_BOT_ADAPTER,
    intruders: [
      dauerDruecker(['a', 'b'], 'Dauerdrücken (greift ins Leere)'),
      ...JONGLIER_INTRUDERS,
    ],
  }),
  [STELZENLAUF_INFO.id]: kitHarness({
    info: STELZENLAUF_INFO,
    adapter: STELZEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (Trippelschritte)'), ...STELZEN_INTRUDERS],
  }),
  [SPIELZEUGKRAN_INFO.id]: kitHarness({
    info: SPIELZEUGKRAN_INFO,
    adapter: KRAN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (lässt sofort los)'), ...KRAN_INTRUDERS],
  }),
  [KATZENBRETT_INFO.id]: kitHarness({
    info: KATZENBRETT_INFO,
    adapter: KATZEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b'], 'Dauerdrücken (tippt nur kurz)'), ...KATZEN_INTRUDERS],
  }),
  [SCHNECKENRENNEN_INFO.id]: kitHarness({
    info: SCHNECKENRENNEN_INFO,
    adapter: SCHNECKEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (kriecht stur)'), ...SCHNECKEN_INTRUDERS],
  }),
  [BACH_HUEPFEN_INFO.id]: kitHarness({
    info: BACH_HUEPFEN_INFO,
    adapter: BACH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (springt geradeaus)'), ...BACH_INTRUDERS],
  }),
  [ROLLTREPPEN_CHAOS_INFO.id]: kitHarness({
    info: ROLLTREPPEN_CHAOS_INFO,
    adapter: ROLL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...ROLL_INTRUDERS],
  }),
  [KLETTERBAUM_INFO.id]: kitHarness({
    info: KLETTERBAUM_INFO,
    adapter: KLETTER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (klammert sich fest)'), ...KLETTER_INTRUDERS],
  }),
  [AMEISENSTRASSE_INFO.id]: kitHarness({
    info: AMEISENSTRASSE_INFO,
    adapter: AMEISEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...AMEISEN_INTRUDERS],
  }),
  [KLOPAPIER_ABHANG_INFO.id]: kitHarness({
    info: KLOPAPIER_ABHANG_INFO,
    adapter: KLO_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...KLO_INTRUDERS],
  }),
  [WASSERRUTSCHE_INFO.id]: kitHarness({
    info: WASSERRUTSCHE_INFO,
    adapter: RUTSCH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...RUTSCH_INTRUDERS],
  }),
  [GARTENPARCOURS_INFO.id]: kitHarness({
    info: GARTENPARCOURS_INFO,
    adapter: PARCOURS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (hüpft im Stand)'), ...PARCOURS_INTRUDERS],
  }),
  [KREBSGANG_INFO.id]: kitHarness({
    info: KREBSGANG_INFO,
    adapter: KREBS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...KREBS_INTRUDERS],
  }),
  [AUFZIEH_WETTLAUF_INFO.id]: kitHarness({
    info: AUFZIEH_WETTLAUF_INFO,
    adapter: AUFZIEH_BOT_ADAPTER,
    intruders: [
      dauerDruecker(['a', 'b'], 'Dauerdrücken (zieht nur kurz auf)'),
      ...AUFZIEH_INTRUDERS,
    ],
  }),
  [FASSLAEUFER_INFO.id]: kitHarness({
    info: FASSLAEUFER_INFO,
    adapter: FASS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a'], 'Dauerdrücken (ohne Wirkung)'), ...FASS_INTRUDERS],
  }),
  [SCHATZGRUBE_INFO.id]: kitHarness({
    info: SCHATZGRUBE_INFO,
    adapter: GRUBEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...GRUBEN_INTRUDERS],
  }),
  [GRILLMEISTER_INFO.id]: kitHarness({
    info: GRILLMEISTER_INFO,
    adapter: GRILL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...GRILL_INTRUDERS],
  }),
  [KUEHLSCHRANK_GLUECK_INFO.id]: kitHarness({
    info: KUEHLSCHRANK_GLUECK_INFO,
    adapter: KUEHL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...KUEHL_INTRUDERS],
  }),
  [BALLON_BALLAST_INFO.id]: kitHarness({
    info: BALLON_BALLAST_INFO,
    adapter: BALLON_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...BALLON_INTRUDERS],
  }),
  [HENNE_IM_SCHLAF_INFO.id]: kitHarness({
    info: HENNE_IM_SCHLAF_INFO,
    adapter: HENNE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...HENNE_INTRUDERS],
  }),
  [KLIPPEN_BREMSE_INFO.id]: kitHarness({
    info: KLIPPEN_BREMSE_INFO,
    adapter: BREMS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...BREMS_INTRUDERS],
  }),
  [BRUNNEN_EIMER_INFO.id]: kitHarness({
    info: BRUNNEN_EIMER_INFO,
    adapter: BRUNNEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...BRUNNEN_INTRUDERS],
  }),
  [PINATA_POKER_INFO.id]: kitHarness({
    info: PINATA_POKER_INFO,
    adapter: PINATA_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...PINATA_INTRUDERS],
  }),
  [NUSSKNACKER_INFO.id]: kitHarness({
    info: NUSSKNACKER_INFO,
    adapter: KNACKER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...KNACKER_INTRUDERS],
  }),
  [WACKELSTEG_INFO.id]: kitHarness({
    info: WACKELSTEG_INFO,
    adapter: STEG_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...STEG_INTRUDERS],
  }),
  [KNOPFKANTE_INFO.id]: kitHarness({
    info: KNOPFKANTE_INFO,
    adapter: KNOPF_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...KNOPF_INTRUDERS],
  }),
  [SCHERE_STEIN_SOCKE_INFO.id]: kitHarness({
    info: SCHERE_STEIN_SOCKE_INFO,
    adapter: SOCKE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...SOCKE_INTRUDERS],
  }),
  [EICHEL_AUKTION_INFO.id]: kitHarness({
    info: EICHEL_AUKTION_INFO,
    adapter: AUKTION_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...AUKTION_INTRUDERS],
  }),
  [FUCHS_UND_BAUE_INFO.id]: kitHarness({
    info: FUCHS_UND_BAUE_INFO,
    adapter: FUCHS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...FUCHS_INTRUDERS],
  }),
  [KUCHENMARKT_INFO.id]: kitHarness({
    info: KUCHENMARKT_INFO,
    adapter: MARKT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...MARKT_INTRUDERS],
  }),
  [LUEGEN_KISTE_INFO.id]: kitHarness({
    info: LUEGEN_KISTE_INFO,
    adapter: KISTE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...KISTE_INTRUDERS],
  }),
  [GLEICHE_ANTWORT_INFO.id]: kitHarness({
    info: GLEICHE_ANTWORT_INFO,
    adapter: ANTWORT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...ANTWORT_INTRUDERS],
  }),
  [HUEHNERLEITER_INFO.id]: kitHarness({
    info: HUEHNERLEITER_INFO,
    adapter: LEITER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...LEITER_INTRUDERS],
  }),
  [KUCHEN_SCHNAPPER_INFO.id]: kitHarness({
    info: KUCHEN_SCHNAPPER_INFO,
    adapter: SCHNAPPER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...SCHNAPPER_INTRUDERS],
  }),
  [FLOSS_FRACHT_INFO.id]: kitHarness({
    info: FLOSS_FRACHT_INFO,
    adapter: FRACHT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...FRACHT_INTRUDERS],
  }),
  [RASENMAEHER_MUSTER_INFO.id]: kitHarness({
    info: RASENMAEHER_MUSTER_INFO,
    adapter: MOW_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...MOW_INTRUDERS],
  }),
  [SCHNEEENGEL_INFO.id]: kitHarness({
    info: SCHNEEENGEL_INFO,
    adapter: ENGEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...ENGEL_INTRUDERS],
  }),
  [GARTENZAUN_INFO.id]: kitHarness({
    info: GARTENZAUN_INFO,
    adapter: ZAUN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...ZAUN_INTRUDERS],
  }),
  [WENDEFLIESEN_INFO.id]: kitHarness({
    info: WENDEFLIESEN_INFO,
    adapter: FLIESEN_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...FLIESEN_INTRUDERS],
  }),
  [SPINNENNETZ_INFO.id]: kitHarness({
    info: SPINNENNETZ_INFO,
    adapter: NETZ_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...NETZ_INTRUDERS],
  }),
  [LATERNEN_LICHTER_INFO.id]: kitHarness({
    info: LATERNEN_LICHTER_INFO,
    adapter: LATERNEN_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...LATERNEN_INTRUDERS],
  }),
  [DOMINO_LINIEN_INFO.id]: kitHarness({
    info: DOMINO_LINIEN_INFO,
    adapter: DOMINO_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...DOMINO_INTRUDERS],
  }),
  [BEET_UND_GIESSKANNE_INFO.id]: kitHarness({
    info: BEET_UND_GIESSKANNE_INFO,
    adapter: GIESS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...GIESS_INTRUDERS],
  }),
  [SCHNEEWALZE_INFO.id]: kitHarness({
    info: SCHNEEWALZE_INFO,
    adapter: WALZE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...WALZE_INTRUDERS],
  }),
  [LICHTERKETTE_INFO.id]: kitHarness({
    info: LICHTERKETTE_INFO,
    adapter: KETTE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...KETTE_INTRUDERS],
  }),
  [AUTOSCOOTER_MARKT_INFO.id]: kitHarness({
    info: AUTOSCOOTER_MARKT_INFO,
    adapter: SCOOTER_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...SCOOTER_INTRUDERS],
  }),
  [EINKAUFSWAGEN_INFO.id]: kitHarness({
    info: EINKAUFSWAGEN_INFO,
    adapter: CART_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...CART_INTRUDERS],
  }),
  [SEIFENKISTEN_HANG_INFO.id]: kitHarness({
    info: SEIFENKISTEN_HANG_INFO,
    adapter: SOAPBOX_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...SOAPBOX_INTRUDERS],
  }),
  [SCHUBKARRE_INFO.id]: kitHarness({
    info: SCHUBKARRE_INFO,
    adapter: BARROW_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...BARROW_INTRUDERS],
  }),
  [SKATEBOARD_HUND_INFO.id]: kitHarness({
    info: SKATEBOARD_HUND_INFO,
    adapter: DOG_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...DOG_INTRUDERS],
  }),
  [MINI_U_BOOT_INFO.id]: kitHarness({
    info: MINI_U_BOOT_INFO,
    adapter: SUB_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...SUB_INTRUDERS],
  }),
  [DRACHENSTEIGEN_INFO.id]: kitHarness({
    info: DRACHENSTEIGEN_INFO,
    adapter: KITE_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...KITE_INTRUDERS],
  }),
  [KETTENKARUSSELL_INFO.id]: kitHarness({
    info: KETTENKARUSSELL_INFO,
    adapter: RIDE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...RIDE_INTRUDERS],
  }),
  [BLASEBALG_BOOT_INFO.id]: kitHarness({
    info: BLASEBALG_BOOT_INFO,
    adapter: BOAT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...BOAT_INTRUDERS],
  }),
  [HAMSTERKUGELN_INFO.id]: HAMSTER_HARNESS,
  [SCHAFE_ZAEHLEN_INFO.id]: kitHarness({
    info: SCHAFE_ZAEHLEN_INFO,
    adapter: SCHAFE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...SCHAFE_INTRUDERS],
  }),
  [ABSURDE_WAAGE_INFO.id]: kitHarness({
    info: ABSURDE_WAAGE_INFO,
    adapter: ABSURD_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...ABSURD_INTRUDERS],
  }),
  [FEHLERBILD_INFO.id]: kitHarness({
    info: FEHLERBILD_INFO,
    adapter: BILD_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...BILD_INTRUDERS],
  }),
  [GROESSTER_KUERBIS_INFO.id]: kitHarness({
    info: GROESSTER_KUERBIS_INFO,
    adapter: KUERBIS_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...KUERBIS_INTRUDERS],
  }),
  [WO_KNACKT_ES_INFO.id]: kitHarness({
    info: WO_KNACKT_ES_INFO,
    adapter: KNACK_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...KNACK_INTRUDERS],
  }),
  [PFEILWIRRWARR_INFO.id]: kitHarness({
    info: PFEILWIRRWARR_INFO,
    adapter: PFEIL_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...PFEIL_INTRUDERS],
  }),
  [GERADE_LINIE_INFO.id]: kitHarness({
    info: GERADE_LINIE_INFO,
    adapter: LINIE_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...LINIE_INTRUDERS],
  }),
  [EIN_LITER_INFO.id]: kitHarness({
    info: EIN_LITER_INFO,
    adapter: LITER_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...LITER_INTRUDERS],
  }),
  [KIPPPUNKT_INFO.id]: kitHarness({
    info: KIPPPUNKT_INFO,
    adapter: KIPP_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...KIPP_INTRUDERS],
  }),
  [SCHNECKE_IM_BUSCH_INFO.id]: kitHarness({
    info: SCHNECKE_IM_BUSCH_INFO,
    adapter: SCHNECKE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...SCHNECKE_INTRUDERS],
  }),
  [PAUSENBROT_FABRIK_INFO.id]: kitHarness({
    info: PAUSENBROT_FABRIK_INFO,
    adapter: BROT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...BROT_INTRUDERS],
  }),
  [SCHNECKEN_POST_INFO.id]: kitHarness({
    info: SCHNECKEN_POST_INFO,
    adapter: SCHNECKENPOST_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...SCHNECKENPOST_INTRUDERS],
  }),
  [EISWAGEN_INFO.id]: kitHarness({
    info: EISWAGEN_INFO,
    adapter: EIS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...EIS_INTRUDERS],
  }),
  [SOCKENPAARE_INFO.id]: kitHarness({
    info: SOCKENPAARE_INFO,
    adapter: PAAR_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...PAAR_INTRUDERS],
  }),
  [PIZZA_BAND_INFO.id]: kitHarness({
    info: PIZZA_BAND_INFO,
    adapter: PIZZA_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...PIZZA_INTRUDERS],
  }),
  [FUNDBUERO_INFO.id]: kitHarness({
    info: FUNDBUERO_INFO,
    adapter: FUND_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...FUND_INTRUDERS],
  }),
  [SPIELZEUG_WASCHSTRASSE_INFO.id]: kitHarness({
    info: SPIELZEUG_WASCHSTRASSE_INFO,
    adapter: WASCH_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...WASCH_INTRUDERS],
  }),
  [ZOOFUETTERUNG_INFO.id]: kitHarness({
    info: ZOOFUETTERUNG_INFO,
    adapter: ZOO_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...ZOO_INTRUDERS],
  }),
  [PIZZATEIG_WIRBEL_INFO.id]: kitHarness({
    info: PIZZATEIG_WIRBEL_INFO,
    adapter: TEIG_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...TEIG_INTRUDERS],
  }),
  [SENF_ODER_KETCHUP_INFO.id]: kitHarness({
    info: SENF_ODER_KETCHUP_INFO,
    adapter: SENF_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...SENF_INTRUDERS],
  }),
  [EINKAUFSLISTE_INFO.id]: kitHarness({
    info: EINKAUFSLISTE_INFO,
    adapter: LISTE_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...LISTE_INTRUDERS],
  }),
  [SCHATTENRATEN_INFO.id]: kitHarness({
    info: SCHATTENRATEN_INFO,
    adapter: SCHATTEN_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...SCHATTEN_INTRUDERS],
  }),
  [WER_FEHLT_INFO.id]: kitHarness({
    info: WER_FEHLT_INFO,
    adapter: FEHLT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...FEHLT_INTRUDERS],
  }),
  [VOGEL_MELODIE_INFO.id]: kitHarness({
    info: VOGEL_MELODIE_INFO,
    adapter: VOGEL_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...VOGEL_INTRUDERS],
  }),
  [LEUCHTTURM_BLINKEN_INFO.id]: kitHarness({
    info: LEUCHTTURM_BLINKEN_INFO,
    adapter: TURM_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...TURM_INTRUDERS],
  }),
  [FARBRAUPE_INFO.id]: kitHarness({
    info: FARBRAUPE_INFO,
    adapter: FRESS_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...FRESS_INTRUDERS],
  }),
  [REZEPT_REIHENFOLGE_INFO.id]: kitHarness({
    info: REZEPT_REIHENFOLGE_INFO,
    adapter: REZEPT_BOT_ADAPTER,
    intruders: [dauerDruecker(['a']), ...REZEPT_INTRUDERS],
  }),
  [SEEROSEN_PAARE_INFO.id]: kitHarness({
    info: SEEROSEN_PAARE_INFO,
    adapter: ROSEN_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...ROSEN_INTRUDERS],
  }),
  [MURMELBAHN_MERKEN_INFO.id]: kitHarness({
    info: MURMELBAHN_MERKEN_INFO,
    adapter: MURMEL_BOT_ADAPTER,
    intruders: [dauerDruecker(['a', 'b']), ...MURMEL_INTRUDERS],
  }),
  [SPUREN_IM_SCHNEE_INFO.id]: kitHarness({
    info: SPUREN_IM_SCHNEE_INFO,
    adapter: SPUREN_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...SPUREN_INTRUDERS],
  }),
  [HUETCHEN_HUHN_INFO.id]: kitHarness({
    info: HUETCHEN_HUHN_INFO,
    adapter: HUHN_BOT_ADAPTER,
    intruders: [dauerDruecker([]), ...HUHN_INTRUDERS],
  }),
  // Spielform Koop: Einzelwertung wie überall, das gemeinsame Ziel misst `coop.test.ts`.
  ...COOP_SINGLES,
};
