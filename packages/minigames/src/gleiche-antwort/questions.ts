/**
 * Fragen für „Gleiche Antwort“: je vier Dinge aus wenigen Grundkörpern, die auf dem Bildschirm in den
 * Feldern liegen und am Handy als Bildchen mit Namen stehen. Keine Antwort ist richtig.
 */
import type { PropPart, PropPartOptions } from '@chaos-party/minigame-kit/babylon';

export interface Answer {
  readonly icon: string;
  readonly label: string;
  readonly parts: readonly PropPart[];
}
export interface Question {
  /** Frage am Handy (≤ 24 Zeichen) und als Meldung am Bildschirm. */
  readonly text: string;
  readonly answers: readonly [Answer, Answer, Answer, Answer];
}

const LACK = { finish: 'lack', detail: 14, emissive: 0.1 } as const;
const UP = Math.PI / 2;
const lack = (rot: readonly number[]): PropPartOptions => ({ ...LACK, rot });
const ball = (hex: string, size: number[], at: number[] = [0, 0.5, 0]): PropPart => [
  'ball',
  size,
  hex,
  at,
  LACK,
];
const box = (hex: string, size: number[], at: number[], rot: number[] = []): PropPart => [
  'box',
  size,
  hex,
  at,
  lack(rot),
];
const cyl = (hex: string, size: number[], at: number[], rot: number[] = []): PropPart => [
  'cyl',
  size,
  hex,
  at,
  lack(rot),
];
const answer = (icon: string, label: string, ...parts: PropPart[]): Answer => ({
  icon,
  label,
  parts,
});

const scoop = (icon: string, label: string, hex: string) =>
  answer(
    icon,
    label,
    cyl('#e8b04a', [0.7, 0.1, 1], [0, 0.1, -0.5], [UP]),
    ball(hex, [1], [0, 0.2, 0.3]),
  );
const glass = (icon: string, label: string, hex: string, cup: string) =>
  answer(
    icon,
    label,
    cyl(cup, [0.95, 0.75, 0.9], [0, 0.45, 0]),
    cyl(hex, [0.78, 0.78, 0.06], [0, 0.91, 0]),
  );
const wheels = (z: number) =>
  [-0.45, 0.45].map((x) => cyl('#2b2118', [0.4, 0.4, 0.12], [x, 0.2, z], [UP]));

