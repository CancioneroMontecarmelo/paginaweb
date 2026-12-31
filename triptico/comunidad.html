'use strict';
// Imprimir con vista previa: canción actual, cancionero completo y tríptico para la asamblea.
// Las páginas se arman aquí midiendo cada estrofa, para que los saltos de página y de columna
// caigan siempre entre estrofas y nunca separen una línea de acordes de su letra.

const PAPERS = {
  carta:  { label: 'Carta',  w: 215.9, h: 279.4 },
  oficio: { label: 'Oficio', w: 215.9, h: 330.2 },
  a4:     { label: 'A4',     w: 210,   h: 297 }
};
const PX_PER_MM = 96 / 25.4;
const PRINT_MIN_PT = 7;
const LEGIBLE_PT = 8;
const SONG_PAGE = { margin: 12, gap: 8 };
const TRIPTYCH_PAD = { x: 8, y: 9 };
const PRINT_OPTS_KEY = 'canciotras.impresion';
const PRINT_DEFAULTS = {
  papel: 'carta', orientacion: 'vertical', acordes: true, unaHoja: true, columnas: 'auto', letra: 12,
  comentarios: true, portada: true, titulo: '', subtitulo: '', hojas: 0, fotoPortada: true, contraportada: true, secciones: true,
  tinta: 'color'
};

function loadPrintOpts() {
  try { return { ...PRINT_DEFAULTS, ...JSON.parse(localStorage.getItem(PRINT_OPTS_KEY) || '{}'), titulo: '', subtitulo: '' }; }
  catch (_) { return { ...PRINT_DEFAULTS }; }
}

const pv = { el: null, mode: 'cancion', opts: loadPrintOpts(), selected: new Set(), breaks: new Set(),
  html: '', pageW: 0, pageH: 0, zoom: 0, timer: null, clickTimer: null, fecha: '' };

// ============ ESTROFAS ============
// Una estrofa (bloque separado por líneas en blanco o títulos de sección) nunca se corta.
// Dentro de ella, las unidades (acordes + su letra) solo se separan si la estrofa no cabe
// entera en una columna vacía.
function printBlocks(text, { chords, comments, headings }) {
  const blocks = [], lines = text.split('\n');
  let units = [], pre = [], preStart = -1, voice = null, voiceStart = false;
  const flush = () => { if (units.length) blocks.push({ units, line: units[0].line }); units = []; };
  const addPre = (l, i) => { if (preStart < 0) preStart = i; pre.push(l); };
  const addUnit = (ls, i) => {
    units.push({ lines: pre.concat(ls), preN: pre.length, voice, voiceStart, line: preStart >= 0 ? preStart : i });
    pre = []; preStart = -1; voiceStart = false;
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const vm = parseVoiceMarker(l);
    if (vm) {
      if (chords) { voice = vm.key === 'unica' ? null : vm; voiceStart = !!voice; }
      continue;
    }
    if (!l.trim()) { flush(); continue; }
    if (HEADING_RE.test(l)) { flush(); if (headings) addPre(l, i); continue; }
    if (COMMENT_RE.test(l)) {
      if (!comments) continue;
      if (units.length && !pre.length) units.at(-1).lines.push(l);
      else addPre(l, i);
      continue;
    }
    if (STRUM_MARKER_RE.test(l)) { if (chords) addPre(l, i); continue; }
    if (isChordLine(l)) {
      if (!chords) continue;
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !isSpecialLine(next) && !isChordLine(next)) { addUnit([l, next], i); i++; }
      else addUnit([l], i);
      continue;
    }
    addUnit([chords ? l : l.trim()], i);
  }
  if (pre.length) {
    const last = units.at(-1) || blocks.at(-1)?.units.at(-1);
    if (last) last.lines.push(...pre);
  }
  flush();
  return blocks;
}

function songItems(d, o, lyricsOnly) {
  const title = escapeHtml(d.title.trim() || 'Sin título');
  const key = lyricsOnly ? null : detectKey(d.text);
  const head = lyricsOnly
    ? `<div class="pv-song-title">${title}</div>`
    : `<header class="song-header"><div class="song-title">${title}</div>` +
      (key ? `<div class="song-meta">Tono: <strong>${escapeHtml(keyLabel(key))}</strong></div>` : '') + '</header>';
  const blocks = printBlocks(d.text, {
    chords: !lyricsOnly,
    comments: !lyricsOnly && o.comentarios,
    headings: !lyricsOnly || o.secciones
  });
  return [
    { id: d.id + ':t', doc: d.id, line: 0, keepNext: true, units: [{ html: head }] },
    ...blocks.map((b, i) => ({
      id: d.id + ':' + i, doc: d.id, line: b.line,
      units: b.units.map(u => ({
        head: u.lines.slice(0, u.preN || 0).map(renderLine).join(''),
        html: u.lines.slice(u.preN || 0).map(renderLine).join(''), voice: u.voice, voiceStart: u.voiceStart
      }))
    }))
  ];
}

function itemHtml(it, from = 0, to = it.units.length) {
  let html = '', open = null;
  for (let k = from; k < to; k++) {
    const u = it.units[k];
    const v = u.voice?.key || null;
    if (v !== open) {
      if (open) html += '</section>';
      if (v) html += '<section class="voice-section">';
      open = v;
    }
    // El nombre de la voz va después de los títulos y el rasgueo que la preceden
    const label = v && u.voiceStart ? `<div class="voice-label">${escapeHtml(u.voice.label)}</div>` : '';
    html += `<div class="pv-unit">${u.head || ''}${label}${u.html}</div>`;
  }
  if (open) html += '</section>';
  return html;
}

