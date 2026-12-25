/**
 * Requisiten der Minispiele (CHAOS-88): Katalog der Sets je Familie, Kulissen je Ort der
 * Arena-Vorlagen (CHAOS-222) und Zuordnung zu den Minispielen. Die GLBs erzeugt `packages/assets/blender/props.py` (Liste `PROPS` in
 * `requisiten.py`); jede Datei steht im Manifest als Art `prop` mit der id `requisit-<id>`.
 * `pnpm check:assets` hält Katalog, Manifest und Dateien gleich und prüft die Budgets je
 * Requisit (`budgets.prop`) und je Minispiel (`budgets.minigame`).
 *
 * Vertrag eines Requisits (wie die Figuren: Meter, Y oben, vorn +Z):
 * - Boden bei y = 0, Grundfläche mittig über dem Ursprung, Wurzelknoten mit dem Namen des
 *   Requisits; statisch (keine Animation, kein Skelett). Bewegliche Teile bewegt das Spiel.
 * - Farben als Vertexfarben, keine Texturen. Materialnamen aus `PROP_MATERIALS`.
 * - Laufzeit-Materialien (`PROP_RUNTIME_MATERIALS`) sind im GLB weiß: `akzent` färbt das Spiel
 *   in die Slot-Farbe (immer zusammen mit dem Slot-Symbol), `zustand` nach Spielzustand
 *   (Bräunung, Türfarbe). Farbe allein trägt nie Information (`docs/art-direction.md`).
 */

export const PROP_MATERIALS = ['lack', 'matt', 'glas', 'metall', 'akzent', 'zustand'] as const;
export type PropMaterial = (typeof PROP_MATERIALS)[number];

export const PROP_RUNTIME_MATERIALS = ['akzent', 'zustand'] as const;
export type PropRuntimeMaterial = (typeof PROP_RUNTIME_MATERIALS)[number];

export interface PropSetInfo {
  /** Familie aus `docs/minigames/katalog.md` (1–20) oder `null` für Kulissen nach Ort. */
  readonly family: number | null;
  readonly title: string;
  readonly props: readonly string[];
}

/** Requisiten-Sets: je Familie eins (wächst mit den Familien-Wellen), dazu Kulissen nach Ort. */
export const PROP_SETS = {
  fangen: {
    family: 1,
    title: 'Fangen & Sammeln',
    props: ['eichel', 'eichel-faul', 'kescher', 'sammelkorb'],
  },
  ausweichen: {
    family: 2,
    title: 'Ausweichen & Überleben',
    props: ['rasensprenger', 'schlauchtrommel'],
  },
  rempeln: {
    family: 3,
    title: 'Rempeln & Runterschubsen',
    props: ['eiswuerfel', 'limoglas', 'zitronenscheibe', 'strohhalm'],
  },
  timing: { family: 4, title: 'Timing & Rhythmus', props: ['toaster', 'toast'] },
  reflex: {
    family: 5,
    title: 'Reflex & Reaktion',
    props: ['mausefalle', 'mausefalle-buegel', 'kaese'],
  },
  zocken: {
    family: 11,
    title: 'Zocken & Push-your-luck',
    props: ['bienenstock', 'honigtopf', 'biene'],
  },
  bluff: { family: 12, title: 'Bluff & geheime Wahl', props: ['tuer', 'tuerschild'] },
  revier: { family: 13, title: 'Revier & Malen', props: ['matscheimer', 'regenwolke'] },
  'kulisse-garten': {
    family: null,
    title: 'Kulisse Garten',
    props: ['zaunfeld', 'blumentopf', 'giesskanne'],
  },
  'kulisse-kueche': {
    family: null,
    title: 'Kulisse Küche',
    props: ['kochtopf', 'milchkanne', 'holzloeffel'],
  },
  'kulisse-bad': {
    family: null,
    title: 'Kulisse Bad',
    props: ['badewanne', 'quietscheente', 'seifenstueck'],
  },
  'kulisse-teich': {
    family: null,
    title: 'Kulisse Teich',
    props: ['seerose', 'schilf', 'steg'],
  },
  'kulisse-spielzimmer': {
    family: null,
    title: 'Kulisse Spielzimmer',
    props: ['bauklotz', 'spielball', 'spielkiste'],
  },
  'kulisse-wald': {
    family: null,
    title: 'Kulisse Wald',
    props: ['baumstumpf', 'fliegenpilz', 'ast'],
  },
  'kulisse-dachboden': {
    family: null,
    title: 'Kulisse Dachboden',
    props: ['truhe', 'koffer', 'lampe'],
  },
} as const satisfies Record<string, PropSetInfo>;
export type PropSetId = keyof typeof PROP_SETS;
export type PropId = (typeof PROP_SETS)[PropSetId]['props'][number];

