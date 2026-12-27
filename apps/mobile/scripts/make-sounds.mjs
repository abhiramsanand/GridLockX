// Synthesises every sound effect, so none need licensing. Run: node scripts/make-sounds.mjs
import { writeFileSync } from 'node:fs';

const RATE = 22050;
const TAU = Math.PI * 2;
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;

/** Mixes voices, each [startSeconds, lengthSeconds, (t) => sample], then normalises to `level`. */
function render(name, seconds, level, voices) {
  const out = new Float64Array(Math.round(seconds * RATE));
  for (const [start, length, voice] of voices) {
    const from = Math.round(start * RATE);
    const n = Math.min(out.length - from, Math.round(length * RATE));
    for (let i = 0; i < n; i++) out[from + i] += voice(i / RATE) * Math.min(1, (n - i) / (RATE * 0.02));
  }
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const wav = Buffer.alloc(44 + out.length * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + out.length * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(out.length * 2, 40);
  out.forEach((v, i) => wav.writeInt16LE(Math.round((v / peak) * level * 32767), 44 + i * 2));
  writeFileSync(new URL(`../assets/sounds/${name}.wav`, import.meta.url), wav);
}

/** Chenda: a taut, fast-falling pitch with a stick click. */
const drum = (hz, amp = 1, decay = 16) => (t) =>
  amp * (Math.sin(TAU * (hz * t + (hz * 0.9 * (1 - Math.exp(-45 * t))) / 45)) * Math.exp(-decay * t) + 0.5 * noise() * Math.exp(-130 * t));
/** Temple bell: slightly inharmonic partials. */
const bell = (hz, amp = 1, decay = 4) => (t) =>
  amp * [[1, 1], [2.01, 0.5], [2.98, 0.28], [4.2, 0.14]].reduce((s, [k, a]) => s + a * Math.sin(TAU * hz * k * t) * Math.exp(-decay * k * 0.7 * t), 0);
/** Elathalam: bright hand cymbals. */
const cymbal = (amp = 1, decay = 5) => (t) =>
  amp * Math.exp(-decay * t) * (0.35 * noise() + 0.2 * [3127, 4211, 5333, 6571].reduce((s, f) => s + Math.sin(TAU * f * t), 0));
/** Kombu: a curved brass horn. */
const horn = (hz, amp = 1, length = 0.8) => (t) => {
  const shape = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, (length - t) / 0.2));
  const phase = hz * t + 0.12 * Math.sin(TAU * 5.5 * t);
  return amp * shape * [1, 2, 3, 4, 5, 6].reduce((s, k) => s + Math.sin(TAU * k * phase) / k, 0) * 0.5;
};
const [C5, E5, G5, C6, E6, G6] = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];

render('move', 0.16, 0.45, [[0, 0.16, drum(330, 1, 30)]]);
render('jump', 0.3, 0.55, [[0, 0.14, drum(300, 0.8, 28)], [0.12, 0.18, drum(450, 1, 24)]]);
render('block', 0.4, 0.75, [[0, 0.4, drum(110, 1, 11)], [0, 0.1, drum(240, 0.5, 40)]]);
render('error', 0.28, 0.4, [[0, 0.12, horn(150, 1, 0.12)], [0.14, 0.14, horn(120, 1, 0.14)]]);
render('turn', 0.6, 0.35, [[0, 0.6, bell(G5, 1, 6)]]);
render('home', 1.1, 0.6, [[0, 1, bell(C5)], [0.12, 0.95, bell(E5)], [0.24, 0.85, bell(G5)]]);
render('magnifico', 1.5, 0.75, [
  [0, 0.2, drum(220)], [0.11, 0.2, drum(260)], [0.22, 0.4, drum(150, 1.2, 9)], [0.22, 0.8, cymbal(0.5, 6)],
  [0.25, 1.2, bell(C6, 0.8)], [0.35, 1.1, bell(E6, 0.8)], [0.45, 1, bell(G6, 0.8, 3)],
]);
render('incrediblo', 2.7, 0.85, [
  ...Array.from({ length: 12 }, (_, i) => [0.055 * i, 0.2, drum(170 + i * 12, 0.3 + i * 0.07, 20)]),
  [0.7, 0.9, drum(75, 1.8, 5)], [0.7, 1.8, cymbal(1.1, 2.6)],
  [0.7, 1.5, horn(C5 / 2, 0.55, 1.5)], [0.7, 1.5, horn(G5 / 2, 0.45, 1.5)], [0.95, 1.25, horn(C5, 0.4, 1.25)],
  ...[C6, E6, G6, C6 * 2].map((f, i) => [0.95 + i * 0.12, 1.5, bell(f, 0.6, 2.5)]),
  [1.5, 0.3, drum(200)], [1.62, 0.3, drum(230)], [1.74, 0.7, drum(90, 1.5, 6)],
]);
render('win', 3, 0.8, [
  ...[0, 0.18, 0.36, 0.54, 0.63, 0.72, 0.9].map((s, i) => [s, 0.35, drum(i % 3 ? 220 : 120, 0.9, 12)]),
  [0, 0.45, horn(C5 / 2, 0.6, 0.45)], [0.45, 0.45, horn(E5 / 2, 0.6, 0.45)], [0.9, 1.6, horn(G5 / 2, 0.6, 1.6)], [0.9, 1.6, horn(C5, 0.45, 1.6)],
  [0.9, 2, cymbal(0.7, 2.4)], ...[C5, E5, G5, C6].map((f, i) => [0.9 + i * 0.13, 1.7, bell(f, 0.5, 2.5)]),
]);
