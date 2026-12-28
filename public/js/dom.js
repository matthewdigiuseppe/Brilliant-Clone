// h('button', { class: 'x', onclick: fn }, 'text', node) builds an element. Strings are always text.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
export function svg(html, box, label, cls = '') {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="${box}" role="img" class="${cls}">${html}</svg>`;
  const el = t.content.firstChild;
  if (label) el.setAttribute('aria-label', label); else el.setAttribute('aria-hidden', 'true');
  return el;
}
const TAGS = [['**', 'strong'], ['*', 'em'], ['^', 'sup'], ['~', 'sub']];
// *italic* **bold** ^sup^ ~sub~, nested. Builds nodes, never parses HTML.
export function rich(text) {
  const out = [];
  let i = 0, plain = '';
  while (i < text.length) {
    const hit = TAGS.find(([m]) => text.startsWith(m, i));
    let end = -1;
    if (hit) {
      end = text.indexOf(hit[0], i + hit[0].length);
      // "***x*^2^ + 6**": bold that opens or closes right beside an italic.
      if (hit[0] === '**') while (end > -1 && text[end + 2] === '*') end++;
    }
    if (hit && end > i) {
      if (plain) out.push(plain);
      plain = '';
      out.push(h(hit[1], {}, rich(text.slice(i + hit[0].length, end))));
      i = end + hit[0].length;
    } else plain += text[i++];
  }
  if (plain) out.push(plain);
  return out;
}
export const plainText = (text) => h('span', {}, rich(text)).textContent;
export const show = (n) => String(Math.round(n * 1000) / 1000).replace('-', '−');