// ============ MEDIDAS Y REPARTO ============
let measurer = null;
function measureItems(items, widthMm, pt, cls) {
  if (!measurer) {
    measurer = el('div');
    measurer.setAttribute('aria-hidden', 'true');
    measurer.style.cssText = 'position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(measurer);
  }
  const key = cls + '|' + widthMm;
  if (measurer._items !== items || measurer._key !== key) {
    measurer.className = 'pv-col song-render ' + cls;
    measurer.style.width = widthMm + 'mm';
    measurer.innerHTML = items.map(it => `<div class="pv-item">${itemHtml(it)}</div>`).join('');
    measurer._items = items;
    measurer._key = key;
  }
  measurer.style.fontSize = pt + 'pt';
  let wide = false;
  const list = items.map((it, i) => {
    const node = measurer.children[i];
    if (node.scrollWidth > node.clientWidth + 1) wide = true;
    const h = node.getBoundingClientRect().height;
    const us = [...node.querySelectorAll('.pv-unit')].map(u => u.getBoundingClientRect().height);
    return { it, h, us, extra: Math.max(0, h - us.reduce((a, b) => a + b, 0)) };
  });
  return { list, wide };
}

// Reparte las estrofas en columnas de alto H (px). El título de cada canción va siempre
// junto con su primera estrofa.
function packColumns(list, H) {
  const cols = [[]];
  let used = 0;
  const newCol = () => { cols.push([]); used = 0; };
  const put = (m, from, to, h) => { cols.at(-1).push({ it: m.it, from, to }); used += h; };
  list.forEach((m, k) => {
    if ((m.it.breakBefore || pv.breaks.has(m.it.id)) && cols.at(-1).length) newCol();
    let need = m.h;
    const n = m.it.keepNext && list[k + 1];
    if (n) need += n.h <= H ? n.h : n.extra + (n.us[0] || 0);
    if (need > H - used && cols.at(-1).length) newCol();
    if (m.h <= H - used) { put(m, 0, m.us.length, m.h); return; }
    let from = 0;
    while (from < m.us.length) {
      let to = from, h = m.extra;
      while (to < m.us.length && h + m.us[to] <= H - used) h += m.us[to++];
      if (to === from) {
        if (cols.at(-1).length) { newCol(); continue; }
        h += m.us[to++];
      }
      put(m, from, to, h);
      from = to;
      if (from < m.us.length) newCol();
    }
  });
  if (cols.length > 1 && !cols.at(-1).length) cols.pop();
  return cols;
}

// Mayor tamaño de letra (en pasos de medio punto) con el que todo cabe en maxCols columnas
function fitFont(items, widthMm, H, cls, maxCols, loPt, hiPt, needWidth) {
  const tryPt = pt => {
    const r = measureItems(items, widthMm, pt, cls);
    if (needWidth && r.wide) return null;
    const cols = packColumns(r.list, H);
    return cols.length <= maxCols ? cols : null;
  };
  let lo = Math.round(loPt * 2), hi = Math.round(hiPt * 2);
  let best = tryPt(lo / 2);
  if (!best) return null;
  const top = tryPt(hi / 2);
  if (top) return { pt: hi / 2, cols: top };
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const c = tryPt(mid / 2);
    if (c) { lo = mid; best = c; } else hi = mid;
  }
  return { pt: lo / 2, cols: best };
}

// Mayor letra (hasta maxPt) con la que ninguna línea de acordes se sale de la columna
function fitWidth(items, widthMm, cls, maxPt) {
  let lo = PRINT_MIN_PT * 2, hi = Math.round(maxPt * 2);
  if (!measureItems(items, widthMm, hi / 2, cls).wide) return hi / 2;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (measureItems(items, widthMm, mid / 2, cls).wide) hi = mid; else lo = mid;
  }
  return lo / 2;
}

const chunk = (arr, n) => arr.reduce((acc, x, i) => (i % n ? acc.at(-1).push(x) : acc.push([x]), acc), []);

// ============ CANCIÓN Y CANCIONERO ============
function songGeometry(o) {
  const p = PAPERS[o.papel] || PAPERS.carta;
  const land = o.orientacion === 'horizontal';
  const W = land ? p.h : p.w, H = land ? p.w : p.h;
  const innerW = W - 2 * SONG_PAGE.margin, innerH = H - 2 * SONG_PAGE.margin;
  return { W, H, innerW, innerH, colH: innerH * PX_PER_MM - 2,
    colW: c => (innerW - SONG_PAGE.gap * (c - 1)) / c };
}

