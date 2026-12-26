/**
 * Stimmen der vier Figuren (CHAOS-266): keine Aufnahmen, sondern aus Formeln erzeugt. Jede Figur
 * hat Kehle (Tonlage, Klangfarbe) und Mund (Formanten je Vokal), jeder Laut ist eine kurze Folge
 * von Silben mit Tonhöhenverlauf. `sounds.ts` ruft das für Quellen `synth:<figur>/<laut>/<nr>` auf.
 */

const RATE = 44_100;

type Vowel = 'a' | 'e' | 'i' | 'o' | 'u' | 'ö';
/** Drei Formanten (Hz) je Vokal, für eine mittlere Stimme. */
const VOWELS: Readonly<Record<Vowel, readonly [number, number, number]>> = {
  a: [800, 1250, 2700],
  e: [470, 1950, 2700],
  i: [300, 2250, 3000],
  o: [470, 850, 2600],
  u: [320, 700, 2400],
  ö: [420, 1450, 2300],
};

interface Syllable {
  /** Dauer und Pause danach (s). */
  readonly s: number;
  readonly gap?: number;
  /** Tonhöhe am Anfang, in der Mitte und am Ende, als Vielfaches der Grundlage. */
  readonly pitch: readonly [number, number, number];
  readonly from: Vowel;
  readonly to?: Vowel;
  readonly gain?: number;
}

interface Throat {
  /** Grundlage der Tonhöhe (Hz) und Größe des Mundes (Faktor auf die Formanten). */
  readonly base: number;
  readonly mouth: number;
  /** Anteil Rauschen (Hauch) und Rauheit (Knarren, 0…1). */
  readonly breath: number;
  readonly rough: number;
  readonly vibratoHz: number;
  readonly vibrato: number;
  /** Blechstimme: Tonstufen und Ringmodulation. */
  readonly metal?: boolean;
}

const THROATS: Readonly<Record<string, Throat>> = {
  robot: { base: 210, mouth: 1.05, breath: 0.02, rough: 0, vibratoHz: 0, vibrato: 0, metal: true },
  cactus: { base: 98, mouth: 0.84, breath: 0.1, rough: 0.55, vibratoHz: 5, vibrato: 0.015 },
  raccoon: { base: 330, mouth: 1.35, breath: 0.16, rough: 0.35, vibratoHz: 17, vibrato: 0.06 },
  sock: { base: 440, mouth: 1.25, breath: 0.05, rough: 0, vibratoHz: 8, vibrato: 0.035 },
};

