import { h, svg, show } from './dom.js';
import { models, LIQUIDS, SEGMENT_SECONDS } from './models.js';

// Every widget: (cfg, api) -> element. api.set(state) stores the state and redraws.
const T = (x, y, s, extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" ${extra}>${s}</text>`;
const seq = (lo, hi, st = 1) => Array.from({ length: Math.round((hi - lo) / st) + 1 }, (_, i) => lo + i * st);
const n1 = (v) => v.toFixed(1);
let uid = 0;

function slider(name, lo, hi, step, get, set, fmt = show) {
  const id = `s${uid++}`;
  const out = h('output', { for: id });
  const input = h('input', { type: 'range', id, min: String(lo), max: String(hi), step: String(step), oninput: () => set(Number(input.value)) });
  const el = h('div', { class: 'slider' }, h('label', { for: id }, name), input, out);
  el.sync = () => { input.value = get(); out.textContent = fmt(get()); input.setAttribute('aria-valuetext', out.textContent); };
  return el;
}
function choices(name, list, get, set) {
  const btns = list.map(([v, label]) => h('button', { type: 'button', class: 'chip', onclick: () => set(v) }, label));
  const el = h('div', { class: 'picker', role: 'group', 'aria-label': name }, h('span', {}, name), btns);
  el.sync = () => btns.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === get())));
  return el;
}

// Ties state, picture and controls together.
export function mountWidget(cfg, onChange) {
  const m = models[cfg.type];
  let state = m.init(cfg), locked = false;
  const stage = h('div', { class: 'stage' }), note = h('p', { class: 'readout', 'aria-live': 'polite' });
  const api = {
    get: () => state,
    set(next) { if (locked) return; state = next; draw(); onChange(state); },
    patch: (p) => api.set({ ...state, ...p }),
  };
  const w = widgets[cfg.type](cfg, api, m);
  const controls = h('div', { class: 'controls' }, w.controls);
  function draw() {
    const { art, box, label, text } = w.draw(state);
    stage.replaceChildren(svg(art, box, label));
    note.textContent = text ?? '';
    controls.querySelectorAll('.slider,.picker,.moves').forEach((c) => c.sync?.());
  }
  draw();
  const el = h('div', { class: 'widget' }, stage, note, controls);
  el.lock = () => { locked = true; controls.querySelectorAll('button,input').forEach((b) => { if (!b.dataset.free) b.disabled = true; }); };
  el.state = () => state;
  return el;
}

// Buttons that apply a move, with undo and restart.
function moves(list, api, start, can, apply) {
  const past = [];
  const btns = list.map(([op, label]) => h('button', { type: 'button', class: 'chip', onclick: () => { past.push(api.get()); api.set(apply(api.get(), op)); } }, label));
  const undo = h('button', { type: 'button', class: 'chip quiet', onclick: () => api.set(past.pop()) }, 'Undo');
  const reset = h('button', { type: 'button', class: 'chip quiet', onclick: () => { past.length = 0; api.set(start()); } }, 'Start over');
  const el = h('div', { class: 'moves' }, btns, undo, reset);
  el.sync = () => { btns.forEach((b, i) => { b.disabled = !can(api.get(), list[i][0]); }); undo.disabled = reset.disabled = !past.length; };
  return el;
}

// Shared coordinate grid.
function plane(x0, x1, y0, y1, W = 420, H = 320, every = 1) {
  const X = (x) => 30 + ((x - x0) / (x1 - x0)) * (W - 45), Y = (y) => H - 24 - ((y - y0) / (y1 - y0)) * (H - 40);
  let g = '';
  for (const x of seq(x0, x1)) g += `<path class="grid" d="M${X(x)} ${Y(y0)}V${Y(y1)}"/>${x ? T(X(x), Y(0) + 15, show(x), 'class="tick"') : ''}`;
  for (const y of seq(Math.ceil(y0 / every) * every, y1, every)) g += `<path class="grid" d="M${X(x0)} ${Y(y)}H${X(x1)}"/>${y ? T(X(0) - 11, Y(y) + 4, show(y), 'class="tick"') : ''}`;
  g += `<path class="axis" d="M${X(x0)} ${Y(0)}H${X(x1)}M${X(0)} ${Y(y0)}V${Y(y1)}"/>`;
  const id = `clip${uid++}`;
  return { X, Y, box: `0 0 ${W} ${H}`,
    wrap: (inner) => `<clipPath id="${id}"><rect x="${X(x0)}" y="${Y(y1)}" width="${X(x1) - X(x0)}" height="${Y(y0) - Y(y1)}"/></clipPath>${g}<g clip-path="url(#${id})">${inner}</g>`,
    curve: (f, cls) => `<path class="${cls}" d="M${seq(0, 120).map((i) => { const x = x0 + ((x1 - x0) * i) / 120; return `${n1(X(x))} ${n1(Y(f(x)))}`; }).join('L')}"/>` };
}

