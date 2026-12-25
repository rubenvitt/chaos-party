/**
 * Babylon-Module aller Minispiele, synchron. Reihenfolge wie `MINIGAME_INFOS`.
 *
 * Für den Apple-Host (ein JavaScriptCore-Bündel), Tests und Werkzeuge in Node. Der Host im
 * Browser importiert diese Datei **nicht**, sondern lädt je Spiel über `./lazy.ts`
 * (CHAOS-86, ESLint-Regel in `eslint.config.js`, `pnpm check:bundle`).
 */
import type { MinigameModule } from '@chaos-party/minigame-sdk/babylon';
import { halloBaukasten } from './hallo-baukasten/index.ts';
import { kruemelKehraus } from './kruemel-kehraus/index.ts';
import { kuckucksKlatsche } from './kuckucks-klatsche/index.ts';
import { puddingGerangel } from './pudding-gerangel/index.ts';
import { pumpDuell } from './pump-duell/index.ts';
import { pumpParade } from './pump-parade/index.ts';
import { pumpRiese } from './pump-riese/index.ts';
import { pumpSolo } from './pump-solo/index.ts';
import { schnellfeuer } from './schnellfeuer/index.ts';
import { sockenregen } from './sockenregen/index.ts';
import { toasterTiming } from './toaster-timing/index.ts';
import { nussregenNetz } from './nussregen-netz/index.ts';
import { matschmaler } from './matschmaler/index.ts';
import { rasensprengerRodeo } from './rasensprenger-rodeo/index.ts';
import { schnappDenKaese } from './schnapp-den-kaese/index.ts';
import { eiswuerfelSumo } from './eiswuerfel-sumo/index.ts';
import { bienenstockHonig } from './bienenstock-honig/index.ts';
import { dreiTueren } from './drei-tueren/index.ts';
import { gluehwuermchenGlas } from './gluehwuermchen-glas/index.ts';
import { pilzpfluecker } from './pilzpfluecker/index.ts';
import { kruemelkarussell } from './kruemelkarussell/index.ts';
import { magnetMaeuse } from './magnet-maeuse/index.ts';
import { beerenRally } from './beeren-rally/index.ts';
import { seifenblasenPlatzer } from './seifenblasen-platzer/index.ts';
import { goldfischTeich } from './goldfisch-teich/index.ts';
import { sternschnuppen } from './sternschnuppen/index.ts';
import { kirschbaumRuetteln } from './kirschbaum-ruetteln/index.ts';
import { kegelkugelAllee } from './kegelkugel-allee/index.ts';
import { pendelParade } from './pendel-parade/index.ts';
import { igelKreuzung } from './igel-kreuzung/index.ts';
import { pfannkuchenWende } from './pfannkuchen-wende/index.ts';
import { bodenIstBrei } from './boden-ist-brei/index.ts';
import { gewitterwolke } from './gewitterwolke/index.ts';
import { saugroboterSog } from './saugroboter-sog/index.ts';
import { eiszapfenTauwetter } from './eiszapfen-tauwetter/index.ts';
import { tortenschleuder } from './tortenschleuder/index.ts';
import { wackelfloss } from './wackelfloss/index.ts';
import { kissenburg } from './kissenburg/index.ts';
import { huepfburgHoppla } from './huepfburg-hoppla/index.ts';
import { pinguinKegeln } from './pinguin-kegeln/index.ts';
import { spieluhrTanzflaeche } from './spieluhr-tanzflaeche/index.ts';
import { melonenRodeo } from './melonen-rodeo/index.ts';
import { wippenStreit } from './wippen-streit/index.ts';
import { teppichZieher } from './teppich-zieher/index.ts';
import { badewannenWellen } from './badewannen-wellen/index.ts';
import { spechtTrommel } from './specht-trommel/index.ts';
import { froschChor } from './frosch-chor/index.ts';
import { schlangenSeilspringen } from './schlangen-seilspringen/index.ts';
import { waescheleine } from './waescheleine/index.ts';
import { raupenMetronom } from './raupen-metronom/index.ts';
import { zwoelfUhrStopp } from './zwoelf-uhr-stopp/index.ts';
import { glockenspielKette } from './glockenspiel-kette/index.ts';
import { kanuPaddel } from './kanu-paddel/index.ts';
import { eichhoernchenSchanze } from './eichhoernchen-schanze/index.ts';
import { maulwurfBeet } from './maulwurf-beet/index.ts';
import { wasserpistolenDuell } from './wasserpistolen-duell/index.ts';
import { ampelRaser } from './ampel-raser/index.ts';
import { farbklatsch } from './farbklatsch/index.ts';
import { fliegenklatsche } from './fliegenklatsche/index.ts';
import { popcornTopf } from './popcorn-topf/index.ts';
import { eulenStarren } from './eulen-starren/index.ts';
import { tierfoto } from './tierfoto/index.ts';
import { heisseKartoffel } from './heisse-kartoffel/index.ts';
import { luftmatratze } from './luftmatratze/index.ts';
import { kurbelradio } from './kurbelradio/index.ts';
import { muehlradMehl } from './muehlrad-mehl/index.ts';
import { marshmallowFeuer } from './marshmallow-feuer/index.ts';
import { ruebenziehen } from './ruebenziehen/index.ts';
import { schaumschlaeger } from './schaumschlaeger/index.ts';
import { zaehneputzWette } from './zaehneputz-wette/index.ts';
import { heissluftKorridor } from './heissluft-korridor/index.ts';
import { wasserbomben } from './wasserbomben/index.ts';
import { kreiselKampf } from './kreisel-kampf/index.ts';
import { dosenRoboter } from './dosen-roboter/index.ts';
import { schneeballFort } from './schneeball-fort/index.ts';
import { giesskannenGarten } from './giesskannen-garten/index.ts';
import { frisbeeHund } from './frisbee-hund/index.ts';
import { kaktusDarts } from './kaktus-darts/index.ts';
import { tomatenTorwand } from './tomaten-torwand/index.ts';
import { angelAuswurf } from './angel-auswurf/index.ts';
import { papierfliegerPost } from './papierflieger-post/index.ts';
import { kirschkernSpucken } from './kirschkern-spucken/index.ts';
import { wuerstchenkanone } from './wuerstchenkanone/index.ts';
import { tablettKellner } from './tablett-kellner/index.ts';
import { steinmaennchen } from './steinmaennchen/index.ts';
import { seiltanz } from './seiltanz/index.ts';
import { kartenhaus } from './kartenhaus/index.ts';
import { vierArmWaage } from './vier-arm-waage/index.ts';
import { neigeLabyrinth } from './neige-labyrinth/index.ts';
import { jonglierRobo } from './jonglier-robo/index.ts';
import { stelzenlauf } from './stelzenlauf/index.ts';
import { spielzeugkran } from './spielzeugkran/index.ts';
import { katzenbrett } from './katzenbrett/index.ts';
import { schneckenrennen } from './schneckenrennen/index.ts';
import { bachHuepfen } from './bach-huepfen/index.ts';
import { rolltreppenChaos } from './rolltreppen-chaos/index.ts';
import { kletterbaum } from './kletterbaum/index.ts';
import { ameisenstrasse } from './ameisenstrasse/index.ts';
import { klopapierAbhang } from './klopapier-abhang/index.ts';
import { wasserrutsche } from './wasserrutsche/index.ts';
import { gartenparcours } from './gartenparcours/index.ts';
import { krebsgang } from './krebsgang/index.ts';
import { aufziehWettlauf } from './aufzieh-wettlauf/index.ts';
import { huetchenHuhn } from './huetchen-huhn/index.ts';
import { spurenImSchnee } from './spuren-im-schnee/index.ts';
import { murmelbahnMerken } from './murmelbahn-merken/index.ts';
import { seerosenPaare } from './seerosen-paare/index.ts';
import { rezeptReihenfolge } from './rezept-reihenfolge/index.ts';
import { farbraupe } from './farbraupe/index.ts';
import { leuchtturmBlinken } from './leuchtturm-blinken/index.ts';
import { vogelMelodie } from './vogel-melodie/index.ts';
import { werFehlt } from './wer-fehlt/index.ts';
import { schattenraten } from './schattenraten/index.ts';
import { einkaufsliste } from './einkaufsliste/index.ts';
import { schatzgrube } from './schatzgrube/index.ts';
import { grillmeister } from './grillmeister/index.ts';
import { kuehlschrankGlueck } from './kuehlschrank-glueck/index.ts';
import { ballonBallast } from './ballon-ballast/index.ts';
import { henneImSchlaf } from './henne-im-schlaf/index.ts';
import { klippenBremse } from './klippen-bremse/index.ts';
import { brunnenEimer } from './brunnen-eimer/index.ts';
import { pinataPoker } from './pinata-poker/index.ts';
import { nussknacker } from './nussknacker/index.ts';
import { wackelsteg } from './wackelsteg/index.ts';
import { knopfkante } from './knopfkante/index.ts';
import { schereSteinSocke } from './schere-stein-socke/index.ts';
import { eichelAuktion } from './eichel-auktion/index.ts';
import { fuchsUndBaue } from './fuchs-und-baue/index.ts';
import { kuchenmarkt } from './kuchenmarkt/index.ts';
import { luegenKiste } from './luegen-kiste/index.ts';
import { gleicheAntwort } from './gleiche-antwort/index.ts';
import { huehnerleiter } from './huehnerleiter/index.ts';
import { kuchenSchnapper } from './kuchen-schnapper/index.ts';
import { flossFracht } from './floss-fracht/index.ts';
import { rasenmaeherMuster } from './rasenmaeher-muster/index.ts';
import { schneeengel } from './schneeengel/index.ts';
import { gartenzaun } from './gartenzaun/index.ts';
import { wendefliesen } from './wendefliesen/index.ts';
import { spinnennetz } from './spinnennetz/index.ts';
import { laternenLichter } from './laternen-lichter/index.ts';
import { dominoLinien } from './domino-linien/index.ts';
import { beetUndGiesskanne } from './beet-und-giesskanne/index.ts';
import { schneewalze } from './schneewalze/index.ts';
import { lichterkette } from './lichterkette/index.ts';
import { autoscooterMarkt } from './autoscooter-markt/index.ts';
import { einkaufswagen } from './einkaufswagen/index.ts';
import { seifenkistenHang } from './seifenkisten-hang/index.ts';
import { schubkarre } from './schubkarre/index.ts';
import { skateboardHund } from './skateboard-hund/index.ts';
import { miniUBoot } from './mini-u-boot/index.ts';
import { drachensteigen } from './drachensteigen/index.ts';
import { hamsterkugeln } from './hamsterkugeln/index.ts';
import { kettenkarussell } from './kettenkarussell/index.ts';
import { blasebalgBoot } from './blasebalg-boot/index.ts';
import { schafeZaehlen } from './schafe-zaehlen/index.ts';
import { absurdeWaage } from './absurde-waage/index.ts';
import { fehlerbild } from './fehlerbild/index.ts';
import { groessterKuerbis } from './groesster-kuerbis/index.ts';
import { woKnacktEs } from './wo-knackt-es/index.ts';
import { pfeilwirrwarr } from './pfeilwirrwarr/index.ts';
import { geradeLinie } from './gerade-linie/index.ts';
import { einLiter } from './ein-liter/index.ts';
import { kipppunkt } from './kipppunkt/index.ts';
import { schneckeImBusch } from './schnecke-im-busch/index.ts';
import { pausenbrotFabrik } from './pausenbrot-fabrik/index.ts';
import { schneckenPost } from './schnecken-post/index.ts';
import { eiswagen } from './eiswagen/index.ts';
import { sockenpaare } from './sockenpaare/index.ts';
import { pizzaBand } from './pizza-band/index.ts';
import { fundbuero } from './fundbuero/index.ts';
import { spielzeugWaschstrasse } from './spielzeug-waschstrasse/index.ts';
import { zoofuetterung } from './zoofuetterung/index.ts';
import { katzUndMaeuse } from './katz-und-maeuse/index.ts';
import { vogelscheuche } from './vogelscheuche/index.ts';
import { geistImSchrank } from './geist-im-schrank/index.ts';
import { kegelriese } from './kegelriese/index.ts';
import { leuchtturmwaerter } from './leuchtturmwaerter/index.ts';
import { riesenhuhn } from './riesenhuhn/index.ts';
import { taktstock } from './taktstock/index.ts';
import { schneefestung } from './schneefestung/index.ts';
import { buschVersteck } from './busch-versteck/index.ts';
import { hahnAufDemMist } from './hahn-auf-dem-mist/index.ts';
import { puddingTauziehen } from './pudding-tauziehen/index.ts';
import { schubkarrenPaar } from './schubkarren-paar/index.ts';
import { melonenVolley } from './melonen-volley/index.ts';
import { lakenSchleuder } from './laken-schleuder/index.ts';
import { fassInsTor } from './fass-ins-tor/index.ts';
import { bretterBruecke } from './bretter-bruecke/index.ts';
import { kissenFussball } from './kissen-fussball/index.ts';
import { karottenstaffel } from './karottenstaffel/index.ts';
import { leiterTragen } from './leiter-tragen/index.ts';
import { eimerkette } from './eimerkette/index.ts';
import { archeZimmern } from './arche-zimmern/index.ts';
import { sandburgFlut } from './sandburg-flut/index.ts';
import { ameisenPicknick } from './ameisen-picknick/index.ts';
import { waescheGewitter } from './waesche-gewitter/index.ts';
import { schafeGatter } from './schafe-gatter/index.ts';
import { ballonSeile } from './ballon-seile/index.ts';
import { weichensteller } from './weichensteller/index.ts';
import { haengebruecke } from './haengebruecke/index.ts';
import { wurmFuetterung } from './wurm-fuetterung/index.ts';
import { raketenstart } from './raketenstart/index.ts';
import { pizzateigWirbel } from './pizzateig-wirbel/index.ts';
import { senfOderKetchup } from './senf-oder-ketchup/index.ts';
import { fasslaeufer } from './fasslaeufer/index.ts';
import { wackelturm } from './wackelturm/index.ts';