/** Laute je Figur: Jubel, Jammern, Aufschrei; je zwei Fassungen. */
const LINES: Readonly<Record<string, Readonly<Record<string, readonly (readonly Syllable[])[]>>>> =
  {
    robot: {
      cheer: [
        [
          { s: 0.1, gap: 0.03, pitch: [1, 1, 1], from: 'i' },
          { s: 0.1, gap: 0.03, pitch: [1.26, 1.26, 1.26], from: 'i' },
          { s: 0.34, pitch: [1.5, 2, 2], from: 'i', to: 'a' },
        ],
        [
          { s: 0.16, gap: 0.03, pitch: [1.5, 1.5, 1], from: 'u', to: 'i' },
          { s: 0.36, pitch: [1.5, 2.25, 2], from: 'u', to: 'i' },
        ],
      ],
      sad: [
        [
          { s: 0.24, gap: 0.05, pitch: [1.2, 1.1, 1], from: 'o' },
          { s: 0.5, pitch: [0.95, 0.75, 0.5], from: 'o', to: 'u' },
        ],
        [{ s: 0.75, pitch: [1.4, 0.9, 0.45], from: 'e', to: 'u' }],
      ],
      ouch: [
        [{ s: 0.26, pitch: [2.4, 1.8, 0.9], from: 'a', to: 'u' }],
        [
          { s: 0.09, gap: 0.02, pitch: [2, 2, 2], from: 'i' },
          { s: 0.18, pitch: [1.5, 1.1, 0.8], from: 'ö', to: 'u' },
        ],
      ],
    },
    cactus: {
      cheer: [
        [
          { s: 0.16, gap: 0.05, pitch: [1.1, 1.3, 1.1], from: 'o' },
          { s: 0.16, gap: 0.05, pitch: [1.2, 1.4, 1.15], from: 'o' },
          { s: 0.34, pitch: [1.3, 1.6, 1.1], from: 'o', to: 'a' },
        ],
        [
          { s: 0.14, gap: 0.03, pitch: [1, 1.2, 1.3], from: 'o' },
          { s: 0.5, pitch: [1.4, 1.8, 1.4], from: 'e', to: 'e' },
        ],
      ],
      sad: [
        [{ s: 0.8, pitch: [1.35, 1.05, 0.7], from: 'o', to: 'u' }],
        [
          { s: 0.3, gap: 0.06, pitch: [1.2, 1.1, 0.9], from: 'ö' },
          { s: 0.45, pitch: [1, 0.85, 0.65], from: 'o', to: 'u' },
        ],
      ],
      ouch: [
        [{ s: 0.32, pitch: [1.5, 2, 1.1], from: 'a', to: 'u' }],
        [{ s: 0.28, pitch: [1.9, 1.6, 1], from: 'o', to: 'a' }],
      ],
    },
    raccoon: {
      cheer: [
        [
          { s: 0.08, gap: 0.035, pitch: [1.2, 1.35, 1.2], from: 'i' },
          { s: 0.08, gap: 0.035, pitch: [1.3, 1.5, 1.3], from: 'i' },
          { s: 0.08, gap: 0.035, pitch: [1.4, 1.6, 1.4], from: 'i' },
          { s: 0.26, pitch: [1.5, 1.9, 1.5], from: 'i', to: 'e' },
        ],
        [
          { s: 0.1, gap: 0.03, pitch: [1.6, 1.4, 1.2], from: 'e' },
          { s: 0.1, gap: 0.03, pitch: [1.7, 1.5, 1.3], from: 'e' },
          { s: 0.3, pitch: [1.4, 1.8, 2], from: 'a', to: 'i' },
        ],
      ],
      sad: [
        [
          { s: 0.2, gap: 0.05, pitch: [1.3, 1.2, 1], from: 'i', to: 'e' },
          { s: 0.45, pitch: [1.15, 0.95, 0.7], from: 'i', to: 'ö' },
        ],
        [{ s: 0.65, pitch: [1.1, 1.35, 0.7], from: 'u', to: 'i' }],
      ],
      ouch: [
        [{ s: 0.24, pitch: [1.6, 2.3, 1.5], from: 'i', to: 'a' }],
        [
          { s: 0.08, gap: 0.02, pitch: [2, 2.2, 2], from: 'a' },
          { s: 0.16, pitch: [2.1, 1.7, 1.2], from: 'a', to: 'e' },
        ],
      ],
    },
    sock: {
      cheer: [
        [
          { s: 0.14, gap: 0.02, pitch: [0.9, 1.1, 1.3], from: 'i' },
          { s: 0.42, pitch: [1.3, 1.9, 1.7], from: 'i', to: 'i' },
        ],
        [
          { s: 0.16, gap: 0.02, pitch: [1.1, 1, 0.9], from: 'u' },
          { s: 0.4, pitch: [1, 1.7, 2], from: 'u', to: 'i' },
        ],
      ],
      sad: [
        [{ s: 0.7, pitch: [1.4, 1.1, 0.6], from: 'i', to: 'u' }],
        [
          { s: 0.18, gap: 0.05, pitch: [1.1, 1.05, 1], from: 'u' },
          { s: 0.18, gap: 0.05, pitch: [1, 0.95, 0.9], from: 'u' },
          { s: 0.32, pitch: [0.9, 0.8, 0.6], from: 'u' },
        ],
      ],
      ouch: [
        [{ s: 0.24, pitch: [1.2, 2, 1.7], from: 'i', to: 'i' }],
        [{ s: 0.28, pitch: [2, 1.5, 1], from: 'a', to: 'u' }],
      ],
    },
  };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Bandpass zweiter Ordnung, Frequenz je Abtastwert veränderbar. */