export const PROP_SET_IDS = Object.keys(PROP_SETS) as PropSetId[];
export const PROP_IDS: readonly PropId[] = PROP_SET_IDS.flatMap(
  (set) => PROP_SETS[set].props as readonly PropId[],
);

/** Laufzeit-Materialien je Requisit (müssen im GLB vorhanden und benutzt sein). */
export const PROP_RUNTIME: Partial<Readonly<Record<PropId, readonly PropRuntimeMaterial[]>>> = {
  sammelkorb: ['akzent'],
  toaster: ['akzent'],
  toast: ['zustand'],
  honigtopf: ['akzent'],
  tuer: ['zustand'],
  matscheimer: ['akzent'],
};

/**
 * Requisiten-Sets je Minispiel (Schlüssel = `MinigameInfo.id`, Katalog-Nummer im Kommentar).
 * Daraus rechnet `check:assets` das Budget je Spiel: alle Requisiten der Sets zusammen (jedes
 * einmal, Instanzen kosten keinen Download), und der Browser-Host lädt genau diese Requisiten,
 * bevor das Spiel startet (CHAOS-237); andere liefert er nicht. Neue Spiele tragen sich hier ein,
 * bevor sie Requisiten laden (`stage.prop` im Baukasten).
 */
export const MINIGAME_PROP_SETS: Readonly<Record<string, readonly PropSetId[]>> = {
  'nussregen-netz': ['fangen', 'kulisse-garten'], // MG-001
  'rasensprenger-rodeo': ['ausweichen', 'kulisse-garten'], // MG-011
  'eiswuerfel-sumo': ['rempeln'], // MG-023
  'toaster-timing': ['timing', 'kulisse-kueche'], // MG-033
  'schnapp-den-kaese': ['reflex', 'kulisse-kueche'], // MG-045
  'bienenstock-honig': ['zocken', 'kulisse-garten'], // MG-101
  'drei-tueren': ['bluff', 'kulisse-garten'], // MG-111
  matschmaler: ['revier', 'kulisse-garten'], // MG-121
  'gluehwuermchen-glas': ['kulisse-wald'], // MG-002
  pilzpfluecker: ['kulisse-wald'], // MG-003
  kruemelkarussell: ['kulisse-kueche'], // MG-004
  'magnet-maeuse': ['kulisse-spielzimmer'], // MG-005
  'beeren-rally': ['fangen', 'kulisse-garten'], // MG-006
  'seifenblasen-platzer': ['kulisse-bad'], // MG-007
  'goldfisch-teich': ['kulisse-teich'], // MG-009
  sternschnuppen: ['kulisse-dachboden'], // MG-010
  'kirschbaum-ruetteln': ['kulisse-garten'], // MG-201
  'kegelkugel-allee': ['kulisse-garten'], // MG-012
  'pendel-parade': ['kulisse-teich'], // MG-013
  'igel-kreuzung': ['kulisse-wald'], // MG-014
  'pfannkuchen-wende': ['kulisse-kueche'], // MG-015
  'boden-ist-brei': ['kulisse-kueche'], // MG-016
  gewitterwolke: ['kulisse-garten'], // MG-017
  'saugroboter-sog': ['kulisse-spielzimmer'], // MG-018
  tortenschleuder: ['kulisse-spielzimmer'], // MG-020
  wackelfloss: ['kulisse-teich'], // MG-021
  kissenburg: ['kulisse-spielzimmer'], // MG-022
  'huepfburg-hoppla': ['kulisse-garten'], // MG-024
  'pinguin-kegeln': ['kulisse-teich'], // MG-025
  'spieluhr-tanzflaeche': ['kulisse-dachboden'], // MG-026
  'melonen-rodeo': ['kulisse-garten'], // MG-027
  'wippen-streit': ['kulisse-kueche'], // MG-028
  'teppich-zieher': ['kulisse-dachboden'], // MG-029
  'badewannen-wellen': ['kulisse-bad'], // MG-030
  'specht-trommel': ['kulisse-wald'], // MG-031
  'frosch-chor': ['kulisse-teich'], // MG-032
  'schlangen-seilspringen': ['kulisse-garten'], // MG-034
  waescheleine: ['kulisse-garten'], // MG-035
  'raupen-metronom': ['kulisse-wald'], // MG-036
  'zwoelf-uhr-stopp': ['kulisse-dachboden'], // MG-037
  'glockenspiel-kette': ['kulisse-spielzimmer'], // MG-038
  'kanu-paddel': ['kulisse-teich'], // MG-039
  'eichhoernchen-schanze': ['kulisse-wald'], // MG-040
  'maulwurf-beet': ['kulisse-garten'], // MG-041
  'wasserpistolen-duell': ['kulisse-garten'], // MG-042
  'ampel-raser': ['kulisse-spielzimmer'], // MG-043
  farbklatsch: ['kulisse-dachboden'], // MG-044
  fliegenklatsche: ['kulisse-kueche'], // MG-046
  'popcorn-topf': ['kulisse-kueche'], // MG-047
  'eulen-starren': ['kulisse-wald'], // MG-048
  tierfoto: ['kulisse-teich'], // MG-049
  'heisse-kartoffel': ['kulisse-wald'], // MG-050
  luftmatratze: ['kulisse-teich'], // MG-051
  kurbelradio: ['kulisse-dachboden'], // MG-052
  'muehlrad-mehl': ['kulisse-garten'], // MG-053
  'marshmallow-feuer': ['kulisse-wald'], // MG-054
  ruebenziehen: ['kulisse-garten'], // MG-055
  schaumschlaeger: ['kulisse-kueche'], // MG-056
  'zaehneputz-wette': ['kulisse-bad'], // MG-057
  'heissluft-korridor': ['kulisse-garten'], // MG-058
  wasserbomben: ['kulisse-garten'], // MG-059
  'kreisel-kampf': ['kulisse-spielzimmer'], // MG-060
  'dosen-roboter': ['kulisse-spielzimmer'], // MG-061
  'schneeball-fort': ['kulisse-wald'], // MG-062
  'giesskannen-garten': ['kulisse-garten'], // MG-063
  'frisbee-hund': ['kulisse-garten'], // MG-064
  'kaktus-darts': ['kulisse-dachboden'], // MG-065
  'tomaten-torwand': ['kulisse-kueche'], // MG-066
  'angel-auswurf': ['kulisse-teich'], // MG-067
  'papierflieger-post': ['kulisse-garten'], // MG-068
  'kirschkern-spucken': ['kulisse-garten'], // MG-069
  wuerstchenkanone: ['kulisse-kueche'], // MG-070
  'tablett-kellner': ['kulisse-kueche'], // MG-071
  steinmaennchen: ['kulisse-teich'], // MG-072
  seiltanz: ['kulisse-wald'], // MG-073
  kartenhaus: ['kulisse-dachboden'], // MG-074
  'vier-arm-waage': ['kulisse-kueche'], // MG-076
  'neige-labyrinth': ['kulisse-spielzimmer'], // MG-077
  'jonglier-robo': ['kulisse-dachboden'], // MG-078
  stelzenlauf: ['kulisse-garten'], // MG-079
  spielzeugkran: ['kulisse-spielzimmer'], // MG-080
  katzenbrett: ['kulisse-teich'], // MG-209
  schneckenrennen: ['kulisse-garten'], // MG-081
  'bach-huepfen': ['kulisse-teich'], // MG-082
  'rolltreppen-chaos': ['kulisse-spielzimmer'], // MG-083
  kletterbaum: ['kulisse-wald'], // MG-084
  ameisenstrasse: ['kulisse-garten'], // MG-085
  'klopapier-abhang': ['kulisse-bad'], // MG-086
  wasserrutsche: ['kulisse-bad'], // MG-087
  gartenparcours: ['kulisse-garten'], // MG-088
  krebsgang: ['kulisse-teich'], // MG-089
  'aufzieh-wettlauf': ['kulisse-spielzimmer'], // MG-090
  fasslaeufer: ['kulisse-teich'], // MG-210
  'huetchen-huhn': ['kulisse-garten'], // MG-091
  'spuren-im-schnee': ['kulisse-wald'], // MG-092
  'murmelbahn-merken': ['kulisse-spielzimmer'], // MG-211
  'seerosen-paare': ['kulisse-teich'], // MG-096
  'leuchtturm-blinken': ['kulisse-bad'], // MG-100
  'vogel-melodie': ['kulisse-wald'], // MG-094
  schattenraten: ['kulisse-dachboden'], // MG-097
  einkaufsliste: ['kulisse-kueche'], // MG-093
  schatzgrube: ['kulisse-wald'], // MG-102
  grillmeister: ['kulisse-garten'], // MG-103
  'kuehlschrank-glueck': ['kulisse-kueche'], // MG-104
  'ballon-ballast': ['kulisse-teich'], // MG-105
  'henne-im-schlaf': ['kulisse-garten'], // MG-106
  'klippen-bremse': ['kulisse-kueche'], // MG-107
  'brunnen-eimer': ['kulisse-wald'], // MG-108
  'pinata-poker': ['kulisse-garten'], // MG-109
  nussknacker: ['kulisse-dachboden'], // MG-110
  wackelsteg: ['kulisse-teich'], // MG-212
  knopfkante: ['kulisse-dachboden'], // MG-213
  'schere-stein-socke': ['kulisse-bad'], // MG-113
  'eichel-auktion': ['kulisse-wald'], // MG-114
  'fuchs-und-baue': ['kulisse-wald'], // MG-115
  kuchenmarkt: ['kulisse-garten'], // MG-116
  'luegen-kiste': ['kulisse-dachboden'], // MG-117
  'gleiche-antwort': ['kulisse-spielzimmer'], // MG-118
  huehnerleiter: ['kulisse-garten'], // MG-119
  'kuchen-schnapper': ['kulisse-kueche'], // MG-214
  'floss-fracht': ['kulisse-teich'], // MG-215
  'rasenmaeher-muster': ['kulisse-garten'], // MG-122
  schneeengel: ['kulisse-wald'], // MG-123
  gartenzaun: ['kulisse-garten'], // MG-124
  wendefliesen: ['kulisse-bad'], // MG-125
  'laternen-lichter': ['kulisse-teich'], // MG-127
  'domino-linien': ['kulisse-spielzimmer'], // MG-128
  'beet-und-giesskanne': ['kulisse-garten'], // MG-129
  schneewalze: ['kulisse-wald'], // MG-216
  lichterkette: ['kulisse-dachboden'], // MG-217
  'autoscooter-markt': ['kulisse-dachboden'], // MG-134
  einkaufswagen: ['kulisse-kueche'], // MG-132
  'seifenkisten-hang': ['kulisse-wald'], // MG-133
  schubkarre: ['kulisse-garten'], // MG-135
  'skateboard-hund': ['kulisse-spielzimmer'], // MG-136
  'mini-u-boot': ['kulisse-bad'], // MG-137
  drachensteigen: ['kulisse-garten'], // MG-138
  hamsterkugeln: ['kulisse-spielzimmer'], // MG-139
  kettenkarussell: ['kulisse-garten'], // MG-140
  'blasebalg-boot': ['kulisse-teich'], // MG-218
  'schafe-zaehlen': ['kulisse-garten'], // MG-141
  'absurde-waage': ['kulisse-spielzimmer'], // MG-143
  fehlerbild: ['kulisse-wald'], // MG-144
  'groesster-kuerbis': ['kulisse-garten'], // MG-145
  'wo-knackt-es': ['kulisse-wald'], // MG-146
  pfeilwirrwarr: ['kulisse-teich'], // MG-147
  'gerade-linie': ['kulisse-kueche'], // MG-148
  'ein-liter': ['kulisse-bad'], // MG-149
  kipppunkt: ['kulisse-kueche'], // MG-220
  'schnecke-im-busch': ['kulisse-garten'], // MG-221
  'pausenbrot-fabrik': ['kulisse-kueche'], // MG-151
  'schnecken-post': ['kulisse-garten'], // MG-152
  eiswagen: ['kulisse-teich'], // MG-153
  sockenpaare: ['kulisse-bad'], // MG-154
  'pizza-band': ['kulisse-kueche'], // MG-155
  fundbuero: ['kulisse-dachboden'], // MG-158
  'spielzeug-waschstrasse': ['kulisse-spielzimmer'], // MG-159
  zoofuetterung: ['kulisse-wald'], // MG-160
  'pizzateig-wirbel': ['kulisse-kueche'], // MG-222
  'senf-oder-ketchup': ['kulisse-garten'], // MG-223
  'katz-und-maeuse': ['kulisse-kueche'], // MG-161
  vogelscheuche: ['kulisse-garten'], // MG-162
  'geist-im-schrank': ['kulisse-dachboden'], // MG-163
  kegelriese: ['kulisse-spielzimmer'], // MG-164
  leuchtturmwaerter: ['kulisse-teich'], // MG-165
  riesenhuhn: ['kulisse-garten'], // MG-167
  taktstock: ['kulisse-spielzimmer'], // MG-168
  schneefestung: ['kulisse-wald'], // MG-169
  'busch-versteck': ['kulisse-wald'], // MG-170
  'hahn-auf-dem-mist': ['kulisse-garten'], // MG-224
  'pudding-tauziehen': ['kulisse-kueche'], // MG-171
  'schubkarren-paar': ['kulisse-garten'], // MG-172
  'melonen-volley': ['kulisse-garten'], // MG-173
  'laken-schleuder': ['kulisse-teich'], // MG-225
  'fass-ins-tor': ['kulisse-wald'], // MG-175
  'bretter-bruecke': ['kulisse-teich'], // MG-176
  'kissen-fussball': ['kulisse-spielzimmer'], // MG-177
  karottenstaffel: ['kulisse-garten'], // MG-178
  'leiter-tragen': ['kulisse-dachboden'], // MG-179
  'waesche-gewitter': ['kulisse-garten'], // MG-184
  'schafe-gatter': ['kulisse-wald'], // MG-185
  'ballon-seile': ['kulisse-garten'], // MG-186
  haengebruecke: ['kulisse-wald'], // MG-226
  raketenstart: ['kulisse-dachboden'], // MG-190
};

