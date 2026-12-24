import type { Node } from '@babylonjs/core/node.js';
import { createMinigameRunner, visualOf } from '@chaos-party/minigame-sdk/babylon';
import {
  createHeadlessScene,
  createRecordingFx,
  createTestCharacters,
  loadHavokForNode,
  stepsFor,
  testPlayers,
} from '@chaos-party/minigame-sdk/testing';
import { describe, expect, it } from 'vitest';
import { ROTATION, getMinigameModule } from './index.ts';

/**
 * Darstellungs-Vertrag für native Hosts (CHAOS-149): Jedes Minispiel der Rotation kennzeichnet
 * seine beweglichen, logischen Objekte. Ein nativer Host zeichnet daraus Modelle statt
 * Grundkörper; Ungekennzeichnetes ist Kulisse.
 */
const EXPECTED: Record<string, readonly string[]> = {
  sockenregen: ['waschmaschine', 'seifenblase', 'fangring', 'abzeichen', 'sterne', 'socke'],
  'pudding-gerangel': ['pudding', 'loeffel', 'kirschfleck', 'kirsche', 'krone', 'spielerring'],
  wackelturm: ['turm', 'krone', 'toertchen', 'toertchen-guss', 'spielerring', 'haufen'],
  'kuckucks-klatsche': ['kuckucksuhr', 'zeiger', 'tuer', 'feder', 'kuckuck', 'klatsche', 'sterne'],
  'kruemel-kehraus': ['kruemel', 'spielerring', 'wimpel'],
  'toaster-timing': ['toaster', 'toast', 'abzeichen', 'sterne'],
  'nussregen-netz': [
    'eichhoernchen',
    'kescher',
    'stinkwolke',
    'eichel',
    'eichel-faul',
    'nussschatten',
    'abzeichen',
    'sterne',
  ],
  matschmaler: ['matsch', 'regenstreifen', 'regenwolke', 'abzeichen', 'sterne'],
  'rasensprenger-rodeo': [
    'rasensprenger',
    'duese',
    'wasserstrahl',
    'reichweite',
    'pfuetze',
    'spielerring',
    'abzeichen',
  ],
  'schnapp-den-kaese': ['mausefalle', 'buegel', 'kaese', 'pfote', 'abzeichen', 'sterne'],
  'eiswuerfel-sumo': ['eiswuerfel', 'schmelzrand', 'abzeichen', 'sterne'],
  'bienenstock-honig': [
    'bienenstock',
    'biene',
    'honigtopf',
    'honig',
    'vorratsglas',
    'vorrat',
    'abzeichen',
    'sterne',
  ],
  'drei-tueren': ['tuer', 'tuerblatt', 'tuerschild', 'muenze', 'haken', 'abzeichen', 'sterne'],
  'gluehwuermchen-glas': [
    'gluehwurm',
    'motte',
    'nest',
    'glas',
    'glasfuellung',
    'deckel',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  pilzpfluecker: [
    'pilz',
    'fliegenpilz',
    'lunte',
    'sporenwolke',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  kruemelkarussell: [
    'torte',
    'drehpfeile',
    'kruemel',
    'kirsche',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'magnet-maeuse': ['robotermaus', 'schraube', 'stosswelle', 'abzeichen', 'sterne'],
  'beeren-rally': [
    'nest',
    'rueckenkorb',
    'korbbeeren',
    'nestbeeren',
    'matschfleck',
    'beere',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'seifenblasen-platzer': [
    'seifenblase',
    'zielring',
    'fangblase',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'goldfisch-teich': [
    'fisch',
    'goldfisch',
    'fangzone',
    'fangnetz',
    'netzlampe',
    'abzeichen',
    'sterne',
  ],
  sternschnuppen: [
    'sternschatten',
    'sternschnuppe',
    'funke',
    'landepunkt',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'kirschbaum-ruetteln': [
    'ast',
    'astkirsche',
    'kirsche',
    'wurzel',
    'schuessel',
    'schuesselkirschen',
    'abzeichen',
    'sterne',
  ],
  'kegelkugel-allee': [
    'kegelkugel',
    'riesenkugel',
    'kugelschatten',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'pendel-parade': ['pendel', 'pendellampe', 'pendelfleck', 'spielerring', 'abzeichen', 'sterne'],
  'igel-kreuzung': ['igel', 'apfel', 'kullerkugel', 'spielerring', 'abzeichen', 'sterne'],
  'pfannkuchen-wende': [
    'pfanne',
    'pfannkuchen',
    'wendering',
    'wendemarke',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'boden-ist-brei': [
    'brei',
    'kissen-klein',
    'kissen-gross',
    'breiblase',
    'zuckerwuerfel',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  gewitterwolke: [
    'wolke',
    'gewitterwolke',
    'wolkenschatten',
    'einschlagkreis',
    'blitz',
    'blitzstrahl',
    'sonnenstrahl',
    'ladung',
    'blitzziel',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'saugroboter-sog': [
    'saugroboter',
    'robotergesicht',
    'bauchlampe',
    'luftring',
    'murmel',
    'goldmurmel',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'eiszapfen-tauwetter': [
    'zapfenschatten',
    'zapfenfeld',
    'eiszapfen',
    'kristall',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  tortenschleuder: [
    'clownroboter',
    'wurfarm',
    'torte',
    'tortenschatten',
    'podest',
    'topfdeckel',
    'deckellampe',
    'zielpfeil',
    'tortenklecks',
    'abzeichen',
    'sterne',
  ],
  wackelfloss: [
    'floss',
    'baumstamm',
    'schaum',
    'fisch',
    'seil',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  kissenburg: [
    'bettgestell',
    'matratze',
    'kissen',
    'wurfkissen',
    'federwolke',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'huepfburg-hoppla': [
    'stern',
    'sternfleck',
    'huepfschatten',
    'druckwelle',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'pinguin-kegeln': ['kegel', 'goldkegel', 'pinguin', 'bandenring', 'abzeichen', 'sterne'],
  'spieluhr-tanzflaeche': [
    'spieluhrscheibe',
    'ballerina',
    'rampenlicht',
    'warnrand',
    'starschein',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'melonen-rodeo': [
    'beet',
    'reife-melone',
    'melone',
    'riss',
    'sattel',
    'melonenmatsch',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'wippen-streit': ['wippe', 'krone', 'boxhandschuh', 'spielerring', 'abzeichen', 'sterne'],
  'teppich-zieher': ['teppich', 'besitzring', 'zugseil', 'spielerring', 'abzeichen', 'sterne'],
  'badewannen-wellen': [
    'stoepsel',
    'strudel',
    'ente',
    'entenreif',
    'schwimmring',
    'farbwelle',
    'wellenweite',
    'abzeichen',
    'sterne',
  ],
  'specht-trommel': [
    'specht',
    'taktzeiger',
    'note',
    'trommelstamm',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'frosch-chor': [
    'dirigent',
    'solo',
    'welle',
    'langwelle',
    'seerose',
    'schallblase',
    'abzeichen',
    'sterne',
  ],
  'schlangen-seilspringen': ['seilschlange', 'schlangenkopf', 'spielerring', 'abzeichen', 'sterne'],
  waescheleine: ['windsack', 'socke', 'hemd', 'laken', 'klammer', 'abzeichen', 'sterne'],
  'raupen-metronom': ['blatt', 'fuehler', 'raupe', 'tautropfen', 'abzeichen', 'sterne'],
  'zwoelf-uhr-stopp': [
    'uhrzeiger',
    'zeigerspitze',
    'rundenlampe',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'glockenspiel-kette': [
    'glocke',
    'kettenperle',
    'funke',
    'glockenlicht',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'kanu-paddel': [
    'zielbogen',
    'strudel',
    'schilfbueschel',
    'kanu',
    'paddel',
    'abzeichen',
    'sterne',
  ],
  'eichhoernchen-schanze': [
    'windsack',
    'faehnchen',
    'ski',
    'landering',
    'landeplatz',
    'abzeichen',
    'sterne',
  ],
  'maulwurf-beet': [
    'maulwurf',
    'helm-maulwurf',
    'gold-maulwurf',
    'hammer',
    'zielring',
    'radieschen',
    'abzeichen',
    'sterne',
  ],
  'wasserpistolen-duell': [
    'wort',
    'druckglas',
    'druck',
    'wasserpistole',
    'wasserstrahl',
    'ente',
    'abzeichen',
    'sterne',
  ],
  'ampel-raser': [
    'ampel',
    'ampellicht',
    'rutscheauto',
    'turbo',
    'fahrbahnstrich',
    'bauklotz',
    'zielbogen',
    'abzeichen',
    'sterne',
  ],
  farbklatsch: ['klecks', 'zeichenschild', 'farbgesicht', 'spielerring', 'abzeichen', 'sterne'],
  fliegenklatsche: [
    'fliege',
    'wespe',
    'klatsche',
    'zielring',
    'spielerring',
    'abzeichen',
    'sterne',
  ],
  'popcorn-topf': [
    'popcorn',
    'goldkorn',
    'kohlekorn',
    'korb',
    'korbdeckel',
    'korbinhalt',
    'abzeichen',
    'sterne',
  ],
  'eulen-starren': [
    'licht',
    'lichtschein',
    'eulenaugen',
    'augenlider',
    'traenen',
    'starrstufe',
    'abzeichen',
    'sterne',
  ],
  tierfoto: ['igel', 'igelschild', 'gans', 'kamera', 'spielerring', 'abzeichen', 'sterne'],
  'heisse-kartoffel': [
    'kartoffel',
    'glut',
    'hitzestufe',
    'lagerfeuer',
    'baumstumpf',
    'abzeichen',
    'sterne',
  ],
};

/** Rollen aller Knoten der Szene nach ein paar Sekunden Spiel (mit laufenden Figuren). */
async function rolesAfter(id: string, seconds: number): Promise<Map<string, Set<string>>> {
  const module = getMinigameModule(id);
  if (!module) throw new Error(`unbekannt: ${id}`);
  const headless = createHeadlessScene();
  const runner = createMinigameRunner(module, {
    scene: headless.scene,
    players: testPlayers(4),
    seed: 7,
    fx: createRecordingFx(),
    characters: createTestCharacters(),
    havok: module.info.physics ? await loadHavokForNode() : null,
    testMode: true,
  });
  await runner.prepare();
  runner.start();
  for (let step = 0; step < stepsFor(seconds); step++) {
    for (const slot of [1, 2, 3, 4] as const) {
      runner.input(slot, { type: 'move', x: Math.cos(step / 40 + slot), y: Math.sin(step / 40) });
    }
    runner.step(1);
  }
  const roles = new Map<string, Set<string>>();
  const nodes: Node[] = [...headless.scene.transformNodes, ...headless.scene.meshes];
  for (const node of nodes) {
    const tag = visualOf(node);
    if (!tag) continue;
    const keys = roles.get(tag.role) ?? new Set<string>();
    if (tag.key !== undefined) keys.add(tag.key);
    roles.set(tag.role, keys);
  }
  runner.dispose();
  headless.dispose();
  return roles;
}

describe('Darstellungs-Vertrag (markVisual) der Rotation', () => {
  it('kennt für jedes Minispiel der Rotation die erwarteten Rollen', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...ROTATION].sort());
  });

  it.each(ROTATION)('%s kennzeichnet Figuren je Slot und seine Objekte', async (id) => {
    const roles = await rolesAfter(id, 4);
    expect([...(roles.get('figur') ?? [])].sort()).toEqual(['1', '2', '3', '4']);
    for (const role of EXPECTED[id] ?? []) expect(roles.has(role), role).toBe(true);
  });
});