function resonator() {
  let y1 = 0;
  let y2 = 0;
  return (x: number, freq: number, width: number) => {
    const r = Math.exp((-Math.PI * width) / RATE);
    const y = (1 - r) * x + 2 * r * Math.cos((2 * Math.PI * freq) / RATE) * y1 - r * r * y2;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Ein Laut als Abtastwerte (mono, 44,1 kHz, Spitze 0,9). */
export function synthesizeVoice(spec: string): Float32Array {
  const [who = '', mood = '', nr = '1'] = spec.split('/');
  const throat = THROATS[who];
  const syllables = LINES[who]?.[mood]?.[Number(nr) - 1];
  if (!throat || !syllables) throw new Error(`synth:${spec}: unbekannte Stimme`);
  const total = syllables.reduce((sum, part) => sum + part.s + (part.gap ?? 0), 0) + 0.05;
  const out = new Float32Array(Math.ceil(total * RATE));
  // Fester Startwert: dieselbe Datei bei jedem Import.
  let noiseState = 0x1234_5678 ^ (spec.length * 7919);
  const noise = () => {
    noiseState ^= noiseState << 13;
    noiseState ^= noiseState >>> 17;
    noiseState ^= noiseState << 5;
    return (noiseState | 0) / 0x8000_0000;
  };
  const formants = [resonator(), resonator(), resonator()] as const;
  let phase = 0;
  let creak = 1;
  let start = 0;
  let lowpass = 0;
  for (const part of syllables) {
    const from = VOWELS[part.from];
    const to = VOWELS[part.to ?? part.from];
    const count = Math.floor(part.s * RATE);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const time = (start + i) / RATE;
      const [p0, p1, p2] = part.pitch;
      let pitch = t < 0.5 ? mix(p0, p1, t * 2) : mix(p1, p2, t * 2 - 1);
      // Blech spricht in Halbtonstufen.
      if (throat.metal) pitch = 2 ** (Math.round(Math.log2(pitch) * 12) / 12);
      pitch *= 1 + throat.vibrato * Math.sin(2 * Math.PI * throat.vibratoHz * time);
      phase += (throat.base * pitch) / RATE;
      if (phase >= 1) {
        phase -= 1;
        // Knarren: jeder Stimmbandschlag anders laut.
        creak = 1 - throat.rough * Math.abs(noise()) * 0.8;
      }
      // Stimmbänder: weicher Puls; der Roboter summt mit einem Rechteck.
      const pulse = throat.metal ? (phase < 0.5 ? 0.6 : -0.6) : (1 - phase) ** 2 * 2 - 0.66;
      lowpass += 0.55 * (pulse * creak + noise() * throat.breath - lowpass);
      let voice = 0;
      for (const [k, filter] of formants.entries()) {
        const freq = mix(from[k] ?? 0, to[k] ?? 0, t) * throat.mouth;
        voice += filter(lowpass, freq, 70 + k * 45) * ([1, 0.75, 0.4][k] ?? 0);
      }
      voice += lowpass * 0.06;
      if (throat.metal) voice *= 0.7 + 0.3 * Math.tanh(3 * Math.sin(2 * Math.PI * 62 * time));
      const attack = Math.min(1, i / (0.012 * RATE));
      const release = Math.min(1, (count - i) / (0.05 * RATE));
      out[start + i] = voice * attack * release * (part.gain ?? 1);
    }
    start += count + Math.floor((part.gap ?? 0) * RATE);
  }
  const peak = out.reduce((max, value) => Math.max(max, Math.abs(value)), 0) || 1;
  return out.map((value) => (value / peak) * 0.9);
}

/** Dasselbe als WAV (32 Bit Gleitkomma) für ffmpeg. */
export function voiceWav(spec: string): Buffer {
  const samples = synthesizeVoice(spec);
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(3, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(32, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