function layoutSong(items, g, o, lyricsOnly) {
  const cls = lyricsOnly ? 'pv-lyrics' : '';
  const maxPt = +o.letra || PRINT_DEFAULTS.letra;
  const cands = o.columnas === 'auto' ? [1, 2, 3] : [+o.columnas];
  if (o.unaHoja) {
    // Si no cabe en una hoja con letra legible, en el menor número de páginas posible
    for (let pages = 1; pages <= 6; pages++) {
      let best = null;
      for (const c of cands) {
        const r = fitFont(items, g.colW(c), g.colH, cls, pages * c, LEGIBLE_PT, maxPt, !lyricsOnly);
        if (r && (!best || r.pt >= best.pt + 1)) best = { ...r, c };
        if (best && best.pt >= maxPt) break;
      }
      if (best) return { pt: best.pt, c: best.c, pages: chunk(best.cols, best.c), fits: pages === 1 };
    }
  }
  const c = o.columnas === 'auto' ? (o.unaHoja ? 2 : 1) : +o.columnas;
  const pt = lyricsOnly ? maxPt : fitWidth(items, g.colW(c), cls, maxPt);
  const cols = packColumns(measureItems(items, g.colW(c), pt, cls).list, g.colH);
  return { pt, c, pages: chunk(cols, c), fits: !o.unaHoja };
}

function colHtml(col, pt, cls, style) {
  return `<div class="pv-col song-render ${cls}" style="${style};font-size:${pt}pt">` +
    col.map(s => `<div class="pv-item${pv.breaks.has(s.it.id) ? ' pv-break' : ''}" data-bid="${escapeHtml(s.it.id)}"` +
      ` data-doc="${escapeHtml(s.it.doc || '')}" data-line="${s.it.line || 0}">${itemHtml(s.it, s.from, s.to)}</div>`).join('') +
    '</div>';
}

function pageHtml(W, H, inner, label = '') {
  return `<div class="pv-wrap">${label ? `<div class="pv-label pv-only">${label}</div>` : ''}` +
    `<div class="pv-page" style="width:${W}mm;height:${H - 0.5}mm">${inner}</div></div>`;
}

function layoutSongs() {
  const o = pv.opts, lyricsOnly = !o.acordes, book = pv.mode === 'cancionero';
  const list = book ? docs.filter(d => pv.selected.has(d.id)) : [cur()];
  if (!list.length) return { html: '', status: '<p class="pv-warn">Elige al menos una canción.</p>' };
  const g = songGeometry(o);
  const cls = lyricsOnly ? 'pv-lyrics' : '';
  const results = list.map(d => ({ d, ...layoutSong(songItems(d, o, lyricsOnly), g, o, lyricsOnly) }));
  const cover = book && o.portada;
  let n = cover ? 2 : 1;
  results.forEach(r => { r.start = n; n += r.pages.length; });
  const total = n - 1;
  let html = '';
  if (cover) {
    const title = escapeHtml(o.titulo.trim() || state.cancioneroName || 'Cancionero');
    html += pageHtml(g.W, g.H, `<div class="pv-book-cover" style="left:${SONG_PAGE.margin}mm;top:${SONG_PAGE.margin * 1.5}mm;right:${SONG_PAGE.margin}mm">` +
      `<h1>${title}</h1><ol class="${results.length > 34 ? 'two' : ''}">` +
      results.map(r => `<li><span>${escapeHtml(r.d.title.trim() || 'Sin título')}</span><i></i><b>${r.start}</b></li>`).join('') +
      '</ol></div>', 'Portada');
  }
  for (const r of results) {
    r.pages.forEach((cols, i) => {
      const wMm = g.colW(r.c);
      const colsHtml = cols.map(col => colHtml(col, r.pt, cls, '')).join('');
      const foot = book ? String(r.start + i)
        : r.pages.length > 1 ? `${escapeHtml(r.d.title.trim() || 'Sin título')} · ${i + 1}/${r.pages.length}` : '';
      html += pageHtml(g.W, g.H,
        `<div class="pv-cols" style="left:${SONG_PAGE.margin}mm;top:${SONG_PAGE.margin}mm;width:${g.innerW}mm;height:${g.innerH}mm;` +
        `grid-template-columns:repeat(${r.c}, ${wMm}mm);column-gap:${SONG_PAGE.gap}mm">${colsHtml}</div>` +
        (foot ? `<div class="pv-foot">${foot}</div>` : ''),
        `Página ${r.start + i}${i === 0 && results.length > 1 ? ' · ' + escapeHtml(r.d.title.trim() || 'Sin título') : ''}`);
    });
  }
  pv.pageW = g.W; pv.pageH = g.H;
  const rows = results.map(r => {
    const pages = r.pages.length;
    const warn = o.unaHoja && !r.fits
      ? ' <span class="pv-warn">⚠ no cabe en una hoja con letra legible (prueba Horizontal, papel Oficio o un clic en sus estrofas)</span>' : '';
    const small = r.pt < (+o.letra) ? ' (achicada para calzar)' : '';
    return `<li><b>${escapeHtml(r.d.title.trim() || 'Sin título')}</b>: ${pages} ${pages === 1 ? 'página' : 'páginas'}` +
      `${r.c > 1 ? `, ${r.c} columnas` : ''}, letra de ${fmtPt(r.pt)} pt${small}${warn}</li>`;
  }).join('');
  return { html, status: `<p><b>Total: ${total} ${total === 1 ? 'página' : 'páginas'}</b></p><ul>${rows}</ul>` };
}

const fmtPt = pt => String(pt).replace('.', ',');