const COLOUR = { H: ['#fffdf6', '#1c1b3a', 11], O: ['#e8452f', '#fff', 15], C: ['#34344e', '#fff', 15], N: ['#2456c8', '#fff', 15], Fe: ['#c07a2c', '#fff', 17] };
const sub = (f) => Object.entries(f).map(([e, n]) => e + (n > 1 ? String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d]) : '')).join('');
function molecule(f, cx, cy) {
  const atoms = Object.entries(f).flatMap(([e, n]) => Array(n).fill(e)).sort((a, b) => COLOUR[b][2] - COLOUR[a][2] || (a === 'C' ? -1 : 0));
  const centre = atoms.length > 2 && f[atoms[0]] === 1;
  // Fe2O3 and similar: a ring. Otherwise one atom in the middle with the rest around it.
  const ring = centre ? atoms.slice(1) : atoms;
  const mid = centre ? `<circle cx="${cx}" cy="${cy}" r="${COLOUR[atoms[0]][2]}" fill="${COLOUR[atoms[0]][0]}" class="atom"/>${T(cx, cy + 4, atoms[0], `class="el ${atoms[0] === "H" ? "k" : "w"}"`)}` : '';
  const R = atoms.length === 1 ? 0 : atoms.length === 2 ? 11 : 24;
  const flat = centre && f.O === 2 && f.C === 1, bent = centre && f.O === 1 && f.H === 2;
  return ring.map((e, i) => {
    const a = bent ? [2.5, 0.64][i] : (i / ring.length) * 2 * Math.PI + (flat || ring.length === 2 ? 0 : -Math.PI / 2);
    const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    return `<circle cx="${n1(x)}" cy="${n1(y)}" r="${COLOUR[e][2]}" fill="${COLOUR[e][0]}" class="atom"/>${T(n1(x), n1(y + 4), e, `class="el ${e === "H" ? "k" : "w"}"`)}`;
  }).join('') + mid;
}

