import { svg } from './dom.js';
// Course pictures. Flat shapes on the course's colour field: ink, paper and one accent.
const I = '#1c1b3a', P = '#fffdf6', R = '#e8452f', B = '#2456c8', G = '#1f7a4d', Y = '#ffc629';
const dot = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const line = (d, c = I, w = 5) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fill = (d, f) => `<path d="${d}" fill="${f}"/>`;
const box = (x, y, w, h, f, r = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
const axes = line('M34 20V122H178', I, 4);

const ART = {
  scale: line('M40 62L160 46', I, 7) + fill('M100 54L122 128H78Z', I) + fill('M22 62h38c0 20-38 20-38 0Z', B) + fill('M142 46h38c0 20-38 20-38 0Z', B)
    + fill('M28 58c0-10 6-14 8-20h10c2 6 8 10 8 20Z', R) + line('M35 38h12', I, 4) + box(146, 28, 14, 14, P, 2) + box(162, 28, 14, 14, P, 2) + box(154, 13, 14, 14, P, 2),
  line: axes + line('M42 112L166 30', R, 7) + [[60, 100], [101, 73], [142, 46]].map(([x, y]) => dot(x, y, 8, P) + dot(x, y, 4, I)).join(''),
  dice: `<g transform="rotate(-12 72 78)">${box(38, 44, 66, 66, P, 12)}${[[54, 60], [71, 77], [88, 94]].map(([x, y]) => dot(x, y, 6, I)).join('')}</g>`
    + `<g transform="rotate(14 138 66)">${box(108, 38, 58, 58, B, 11)}${[[122, 52], [152, 52], [122, 82], [152, 82]].map(([x, y]) => dot(x, y, 5, P)).join('')}</g>`,
  triangle: fill('M70 96h40v40h-40Z', B) + fill('M30 56h40v40h-40Z', P) + fill('M70 56L110 96L150 56L110 16Z', R) + fill('M70 56V96H110Z', I),
  motion: line('M16 122H184', I, 5) + line('M22 74h30M14 90h26M28 106h16', P, 5) + line('M76 104l22-36h36l18 36M98 68l20 36l16-36M92 58h14M134 68l-4-14h12', I, 5)
    + dot(76, 104, 17, 'none') + `<circle cx="76" cy="104" r="17" fill="none" stroke="${B}" stroke-width="6"/><circle cx="152" cy="104" r="17" fill="none" stroke="${B}" stroke-width="6"/>`,
  circuit: line('M60 112H34V44H76M124 44H166V112H92', I, 5) + line('M64 98v28M88 104v16', I, 7) + dot(100, 42, 25, P) + line('M90 48l6-14l6 14l6-14', R, 4) + box(90, 64, 20, 10, I, 3) + line('M100 6v5M66 18l5 5M134 18l-5 5', I, 4),
  boat: fill('M0 88q25-10 50 0t50 0t50 0t50 0V140H0Z', B) + fill('M38 72H162L144 104H58Z', I) + box(80, 46, 44, 26, P, 3) + box(98, 24, 14, 22, R, 2) + dot(92, 59, 4, I) + dot(110, 59, 4, I) + line('M0 104q25-10 50 0t50 0t50 0t50 0', P, 4),
  atoms: line('M66 82L104 58L142 84', I, 8) + dot(104, 56, 28, R) + dot(62, 86, 18, P) + dot(146, 88, 18, P) + dot(96, 48, 7, '#ff9a86') + dot(56, 80, 5, '#fff'),
  thermo: box(84, 12, 30, 92, P, 15) + dot(99, 108, 25, P) + dot(99, 108, 17, R) + box(94, 56, 10, 50, R, 4) + line('M126 28h14M126 48h22M126 68h14M126 88h22', I, 4) + line('M44 40v36M28 49l32 18M60 49L28 67', B, 5),
  pie: dot(94, 72, 52, P) + fill('M94 72V20A52 52 0 0 1 139 98Z', B) + `<g transform="translate(12 -6)">${fill('M94 72L139 98A52 52 0 0 1 94 124Z', Y)}</g>` + line('M94 72V20M94 72L139 98M94 72V124', I, 4),
  angle: fill('M24 116L176 116L70 26Z', P) + line('M24 116H176L70 26Z', I, 6) + fill('M24 116L41 82A38 38 0 0 1 62 116Z', R) + fill('M176 116L150 94A34 34 0 0 0 142 116Z', B),
  flask: fill('M84 18h32v36l38 66q4 10-8 10H54q-12 0-8-10l38-66Z', P) + fill('M66 86h68l20 34q4 10-8 10H54q-12 0-8-10Z', R) + line('M78 18h44', I, 7) + [[88, 106, 6], [112, 98, 4], [120, 116, 5]].map((c) => dot(...c, P)).join('') + line('M96 72q-6-8 0-14', I, 4),
  tiles: box(44, 18, 66, 66, B, 3) + box(114, 18, 40, 66, P, 3) + box(44, 88, 66, 34, P, 3) + box(114, 88, 40, 34, Y, 3) + line('M36 18v104M44 130h110', I, 4),
  wave: line('M12 72C24 20 38 20 50 72S76 124 88 72S114 20 126 72S152 124 164 72S182 40 190 46', I, 7) + dot(50, 72, 8, R) + dot(126, 72, 8, R) + line('M54 72h68', P, 4),
  parabola: line('M12 122H188', I, 5) + line('M32 120Q100-70 168 120', P, 6) + dot(100, 25, 13, R) + dot(58, 62, 8, '#ff9a86') + dot(142, 62, 8, '#ff9a86') + line('M100 46V118', I, 3),
  ramp: fill('M22 118H172V34Z', P) + line('M22 118H172V34Z', I, 6) + line('M156 118v-16h16', I, 4) + fill('M22 118L62 96A46 46 0 0 1 68 118Z', B) + dot(116, 50, 15, R),
};
export const art = (name) => svg(ART[name], '0 0 200 140', '', 'art');
export const logo = () => svg(`<path d="M6 34Q20-8 34 34" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="20" cy="13" r="6" fill="${R}"/>`, '0 0 40 40', '', 'logo');
