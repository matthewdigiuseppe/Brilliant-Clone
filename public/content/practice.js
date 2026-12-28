// Endless practice. Each generator takes a random source and returns a `number` step.
const pick = (r, list) => list[Math.floor(r() * list.length)];
const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const round = (v, d = 2) => Number(v.toFixed(d));
const signed = (n) => (n < 0 ? `− ${-n}` : `+ ${n}`);
const minus = (n) => String(n).replace('-', '−');
const br = (n) => (n < 0 ? `(${minus(n)})` : String(n)); // negative numbers in brackets inside a sum
const q = (text, answer, why, extra = {}) => ({ t: 'number', text, answer, why, ...extra });

const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]];
const MOLECULES = [
  ['H~2~O', { hydrogen: 2, oxygen: 1 }], ['CO~2~', { carbon: 1, oxygen: 2 }], ['CH~4~', { carbon: 1, hydrogen: 4 }],
  ['NH~3~', { nitrogen: 1, hydrogen: 3 }], ['C~6~H~12~O~6~', { carbon: 6, hydrogen: 12, oxygen: 6 }], ['Fe~2~O~3~', { iron: 2, oxygen: 3 }],
];

export const skills = {
  'one-unknown': { title: 'Solve for x', make(r) {
    const a = int(r, 2, 9), x = int(r, -6, 12), b = int(r, 1, 15) * pick(r, [1, -1]);
    return q(`Solve ${a}*x* ${signed(b)} = ${minus(a * x + b)}.`, x,
      `${b > 0 ? 'Subtract' : 'Add'} ${Math.abs(b)} on both sides: ${a}*x* = ${minus(a * x)}. Divide by ${a}: *x* = ${minus(x)}.`, { label: 'x =' });
  } },
  'both-sides': { title: 'x on both sides', make(r) {
    const c = int(r, 1, 5), d = int(r, 2, 5), a = c + d, x = int(r, -5, 9), b = int(r, 1, 12);
    const e = d * x + b, cx = c === 1 ? '*x*' : `${c}*x*`;
    const right = e === 0 ? cx : `${cx} ${signed(e)}`;
    return q(`Solve ${a}*x* + ${b} = ${right}.`, x,
      `Remove ${cx} from both sides: ${d}*x* + ${b} = ${minus(e)}. Then ${d}*x* = ${minus(d * x)}, so *x* = ${minus(x)}.`, { label: 'x =' });
  } },
  slope: { title: 'Slope from two points', make(r) {
    const a = pick(r, [-4, -3, -2, -1, 1, 2, 3, 4, 5]), dx = int(r, 2, 5), x = int(r, -3, 4), y = int(r, -6, 8);
    return q(`A line goes through (${minus(x)}, ${minus(y)}) and (${minus(x + dx)}, ${minus(y + a * dx)}). What is its slope?`, a,
      `*y* changes by ${minus(a * dx)} while *x* goes up by ${dx}. ${minus(a * dx)} ÷ ${dx} = ${minus(a)}.`);
  } },
  crossing: { title: 'Where two lines meet', make(r) {
    const a = int(r, 3, 6), c = int(r, 1, a - 1), x = int(r, 1, 8), b = int(r, 0, 6), d = (a - c) * x + b;
    const cx = c === 1 ? '*x*' : `${c}*x*`, k = a - c;
    const left = b === 0 ? `${a}*x*` : `${a}*x* + ${b}`;
    return q(`At which *x* do *y* = ${left} and *y* = ${cx} + ${d} meet?`, x,
      `Set them equal and remove ${cx}: ${k === 1 ? '' : k}*x*${b ? ` + ${b}` : ''} = ${d}. So *x* = ${x}.`, { label: 'x =' });
  } },
  'percent-chance': { title: 'Chance as a percentage', make(r) {
    const total = pick(r, [10, 20, 25, 50]), red = int(r, 1, total - 2), blue = int(r, 1, total - red), other = total - red - blue;
    const not = r() < 0.4, hits = not ? total - red : red;
    const bag = `${red} red, ${blue} blue${other ? ` and ${other} green` : ''}`;
    return q(`A bag holds ${bag} marbles. You take one without looking. What is the chance it is ${not ? '**not** red' : 'red'}?`, (hits * 100) / total,
      `${hits} of the ${total} marbles count, and ${hits} ÷ ${total} = ${(hits * 100) / total}%.`, { unit: '%' });
  } },
  expected: { title: 'How many to expect', make(r) {
    const [what, n] = pick(r, [['a coin and count heads', 2], ['a die and count sixes', 6], ['a die and count results of 5 or 6', 3], ['a die and count even numbers', 2]]);
    const times = n * int(r, 4, 30), verb = what.startsWith('a coin') ? 'flip' : 'roll';
    return q(`You ${verb} ${what}, ${times} times in total. How many do you expect?`, times / n,
      `It happens 1 time in ${n} on average, and ${times} ÷ ${n} = ${times / n}.`);
  } },
  hypotenuse: { title: 'Missing side', make(r) {
    const [a, b, c] = pick(r, TRIPLES).map(((k) => (v) => v * k)(pick(r, [1, 1, 2, 3])));
    return r() < 0.5
      ? q(`A right triangle has short sides ${a} and ${b}. How long is the long side?`, c, `${a}^2^ + ${b}^2^ = ${a * a} + ${b * b} = ${c * c}, and √${c * c} = ${c}.`)
      : q(`A right triangle has long side ${c} and one short side ${a}. How long is the other short side?`, b, `${c}^2^ − ${a}^2^ = ${c * c} − ${a * a} = ${b * b}, and √${b * b} = ${b}.`);
  } },
  speed: { title: 'Speed, distance, time', make(r) {
    const v = int(r, 2, 30), t = pick(r, [4, 5, 8, 10, 12, 20]), d = v * t;
    return pick(r, [
      () => q(`Something covers ${d} m in ${t} s at a steady speed. How fast does it go?`, v, `${d} ÷ ${t} = ${v} m/s.`, { unit: 'm/s' }),
      () => q(`How far do you get in ${t} s at ${v} m/s?`, d, `${v} metres every second, ${t} times: ${d} m.`, { unit: 'm' }),
      () => q(`How long does it take to cover ${d} m at ${v} m/s?`, t, `${d} ÷ ${v} = ${t} s.`, { unit: 's' }),
    ])();
  } },
  force: { title: 'Net force', make(r) {
    const m = int(r, 2, 20), a = pick(r, [0.5, 1, 1.5, 2, 2.5, 3, 4]), fr = int(r, 2, 30), net = m * a;
    return q(`You push a ${m} kg crate with ${net + fr} N. Friction pushes back with ${fr} N. What is its acceleration?`, a,
      `Net force: ${net + fr} − ${fr} = ${net} N. Acceleration: ${net} ÷ ${m} = ${a} m/s².`, { unit: 'm/s²' });
  } },
  ohm: { title: 'Volts, amps, ohms', make(r) {
    const i = pick(r, [0.1, 0.2, 0.3, 0.5, 0.6, 1.5, 2]), R = pick(r, [10, 20, 30, 40, 50]), v = round(i * R);
    return pick(r, [
      () => q(`A ${v} V supply drives current through ${R} Ω. How much current flows?`, i, `${v} ÷ ${R} = ${i} A.`, { unit: 'A' }),
      () => q(`${i} A flows through ${R} Ω. What is the voltage?`, v, `${i} × ${R} = ${v} V.`, { unit: 'V' }),
      () => q(`A lamp on ${v} V draws ${i} A. What is its resistance?`, R, `${v} ÷ ${i} = ${R} Ω.`, { unit: 'Ω' }),
    ])();
  } },
  density: { title: 'Density', make(r) {
    const d = pick(r, [0.4, 0.6, 0.8, 0.9, 1.2, 1.5, 2.5, 2.7, 7.9]), v = 10 * int(r, 2, 20), m = round(d * v);
    return r() < 0.5
      ? q(`An object has a mass of ${m} g and a volume of ${v} cm³. What is its density?`, d, `${m} ÷ ${v} = ${d} g/cm³. In fresh water it would ${d < 1 ? 'float' : 'sink'}.`, { unit: 'g/cm³' })
      : q(`A material has a density of ${d} g/cm³. What is the mass of ${v} cm³ of it?`, m, `${d} × ${v} = ${m} g.`, { unit: 'g' });
  } },
  'count-atoms': { title: 'Count the atoms', make(r) {
    const [f, atoms] = pick(r, MOLECULES), k = int(r, 2, 7), [el, n] = pick(r, Object.entries(atoms));
    return q(`How many ${el} atoms are there in ${k} ${f}?`, k * n, `Each molecule (or unit) has ${n}, and there are ${k}: ${k} × ${n} = ${k * n}.`);
  } },
  mass: { title: 'Mass in reactions', make(r) {
    const a = int(r, 2, 40), b = int(r, 2, 60);
    return r() < 0.5
      ? q(`${a} g of one substance reacts completely with ${b} g of another. What is the total mass of the products?`, a + b, `No atoms are lost: ${a} + ${b} = ${a + b} g.`, { unit: 'g' })
      : q(`${a} g of a metal reacts with oxygen and forms ${a + b} g of oxide. How much oxygen did it take up?`, b, `The extra mass is oxygen: ${a + b} − ${a} = ${b} g.`, { unit: 'g' });
  } },

  integers: { title: 'Adding and subtracting negatives', make(r) {
    const a = int(r, -15, 12), b = int(r, 1, 15) * pick(r, [1, -1]), plus = r() < 0.5, ans = plus ? a + b : a - b;
    const same = (plus && b > 0) || (!plus && b < 0);
    return q(`${minus(a)} ${plus ? '+' : '−'} ${br(b)} = ?`, ans,
      `This is the same as ${minus(a)} ${same ? '+' : '−'} ${Math.abs(b)}: move ${Math.abs(b)} to the ${same ? 'right' : 'left'}, to ${minus(ans)}.`);
  } },
  order: { title: 'Order of operations', make(r) {
    const a = int(r, 5, 30), b = int(r, 2, 9), c = int(r, 2, 9), n = int(r, 2, 6);
    return pick(r, [
      () => q(`${a} − ${b} × ${c} = ?`, a - b * c, `First ${b} × ${c} = ${b * c}, then ${a} − ${b * c} = ${minus(a - b * c)}.`),
      () => q(`${b} × (${c} − ${a}) = ?`, b * (c - a), `Brackets first: ${c} − ${a} = ${minus(c - a)}. Then ${b} × ${br(c - a)} = ${minus(b * (c - a))}.`),
      () => q(`${a} + (−${n})^2^ = ?`, a + n * n, `(−${n})^2^ = (−${n}) × (−${n}) = ${n * n}, and ${a} + ${n * n} = ${a + n * n}.`),
      () => q(`${a} − ${b * c} ÷ ${c} = ?`, a - b, `First ${b * c} ÷ ${c} = ${b}, then ${a} − ${b} = ${minus(a - b)}.`),
    ])();
  } },
  'fraction-of': { title: 'Fraction of an amount', make(r) {
    const d = pick(r, [3, 4, 5, 6, 8]), n = int(r, 1, d - 1), k = int(r, 3, 20);
    return r() < 0.6
      ? q(`What is ${n}/${d} of ${d * k}?`, n * k, `1/${d} of ${d * k} is ${k}, and ${n} × ${k} = ${n * k}.`)
      : q(`${n}/${d} of a number is ${n * k}. What is the number?`, d * k, `1/${d} is ${n * k} ÷ ${n} = ${k}, so the whole is ${d} × ${k} = ${d * k}.`);
  } },
  'percent-of': { title: 'Percentages', make(r) {
    const p = pick(r, [5, 10, 15, 20, 25, 30, 40, 60, 75]), t = 20 * int(r, 2, 25), part = (t * p) / 100;
    return r() < 0.5
      ? q(`What is ${p}% of ${t}?`, part, `1% of ${t} is ${t / 100}, and ${p} × ${t / 100} = ${part}.`)
      : q(`${part} out of ${t}: what percentage is that?`, p, `${part} ÷ ${t} = ${p / 100}, which is ${p}%.`, { unit: '%' });
  } },
  'percent-change': { title: 'Percent up and down', make(r) {
    const p = pick(r, [10, 20, 25, 30, 40, 50]), old = 20 * int(r, 1, 15), up = r() < 0.4, f = up ? 100 + p : 100 - p, now = (old * f) / 100;
    return r() < 0.5
      ? q(`Something costs €${old} and gets ${p}% ${up ? 'more expensive' : 'cheaper'}. What is the new price?`, now, `The new price is ${f}% of the old one: ${old} × ${f / 100} = ${now}.`, { unit: 'euros' })
      : q(`After a price ${up ? 'rise' : 'cut'} of ${p}%, something costs €${now}. What did it cost before?`, old, `€${now} is ${f}% of the old price: ${now} ÷ ${f / 100} = ${old}.`, { unit: 'euros' });
  } },
  angle: { title: 'Missing angle', make(r) {
    const a = int(r, 20, 90), b = int(r, 20, 80), top = 2 * int(r, 10, 70);
    return r() < 0.5
      ? q(`Two angles of a triangle are ${a}° and ${b}°. How big is the third?`, 180 - a - b, `180 − ${a} − ${b} = ${180 - a - b}.`, { unit: '°' })
      : q(`The top angle of an isosceles triangle is ${top}°. How big is each of the two equal angles?`, (180 - top) / 2, `180 − ${top} = ${180 - top}, shared by two: ${(180 - top) / 2}.`, { unit: '°' });
  } },
  area: { title: 'Area', make(r) {
    const b = int(r, 3, 15), h = 2 * int(r, 1, 8), c = b + int(r, 1, 8);
    return pick(r, [
      () => q(`A triangle has base ${b} cm and height ${h} cm. What is its area?`, (b * h) / 2, `${b} × ${h} ÷ 2 = ${(b * h) / 2}.`, { unit: 'cm²' }),
      () => q(`A triangle has area ${(b * h) / 2} cm² and base ${b} cm. What is its height?`, h, `The rectangle around it is ${b * h} cm², and ${b * h} ÷ ${b} = ${h}.`, { unit: 'cm' }),
      () => q(`A trapezium has parallel sides ${b} cm and ${c} cm, and height ${h} cm. What is its area?`, ((b + c) * h) / 2, `(${b} + ${c}) × ${h} ÷ 2 = ${((b + c) * h) / 2}.`, { unit: 'cm²' }),
    ])();
  } },
  pattern: { title: 'Patterns', make(r) {
    const a = int(r, 2, 9), b = int(r, 1, 9), n = int(r, 10, 40), seq = [1, 2, 3, 4].map((k) => a * k + b).join(', ');
    return r() < 0.5
      ? q(`${seq}, … What is number ${n} in this row?`, a * n + b, `It grows by ${a}, so the formula is ${a}*n* + ${b}. For *n* = ${n} that is ${a * n + b}.`)
      : q(`${seq}, … At which position does ${a * n + b} appear?`, n, `The formula is ${a}*n* + ${b}. From ${a}*n* = ${a * n} you get *n* = ${n}.`, { label: 'n =' });
  } },
  mixing: { title: 'Mixing water', make(r) {
    const k = int(r, 1, 4), m = pick(r, [100, 150, 200]), cold = 5 * int(r, 1, 6), rise = 5 * int(r, 1, 3), hot = cold + rise * (k + 1);
    return q(`You mix ${m} g of water at ${hot} °C with ${k * m} g at ${cold} °C. What temperature do you get?`, cold + rise,
      `Average ${k + 1} equal portions: one of ${hot}° and ${k} of ${cold}°. That is ${hot + k * cold} ÷ ${k + 1} = ${cold + rise} °C.`, { unit: '°C' });
  } },
  expand: { title: 'Expanding brackets', make(r) {
    const nz = () => int(r, 1, 9) * pick(r, [1, 1, -1]), a = nz(), b = nz(), mid = r() < 0.5;
    return q(`(*x* ${signed(a)})(*x* ${signed(b)}) = *x*^2^ + *bx* + *c*. What is *${mid ? 'b' : 'c'}*?`, mid ? a + b : a * b,
      mid ? `Add the two numbers: ${minus(a)} + ${br(b)} = ${minus(a + b)}.` : `Multiply the two numbers: ${minus(a)} × ${br(b)} = ${minus(a * b)}.`, { label: mid ? 'b =' : 'c =' });
  } },
  factor: { title: 'Solving by factoring', make(r) {
    const lo = int(r, -9, 7), hi = lo + int(r, 1, 9), b = -(lo + hi), c = lo * hi;
    const mid = b === 0 ? '' : ` ${b < 0 ? '−' : '+'} ${Math.abs(b) === 1 ? '' : Math.abs(b)}*x*`, end = c === 0 ? '' : ` ${signed(c)}`;
    const f = (root) => (root === 0 ? '*x*' : `(*x* ${signed(-root)})`);
    return q(`Solve *x*^2^${mid}${end} = 0. What is the **larger** solution?`, hi, `It factors as ${f(lo)}${f(hi)} = 0, so *x* = ${minus(lo)} or *x* = ${minus(hi)}.`, { label: 'x =' });
  } },
  vertex: { title: 'Top of a parabola', make(r) {
    const p = int(r, -6, 8), gap = int(r, 1, 5), qv = int(r, -9, 9);
    return r() < 0.5
      ? q(`A parabola crosses the *x*-axis at ${minus(p - gap)} and ${minus(p + gap)}. At which *x* is its top?`, p, `Halfway: ${minus(p - gap)} + ${br(p + gap)} = ${minus(2 * p)}, and half of that is ${minus(p)}.`, { label: 'x =' })
      : q(`What is the lowest value of *y* = (*x* ${signed(-(p || 1))})^2^ ${signed(qv || 2)}?`, qv || 2, `The square is 0 at best, at *x* = ${minus(p || 1)}. Then *y* = ${minus(qv || 2)}.`, { label: 'y =' });
  } },
  quadratic: { title: 'The abc formula', make(r) {
    // Roots 1/a-style: (a x - m)(x - n) = a x^2 - (a n + m) x + m n
    const a = pick(r, [2, 4, 5]), m = int(r, 1, 4), n = int(r, 2, 7), b = -(a * n + m), c = m * n, D = b * b - 4 * a * c, root = Math.sqrt(D);
    return r() < 0.4
      ? q(`What is the discriminant of ${a}*x*^2^ ${signed(b)}*x* + ${c} = 0?`, D, `${-b}^2^ − 4 × ${a} × ${c} = ${b * b} − ${4 * a * c} = ${D}.`, { label: 'D =' })
      : q(`Solve ${a}*x*^2^ ${signed(b)}*x* + ${c} = 0. What is the **larger** solution?`, n, `*D* = ${D}, and √*D* = ${root}. So *x* = (${-b} ± ${root}) ÷ ${2 * a}: ${n} or ${m / a}.`, { label: 'x =' });
  } },
  'trig-side': { title: 'Find a side with sin, cos, tan', make(r) {
    const deg = int(r, 15, 75), L = int(r, 5, 40), fn = pick(r, ['sin', 'cos', 'tan']), v = L * Math[fn]((deg * Math.PI) / 180);
    const [have, want] = { sin: ['long side', 'side opposite the angle'], cos: ['long side', 'side next to the angle'], tan: ['short side next to the angle', 'side opposite the angle'] }[fn];
    return q(`In a right triangle, one angle is ${deg}° and the ${have} is ${L} cm. How long is the ${want}? One decimal.`, round(v, 1),
      `${L} × ${fn} ${deg}° ≈ ${round(v, 1)}.`, { unit: 'cm', tol: 0.051 });
  } },
  'trig-angle': { title: 'Find an angle', make(r) {
    const c = int(r, 8, 30), a = int(r, 2, c - 2), fn = pick(r, ['sin', 'cos', 'tan']), v = (Math[`a${fn}`](a / c) * 180) / Math.PI;
    const what = { sin: `side opposite it is ${a} and the long side is ${c}`, cos: `side next to it is ${a} and the long side is ${c}`, tan: `side opposite it is ${a} and the short side next to it is ${c}` }[fn];
    return q(`For an angle in a right triangle, the ${what}. How big is the angle? Round to a whole number.`, Math.round(v),
      `${fn}^−1^(${a} ÷ ${c}) ≈ ${round(v, 1)}°.`, { unit: '°', tol: 0.51 });
  } },
  frequency: { title: 'Frequency and wavelength', make(r) {
    const f = pick(r, [100, 200, 250, 400, 500, 1000]), n = int(r, 2, 20), lam = pick(r, [0.1, 0.2, 0.5, 2, 4]);
    return pick(r, [
      () => q(`Something vibrates ${n} times in ${round(n / f, 4)} s. What is the frequency?`, f, `${n} ÷ ${round(n / f, 4)} = ${f} Hz.`, { unit: 'Hz' }),
      () => q(`How long does one vibration of a ${f} Hz tone take, in milliseconds?`, 1000 / f, `1000 ÷ ${f} = ${1000 / f} ms.`, { unit: 'ms' }),
      () => q(`Sound travels at 340 m/s. A tone has a wavelength of ${lam} m. What is its frequency?`, round(340 / lam), `340 ÷ ${lam} = ${round(340 / lam)} Hz.`, { unit: 'Hz' }),
    ])();
  } },
  echo: { title: 'Echoes', make(r) {
    const [where, v] = pick(r, [['air (340 m/s)', 340], ['sea water (1500 m/s)', 1500]]), t = pick(r, [0.2, 0.4, 0.6, 1, 1.2, 2, 3]), d = round((v * t) / 2);
    return r() < 0.6
      ? q(`An echo in ${where} comes back after ${t} s. How far away is the object?`, d, `There and back is ${v} × ${t} = ${round(v * t)} m, so one way is ${d} m.`, { unit: 'm' })
      : q(`An object is ${d} m away in ${where}. After how many seconds do you hear the echo?`, t, `The sound travels 2 × ${d} = ${2 * d} m, and ${2 * d} ÷ ${v} = ${t} s.`, { unit: 's' });
  } },
};