export const QUESTIONS: readonly Question[] = [
  {
    text: 'Welches Eis nimmst du?',
    answers: [
      scoop('🍓', 'Erdbeere', '#ff7a9c'),
      scoop('🍋', 'Zitrone', '#ffe14d'),
      scoop('🍫', 'Schoko', '#6b3f22'),
      scoop('🍃', 'Minze', '#7fe0b8'),
    ],
  },
  {
    text: 'Welches Obst magst du?',
    answers: [
      answer(
        '🍎',
        'Apfel',
        ball('#e0233d', [1.1, 1, 1.1]),
        cyl('#5b3d22', [0.08, 0.08, 0.3], [0, 1.1, 0]),
      ),
      answer(
        '🍌',
        'Banane',
        ...[-0.5, 0, 0.5].map((x) => ball('#ffd43b', [0.75, 0.42, 0.42], [x, 0.3, x * x * 1.2])),
      ),
      answer(
        '🍊',
        'Orange',
        ball('#ff8c1a', [1.1]),
        ball('#2f9e44', [0.4, 0.1, 0.24], [0.15, 1.05, 0]),
      ),
      answer(
        '🍒',
        'Kirschen',
        ball('#b3122a', [0.65], [-0.38, 0.33, -0.2]),
        ball('#b3122a', [0.65], [0.38, 0.33, -0.1]),
        box('#2f9e44', [0.1, 0.06, 0.8], [0, 0.6, 0.3]),
      ),
    ],
  },
  {
    text: 'Wie wird das Wetter?',
    answers: [
      answer(
        '☀️',
        'Sonne',
        ball('#ffd43b', [1]),
        box('#ffb300', [1.7, 0.1, 0.2], [0, 0.4, 0]),
        box('#ffb300', [1.7, 0.1, 0.2], [0, 0.4, 0], [0, UP]),
      ),
      answer(
        '🌧️',
        'Regen',
        ball('#8fa3b8', [1.5, 0.6, 0.8], [0, 0.7, 0.3]),
        ...[-0.4, 0, 0.4].map((x) => ball('#38b6e8', [0.2, 0.2, 0.4], [x, 0.3, -0.5])),
      ),
      answer(
        '⛄',
        'Schnee',
        ball('#ffffff', [1.1], [0, 0.5, -0.2]),
        ball('#ffffff', [0.75], [0, 0.7, 0.55]),
        cyl('#ff7a00', [0, 0.14, 0.4], [0, 1.15, 0.5]),
      ),
      answer(
        '⚡',
        'Gewitter',
        ball('#566270', [1.5, 0.6, 0.8], [0, 0.7, 0.35]),
        box('#ffe14d', [0.22, 0.1, 0.7], [0.12, 0.5, -0.3], [0, 0.4]),
        box('#ffe14d', [0.22, 0.1, 0.7], [-0.12, 0.5, -0.75], [0, 0.4]),
      ),
    ],
  },
  {
    text: 'Was setzt du heute auf?',
    answers: [
      answer(
        '🎩',
        'Zylinder',
        cyl('#2b2b3a', [1.5, 1.5, 0.1], [0, 0.1, 0]),
        cyl('#2b2b3a', [0.9, 0.85, 0.9], [0, 0.55, 0]),
      ),
      answer(
        '👑',
        'Krone',
        cyl('#f2c94c', [1.2, 1, 0.5], [0, 0.3, 0]),
        ...[0, 1, 2, 3].map((n) =>
          ball('#e0233d', [0.28], [Math.cos(n * UP) * 0.5, 0.65, Math.sin(n * UP) * 0.5]),
        ),
      ),
      answer(
        '🧢',
        'Kappe',
        ball('#4dabf7', [1.2, 0.9, 1.2], [0, 0.3, 0.2]),
        box('#1c7ed6', [0.9, 0.1, 0.7], [0, 0.2, -0.6]),
      ),
      answer(
        '🪣',
        'Eimer',
        cyl('#9fb3bf', [0.9, 1.25, 1], [0, 0.5, 0]),
        cyl('#e0233d', [0.5, 0.5, 0.06], [0, 1.02, 0]),
      ),
    ],
  },
  {
    text: 'Womit fahren wir los?',
    answers: [
      answer(
        '🚗',
        'Auto',
        box('#e0233d', [1.4, 0.4, 0.8], [0, 0.4, 0]),
        box('#bfe8ff', [0.75, 0.35, 0.65], [0, 0.75, 0]),
        ...wheels(-0.42),
      ),
      answer(
        '⛵',
        'Boot',
        ball('#a0683f', [1.5, 0.6, 0.7], [0, 0.25, -0.3]),
        box('#ffffff', [0.7, 0.08, 1.1], [0.1, 0.6, 0.35], [0, 0.5]),
      ),
      answer(
        '🚂',
        'Zug',
        cyl('#2f9e44', [0.6, 0.6, 1.1], [-0.15, 0.55, 0], [0, 0, UP]),
        box('#1b6e2e', [0.5, 0.9, 0.7], [0.55, 0.55, 0]),
        cyl('#2b2118', [0.3, 0.2, 0.4], [-0.45, 1, 0]),
        ...wheels(-0.36),
      ),
      answer(
        '🎈',
        'Ballon',
        ball('#da77f2', [1.3, 1.2, 1.3], [0, 0.8, 0.35]),
        box('#c98b4f', [0.5, 0.4, 0.4], [0, 0.25, -0.75]),
      ),
    ],
  },
  {
    text: 'Welches Tier zieht ein?',
    answers: [
      answer(
        '🐟',
        'Fisch',
        ball('#ff8c1a', [1.2, 0.5, 0.75], [0.1, 0.35, 0]),
        cyl('#ffb300', [0, 0.8, 0.5], [-0.65, 0.35, 0], [0, 0, -UP]),
      ),
      answer(
        '🐌',
        'Schnecke',
        ball('#f0c08a', [1.5, 0.35, 0.45], [0, 0.2, -0.35]),
        cyl('#b5651d', [0.95, 0.95, 0.4], [-0.1, 0.35, 0.2]),
        cyl('#f2c94c', [0.5, 0.5, 0.1], [-0.1, 0.6, 0.2]),
      ),
      answer(
        '🐥',
        'Küken',
        ball('#ffe14d', [1.1, 0.9, 1], [0, 0.45, -0.1]),
        ball('#ffe14d', [0.7], [0, 0.95, 0.35]),
        cyl('#ff7a00', [0, 0.2, 0.3], [0, 1.35, 0.4]),
      ),
      answer(
        '🐢',
        'Kröte',
        ball('#4f9a3a', [1.2, 0.8, 1.1], [0, 0.35, 0]),
        ball('#ffffff', [0.36], [-0.32, 0.8, 0.35]),
        ball('#ffffff', [0.36], [0.32, 0.8, 0.35]),
      ),
    ],
  },
  {
    text: 'Was spielen wir gleich?',
    answers: [
      answer(
        '🎲',
        'Würfeln',
        box('#ffffff', [0.9, 0.9, 0.9], [0, 0.45, 0], [0, 0.4]),
        cyl('#e0233d', [0.3, 0.3, 0.06], [0, 0.92, 0]),
      ),
      answer(
        '🎳',
        'Kegeln',
        ball('#1c7ed6', [0.8], [-0.45, 0.4, -0.2]),
        cyl('#ffffff', [0.25, 0.5, 1.1], [0.45, 0.55, 0.2]),
        ball('#e0233d', [0.38], [0.45, 1.2, 0.2]),
      ),
      answer(
        '🪁',
        'Drachen',
        box('#ffd43b', [0.9, 0.08, 0.9], [0, 0.4, 0.2], [0, UP / 2]),
        ...[0.55, 0.85].map((z) => box('#e0233d', [0.36, 0.08, 0.14], [0, 0.4, -z])),
      ),
      answer(
        '🧱',
        'Bauen',
        box('#e0233d', [0.6, 0.5, 0.6], [-0.35, 0.25, 0]),
        box('#1c7ed6', [0.6, 0.5, 0.6], [0.35, 0.25, 0]),
        box('#ffd43b', [0.6, 0.5, 0.6], [0, 0.75, 0]),
      ),
    ],
  },
  {
    text: 'Was gibt es zu trinken?',
    answers: [
      glass('🥛', 'Milch', '#ffffff', '#cfe6ee'),
      glass('🧃', 'Orangensaft', '#ff8c1a', '#ffd9a8'),
      glass('☕', 'Kakao', '#5b3418', '#e0233d'),
      glass('💧', 'Wasser', '#38b6e8', '#d6f1ff'),
    ],
  },
  {
    text: 'Wo schlafen wir heute?',
    answers: [
      answer(
        '⛺',
        'Zelt',
        cyl('#ff7a00', [0, 1.6, 1.1], [0, 0.55, 0]),
        box('#5b2a08', [0.4, 0.5, 0.1], [0, 0.3, -0.62], [0.55]),
      ),
      answer(
        '🏰',
        'Schloss',
        box('#c9ced6', [1, 0.7, 0.6], [0, 0.35, 0]),
        ...[-0.55, 0.55].flatMap((x) => [
          cyl('#aeb6c2', [0.4, 0.4, 1], [x, 0.5, 0]),
          cyl('#e0233d', [0, 0.55, 0.4], [x, 1.2, 0]),
        ]),
      ),
      answer(
        '🛏️',
        'Bett',
        box('#a0683f', [0.9, 0.3, 1.5], [0, 0.2, 0]),
        box('#4dabf7', [0.85, 0.2, 0.95], [0, 0.42, -0.25]),
        box('#ffffff', [0.7, 0.22, 0.35], [0, 0.45, 0.5]),
      ),
      answer(
        '🧊',
        'Iglu',
        ball('#e6f6fb', [1.5, 1.3, 1.5], [0, 0.1, 0.1]),
        cyl('#8fd3e8', [0.6, 0.6, 0.5], [0, 0.2, -0.75], [UP]),
      ),
    ],
  },
  {
    text: 'Was schenkst du mir?',
    answers: [
      answer(
        '🌼',
        'Blume',
        ...[0, 1, 2, 3, 4].map((n) =>
          ball(
            '#ffffff',
            [0.55, 0.2, 0.55],
            [Math.cos(n * 1.257) * 0.42, 0.4, 0.2 + Math.sin(n * 1.257) * 0.42],
          ),
        ),
        ball('#ffd43b', [0.45, 0.35, 0.45], [0, 0.45, 0.2]),
      ),
      answer(
        '🎁',
        'Päckchen',
        box('#7048e8', [1.1, 0.8, 1.1], [0, 0.4, 0]),
        box('#ffd43b', [0.2, 0.84, 1.14], [0, 0.4, 0]),
        box('#ffd43b', [1.14, 0.84, 0.2], [0, 0.4, 0]),
      ),
      answer(
        '🍪',
        'Keks',
        cyl('#c98b4f', [1.3, 1.3, 0.25], [0, 0.15, 0]),
        ...[0, 2.1, 4.2].map((a) =>
          ball('#5b3418', [0.26], [Math.cos(a) * 0.34, 0.28, Math.sin(a) * 0.34]),
        ),
      ),
      answer(
        '🪨',
        'Stein',
        ball('#8a94a6', [1.3, 0.9, 1.1], [0, 0.35, 0]),
        ball('#a3adbd', [0.7, 0.5, 0.6], [-0.3, 0.6, 0.1]),
      ),
    ],
  },
];