const widgets = {
  scale(c, api, m) {
    const label = { '-1': 'Remove 1 from both sides', '-x': 'Remove a bag from both sides', '-1L': 'Remove 1 from the left only', '-1R': 'Remove 1 from the right only', '/2': 'Halve both sides', '/3': 'Take a third of both sides' };
    const pile = (x, n, cx, y) => {
      let s = '', col = 0;
      for (let i = 0; i < x; i++, col++) s += `<g transform="translate(${cx - 78 + (col % 4) * 38} ${y})"><path class="bag" d="M2 0q-6-20 9-30h12q15 10 9 30Z"/><path class="tie" d="M10-30h14"/>${T(17, -8, 'x', 'class="on-bag"')}</g>`;
      const left = cx - 78 + x * 38 + (x ? 4 : 0), per = Math.max(2, Math.floor((cx + 78 - left) / 21));
      for (let i = 0; i < n; i++) s += `<rect class="unit" x="${left + (i % per) * 21}" y="${y - 19 - Math.floor(i / per) * 21}" width="18" height="18" rx="3"/>`;
      return s;
    };
    const side = (x, n) => [x ? `${x > 1 ? x : ''}x` : '', n ? String(n) : ''].filter(Boolean).join(' + ') || '0';
    return {
      controls: [moves(c.ops.map((o) => [o, label[o]]), api, () => m.init(c), m.can, m.apply)],
      draw(s) {
        const [L, R] = m.weights(c, s), tilt = Math.max(-9, Math.min(9, (R - L) * 2.5)), dy = Math.sin((tilt * Math.PI) / 180) * 120;
        const pan = (cx, d, body) => `<path class="string" d="M${cx} ${82 + d}L${cx - 82} ${172 + d}M${cx} ${82 + d}L${cx + 82} ${172 + d}"/>${body}<path class="pan" d="M${cx - 92} ${172 + d}h184q-10 20-40 20h-104q-30 0-40-20Z"/>`;
        return { box: '0 20 480 240', label: `Balance: ${side(s.lx, s.ln)} on the left, ${side(s.rx, s.rn)} on the right`,
          art: `<path class="stand" d="M240 74l14 170h-28Z"/><path class="stand" d="M170 244h140v10h-140Z"/><path class="beam" d="M120 ${82 - dy}L360 ${82 + dy}"/><circle class="pivot" cx="240" cy="82" r="9"/>`
            + pan(120, -dy, pile(s.lx, s.ln, 120, 171 - dy)) + pan(360, dy, pile(s.rx, s.rn, 360, 171 + dy)),
          text: m.level(c, s) ? `Level: ${side(s.lx, s.ln)} = ${side(s.rx, s.rn)}` : `Not level: the ${L > R ? 'left' : 'right'} side is heavier. Use undo.` };
      },
    };
  },

  jumps(c, api, m) {
    const X = (v) => 240 + v * 15;
    const name = (mv) => (mv[0] === '*' ? `× ${show(Number(mv.slice(1)))}` : mv.replace('-', '−'));
    return {
      controls: [moves(c.moves.map((mv) => [mv, name(mv)]), api, () => m.init(c), (s, mv) => m.can(c, s, mv), m.apply)],
      draw(s) {
        const arcs = s.path.slice(1).map((b, i) => { const a = s.path[i], x1 = X(a), x2 = X(b), hgt = 24 + Math.abs(b - a) * 5; return `<path class="arc${b < a ? ' back' : ''}" d="M${x1} 128Q${(x1 + x2) / 2} ${128 - hgt * 1.4} ${x2} 128"/>`; }).join('');
        const ticks = seq(-15, 15).map((v) => `<path class="axis" d="M${X(v)} ${v % 5 ? 126 : 121}V${v % 5 ? 134 : 139}"/>${v % 5 && v !== c.target ? '' : T(X(v), 156, show(v), v === c.target ? 'class="goal-text"' : '')}`).join('');
        const used = s.path.length - 1;
        return { box: '0 10 480 165', label: `Number line. You are at ${s.at}. The target is ${c.target}.`,
          art: `<path class="axis" d="M8 130H472"/>${ticks}<path class="flag" d="M${X(c.target)} 118v-30l18 8l-18 8"/>${arcs}<circle class="you" cx="${X(s.at)}" cy="130" r="8"/>`,
          text: `You are at ${show(s.at)}. Moves used: ${used} of ${c.jumps}.` };
      },
    };
  },

  percent(c, api) {
    return {
      controls: [slider('Percentage', 0, c.max, 5, () => api.get().pct, (pct) => api.patch({ pct }), (v) => `${v}%`)],
      draw(s) {
        const u = 440 / c.max, part = (c.total * s.pct) / 100;
        return { box: '0 0 480 130', label: `${s.pct}% of ${c.total} is ${part}`,
          art: `<rect class="track" x="20" y="42" width="${100 * u}" height="44" rx="4"/><rect class="fill" x="20" y="42" width="${s.pct * u}" height="44" rx="4"/>`
            + seq(0, c.max, 10).map((p) => `<path class="grid strong" d="M${20 + p * u} 86v7"/>`).join('')
            + seq(0, c.max, c.max > 100 ? 50 : 25).map((p) => T(20 + p * u, 110, `${p}%`)).join('') + T(Math.min(440, Math.max(40, 20 + s.pct * u)), 32, show(part), 'class="big"'),
          text: `${s.pct}% of ${c.total} = ${show(part)}` };
      },
    };
  },

  corners(c, api, m) {
    const set = (k, o) => (v) => { const s = api.get(); api.set({ ...s, [k]: Math.min(v, 170 - s[o]) }); };
    return {
      controls: [slider('Left angle', 10, 120, 5, () => api.get().A, set('A', 'B'), (v) => `${v}°`), slider('Right angle', 10, 120, 5, () => api.get().B, set('B', 'A'), (v) => `${v}°`)],
      draw(s) {
        const r = Math.PI / 180, C = m.top(s), b = Math.sin(s.B * r) / Math.sin(C * r); // side from A to the top, base = 1
        let pts = [[0, 0], [1, 0], [b * Math.cos(s.A * r), b * Math.sin(s.A * r)]];
        const xs = pts.map((p) => p[0]), lo = Math.min(...xs), k = Math.min(380 / (Math.max(...xs) - lo), 200 / pts[2][1]), w = (Math.max(...xs) - lo) * k;
        pts = pts.map(([x, y]) => [240 - w / 2 + (x - lo) * k, 245 - y * k]);
        const mid = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
        const lab = (p, t, big) => { const d = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1; return T(n1(p[0] + ((p[0] - mid[0]) / d) * 24), n1(p[1] + ((p[1] - mid[1]) / d) * 18 + 6), t, big ? 'class="big"' : ''); };
        return { box: '0 0 480 285', label: `Triangle with angles ${s.A}, ${s.B} and ${C} degrees`,
          art: `<path class="shape" d="M${pts.map((p) => p.map(n1).join(' ')).join('L')}Z"/>${lab(pts[0], `${s.A}°`)}${lab(pts[1], `${s.B}°`)}${lab(pts[2], `${C}°`, true)}`,
          text: `${s.A}° + ${s.B}° + ${C}° = 180°` };
      },
    };
  },

  shear(c, api, m) {
    return {
      controls: [slider('Slide the top', -4, 12, 1, () => api.get().top, (top) => api.patch({ top })), slider('Height', 1, 6, 1, () => api.get().h, (hh) => api.patch({ h: hh }), (v) => `${v} cm`)],
      draw(s) {
        const X = (v) => 120 + v * 28, y0 = 210, tx = X(s.top), ty = y0 - s.h * 30;
        return { box: '0 10 480 230', label: `Triangle with base ${c.base} and height ${s.h}`,
          art: seq(-4, 12).map((v) => `<path class="grid" d="M${X(v)} 20V${y0}"/>`).join('') + seq(0, 6).map((v) => `<path class="grid" d="M${X(-4)} ${y0 - v * 30}H${X(12)}"/>`).join('')
            + `<path class="shape" d="M${X(0)} ${y0}H${X(c.base)}L${tx} ${ty}Z"/><path class="dash" d="M${tx} ${ty}V${y0}"/><circle class="you" cx="${tx}" cy="${ty}" r="7"/>${T(X(c.base / 2), y0 + 20, `${c.base} cm`)}`,
          text: `Base ${c.base} cm, height ${s.h} cm, area ${show(m.area(c, s))} cm²` };
      },
    };
  },

  states(c, api, m) {
    // Fixed scatter, so the particles do not jump about while you slide.
    const rnd = seq(0, 39).map((i) => [(i * 0.7549 + 0.3) % 1, (i * 0.5698 + 0.1) % 1]);
    return {
      controls: [slider('Temperature', -220, 140, 1, () => api.get().temp, (temp) => api.patch({ temp }), (v) => `${show(v)} °C`)],
      draw(s) {
        const phases = m.SUBSTANCES.map((u) => m.phase(u, s.temp));
        return { box: '0 0 480 200', label: m.SUBSTANCES.map((u, i) => `${u.name}: ${phases[i]}`).join(', '),
          art: m.SUBSTANCES.map((u, i) => {
            const x = 15 + i * 155, p = phases[i];
            const at = (k) => p === 'solid' ? [x + 32 + (k % 6) * 15, 138 - Math.floor(k / 6) * 15] : p === 'liquid' ? [x + 14 + rnd[k][0] * 112, 100 + rnd[k][1] * 38] : [x + 12 + rnd[k][0] * 116, 28 + rnd[k][1] * 108];
            return `<path class="jar" d="M${x} 18V148H${x + 140}V18"/>` + seq(0, p === 'gas' ? 9 : 23).map((k) => { const [a, b] = at(k); return `<circle class="particle p${i}" cx="${n1(a)}" cy="${n1(b)}" r="6.5"/>`; }).join('') + T(x + 70, 170, u.name, 'class="big small"') + T(x + 70, 190, p);
          }).join(''),
          text: m.SUBSTANCES.map((u) => `${u.name} melts at ${show(u.melt)} °C, boils at ${show(u.boil)} °C`).join('. ') + '.' };
      },
    };
  },

  line(c, api) {
    const p = plane(-2, 8, -3, 12);
    return {
      controls: [slider('a (slope)', -3, 4, 1, () => api.get().a, (a) => api.patch({ a })), slider('b (start)', -3, 8, 1, () => api.get().b, (b) => api.patch({ b }))],
      draw(s) {
        const f = (l) => (x) => l.a * x + l.b;
        const inner = (c.fixed ? p.curve(f(c.fixed), 'fixed') : '') + (c.dots ? '' : p.curve(f(c.target), 'target')) + p.curve(f(s), 'mine') + (c.dots ?? []).map(([x, y]) => `<circle class="dot" cx="${p.X(x)}" cy="${p.Y(y)}" r="7"/>`).join('');
        const eq = `y = ${s.a === 0 ? '' : s.a === 1 ? 'x' : s.a === -1 ? '−x' : `${show(s.a)}x`}${s.b || !s.a ? (s.a ? (s.b < 0 ? ` − ${-s.b}` : ` + ${s.b}`) : show(s.b)) : ''}`;
        return { box: p.box, label: `Graph of ${eq}`, art: p.wrap(inner), text: `Your line: ${eq}` };
      },
    };
  },

  chance(c, api, m) {
    const outs = m.outcomes(c.kind), unit = c.kind === 'coin' ? 'Flip' : 'Roll';
    const run = (k) => { const s = api.get(), counts = { ...s.counts }; for (let i = 0; i < k; i++) { const o = m.draw(c.kind); counts[o] = (counts[o] ?? 0) + 1; } api.set({ n: s.n + k, counts }); };
    return {
      controls: [h('div', { class: 'moves' }, [1, 10, 100].map((k) => h('button', { type: 'button', class: 'chip', onclick: () => run(k) }, `${unit} ${k}×`)), h('button', { type: 'button', class: 'chip quiet', onclick: () => api.set(m.init()) }, 'Start over'))],
      draw(s) {
        const w = 440 / outs.length, share = (o) => (s.n ? (s.counts[o] ?? 0) / s.n : 0), top = c.kind === 'coin' ? 1 : Math.max(0.25, ...outs.map(share));
        const Y = (v) => 195 - (v / top) * 160;
        return { box: '0 0 480 225', label: s.n ? `Results after ${s.n}` : 'No results yet',
          art: `<path class="axis" d="M20 195H460"/>` + outs.map((o, i) => { const x = 20 + i * w, v = share(o); return `<rect class="bar" x="${x + w * 0.14}" y="${Y(v)}" width="${w * 0.72}" height="${195 - Y(v)}"/><path class="expect" d="M${x + w * 0.06} ${Y(m.share(c.kind, o))}h${w * 0.88}"/>${T(x + w / 2, 214, o)}${s.n ? T(x + w / 2, 18, `${(v * 100).toFixed(c.kind === 'coin' ? 1 : 0)}%`, 'class="tick"') : ''}`; }).join(''),
          text: `${s.n} ${c.kind === 'coin' ? 'flips' : 'rolls'} so far${s.n < c.need ? `, ${c.need - s.n} to go` : ''}. The short lines show the long-run prediction.` };
      },
    };
  },

  triangle(c, api) {
    return {
      controls: [slider('Side a', 1, 12, 1, () => api.get().a, (a) => api.patch({ a })), slider('Side b', 1, 12, 1, () => api.get().b, (b) => api.patch({ b }))],
      draw(s) {
        const { a, b } = s, k = 300 / (a + b + Math.max(a, b)), c2 = a * a + b * b;
        // Right angle at the origin, a upwards, b to the right. The big square sits on the slanted side.
        const P = (x, y) => [150 + (x - b / 2) * k + 60, 180 - (y - a / 2) * k + 10];
        const poly = (pts, cls) => `<path class="${cls}" d="M${pts.map((q) => P(...q).map(n1).join(' ')).join('L')}Z"/>`;
        const at = (x, y, t, cls = 'big') => { const [u, v] = P(x, y); return T(n1(u), n1(v + 6), t, `class="${cls} on-tone"`); };
        const pts = [[-a, 0], [b, -b], [a + b, b], [a, a + b], [0, 0]].map((q) => P(...q)), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        const x0 = Math.min(...xs) - 12, y0 = Math.min(...ys) - 12, W = Math.max(...xs) - x0 + 12, H = Math.max(...ys) - y0 + 12, side = Math.max(W, H);
        return { box: [x0 - (side * 1.35 - W) / 2, y0 - (side - H) / 2, side * 1.35, side].map(n1).join(' '), label: `Squares of ${a * a}, ${b * b} and ${c2}`,
          art: poly([[0, 0], [0, a], [-a, a], [-a, 0]], 'sq sky') + poly([[0, 0], [b, 0], [b, -b], [0, -b]], 'sq sun') + poly([[b, 0], [0, a], [a, a + b], [a + b, b]], 'sq coral') + poly([[0, 0], [b, 0], [0, a]], 'tri')
            + at(-a / 2, a / 2, a * a) + at(b / 2, -b / 2, b * b) + at((a + b) / 2, (a + b) / 2, c2),
          text: `${a * a} + ${b * b} = ${c2}. Long side = √${c2} ${Number.isInteger(Math.sqrt(c2)) ? '=' : '≈'} ${Math.sqrt(c2).toFixed(Number.isInteger(Math.sqrt(c2)) ? 0 : 2)}` };
      },
    };
  },

  journey(c, api, m) {
    const p = plane(0, 6, -6, 18, 420, 270, 6);
    let raf;
    const play = h('button', { type: 'button', class: 'chip', onclick: () => {
      cancelAnimationFrame(raf);
      const t0 = performance.now(), root = play.closest('.widget');
      const tick = (now) => {
        const t = Math.min(6, (now - t0) / 500), pts = m.points(api.get().v), i = Math.min(2, Math.floor(t / SEGMENT_SECONDS)), d = pts[i] + (t - i * SEGMENT_SECONDS) * api.get().v[i];
        root.querySelector('.walker')?.setAttribute('transform', `translate(${30 + (d + 18) * 10} 0)`);
        root.querySelector('.now')?.setAttribute('transform', `translate(${p.X(t)} ${p.Y(d)})`);
        if (t < 6 && root.isConnected) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } }, 'Play');
    play.dataset.free = '1';
    return {
      controls: [...[0, 1, 2].map((i) => slider(`${i * 2}–${i * 2 + 2} s`, -3, 3, 1, () => api.get().v[i], (x) => api.set({ v: api.get().v.map((o, j) => (j === i ? x : o)) }), (v) => `${show(v)} m/s`)), h('div', { class: 'moves' }, play)],
      draw(s) {
        cancelAnimationFrame(raf);
        const path = (v, cls) => `<path class="${cls}" d="M${m.points(v).map((d, i) => `${p.X(i * 2)} ${p.Y(d)}`).join('L')}"/>`;
        return { box: '0 0 420 345', label: `Distance–time graph with speeds ${s.v.join(', ')} metres per second`,
          art: p.wrap(path(c.target, 'target') + path(s.v, 'mine') + `<circle class="you now" r="7" transform="translate(${p.X(0)} ${p.Y(0)})"/>`) + T(330, 12, 'metres from home, against seconds', 'class="tick"')
            + `<path class="axis" d="M20 330H410"/><path class="house" d="M198 330v-20l12-12l12 12v20Z"/><g class="walker" transform="translate(210 0)"><circle class="you" cx="0" cy="294" r="6"/><path class="body" d="M0 300v15M0 315l-6 15M0 315l6 15M-7 306h14"/></g>`,
          text: `After 6 seconds: ${show(m.points(s.v).at(-1))} m from home` };
      },
    };
  },

  push(c, api, m) {
    return {
      controls: [slider('Your push', 0, 100, 10, () => api.get().force, (force) => api.patch({ force }), (v) => `${v} N`), slider('Friction', 0, 40, 10, () => api.get().friction, (friction) => api.patch({ friction }), (v) => `${v} N`), slider('Mass', 5, 30, 5, () => api.get().mass, (mass) => api.patch({ mass }), (v) => `${v} kg`)],
      draw(s) {
        const a = m.accel(s), size = 44 + s.mass * 1.6, x = 215, y = 150;
        const arrow = (x1, len, dir, cls, t) => len ? `<path class="${cls}" d="M${x1} ${y - size / 2}h${dir * len}"/><path class="${cls} head" d="M${x1 + dir * len} ${y - size / 2 - 9}l${dir * 15} 9l${dir * -15} 9Z"/>${T(x1 + dir * Math.max(26, len / 2), y - size / 2 - 14, t)}` : '';
        return { box: '0 20 480 180', label: `Sled of ${s.mass} kg, push ${s.force} newton, friction ${s.friction} newton`,
          art: `<path class="axis" d="M10 ${y + 14}H470"/><rect class="crate" x="${x - size / 2}" y="${y - size}" width="${size}" height="${size}" rx="5"/><path class="body" d="M${x - size / 2 - 8} ${y + 8}h${size + 22}q8 0 8-8M${x - size / 3} ${y}v8M${x + size / 3} ${y}v8"/>${T(x, y - size / 2 + 6, `${s.mass} kg`, 'class="on-tone"')}`
            + arrow(x + size / 2 + 4, s.force * 1.5, 1, 'f-push', `${s.force} N`) + arrow(x - size / 2 - 4, Math.min(s.friction, 40) * 1.5, -1, 'f-fric', `${s.friction} N`),
          text: `Net force ${Math.max(0, s.force - s.friction)} N. Every second it gains ${show(Math.round(a * 100) / 100)} m/s.${s.force <= s.friction ? ' From standstill it does not move.' : ''}` };
      },
    };
  },

  circuit(c, api, m) {
    return {
      controls: [choices('Battery', [3, 6, 9, 12].map((v) => [v, `${v} V`]), () => api.get().volts, (volts) => api.patch({ volts })), choices('Bulbs', [1, 2, 3].map((v) => [v, String(v)]), () => api.get().bulbs, (bulbs) => api.patch({ bulbs }))],
      draw(s) {
        const i = m.perBulb(s), glow = Math.min(1, i / 1.0), series = s.mode === 'series';
        const bulb = (x, y) => `<circle class="halo" cx="${x}" cy="${y}" r="${n1(22 + 24 * glow)}" opacity="${(0.12 + 0.55 * glow).toFixed(2)}"/><circle class="bulb" cx="${x}" cy="${y}" r="19"/><path class="wire thin" d="M${x - 9} ${y + 6}l6-13l6 13l6-13"/>`;
        const spots = seq(1, s.bulbs).map((k) => (series ? [70 + (340 * k) / (s.bulbs + 1), 50] : [160 + k * 80, 125]));
        const wires = series ? 'M70 105V50H410V200H70V145' : `M70 105V50H${spots.at(-1)[0]}M70 145V200H${spots.at(-1)[0]}` + spots.map(([x]) => `M${x} 50V200`).join('');
        return { box: '0 -5 480 225', label: `${s.bulbs} bulbs in ${series ? 'one loop' : 'separate branches'} on ${s.volts} volts`,
          art: `<path class="wire" d="${wires}"/><path class="wire" d="M48 105h44"/><path class="wire fat" d="M58 145h24"/>${T(26, 131, `${s.volts} V`)}${spots.map((q) => bulb(...q)).join('')}`,
          text: `Each bulb is 10 Ω and carries ${show(i)} A. The battery delivers ${show(m.total(s))} A in total.` };
      },
    };
  },

  float(c, api, m) {
    return {
      controls: c.fixed ? [choices('Liquid', Object.entries(LIQUIDS).map(([k, l]) => [k, l.name]), () => api.get().liquid, (liquid) => api.patch({ liquid }))]
        : [slider('Mass', 10, 300, 10, () => api.get().mass, (mass) => api.patch({ mass }), (v) => `${v} g`), slider('Volume', 50, 300, 10, () => api.get().vol, (vol) => api.patch({ vol }), (v) => `${v} cm³`)],
      draw(s) {
        const u = m.under(s), a = 16 * Math.cbrt(s.vol), surf = 95, y = u >= 1 ? (u > 1 ? 235 - a : surf) : surf - a * (1 - u), L = LIQUIDS[s.liquid];
        return { box: '60 -25 360 280', label: `A block of density ${show(m.density(s))} in ${L.name}`,
          art: `<path class="liquid ${s.liquid}" d="M90 ${surf}H390V240H90Z"/><rect class="crate" x="${n1(240 - a / 2)}" y="${n1(y)}" width="${n1(a)}" height="${n1(a)}" rx="4"/><path class="liquid over ${s.liquid}" d="M90 ${surf}H390V240H90Z"/><path class="jar" d="M90 60V240H390V60"/>`,
          text: `${s.mass} g ÷ ${s.vol} cm³ = ${show(Math.round(m.density(s) * 100) / 100)} g/cm³. ${L.name}: ${L.d} g/cm³. ${u > 1 ? 'It sinks.' : u === 1 ? 'It hovers.' : `It floats, ${Math.round(u * 100)}% under.`}` };
      },
    };
  },

  atoms(c, api, m) {
    const mols = [...c.left, ...c.right];
    const step = (i, d) => () => { const k = [...api.get().k]; k[i] = Math.max(1, Math.min(6, k[i] + d)); api.set({ k }); };
    const outs = mols.map(() => h('output', {}));
    const el = h('div', { class: 'moves mols' }, mols.map((f, i) => [i === c.left.length ? h('span', { class: 'arrow', 'aria-label': 'makes' }, '→') : i ? h('span', { class: 'arrow' }, '+') : null,
      h('div', { class: 'stepper', role: 'group', 'aria-label': `Number of ${sub(f)}` }, h('button', { type: 'button', 'aria-label': `One ${sub(f)} less`, onclick: step(i, -1) }, '−'), outs[i], h('button', { type: 'button', 'aria-label': `One ${sub(f)} more`, onclick: step(i, 1) }, '+'))]));
    el.sync = () => outs.forEach((o, i) => { o.textContent = `${api.get().k[i]} ${sub(mols[i])}`; });
    return {
      controls: [el],
      draw(s) {
        const t = m.tally(c, s);
        const area = (from, to, x0) => { const list = mols.slice(from, to).flatMap((f, j) => Array(s.k[from + j]).fill(f)); return list.map((f, i) => molecule(f, x0 + 38 + (i % 3) * 74, 42 + Math.floor(i / 3) * 76)).join(''); };
        const rows = Math.ceil(Math.max(s.k.slice(0, c.left.length).reduce((a, b) => a + b), s.k.slice(c.left.length).reduce((a, b) => a + b)) / 3), H = Math.max(2, rows) * 76 + 10;
        const els = Object.keys(t.left);
        return { box: `0 0 480 ${H}`, label: 'Molecules before and after the reaction',
          art: `<rect class="half" x="2" y="2" width="224" height="${H - 4}" rx="8"/><rect class="half" x="254" y="2" width="224" height="${H - 4}" rx="8"/>${T(240, H / 2 + 6, '→', 'class="big"')}${area(0, c.left.length, 2)}${area(c.left.length, mols.length, 254)}`,
          text: els.map((e) => `${e}: ${t.left[e]} ${t.left[e] === t.right[e] ? '=' : '≠'} ${t.right[e]}`).join('     ') + (m.balanced(c, s) && !m.met(c, s) ? '     Balanced, but smaller numbers are possible.' : '') };
      },
    };
  },

  tiles(c, api) {
    return {
      controls: [slider('a', 1, 7, 1, () => api.get().a, (a) => api.patch({ a })), slider('b', 1, 7, 1, () => api.get().b, (b) => api.patch({ b }))],
      draw(s) {
        const x = 110, u = 17, ox = 60, oy = 32, { a, b } = s;
        const R = (X, Y, w, hh, cls, t) => `<rect class="sq ${cls}" x="${X}" y="${Y}" width="${w}" height="${hh}"/>${T(X + w / 2, Y + hh / 2 + 6, t, 'class="on-tone"')}`;
        const co = (n) => (n === 1 ? '' : n);
        return { box: '20 0 300 275', label: `Rectangle with sides x + ${a} and x + ${b}`,
          art: R(ox, oy, x, x, 'sky', 'x²') + R(ox + x, oy, a * u, x, 'sun', `${co(a)}x`) + R(ox, oy + x, x, b * u, 'sun', `${co(b)}x`) + R(ox + x, oy + x, a * u, b * u, 'coral', a * b)
            + T(ox + x / 2, 22, 'x') + T(ox + x + (a * u) / 2, 22, a) + T(45, oy + x / 2 + 5, 'x') + T(45, oy + x + (b * u) / 2 + 5, b),
          text: `(x + ${a})(x + ${b}) = x² + ${co(a + b)}x + ${a * b}` };
      },
    };
  },

  parabola(c, api, m) {
    const roots = c.mode === 'roots', p = plane(-4, 8, -8, 10, 420, 330, 2);
    const AS = [-2, -1, -0.5, 0.5, 1, 2];
    const sg = (n) => (n < 0 ? `− ${show(-n)}` : `+ ${show(n)}`);
    return {
      controls: roots ? ['r', 's'].map((k) => slider(k, -4, 6, 1, () => api.get()[k], (v) => api.patch({ [k]: v })))
        : [slider('a', 0, 5, 1, () => AS.indexOf(api.get().a), (i) => api.patch({ a: AS[i] }), (i) => show(AS[i])), slider('p', -4, 6, 1, () => api.get().p, (v) => api.patch({ p: v })), slider('q', -4, 8, 1, () => api.get().q, (v) => api.patch({ q: v }))],
      draw(s) {
        const f = (z) => (z ? `(x ${sg(-z)})` : 'x');
        const co = s.a === 1 ? '' : s.a === -1 ? '−' : show(s.a ?? 1);
        const eq = roots ? `y = ${s.r === s.s ? `${f(s.r)}²` : f(s.r) + f(s.s)}` : `y = ${co}${f(s.p)}²${s.q ? ` ${sg(s.q)}` : ''}`;
        const marks = roots ? [[s.r, 0], [s.s, 0]] : [[s.p, s.q]];
        return { box: p.box, label: `Graph of ${eq}`, art: p.wrap(p.curve((x) => m.y(c.target, x), 'target') + p.curve((x) => m.y(s, x), 'mine') + marks.map(([x, y]) => `<circle class="you" cx="${p.X(x)}" cy="${p.Y(y)}" r="6"/>`).join('')), text: `Your curve: ${eq}` };
      },
    };
  },

  ramp(c, api, m) {
    return {
      controls: [slider('Angle', 5, 85, 1, () => api.get().angle, (angle) => api.patch({ angle }), (v) => `${v}°`)],
      draw(s) {
        const { opp, adj } = m.sides(c, s), k = 24, x0 = 70, y0 = 262, x1 = x0 + adj * k, y1 = y0 - opp * k, r = (s.angle * Math.PI) / 180;
        return { box: '0 0 420 290', label: `Ramp of ${c.hyp} metres at ${s.angle} degrees`,
          art: `<path class="grid strong" d="M${x0} ${y0 - 240}A240 240 0 0 1 ${x0 + 240} ${y0}"/><path class="shape" d="M${x0} ${y0}H${n1(x1)}V${n1(y1)}Z"/><path class="mine" d="M${x0} ${y0}L${n1(x1)} ${n1(y1)}"/><path class="axis" d="M${x0 + 40} ${y0}A40 40 0 0 0 ${n1(x0 + 40 * Math.cos(r))} ${n1(y0 - 40 * Math.sin(r))}"/>`
            + T(x0 + 12, y0 + 20, `${s.angle}°`) + T(n1(x1 + 38), n1((y0 + y1) / 2 + 5), `${opp.toFixed(2)} m`, c.side === 'opp' ? 'class="big small"' : '') + T(n1(Math.max(x0 + 70, (x0 + x1) / 2 + 20)), y0 + 20, `${adj.toFixed(2)} m`, c.side === 'adj' ? 'class="big small"' : '') + T(n1((x0 + x1) / 2 - 30 * Math.sin(r) - 6), n1((y0 + y1) / 2 - 22 * Math.cos(r)), `${c.hyp} m`),
          text: `height ÷ ramp = ${(opp / c.hyp).toFixed(3)}, bottom ÷ ramp = ${(adj / c.hyp).toFixed(3)}` };
      },
    };
  },

  wave(c, api) {
    let ctx;
    const play = h('button', { type: 'button', class: 'chip', onclick: () => {
      ctx ??= new AudioContext();
      const { f, amp } = api.get(), o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.frequency.value = f * 110;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp * 0.05, t + 0.03); g.gain.setValueAtTime(amp * 0.05, t + 0.7); g.gain.linearRampToValueAtTime(0, t + 0.8);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.85);
    } }, 'Hear your tone');
    play.dataset.free = '1';
    return {
      controls: [slider('Frequency', 1, 8, 1, () => api.get().f, (f) => api.patch({ f }), (v) => `${v * 110} Hz`), slider('Amplitude', 1, 5, 1, () => api.get().amp, (amp) => api.patch({ amp })), h('div', { class: 'moves' }, play)],
      draw(s) {
        const path = (w, cls) => `<path class="${cls}" d="M${seq(0, 220).map((i) => `${10 + i * 2.09} ${n1(100 - w.amp * 17 * Math.sin((i / 220) * w.f * 2 * Math.PI))}`).join('L')}"/>`;
        return { box: '0 0 480 200', label: `Wave with ${s.f} vibrations and amplitude ${s.amp}`, art: `<path class="axis" d="M10 100H470"/>${path(c.target, 'target')}${path(s, 'mine')}`, text: `${s.f} vibration${s.f > 1 ? 's' : ''} on screen, in ${show(Math.round(1000 / 110 * 10) / 10)} ms` };
      },
    };
  },
};
