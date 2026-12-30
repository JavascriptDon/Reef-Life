// Tiny DOM helpers, icons and the stage silhouettes used in the lobby, HUD and inspector.

/** el('div.name', { attrs }, ...children) */
export function el(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'style') node.style.cssText = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) if (child != null && child !== false) node.append(child);
  return node;
}

/** Only touch the DOM when the text really changed. */
export function setText(node, text) {
  const s = String(text);
  if (node.textContent !== s) node.textContent = s;
}

export function clock(seconds) {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

const line = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  feed: line('<path d="M3 5c3-2 6 2 9 0s6-2 9 0"/><path d="M7 10.500l1.800 1.200M14.500 9.500l-1 2M18 13l1.500 1M10.500 15l-1.600 1.200M15 17.500l1.300 1.600M6 19.500l1.400-1"/>'),
  pearl: line('<path d="M3 13c1 5 5 7.500 9 7.500s8-2.500 9-7.500c-3-1.600-6-2.200-9-2.200S6 11.400 3 13z"/><path d="M4.500 10C6 5.500 9 3.500 12 3.500s6 2 7.500 6.500"/><circle cx="12" cy="14.500" r="2.300" fill="currentColor" stroke="none"/>'),
  fish: line('<path d="M7 13c3-5.500 9-6 13-.8C16 18 10 18 7 13z"/><path d="M7.200 13 3 9.500c.9 2.400.9 4.600 0 7z"/><path d="M19 2.500v5M16.500 5h5"/>'),
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.500" y="5" width="4" height="14" rx="1.500"/><rect x="13.500" y="5" width="4" height="14" rx="1.500"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.200c0-1 1-1.500 1.800-1l9.300 6.700c.8.500.8 1.700 0 2.200l-9.300 6.700c-.8.500-1.800 0-1.800-1z"/></svg>',
  camera: line('<path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4"/><circle cx="12" cy="12" r="2.600"/>'),
  leave: line('<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M20 12H10M16.500 8l3.500 4-3.500 4"/>'),
  help: line('<path d="M8.800 9a3.300 3.300 0 1 1 4.700 3c-1 .5-1.500 1.200-1.500 2.300"/><circle cx="12" cy="18" r=".6" fill="currentColor"/>'),
  sound: line('<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'),
  muted: line('<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5"/>'),
  hide: line('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 14l4-4 4 4"/>'),
  show: line('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 10l4 4 4-4"/>'),						   
  close: line('<path d="M6 6l12 12M18 6L6 18"/>'),
};

const EYE = (x, y, r = 1.9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--ink)"/>`;
const GLYPHS = [
  `<circle cx="36" cy="24" r="8" opacity=".35"/><circle cx="37" cy="25" r="4"/>`,
  `<path d="M26 24c4-5 13-6 19-1 1.500 1.300 1.500 1.700 0 3-6 4.500-15 3.500-19-2z"/><path d="M28 24l-9-4c1.500 3 1.500 5 0 8z" opacity=".7"/>${EYE(41, 23.4)}`,
  `<path d="M21 24c6-10 21-11 31-1.200 1 1 1 1.600 0 2.500C42 35 27 34 21 24z"/><path d="M24 24L11 15c2.500 6 2.500 12 0 18z" opacity=".7"/><path d="M29 16.500c4-6 11-5.500 15-.500z" opacity=".7"/>${EYE(46, 22.5)}`,
  `<path d="M19 24C26 9 45 8.500 56 22.700c1 1.300 1 1.700 0 3C45 39.500 26 39 19 24z"/><path d="M22 24L6 9c3 6 5 10 5 15s-2 9-5 15z" opacity=".7"/><path d="M26 14C30 3 42 3 49 13z" opacity=".7"/><path d="M29 35c4 8 12 8 16 1z" opacity=".7"/>${EYE(49, 21.5)}`,
  `<path d="M22 25c6-15 25-16 36-2 1 1.300 1 1.700 0 3-11 14-30 13.500-36-1z"/><path d="M25 25C14 20 9 12 2 4c3 9 8 14 8 21S6 38 2 46c8-7 13-15 23-21z" opacity=".7"/><path d="M25 17C24 5 36 1 53 14z" opacity=".7"/><path d="M27 35c0 9 7 12 19 2z" opacity=".7"/><path d="M50 14c-1-7-4-10-8-12 0 5 0 8 2 11z" opacity=".85"/>${EYE(51, 22)}`,
  `<path d="M26 25c6-13 24-14 34-1.800 1 1.200 1 1.600 0 2.800-10 12-28 12-34-1z"/><path d="M29 25C18 21 13 9 0 2c5 9 5 15 9 22-4 8-3 13-8 22 13-6 17-17 28-21z" opacity=".7"/><path d="M29 18C24 4 34-1 55 15z" opacity=".7"/><path d="M52 15c1-8-2-12-7-15 1 6 0 9 1 14zM56 17c2-5 1-9-1-12-1 4-2 7-2 11z" opacity=".9"/><path d="M34 34c-6 10-14 9-22 13 13 2 24 0 31-11z" opacity=".55"/>${EYE(54, 22.4)}`,
  `<path d="M22 27c7-12 26-13 37-2 1 1 1 1.600 0 2.600-11 10-29 9-37-.6z"/><path d="M24 27L7 17c3 7 4 11 2 19z" opacity=".7"/><path d="M42 21C36 6 22 0 4 0c8 4 9 6 9 9 6 0 8 2 9 5 7 0 11 3 20 9z" opacity=".85"/><path d="M40 32c-4 8-12 13-22 14 6-4 7-6 7-9 4-1 7-3 9-7z" opacity=".6"/>${EYE(52, 25)}`,
];
export const stageGlyph = (stage) => `<svg class="glyph" viewBox="-2 -2 68 52" fill="currentColor" aria-hidden="true">${GLYPHS[stage]}</svg>`;