// ============ TRÍPTICO ============
// Hoja apaisada en tres paneles, para imprimir a doble cara girando por el borde corto:
//   cara 1 (exterior) = paneles 5 · 6 · 1        cara 2 (interior) = paneles 2 · 3 · 4
// Al dar vuelta la hoja, el 2 queda detrás del 1, el 3 detrás del 6 y el 4 detrás del 5.
// Panel 1 = portada y panel 6 = contraportada (de la última hoja): salen del diseño que se arma en
// editor/portada.html (o del modelo inicial de js/portada-render.js). Los demás paneles llevan las canciones
// seguidas, todas con la misma letra: la mayor con la que caben en las hojas elegidas.
const TRIPTYCH_FACES = [[4, 5, 0], [1, 2, 3]];
const TRIPTYCH_BODY_MAX_PT = 18;
const TRIPTYCH_PHOTO_MM = 70;
const PORTADAS_KEY = 'canciotras.portadas';
// Carpeta de este script: de ahí se carga portada-render.js y se llega a portada.html
const PORTADA_DIR = (document.currentScript && document.currentScript.src || '').replace(/[^/?#]*([?#].*)?$/, '') || 'js/';

let portadaLibP = null;
function loadPortadaLib() {
  if (window.PortadaRender) return Promise.resolve(window.PortadaRender);
  if (!portadaLibP) portadaLibP = new Promise(res => {
    const s = document.createElement('script');
    s.src = PORTADA_DIR + 'portada-render.js';
    s.onload = () => res(window.PortadaRender || null);
    s.onerror = () => { portadaLibP = null; res(null); };
    document.head.appendChild(s);
  });
  return portadaLibP;
}

function savedPortadas() {
  try { return JSON.parse(localStorage.getItem(PORTADAS_KEY) || '{}') || {}; } catch (_) { return {}; }
}

// Celebración, fecha y foto de la portada. La foto sale de la parroquia (window.MC_PARROQUIA.foto) o,
// si no está, de la imagen de compartir (og:image) de la página; una ruta sin «/» se toma desde la raíz del sitio.
function triptychMeta() {
  const o = pv.opts, par = window.MC_PARROQUIA || {};
  let fecha = '';
  if (pv.fecha) {
    const d = new Date(pv.fecha + 'T12:00:00');
    if (!isNaN(d)) {
      fecha = d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      fecha = fecha.charAt(0).toUpperCase() + fecha.slice(1);
    }
  }
  let foto = o.fotoPortada ? (par.foto || document.querySelector('meta[property="og:image"]')?.content || '') : '';
  if (foto && !/^(https?:|data:|blob:|\/)/i.test(foto)) foto = '/' + foto.replace(/^\.?\//, '');
  return { titulo: o.titulo.trim() || state.cancioneroName || 'Cancionero', fecha, subtitulo: o.subtitulo.trim(),
    parroquia: par.nombre || '', foto };
}

// Convierte el diseño de cada portada en una imagen del tamaño exacto del panel. Es asíncrono: mientras
// se prepara se muestra la versión simple, y al terminar se vuelve a dibujar la vista previa.
const portadaCache = {}, portadaBusy = {};
function triptychPortadas(keys, panelW, H, m) {
  const out = {}, lib = window.PortadaRender;
  if (!lib) { loadPortadaLib().then(l => { if (l) pvRefresh(); }); return out; }
  const saved = savedPortadas();
  const datos = { celebracion: m.titulo, fecha: m.fecha, subtitulo: m.subtitulo, parroquia: m.parroquia, foto: m.foto };
  for (const key of keys) {
    const propio = !!saved[key]?.elements;
    const sig = [key, panelW.toFixed(2), H, JSON.stringify(datos), propio ? JSON.stringify(saved[key]) : 'inicial'].join('|');
    if (portadaCache[key]?.sig === sig) { out[key] = portadaCache[key].url; continue; }
    if (portadaBusy[key] === sig) continue;
    portadaBusy[key] = sig;
    const design = propio ? saved[key] : lib.defaultDesign(key);
    lib.toDataURL(design, datos, panelW, H, 250)
      .then(url => { portadaCache[key] = { sig, url }; })
      .catch(() => { portadaCache[key] = { sig, url: '' }; })
      .then(() => {
        if (portadaBusy[key] === sig) delete portadaBusy[key];
        if (pv.el && !pv.el.hidden && pv.mode === 'triptico') pvRefresh();
      });
  }
  return out;
}

function layoutTriptych() {
  const o = pv.opts;
  const list = docs.filter(d => pv.selected.has(d.id));
  if (!list.length) return { html: '', status: '<p class="pv-warn">Elige al menos una canción.</p>' };
  const p = PAPERS[o.papel] || PAPERS.carta;
  const W = p.h, H = p.w, panelW = W / 3;
  const colW = panelW - 2 * TRIPTYCH_PAD.x, colHmm = H - 2 * TRIPTYCH_PAD.y;
  const colH = colHmm * PX_PER_MM - 2;
  const cls = 'pv-lyrics pv-tri';
  const nombre = d => d.title.trim() || 'Sin título';
  const m = triptychMeta();
  const back = !!o.contraportada;

  // Todas las canciones seguidas: el título de cada una va junto con su primera estrofa
  const items = list.flatMap(d => songItems(d, o, true));
  const slots = s => s * 6 - 1 - (back ? 1 : 0);          // paneles para canciones: sin portada ni contraportada
  const fitAll = (maxCols, lo) => fitFont(items, colW, colH, cls, maxCols, lo, TRIPTYCH_BODY_MAX_PT, false);
  let sheets = +o.hojas || 0, fit = null;
  if (sheets) fit = fitAll(slots(sheets), PRINT_MIN_PT);
  else for (let s = 1; s <= 4 && !fit; s++) { fit = fitAll(slots(s), LEGIBLE_PT); if (fit) sheets = s; }
  if (!fit) {
    fit = { pt: PRINT_MIN_PT, cols: packColumns(measureItems(items, colW, PRINT_MIN_PT, cls).list, colH) };
    if (!sheets) sheets = Math.ceil((fit.cols.length + 1 + (back ? 1 : 0)) / 6);
  }

  // Reparto: panel 1 = portada, último panel = contraportada, el resto = canciones en orden
  const total = sheets * 6, panels = new Array(total).fill(null);
  panels[0] = { cover: true };
  if (back) panels[total - 1] = { back: true };
  let usadas = 0;
  for (let i = 1; i < total && usadas < fit.cols.length; i++) if (!panels[i]) panels[i] = { col: fit.cols[usadas++], pt: fit.pt };
  const fuera = list.filter(d => fit.cols.slice(usadas).some(c => c.some(s => s.it.doc === d.id)));
  const nombresEn = col => [...new Set(col.map(s => s.it.doc).filter(Boolean))]
    .map(id => { const d = list.find(x => x.id === id); return d ? escapeHtml(nombre(d)) : ''; }).filter(Boolean).join(' / ');

  // Portada y contraportada: el diseño ya convertido en imagen, o la versión simple mientras no está lista
  const por = triptychPortadas(back ? ['p1', 'p6'] : ['p1'], panelW, H, m);
  const bn = o.tinta === 'bn' ? 'filter:grayscale(1);' : '';
  const imagenPanel = url => `<img class="pv-portada" alt="" src="${url}" style="position:absolute;left:0;top:0;width:${panelW}mm;height:${H}mm;${bn}">`;
  const caja = `position:absolute;left:${TRIPTYCH_PAD.x}mm;width:${colW}mm;`;
  const simple = (it, top, hmm, maxPt) => {
    const f = fitFont([it], colW, hmm * PX_PER_MM - 2, cls, 1, PRINT_MIN_PT, maxPt, false);
    return colHtml([{ it, from: 0, to: 1 }], f ? f.pt : PRINT_MIN_PT, cls, `${caja}top:${top}mm;height:${hmm}mm`);
  };
  const textoSimple = lineas => ({ id: 'simple', line: 0, units: [{ html: '<div class="pv-cover">' + lineas.filter(Boolean).join('') + '</div>' }] });
  const coverSimple = () => {
    const band = m.foto ? TRIPTYCH_PHOTO_MM : 0, top = TRIPTYCH_PAD.y + band;
    const foto = m.foto ? `<img class="pv-cover-img" src="${escapeHtml(m.foto)}" alt="" onerror="this.remove()" style="position:absolute;left:0;top:0;` +
      `width:100%;height:${band}mm;object-fit:cover;opacity:.4;${bn}-webkit-mask-image:linear-gradient(#000 60%,transparent);mask-image:linear-gradient(#000 60%,transparent)">` : '';
    return foto + simple(textoSimple([
      `<div class="pv-cover-title">${escapeHtml(m.titulo)}</div>`,
      m.fecha && `<div class="pv-cover-sub">${escapeHtml(m.fecha)}</div>`,
      m.subtitulo && `<div class="pv-cover-sub">${escapeHtml(m.subtitulo)}</div>`,
      m.parroquia && `<div class="pv-cover-sub">${escapeHtml(m.parroquia)}</div>`]), top, H - top - TRIPTYCH_PAD.y, 20);
  };
  const backSimple = () => simple(textoSimple([
    m.parroquia && `<div class="pv-cover-title">${escapeHtml(m.parroquia)}</div>`,
    '<div class="pv-cover-sub">Gracias por cantar con nosotros</div>']), TRIPTYCH_PAD.y, colHmm, 16);

  let html = '';
  for (let s = 0; s < sheets; s++) {
    TRIPTYCH_FACES.forEach((face, fi) => {
      const inner = face.map((r, slot) => {
        const idx = s * 6 + r, pn = panels[idx];
        let rotulo = 'vacío', cuerpo = '';
        if (pn?.cover || pn?.back) {
          const key = pn.cover ? 'p1' : 'p6';
          rotulo = pn.cover ? 'portada' : 'contraportada';
          cuerpo = por[key] ? imagenPanel(por[key]) : pn.cover ? coverSimple() : backSimple();
        } else if (pn) {
          rotulo = nombresEn(pn.col);
          cuerpo = colHtml(pn.col, pn.pt, cls, `${caja}top:${TRIPTYCH_PAD.y}mm;height:${colHmm}mm`);
        }
        return `<div class="pv-panel" style="left:${slot * panelW}mm;width:${panelW}mm">` +
          `<div class="pv-num pv-only">${idx + 1} · ${rotulo}</div>${cuerpo}</div>`;
      }).join('');
      html += pageHtml(W, H, inner, `Hoja ${s + 1} · cara ${fi + 1} ${fi ? 'interior' : 'exterior'} (paneles ${face.map(r => s * 6 + r + 1).join('-')})`);
    });
  }
  pv.pageW = W; pv.pageH = H;

  const saved = savedPortadas();
  const propio = !!saved.p1?.elements || (back && !!saved.p6?.elements);
  const status = `<p><b>${sheets} ${sheets === 1 ? 'hoja' : 'hojas'} (${sheets * 2} caras) · letra de ${fmtPt(fit.pt)} pt</b></p>` +
    (!m.fecha ? '<p class="pv-warn">⚠ Falta la fecha de la celebración: elígela arriba para que salga en la portada.</p>' : '') +
    (o.fotoPortada && !m.foto ? '<p class="hint">No se encontró la foto de la parroquia para la portada.</p>' : '') +
    (fit.pt < LEGIBLE_PT ? `<p class="pv-warn">⚠ La letra quedó chica (${fmtPt(fit.pt)} pt): quita canciones, usa papel Oficio, agrega una hoja o quita la contraportada.</p>` : '') +
    (fuera.length ? `<p class="pv-warn">⚠ No caben en ${sheets} ${sheets === 1 ? 'hoja' : 'hojas'}: ${fuera.map(d => '«' + escapeHtml(nombre(d)) + '»').join(', ')}. ` +
      'Elige «Las necesarias» o quita canciones.</p>' : '') +
    `<p class="hint">${propio ? 'Portada y contraportada: tu diseño.' : 'Portada y contraportada: modelo inicial.'} ` +
      `<a href="${PORTADA_DIR}../portada.html" target="_blank" rel="noopener">🎨 Diseñarlas</a></p>` +
    '<p>Imprime a <b>doble cara, girando por el borde corto</b>. Cara 1 (exterior) = paneles <b>5 · 6 · 1</b>; cara 2 (interior) = <b>2 · 3 · 4</b>. ' +
    'Al dar vuelta la hoja, el 2 queda detrás del 1, el 3 detrás del 6 y el 4 detrás del 5.</p>';
  return { html, status };
}

// Si se cambia el diseño en otra pestaña (portada.html), la vista previa se actualiza sola
window.addEventListener('storage', e => {
  if (e.key === PORTADAS_KEY && pv.el && !pv.el.hidden && pv.mode === 'triptico') pvRefresh();
});

// ============ VISTA PREVIA ============
const seg = (name, val, options) => `<div class="pv-seg">${options.map(([v, l]) =>
  `<label><input type="radio" name="${name}" value="${v}"${String(val) === String(v) ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const check = (opt, val, label) =>
  `<label class="pv-check"><input type="checkbox" data-opt="${opt}"${val ? ' checked' : ''}> ${label}</label>`;
const paperSelect = o => `<select data-opt="papel">${Object.entries(PAPERS).map(([k, p]) =>
  `<option value="${k}"${o.papel === k ? ' selected' : ''}>${p.label} (${p.w} × ${p.h} mm)</option>`).join('')}</select>`;

function pvSideHtml() {
  const o = pv.opts, m = pv.mode, tri = m === 'triptico';
  let h = `<h2>🖨️ Imprimir</h2>
    <div class="pv-group"><b>Qué imprimir</b>${seg('pvMode', m, [['cancion', 'Canción'], ['cancionero', 'Cancionero'], ['triptico', 'Tríptico']])}</div>
    <div class="pv-group"><b>Tinta</b>${seg('tinta', o.tinta, [['color', 'A color'], ['bn', 'Blanco y negro']])}
      <span class="hint">${o.tinta === 'bn' ? 'Todo en negro.' : 'Letra en negro y acordes en rojo.'}</span></div>`;
  if (!tri) {
    h += `<div class="pv-group pv-question"><b>¿Cada canción en una sola hoja?</b>
        ${seg('unaHoja', o.unaHoja, [[true, 'Sí, en una hoja'], [false, 'No, seguida']])}
        <span class="hint">${o.unaHoja
          ? 'Si no cabe, se pone en columnas y se achica la letra, sin separar los acordes de su letra.'
          : 'Los saltos de página caen siempre entre estrofas.'}</span></div>
      <div class="pv-group"><b>Contenido</b>${seg('acordes', o.acordes, [[true, 'Letra y acordes'], [false, 'Solo letra']])}
        ${o.acordes ? check('comentarios', o.comentarios, 'Comentarios') : check('secciones', o.secciones, 'Títulos de sección (Coro, Estrofa…)')}</div>
      <div class="pv-group"><b>Columnas</b>${seg('columnas', o.columnas, [['auto', 'Automático'], [1, '1'], [2, '2'], [3, '3']])}</div>
      <div class="pv-group"><b>${o.unaHoja ? 'Letra (tamaño máximo)' : 'Tamaño de letra'}: <span id="pvLetra">${fmtPt(o.letra)} pt</span></b>
        <input type="range" data-opt="letra" min="8" max="24" step="0.5" value="${o.letra}"></div>
      <div class="pv-group"><b>Papel</b>${paperSelect(o)}${seg('orientacion', o.orientacion, [['vertical', 'Vertical'], ['horizontal', 'Horizontal']])}</div>`;
    if (m === 'cancionero') {
      h += `<div class="pv-group"><b>Portada</b>${check('portada', o.portada, 'Portada con índice')}
        ${o.portada ? `<input type="text" data-opt="titulo" value="${escapeHtml(o.titulo)}" placeholder="${escapeHtml(state.cancioneroName || 'Título del cancionero')}">` : ''}</div>`;
    }
  } else {
    h += `<div class="pv-group pv-question"><b>Para el público o la asamblea</b>
        <span class="hint">Solo letra, con todas las canciones seguidas. Cara 1 (exterior) = paneles 5-6-1; cara 2 (interior) = 2-3-4.
          El panel 1 es la portada y el 6 la contraportada. La letra es la más grande con la que caben todas.</span>
        <b>Hojas</b>${seg('hojas', o.hojas, [[0, 'Las necesarias'], [1, '1 hoja'], [2, '2 hojas']])}</div>
      <div class="pv-group"><b>Portada</b>
        <input type="text" data-opt="titulo" value="${escapeHtml(o.titulo)}" placeholder="${escapeHtml(state.cancioneroName || 'Nombre de la celebración')}">
        <input type="date" data-pvfecha="1" value="${escapeHtml(pv.fecha)}">
        <input type="text" data-opt="subtitulo" value="${escapeHtml(o.subtitulo)}" placeholder="Subtítulo (opcional: para quién es la misa…)">
        ${check('fotoPortada', o.fotoPortada, 'Foto de la parroquia en la portada')}
        ${check('contraportada', o.contraportada, 'Contraportada en el panel 6 (si no, lleva canciones)')}
        ${check('secciones', o.secciones, 'Títulos de sección (Coro, Estrofa…)')}
        <a class="hint" href="${PORTADA_DIR}../portada.html" target="_blank" rel="noopener">🎨 Diseñar la portada y la contraportada</a></div>
      <div class="pv-group"><b>Papel</b>${paperSelect(o)}</div>`;
  }
  if (m !== 'cancion') {
    h += `<div class="pv-group"><b>Canciones <span class="hint">(en el orden de las pestañas)</span></b>
      <div class="pv-songs">${docs.map(d => `<label><input type="checkbox" data-song="${escapeHtml(d.id)}"${pv.selected.has(d.id) ? ' checked' : ''}>
        ${escapeHtml(d.title.trim() || 'Sin título')}</label>`).join('')}</div>
      <div class="pv-row"><button type="button" class="btn small" data-pv="all">Todas</button><button type="button" class="btn small" data-pv="none">Ninguna</button></div></div>`;
  }
  h += `<div class="pv-tip">✋ <b>Clic</b> en una estrofa: pasa a la columna o página siguiente (otro clic lo deshace).
      <b>Doble clic</b>: ir a editarla.${pv.breaks.size ? ` <button type="button" class="linkish" data-pv="clearBreaks">Quitar mis saltos (${pv.breaks.size})</button>` : ''}</div>
    <div class="pv-status" id="pvStatus"></div>
    <div class="pv-actions"><button type="button" class="btn" data-pv="close">Cerrar</button>
      <button type="button" class="btn primary" data-pv="print">🖨️ Imprimir</button></div>`;
  return h;
}

function buildPreview() {
  const root = el('div', 'pv');
  root.id = 'printPreview';
  root.hidden = true;
  root.innerHTML = `<aside class="pv-side" id="pvSide"></aside>
    <div class="pv-stage" id="pvStage">
      <div class="pv-zoombar"><button type="button" class="btn small" data-pv="zoomOut" title="Alejar">−</button>
        <span id="pvZoomLabel">100%</span>
        <button type="button" class="btn small" data-pv="zoomIn" title="Acercar">+</button>
        <button type="button" class="btn small" data-pv="zoomFit">Ajustar al ancho</button></div>
      <div class="pv-sheets" id="pvSheets"></div>
    </div>`;
  document.body.appendChild(root);
  pv.el = root;

  root.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'pvMode') { pv.mode = t.value; pvRefresh(true); return; }
    if (t.dataset.song) {
      t.checked ? pv.selected.add(t.dataset.song) : pv.selected.delete(t.dataset.song);
      pvRefresh();
      return;
    }
    if (t.dataset.pvfecha) { pv.fecha = t.value; pvRefresh(); return; }
    const opt = t.dataset.opt || (t.type === 'radio' ? t.name : null);
    if (!opt || !(opt in PRINT_DEFAULTS)) return;
    let v = t.type === 'checkbox' ? t.checked : t.value;
    if (v === 'true') v = true; else if (v === 'false') v = false;
    else if (typeof PRINT_DEFAULTS[opt] === 'number') v = +v;
    setPrintOpt(opt, v, t.type !== 'text' && t.type !== 'range' && t.type !== 'date');
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.opt === 'letra') {
      $('#pvLetra').textContent = fmtPt(+t.value) + ' pt';
      setPrintOpt('letra', +t.value, false, 250);
    } else if (t.dataset.pvfecha) { pv.fecha = t.value; pvRefresh(false, 250);
    } else if (t.type === 'text' && t.dataset.opt) setPrintOpt(t.dataset.opt, t.value, false, 400);
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-pv]');
    if (b) { pvCommand(b.dataset.pv); return; }
    const item = e.target.closest('#pvSheets .pv-item');
    if (!item) return;
    clearTimeout(pv.clickTimer);
    pv.clickTimer = setTimeout(() => toggleBreak(item.dataset.bid), 260);
  });
  root.addEventListener('dblclick', e => {
    const item = e.target.closest('#pvSheets .pv-item');
    if (!item || !item.dataset.doc) return;
    clearTimeout(pv.clickTimer);
    editFromPreview(item.dataset.doc, +item.dataset.line || 0);
  });
  window.addEventListener('resize', () => { if (!pv.el.hidden && !pv.zoom) pvZoom(); });
}

