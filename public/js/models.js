// Pure logic behind every interactive. No DOM here, so Node can test it.
// Each model has init(cfg) -> state and met(cfg, state) -> has the goal been reached?

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

export const LIQUIDS = {
  oil: { name: 'Cooking oil', d: 0.92 },
  water: { name: 'Fresh water', d: 1.0 },
  brine: { name: 'Very salty water', d: 1.2 },
  honey: { name: 'Honey', d: 1.4 },
};
export const BULB_OHMS = 10;
export const SEGMENT_SECONDS = 2;

export const models = {
  // Bags of unknown weight x, plus unit weights, on a balance.
  scale: {
    init: (c) => ({ lx: c.lx, ln: c.ln, rx: c.rx, rn: c.rn }),
    weights: (c, s) => [s.lx * c.x + s.ln, s.rx * c.x + s.rn],
    level: (c, s) => s.lx * c.x + s.ln === s.rx * c.x + s.rn,
    can(s, op) {
      const all = [s.lx, s.ln, s.rx, s.rn];
      if (op === '-1') return s.ln > 0 && s.rn > 0;
      if (op === '-x') return s.lx > 0 && s.rx > 0;
      if (op === '-1L') return s.ln > 0;
      if (op === '-1R') return s.rn > 0;
      const k = Number(op.slice(1));
      return all.every((v) => v % k === 0) && all.some((v) => v > 0);
    },
    apply(s, op) {
      const { lx, ln, rx, rn } = s;
      if (op === '-1') return { lx, ln: ln - 1, rx, rn: rn - 1 };
      if (op === '-x') return { lx: lx - 1, ln, rx: rx - 1, rn };
      if (op === '-1L') return { ...s, ln: ln - 1 };
      if (op === '-1R') return { ...s, rn: rn - 1 };
      const k = Number(op.slice(1));
      return { lx: lx / k, ln: ln / k, rx: rx / k, rn: rn / k };
    },
    met(c, s) {
      const alone = (x1, n1, x2) => x1 === 1 && n1 === 0 && x2 === 0;
      return models.scale.level(c, s) && (alone(s.lx, s.ln, s.rx) || alone(s.rx, s.rn, s.lx));
    },
  },

  // y = ax + b with sliders.
  line: {
    init: (c) => ({ a: c.start?.a ?? 1, b: c.start?.b ?? 0 }),
    met: (c, s) => s.a === c.target.a && s.b === c.target.b,
  },

  chance: {
    init: () => ({ n: 0, counts: {} }),
    outcomes: (kind) =>
      kind === 'coin' ? ['Heads', 'Tails'] : Array.from({ length: 11 }, (_, i) => String(i + 2)),
    share(kind, o) {
      return kind === 'coin' ? 0.5 : (6 - Math.abs(7 - Number(o))) / 36;
    },
    draw(kind, rnd = Math.random) {
      const die = () => 1 + Math.floor(rnd() * 6);
      return kind === 'coin' ? (rnd() < 0.5 ? 'Heads' : 'Tails') : String(die() + die());
    },
    met: (c, s) => s.n >= c.need,
  },

  // Right-angled triangle with a square drawn on each side.
  triangle: {
    init: (c) => ({ a: c.start?.a ?? 3, b: c.start?.b ?? 4 }),
    met: (c, s) => s.a ** 2 + s.b ** 2 === c.goal ** 2,
  },

  // Three legs of a walk, each SEGMENT_SECONDS long.
  journey: {
    init: () => ({ v: [1, 1, 1] }),
    points(v) {
      const p = [0];
      v.forEach((x) => p.push(p.at(-1) + x * SEGMENT_SECONDS));
      return p;
    },
    met: (c, s) => s.v.every((v, i) => v === c.target[i]),
  },

  push: {
    init: (c) => ({ force: 20, friction: 10, mass: 10, ...c.start }),
    accel: (s) => Math.max(0, s.force - s.friction) / s.mass,
    met: (c, s) => near(models.push.accel(s), c.goal),
  },

  circuit: {
    init: (c) => ({ volts: 6, bulbs: 1, mode: c.mode ?? 'series' }),
    perBulb: (s) => s.volts / BULB_OHMS / (s.mode === 'series' ? s.bulbs : 1),
    total: (s) => models.circuit.perBulb(s) * (s.mode === 'series' ? 1 : s.bulbs),
    met(c, s) {
      if (c.goal.total !== undefined) return near(models.circuit.total(s), c.goal.total, 1e-6);
      return s.bulbs === c.goal.bulbs && s.mode === c.goal.mode;
    },
  },

  float: {
    init: (c) => ({ mass: 150, vol: 100, liquid: 'water', ...c.start }),
    density: (s) => s.mass / s.vol,
    // Fraction below the surface. At or above 1 it sinks.
    under: (s) => s.mass / s.vol / LIQUIDS[s.liquid].d,
    met(c, s) {
      const u = models.float.under(s);
      return c.goal === 'float' ? u < 1 : near(u, c.goal, 1e-6);
    },
  },

  atoms: {
    init: (c) => ({ k: [...c.left, ...c.right].map(() => 1) }),
    tally(c, s) {
      const count = (mols, off) => {
        const t = {};
        mols.forEach((m, i) =>
          Object.entries(m).forEach(([el, n]) => { t[el] = (t[el] ?? 0) + n * s.k[i + off]; }));
        return t;
      };
      return { left: count(c.left, 0), right: count(c.right, c.left.length) };
    },
    balanced(c, s) {
      const { left, right } = models.atoms.tally(c, s);
      return Object.keys(left).every((el) => left[el] === right[el]);
    },
    met: (c, s) => models.atoms.balanced(c, s) && s.k.reduce(gcd) === 1,
  },

  // Jumps along a number line. Moves are "+5", "-3" or "*-2".
  jumps: {
    LIMIT: 15,
    init: (c) => ({ at: c.start, path: [c.start] }),
    next: (at, mv) => (mv[0] === '*' ? at * Number(mv.slice(1)) : at + Number(mv)),
    can: (c, s, mv) => s.path.length <= c.jumps && Math.abs(models.jumps.next(s.at, mv)) <= models.jumps.LIMIT,
    apply(s, mv) { const at = models.jumps.next(s.at, mv); return { at, path: [...s.path, at] }; },
    met: (c, s) => s.at === c.target && s.path.length - 1 === c.jumps,
  },

  percent: {
    init: () => ({ pct: 50 }),
    met: (c, s) => near((c.total * s.pct) / 100, c.goal, 1e-6),
  },

  // A triangle set by its two base angles.
  corners: {
    init: () => ({ A: 50, B: 60 }),
    top: (s) => 180 - s.A - s.B,
    met: (c, s) => models.corners.top(s) === c.top && (!c.iso || s.A === s.B),
  },

  // Triangle on a fixed base whose top can slide sideways.
  shear: {
    init: () => ({ top: 2, h: 3 }),
    area: (c, s) => (c.base * s.h) / 2,
    met: (c, s) => models.shear.area(c, s) === c.goal,
  },

  states: {
    SUBSTANCES: [
      { id: 'water', name: 'Water', melt: 0, boil: 100 },
      { id: 'alcohol', name: 'Alcohol', melt: -114, boil: 78 },
      { id: 'nitrogen', name: 'Nitrogen', melt: -210, boil: -196 },
    ],
    init: () => ({ temp: 20 }),
    phase: (sub, t) => (t < sub.melt ? 'solid' : t < sub.boil ? 'liquid' : 'gas'),
    met: (c, s) => models.states.SUBSTANCES.every((u) => !c.want[u.id] || models.states.phase(u, s.temp) === c.want[u.id]),
  },

  // (x + a)(x + b) as the area of a rectangle.
  tiles: {
    init: () => ({ a: 1, b: 1 }),
    met: (c, s) => s.a + s.b === c.sum && s.a * s.b === c.product,
  },

  parabola: {
    init: (c) => (c.mode === 'roots' ? { r: 0, s: 2 } : { a: 1, p: 0, q: 0 }),
    y: (s, x) => ('r' in s ? (x - s.r) * (x - s.s) : s.a * (x - s.p) ** 2 + s.q),
    met: (c, s) => (c.mode === 'roots'
      ? s.r + s.s === c.target.r + c.target.s && s.r * s.s === c.target.r * c.target.s
      : ['a', 'p', 'q'].every((k) => s[k] === c.target[k])),
  },

  ramp: {
    init: () => ({ angle: 15 }),
    sides: (c, s) => ({ opp: c.hyp * Math.sin((s.angle * Math.PI) / 180), adj: c.hyp * Math.cos((s.angle * Math.PI) / 180) }),
    met: (c, s) => near(models.ramp.sides(c, s)[c.side], c.goal, 0.01),
  },

  wave: {
    init: () => ({ f: 2, amp: 4 }),
    met: (c, s) => s.f === c.target.f && s.amp === c.target.amp,
  },
};

// Accepts "2,5" and "2.5", surrounding spaces, and a unicode minus.
export function parseNumber(raw) {
  const s = String(raw).trim().replace(/\u2212/g, '-').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

export function isCorrect(step, given) {
  if (step.t === 'choice') return given === step.answer;
  if (step.t === 'number') return near(given, step.answer, step.tol ?? 1e-6);
  if (step.t === 'task') return models[step.w.type].met(step.w, given);
  return false;
}
export const isGraded = (step) => ['choice', 'number', 'task'].includes(step.t);