export * from './catalog.ts';

export const MINIGAME_MODULES: readonly MinigameModule[] = [
  pumpParade,
  sockenregen,
  puddingGerangel,
  wackelturm,
  kuckucksKlatsche,
  kruemelKehraus,
  halloBaukasten,
  toasterTiming,
  nussregenNetz,
  matschmaler,
  rasensprengerRodeo,
  schnappDenKaese,
  eiswuerfelSumo,
  bienenstockHonig,
  dreiTueren,
  gluehwuermchenGlas,
  pilzpfluecker,
  kruemelkarussell,
  magnetMaeuse,
  beerenRally,
  seifenblasenPlatzer,
  goldfischTeich,
  sternschnuppen,
  kirschbaumRuetteln,
  kegelkugelAllee,
  pendelParade,
  igelKreuzung,
  pfannkuchenWende,
  bodenIstBrei,
  gewitterwolke,
  saugroboterSog,
  eiszapfenTauwetter,
  tortenschleuder,
  wackelfloss,
  kissenburg,
  huepfburgHoppla,
  pinguinKegeln,
  spieluhrTanzflaeche,
  melonenRodeo,
  wippenStreit,
  teppichZieher,
  badewannenWellen,
  spechtTrommel,
  froschChor,
  schlangenSeilspringen,
  waescheleine,
  raupenMetronom,
  zwoelfUhrStopp,
  glockenspielKette,
  kanuPaddel,
  eichhoernchenSchanze,
  maulwurfBeet,
  wasserpistolenDuell,
  ampelRaser,
  farbklatsch,
  fliegenklatsche,
  popcornTopf,
  eulenStarren,
  tierfoto,
  heisseKartoffel,
  luftmatratze,
  kurbelradio,
  muehlradMehl,
  marshmallowFeuer,
  ruebenziehen,
  schaumschlaeger,
  zaehneputzWette,
  heissluftKorridor,
  wasserbomben,
  kreiselKampf,
  dosenRoboter,
  schneeballFort,
  giesskannenGarten,
  frisbeeHund,
  kaktusDarts,
  tomatenTorwand,
  angelAuswurf,
  papierfliegerPost,
  kirschkernSpucken,
  wuerstchenkanone,
  tablettKellner,
  steinmaennchen,
  seiltanz,
  kartenhaus,
  vierArmWaage,
  neigeLabyrinth,
  jonglierRobo,
  stelzenlauf,
  spielzeugkran,
  katzenbrett,
  schneckenrennen,
  bachHuepfen,
  rolltreppenChaos,
  kletterbaum,
  ameisenstrasse,
  klopapierAbhang,
  wasserrutsche,
  gartenparcours,
  krebsgang,
  aufziehWettlauf,
  fasslaeufer,
  huetchenHuhn,
  spurenImSchnee,
  murmelbahnMerken,
  seerosenPaare,
  rezeptReihenfolge,
  farbraupe,
  leuchtturmBlinken,
  vogelMelodie,
  werFehlt,
  schattenraten,
  einkaufsliste,
  schatzgrube,
  grillmeister,
  kuehlschrankGlueck,
  ballonBallast,
  henneImSchlaf,
  klippenBremse,
  brunnenEimer,
  pinataPoker,
  nussknacker,
  wackelsteg,
  knopfkante,
  schereSteinSocke,
  eichelAuktion,
  fuchsUndBaue,
  kuchenmarkt,
  luegenKiste,
  gleicheAntwort,
  huehnerleiter,
  kuchenSchnapper,
  flossFracht,
  rasenmaeherMuster,
  schneeengel,
  gartenzaun,
  wendefliesen,
  spinnennetz,
  laternenLichter,
  dominoLinien,
  beetUndGiesskanne,
  schneewalze,
  lichterkette,
  autoscooterMarkt,
  einkaufswagen,
  seifenkistenHang,
  schubkarre,
  skateboardHund,
  miniUBoot,
  drachensteigen,
  hamsterkugeln,
  kettenkarussell,
  blasebalgBoot,
  schafeZaehlen,
  absurdeWaage,
  fehlerbild,
  groessterKuerbis,
  woKnacktEs,
  pfeilwirrwarr,
  geradeLinie,
  einLiter,
  kipppunkt,
  schneckeImBusch,
  pausenbrotFabrik,
  schneckenPost,
  eiswagen,
  sockenpaare,
  pizzaBand,
  fundbuero,
  spielzeugWaschstrasse,
  zoofuetterung,
  pizzateigWirbel,
  senfOderKetchup,
  katzUndMaeuse,
  vogelscheuche,
  geistImSchrank,
  kegelriese,
  leuchtturmwaerter,
  riesenhuhn,
  taktstock,
  schneefestung,
  buschVersteck,
  hahnAufDemMist,
  puddingTauziehen,
  schubkarrenPaar,
  melonenVolley,
  lakenSchleuder,
  fassInsTor,
  bretterBruecke,
  kissenFussball,
  karottenstaffel,
  leiterTragen,
  eimerkette,
  archeZimmern,
  sandburgFlut,
  ameisenPicknick,
  waescheGewitter,
  schafeGatter,
  ballonSeile,
  weichensteller,
  haengebruecke,
  wurmFuetterung,
  raketenstart,
  pumpDuell,
  pumpSolo,
  pumpRiese,
  schnellfeuer,
];

export function getMinigameModule(id: string): MinigameModule | undefined {
  return MINIGAME_MODULES.find((module) => module.info.id === id);
}