function setPrintOpt(opt, v, rebuildSide, delay = 0) {
  pv.opts[opt] = v;
  try { localStorage.setItem(PRINT_OPTS_KEY, JSON.stringify({ ...pv.opts, titulo: '', subtitulo: '' })); } catch (_) {}
  if (opt === 'tinta') aplicarTinta();
  pvRefresh(rebuildSide, delay);
}

// «Blanco y negro»: también vale para imprimir la canción con Ctrl+P, sin la vista previa
function aplicarTinta() {
  const bn = pv.opts.tinta === 'bn';
  document.body.classList.toggle('print-bn', bn);
  document.getElementById('pvSheets')?.classList.toggle('tinta-bn', bn);
  document.getElementById('printAll')?.classList.toggle('tinta-bn', bn);
}
if (document.body) aplicarTinta(); else document.addEventListener('DOMContentLoaded', aplicarTinta);

function pvRefresh(rebuildSide = false, delay = 0) {
  clearTimeout(pv.timer);
  if (rebuildSide) $('#pvSide').innerHTML = pvSideHtml();
  const run = () => {
    const res = pv.mode === 'triptico' ? layoutTriptych() : layoutSongs();
    pv.html = res.html;
    $('#pvSheets').innerHTML = res.html || '<p class="pv-empty">Nada que imprimir.</p>';
    $('#pvStatus').innerHTML = res.status;
    pvZoom();
  };
  if (delay) pv.timer = setTimeout(run, delay); else run();
}

