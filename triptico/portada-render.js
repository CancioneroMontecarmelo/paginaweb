/* portada-render.js — dibuja la portada (panel 1) y la contraportada (panel 6) del tríptico.
 *
 * Lo usan dos lugares con el MISMO código, para que lo que se ve en el diseñador sea lo que se imprime:
 *   · editor/portada.html  (el diseñador gráfico)
 *   · editor/js/imprimir.js (el tríptico: convierte el diseño en una imagen para cada panel)
 *
 * Un diseño es un objeto simple y se guarda como JSON:
 *   { bg: '#fbf8f1', elements: [ { id, type: 'text'|'image'|'rect'|'ellipse', x, y, w, h, rot, opacity, ... } ] }
 * Las medidas están en milímetros sobre un panel de referencia (REF_W × REF_H = un tercio de una hoja carta
 * apaisada). Al imprimir en otro papel (oficio, A4) el diseño se estira a ese panel.
 *
 * Los textos y la fuente de las imágenes pueden llevar variables que se llenan solas al imprimir:
 *   {{celebracion}}  {{fecha}}  {{subtitulo}}  {{parroquia}}  {{foto}}
 */
(function (root) {
  'use strict';

  const REF_W = 93.13, REF_H = 215.9;
  const MM_PER_PT = 25.4 / 72;

  const FONTS = [
    ['Georgia, "Times New Roman", serif', 'Georgia'],
    ['"Palatino Linotype", Palatino, "Book Antiqua", serif', 'Palatino'],
    ['"Times New Roman", Times, serif', 'Times'],
    ['Arial, Helvetica, sans-serif', 'Arial'],
    ['"Trebuchet MS", Tahoma, sans-serif', 'Trebuchet'],
    ['Verdana, Geneva, sans-serif', 'Verdana'],
    ['"Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive', 'Manuscrita'],
    ['"Courier New", Courier, monospace', 'Máquina de escribir']
  ];

  // ============ VARIABLES ============
  const fill = (s, d) => String(s == null ? '' : s).replace(/\{\{\s*([a-z]+)\s*\}\}/gi,
    (_, k) => (d && d[k.toLowerCase()] != null ? d[k.toLowerCase()] : ''));

  // ============ IMÁGENES ============
  const cache = new Map();
  const RETRY_MS = 30000;   // una imagen que falló no se vuelve a pedir en cada repintado, solo cada 30 s
  const failed = src => { const r = cache.get(src); return !!(r && r.failedAt && Date.now() - r.failedAt < RETRY_MS); };
  function load(src) {
    if (!src) return Promise.resolve(null);
    const hit = cache.get(src);
    if (hit && !(hit.failedAt && Date.now() - hit.failedAt >= RETRY_MS)) return hit.p;
    const rec = { img: null, p: null, failedAt: 0 };
    const local = /^(data|blob):/.test(src);
    const attempt = cors => new Promise(res => {
      const im = new Image();
      if (cors) im.crossOrigin = 'anonymous';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
    rec.p = attempt(!local).then(im => im || (local ? null : attempt(false))).then(im => {
      rec.img = im;
      if (!im) rec.failedAt = Date.now();
      return im;
    });
    cache.set(src, rec);
    return rec.p;
  }
  const cached = src => cache.get(src)?.img || null;
  const imageSources = (design, datos) =>
    (design.elements || []).filter(e => e.type === 'image' && !e.hidden).map(e => fill(e.src, datos)).filter(Boolean);
  const preload = (design, datos) => Promise.all(imageSources(design, datos).map(load));

  // ============ TEXTO ============
  const setFont = (ctx, el, px) => {
    ctx.font = `${el.italic ? 'italic ' : ''}${el.bold ? '700 ' : ''}${px}px ${el.font || FONTS[0][0]}`;
  };

  // Parte el texto en líneas del ancho de la caja; una palabra más ancha que la caja se corta
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const par of text.split('\n')) {
      if (!par.trim()) { out.push(''); continue; }
      let line = '';
      for (const word of par.split(/\s+/).filter(Boolean)) {
        if (ctx.measureText(word).width > maxW) {
          if (line) { out.push(line); line = ''; }
          let piece = '';
          for (const ch of word) {
            if (piece && ctx.measureText(piece + ch).width > maxW) { out.push(piece); piece = ch; } else piece += ch;
          }
          line = piece;
          continue;
        }
        const t = line ? line + ' ' + word : word;
        if (!line || ctx.measureText(t).width <= maxW) line = t;
        else { out.push(line); line = word; }
      }
      out.push(line);
    }
    return out;
  }

  // Devuelve true si el texto no cabe en la caja
  function drawText(ctx, el, datos, w, h, sx) {
    let t = fill(el.text, datos);
    if (el.upper) t = t.toUpperCase();
    if (!t.trim()) return false;
    const lh = el.lh || 1.15;
    let size = el.size || 16;
    const run = pt => {
      const px = pt * MM_PER_PT * sx;
      setFont(ctx, el, px);
      const lines = wrap(ctx, t, w);
      return { px, lines, total: lines.length * px * lh };
    };
    let r = run(size);
    if (el.autofit) while (r.total > h + 0.5 && size > 5) { size -= 0.5; r = run(size); }
    ctx.fillStyle = el.color || '#000000';
    ctx.textAlign = el.align || 'center';
    ctx.textBaseline = 'middle';
    const y0 = el.valign === 'top' ? 0 : el.valign === 'bottom' ? h - r.total : (h - r.total) / 2;
    const x = el.align === 'left' ? 0 : el.align === 'right' ? w : w / 2;
    if (el.shadow) { ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = r.px * 0.18; ctx.shadowOffsetY = r.px * 0.05; }
    r.lines.forEach((ln, i) => ctx.fillText(ln, x, y0 + (i + 0.5) * r.px * lh));
    return r.total > h + 1;
  }

  // ============ FORMAS, IMÁGENES Y DESVANECIDO ============
  function roundPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawShape(ctx, el, w, h, sx) {
    const lw = (el.strokeW || 0) * sx;
    const path = inset => {
      if (el.type === 'ellipse') { ctx.beginPath(); ctx.ellipse(w / 2, h / 2, Math.max(0.1, w / 2 - inset), Math.max(0.1, h / 2 - inset), 0, 0, Math.PI * 2); }
      else roundPath(ctx, inset, inset, w - 2 * inset, h - 2 * inset, (el.radius || 0) * sx - inset);
    };
    if (el.fill) { ctx.fillStyle = el.fill; path(0); ctx.fill(); }
    if (el.stroke && lw > 0) { ctx.strokeStyle = el.stroke; ctx.lineWidth = lw; path(lw / 2); ctx.stroke(); }
  }

  function drawPhoto(ctx, el, im, w, h, sx) {
    const iw = im.naturalWidth || im.width || 1, ih = im.naturalHeight || im.height || 1;
    const k = el.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    const dw = iw * k, dh = ih * k;
    ctx.save();
    if (el.radius) roundPath(ctx, 0, 0, w, h, el.radius * sx); else { ctx.beginPath(); ctx.rect(0, 0, w, h); }
    ctx.clip();
    ctx.drawImage(im, (w - dw) * (el.fx == null ? 0.5 : el.fx), (h - dh) * (el.fy == null ? 0.5 : el.fy), dw, dh);
    ctx.restore();
  }

  function drawHole(ctx, w, h, sx, label) {
    ctx.fillStyle = 'rgba(128,128,128,.16)';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(90,90,90,.6)';
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    ctx.restore();
    ctx.fillStyle = 'rgba(70,70,70,.85)';
    ctx.font = `${3.4 * sx}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2, w - 6);
  }

  // Desvanecido: la forma o foto se vuelve transparente hacia un borde (o hacia todos los bordes)
  function fadeMask(o, w, h, mode, amt) {
    const a = Math.min(0.95, Math.max(0.05, amt == null ? 0.4 : amt));
    o.globalCompositeOperation = 'destination-in';
    if (mode === 'bordes') {
      o.save();
      o.translate(w / 2, h / 2);
      o.scale(w / 2, h / 2);
      const g = o.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, '#000');
      g.addColorStop(1 - a, '#000');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g;
      o.fillRect(-1, -1, 2, 2);
      o.restore();
      return;
    }
    const g = o.createLinearGradient(0, 0, 0, h);
    if (mode === 'abajo') { g.addColorStop(0, '#000'); g.addColorStop(1 - a, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
    else if (mode === 'arriba') { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(a, '#000'); g.addColorStop(1, '#000'); }
    else { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(a / 2, '#000'); g.addColorStop(1 - a / 2, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
  }

  function faded(ctx, el, w, h, paint) {
    if (!el.fade || el.fade === 'none') { paint(ctx); return; }
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    const o = c.getContext('2d');
    paint(o);
    fadeMask(o, c.width, c.height, el.fade, el.fadeAmt);
    ctx.drawImage(c, 0, 0, w, h);
  }

  function drawElement(ctx, el, datos, w, h, sx, opts) {
    const info = {};
    if (el.type === 'rect' || el.type === 'ellipse') faded(ctx, el, w, h, c => drawShape(c, el, w, h, sx));
    else if (el.type === 'image') {
      const src = fill(el.src, datos), im = cached(src);
      faded(ctx, el, w, h, c => {
        if (im) drawPhoto(c, el, im, w, h, sx);
        else if (opts.placeholders) drawHole(c, w, h, sx, !src ? (/\{\{\s*foto/i.test(el.src || '') ? 'Foto de la parroquia' : 'Sin imagen') : 'Cargando…');
      });
    } else if (el.type === 'text') info.overflow = drawText(ctx, el, datos, w, h, sx);
    return info;
  }

  // Dibuja el diseño completo en un canvas de pw × ph píxeles. Devuelve { [id]: { overflow } }
  function draw(ctx, design, datos, pw, ph, opts) {
    opts = opts || {};
    const sx = pw / REF_W, sy = ph / REF_H, info = {};
    ctx.save();
    ctx.fillStyle = design.bg || '#ffffff';
    ctx.fillRect(0, 0, pw, ph);
    for (const el of design.elements || []) {
      if (el.hidden) continue;
      const w = el.w * sx, h = el.h * sy;
      ctx.save();
      ctx.translate((el.x + el.w / 2) * sx, (el.y + el.h / 2) * sy);
      if (el.rot) ctx.rotate(el.rot * Math.PI / 180);
      ctx.translate(-w / 2, -h / 2);
      ctx.globalAlpha = el.opacity == null ? 1 : el.opacity;
      info[el.id] = drawElement(ctx, el, datos, w, h, sx, opts);
      ctx.restore();
    }
    ctx.restore();
    return info;
  }

  async function render(design, datos, wMm, hMm, dpi) {
    await preload(design, datos);
    const c = document.createElement('canvas');
    c.width = Math.round(wMm / 25.4 * dpi);
    c.height = Math.round(hMm / 25.4 * dpi);
    draw(c.getContext('2d'), design, datos, c.width, c.height);
    return c;
  }

  // PNG listo para poner en una <img>. Si la foto viene de otro sitio sin permiso (canvas «contaminado»),
  // se reintenta sin ella para no perder la portada.
  async function toDataURL(design, datos, wMm, hMm, dpi, type, quality) {
    try {
      return (await render(design, datos, wMm, hMm, dpi || 250)).toDataURL(type || 'image/png', quality);
    } catch (_) {
      return (await render(design, { ...datos, foto: '' }, wMm, hMm, dpi || 250)).toDataURL(type || 'image/png', quality);
    }
  }

  // ============ ELEMENTOS Y DISEÑOS INICIALES ============
  let seq = 0;
  const newId = () => 'e' + Date.now().toString(36) + (++seq).toString(36) + Math.random().toString(36).slice(2, 5);

  const BASE = { x: 8, y: 8, w: 40, h: 20, rot: 0, opacity: 1 };
  const KINDS = {
    text: { text: '', font: FONTS[0][0], size: 16, color: '#222222', align: 'center', valign: 'middle',
      bold: false, italic: false, upper: false, lh: 1.15, autofit: false, shadow: false },
    image: { src: '', fit: 'cover', fx: 0.5, fy: 0.5, radius: 0, fade: 'none', fadeAmt: 0.4 },
    rect: { fill: '#2f4a38', stroke: '', strokeW: 0, radius: 0, fade: 'none', fadeAmt: 0.4 },
    ellipse: { fill: '#2f4a38', stroke: '', strokeW: 0, fade: 'none', fadeAmt: 0.4 }
  };
  const make = (type, props) => ({ id: newId(), type, ...BASE, ...KINDS[type], ...props });

  const W = REF_W, H = REF_H, M = 8, IW = W - 2 * M;
  const GREEN = '#2f4a38', GOLD = '#b08d57', CREAM = '#fbf8f1', SERIF = FONTS[0][0], SANS = FONTS[3][0];

  const PRESETS = {
    p1: [
      { id: 'clasica', name: 'Clásica con foto', make: () => ({ bg: CREAM, elements: [
        make('image', { x: 0, y: 0, w: W, h: 100, src: '{{foto}}', fy: 0.4, fade: 'abajo', fadeAmt: 0.5 }),
        make('rect', { x: W / 2 - 11, y: 106, w: 22, h: 0.7, fill: GOLD }),
        make('text', { x: M, y: 111, w: IW, h: 46, text: '{{celebracion}}', size: 26, bold: true, color: GREEN, autofit: true }),
        make('text', { x: M, y: 159, w: IW, h: 12, text: '{{fecha}}', size: 13, italic: true, color: '#555555', autofit: true }),
        make('text', { x: M, y: 173, w: IW, h: 16, text: '{{subtitulo}}', size: 11, color: '#555555', autofit: true, valign: 'top' }),
        make('text', { x: M, y: 196, w: IW, h: 14, text: '{{parroquia}}', size: 9, bold: true, upper: true, color: GREEN, autofit: true })
      ] }) },
      { id: 'verde', name: 'Moderna verde', make: () => ({ bg: GREEN, elements: [
        make('image', { x: 0, y: 0, w: W, h: 125, src: '{{foto}}', fy: 0.4, opacity: 0.55, fade: 'abajo', fadeAmt: 0.6 }),
        make('text', { x: M, y: 120, w: IW, h: 54, text: '{{celebracion}}', size: 25, bold: true, upper: true, color: '#ffffff',
          align: 'left', valign: 'bottom', font: SANS, autofit: true }),
        make('rect', { x: M, y: 178, w: 28, h: 1.2, fill: '#e8c872' }),
        make('text', { x: M, y: 182, w: IW, h: 11, text: '{{fecha}}', size: 12, color: '#e8c872', align: 'left', valign: 'top', font: SANS, autofit: true }),
        make('text', { x: M, y: 192, w: IW, h: 8, text: '{{subtitulo}}', size: 9, color: '#ffffff', align: 'left', valign: 'top', font: SANS, autofit: true }),
        make('text', { x: M, y: 200, w: IW, h: 10, text: '{{parroquia}}', size: 8, color: '#cfd8c8', align: 'left', font: SANS, autofit: true })
      ] }) },
      { id: 'marco', name: 'Sencilla con marco', make: () => ({ bg: '#ffffff', elements: [
        make('rect', { x: 5, y: 5, w: W - 10, h: H - 10, fill: '', stroke: GREEN, strokeW: 0.8, radius: 2 }),
        make('image', { x: W / 2 - 24, y: 22, w: 48, h: 48, src: '{{foto}}', radius: 24 }),
        make('text', { x: M + 2, y: 82, w: IW - 4, h: 58, text: '{{celebracion}}', size: 27, bold: true, color: GREEN, autofit: true }),
        make('rect', { x: W / 2 - 11, y: 146, w: 22, h: 0.7, fill: GOLD }),
        make('text', { x: M, y: 151, w: IW, h: 12, text: '{{fecha}}', size: 13, italic: true, color: '#555555', autofit: true }),
        make('text', { x: M, y: 165, w: IW, h: 16, text: '{{subtitulo}}', size: 11, color: '#555555', autofit: true, valign: 'top' }),
        make('text', { x: M, y: 189, w: IW, h: 14, text: '{{parroquia}}', size: 9, bold: true, upper: true, color: GREEN, autofit: true })
      ] }) },
      { id: 'foto', name: 'Foto a página completa', make: () => ({ bg: '#1d2b22', elements: [
        make('image', { x: 0, y: 0, w: W, h: H, src: '{{foto}}', fy: 0.45 }),
        make('rect', { x: 0, y: 95, w: W, h: H - 95, fill: '#10190f', opacity: 0.9, fade: 'arriba', fadeAmt: 0.7 }),
        make('text', { x: M, y: 122, w: IW, h: 54, text: '{{celebracion}}', size: 26, bold: true, color: '#ffffff', shadow: true, autofit: true, valign: 'bottom' }),
        make('text', { x: M, y: 178, w: IW, h: 11, text: '{{fecha}}', size: 13, italic: true, color: '#f1e6c8', shadow: true, autofit: true, valign: 'top' }),
        make('text', { x: M, y: 189, w: IW, h: 8, text: '{{subtitulo}}', size: 9, color: '#f1e6c8', shadow: true, autofit: true, valign: 'top' }),
        make('text', { x: M, y: 199, w: IW, h: 11, text: '{{parroquia}}', size: 9, bold: true, upper: true, color: '#ffffff', autofit: true })
      ] }) }
    ],
    p6: [
      { id: 'gracias', name: 'Gracias', make: () => ({ bg: CREAM, elements: [
        make('text', { x: M, y: 14, w: IW, h: 22, text: '{{parroquia}}', size: 11, bold: true, upper: true, color: GREEN, autofit: true }),
        make('rect', { x: W / 2 - 11, y: 40, w: 22, h: 0.7, fill: GOLD }),
        make('text', { x: M, y: 50, w: IW, h: 52, text: 'Gracias por cantar con nosotros', size: 22, italic: true, color: GREEN, autofit: true }),
        make('text', { x: M, y: 110, w: IW, h: 76, text: 'Escribe aquí avisos, horarios de misa, intenciones o contactos de tu comunidad.',
          size: 10, color: '#444444', valign: 'top' }),
        make('text', { x: M, y: 198, w: IW, h: 8, text: 'Cancionero Litúrgico · cancioneroliturgico.cl', size: 7, color: '#8a8a8a', autofit: true })
      ] }) },
      { id: 'avisos', name: 'Avisos (fondo verde)', make: () => ({ bg: GREEN, elements: [
        make('text', { x: M, y: 16, w: IW, h: 20, text: 'Avisos', size: 26, bold: true, color: '#ffffff', align: 'left', font: SANS }),
        make('rect', { x: M, y: 40, w: 28, h: 1.2, fill: '#e8c872' }),
        make('text', { x: M, y: 50, w: IW, h: 130, text: 'Horarios de misa\n\nIntenciones de la semana\n\nActividades de la comunidad',
          size: 12, color: '#ffffff', align: 'left', valign: 'top', font: SANS, lh: 1.3 }),
        make('text', { x: M, y: 196, w: IW, h: 12, text: '{{parroquia}}', size: 8, color: '#cfd8c8', align: 'left', font: SANS, autofit: true })
      ] }) },
      { id: 'marco6', name: 'Sencilla con marco', make: () => ({ bg: '#ffffff', elements: [
        make('rect', { x: 5, y: 5, w: W - 10, h: H - 10, fill: '', stroke: GREEN, strokeW: 0.8, radius: 2 }),
        make('image', { x: W / 2 - 20, y: 50, w: 40, h: 40, src: '{{foto}}', radius: 20 }),
        make('text', { x: M, y: 100, w: IW, h: 34, text: '{{parroquia}}', size: 14, bold: true, color: GREEN, autofit: true }),
        make('rect', { x: W / 2 - 11, y: 140, w: 22, h: 0.7, fill: GOLD }),
        make('text', { x: M, y: 146, w: IW, h: 34, text: 'Gracias por cantar con nosotros', size: 14, italic: true, color: '#555555', autofit: true }),
        make('text', { x: M, y: 196, w: IW, h: 8, text: 'Cancionero Litúrgico · cancioneroliturgico.cl', size: 7, color: '#8a8a8a', autofit: true })
      ] }) }
    ]
  };

  const defaultDesign = (key, i) => (PRESETS[key] || PRESETS.p1)[i || 0].make();

  root.PortadaRender = { REF_W, REF_H, FONTS, fill, load, cached, failed, preload, imageSources, draw, render, toDataURL,
    make, newId, PRESETS, defaultDesign };
})(typeof window !== 'undefined' ? window : globalThis);