/**
 * Orte der Arena-Vorlagen (`ORTE` in `@chaos-party/minigame-kit`, CHAOS-83) – je Ort ein
 * Kulissen-Set `kulisse-<ort>` (CHAOS-222). Die Liste hier spiegelt `ORTE`, weil `assets` nicht
 * vom Baukasten abhängt; `props.test.ts` hält beide gleich.
 */
export const PROP_PLACES = [
  'garten',
  'kueche',
  'bad',
  'teich',
  'spielzimmer',
  'wald',
  'dachboden',
] as const;
export type PropPlace = (typeof PROP_PLACES)[number];

/** Kulissen-Set eines Orts (Set-Dressing für die Arena-Vorlage dieses Orts). */
export function placePropSet(place: PropPlace): PropSetId {
  return `kulisse-${place}`;
}

/** Manifest-id eines Requisits. */
export function propAssetId(id: PropId): string {
  return `requisit-${id}`;
}

/** Pfad der GLB-Datei relativ zu `packages/assets` (Paket-Export `@chaos-party/assets/models/*`). */
export function propModelPath(id: PropId): string {
  return `models/props/${id}.glb`;
}

/** Alle Requisiten eines Minispiels (jedes einmal, in Set-Reihenfolge). */
export function minigameProps(minigameId: string): readonly PropId[] {
  const sets = MINIGAME_PROP_SETS[minigameId] ?? [];
  return [...new Set(sets.flatMap((set) => PROP_SETS[set].props as readonly PropId[]))];
}