function pvZoom() {
  const sheets = $('#pvSheets');
  let z = pv.zoom;
  if (!z) {
    const avail = $('#pvStage').clientWidth - 48;
    z = Math.min(1, avail / (pv.pageW * PX_PER_MM || 1));
  }
  sheets.style.zoom = z;
  $('#pvZoomLabel').textContent = Math.round(z * 100) + '%';
}

function pvCommand(cmd) {
  switch (cmd) {
    case 'close': return closePrintPreview();
    case 'print': return printFromPreview();
    case 'all': docs.forEach(d => pv.selected.add(d.id)); return pvRefresh(true);
    case 'none': pv.selected.clear(); return pvRefresh(true);
    case 'clearBreaks': pv.breaks.clear(); return pvRefresh(true);
    case 'zoomFit': pv.zoom = 0; return pvZoom();
    case 'zoomIn':
    case 'zoomOut': {
      const now = parseFloat($('#pvSheets').style.zoom) || 1;
      pv.zoom = Math.min(2, Math.max(0.25, Math.round((now + (cmd === 'zoomIn' ? 0.1 : -0.1)) * 10) / 10));
      return pvZoom();
    }
  }
}

function toggleBreak(id) {
  if (!id) return;
  pv.breaks.has(id) ? pv.breaks.delete(id) : pv.breaks.add(id);
  const stage = $('#pvStage'), y = stage.scrollTop;
  pvRefresh(true);
  stage.scrollTop = y;
}

function editFromPreview(docId, line) {
  closePrintPreview();
  if (docId !== activeId) switchTab(docId);
  setMode('edit');
  const lines = editor.value.split('\n');
  const pos = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  editor.setSelectionRange(pos, pos);
  editor.focus({ preventScroll: true });
  const lh = parseFloat(getComputedStyle(editor).lineHeight) || 22;
  window.scrollTo(0, Math.max(0, editor.getBoundingClientRect().top + window.scrollY + line * lh - window.innerHeight / 3));
}

function openPrintPreview(mode = 'cancion') {
  syncFromEditor();
  if (typeof stopAutoscroll === 'function') stopAutoscroll();
  if (!pv.el) buildPreview();
  pv.mode = mode;
  pv.fecha = /^\d{4}-\d{2}-\d{2}/.test(state.fechaUso || '') ? state.fechaUso.slice(0, 10) : '';
  pv.selected = new Set(docs.map(d => d.id));
  const ids = new Set(docs.map(d => d.id));
  for (const b of [...pv.breaks]) if (!ids.has(b.split(':')[0])) pv.breaks.delete(b);
  pv.el.hidden = false;
  document.body.classList.add('pv-open');
  aplicarTinta();
  pvRefresh(true);
  $('#pvSide').querySelector('.btn.primary')?.focus();
}

function closePrintPreview() {
  if (!pv.el || pv.el.hidden) return;
  clearTimeout(pv.timer);
  pv.el.hidden = true;
  document.body.classList.remove('pv-open');
  $('#pvSheets').innerHTML = '';
}

function printFromPreview() {
  if (!pv.html) { toast('No hay nada que imprimir'); return; }
  $('#printAll').innerHTML = pv.html;
  aplicarTinta();
  let st = $('#pvPageCss');
  if (!st) { st = el('style'); st.id = 'pvPageCss'; document.head.appendChild(st); }
  st.textContent = `@page { size: ${pv.pageW}mm ${pv.pageH}mm; margin: 0; }`;
  document.body.classList.add('printing-all');
  window.print();
}

window.addEventListener('afterprint', () => {
  if (!document.body.classList.contains('printing-all')) return;
  document.body.classList.remove('printing-all');
  $('#printAll').innerHTML = '';
  const st = $('#pvPageCss');
  if (st) st.textContent = '';
});

// Con la vista previa abierta, el teclado solo sirve para ella
document.addEventListener('keydown', e => {
  if (!pv.el || pv.el.hidden || e.target.closest?.('dialog')) return;
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); closePrintPreview(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); printFromPreview(); }
}, true);
