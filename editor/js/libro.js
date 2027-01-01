'use strict';
// Libro de la Biblioteca: portada numerada, reseña, índices, cantos a doble columna y agradecimientos.
// Lo usa la vista previa de imprimir.js. No depende de las pestañas abiertas.

const LIBRO_MARGEN = { inner: 18, outer: 12, top: 14, bottom: 16 };
const LIBRO_SINONIMOS = [
  ['Acto penitencial', 'Señor ten piedad (Kyrie)', 'Señor ten piedad', 'Perdón', 'Piedad', 'Kyrie'],
  ['Aleluya', 'Aclamación al Evangelio', 'Aclamación'],
  ['Post evangelio', 'Postevangelio', 'Después del Evangelio'],
  ['Ofertorio', 'Presentación de los dones', 'Ofrenda', 'Ofrendas'],
  ['Santo', 'Sanctus'],
  ['Cordero de Dios', 'Cordero', 'Agnus', 'Agnus Dei'],
  ['Salida', 'Envío', 'Despedida'],
  ['Salmo responsorial', 'Salmo', 'Salmos', 'Leccionales'],
  ['Padre Nuestro', 'Padrenuestro'],
  ['Paz', 'Saludo de la paz'],
  ['Canto a María', 'María', 'Virgen', 'Marianos', 'Mariano']
];
const LIBRO_TIEMPO_EXTRA = [
  ['Navidad', 'Villancicos', 'Villancico'],
  ['Cuaresma', 'Cuaresma'],
  ['Semana Santa', 'Semana Santa']
];

const libro = {
  cargando: false, listo: false, error: '', progreso: '',
  canciones: [], todas: [], parroquia: null, gracias: null, misas: [], lit: null,
  resena: '', impresor: '', ejemplar: null, fecha: '',
  comunidad: '', repertorio: 'completa', sugerencias: true, anio: 0,
  marcadas: new Set(), filtro: '', avisoRepertorio: '', anexo: null, anexoError: '',
  gruposAbiertos: new Set(), anexoPendiente: false
};

function libroApi() {
  return (window.MONTECARMELO_CONFIG || {}).apiUrl || '';
}

function libroNorm(s) {
  return typeof tagNorm === 'function' ? tagNorm(s)
    : String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function libroMomentos() {
  const g = typeof TAG_FAMILIES !== 'undefined' && TAG_FAMILIES.catolico?.groups.find(x => x.name === 'Momentos de la misa');
  return g ? g.tags : ['Entrada', 'Acto penitencial', 'Gloria', 'Salmo responsorial', 'Aleluya', 'Post evangelio',
    'Ofertorio', 'Santo', 'Cordero de Dios', 'Comunión', 'Acción de gracias', 'Salida', 'Canto a María'];
}

function libroTiempos() {
  const g = typeof TAG_FAMILIES !== 'undefined' && TAG_FAMILIES.catolico?.groups.find(x => x.name === 'Tiempos litúrgicos');
  return g ? g.tags : ['Adviento', 'Navidad', 'Tiempo ordinario', 'Cuaresma', 'Semana Santa', 'Pascua', 'Pentecostés'];
}

function claveMomentoLibro(t) {
  const k = libroNorm(t);
  const g = LIBRO_SINONIMOS.find(lista => lista.some(x => libroNorm(x) === k));
  return g ? libroNorm(g[0]) : k;
}

function momentoDeCancion(tags) {
  const orden = libroMomentos();
  let mejor = '', mejorI = 999;
  for (const t of tags || []) {
    const k = claveMomentoLibro(t);
    const i = orden.findIndex(x => claveMomentoLibro(x) === k);
    if (i >= 0 && i < mejorI) { mejorI = i; mejor = orden[i]; }
  }
  return mejor || 'Otros cantos';
}

function tiempoDeCancion(tags) {
  const orden = libroTiempos();
  for (const t of tags || []) {
    const k = libroNorm(t);
    const hit = orden.find(x => libroNorm(x) === k);
    if (hit) return hit;
    const extra = LIBRO_TIEMPO_EXTRA.find(([, ...als]) => als.some(a => libroNorm(a) === k));
    if (extra) return extra[0];
    if (k === 'villancicos' || k === 'villancico') return 'Navidad';
  }
  return 'Todo el año';
}

function creditosDe(doc, meta) {
  if (typeof creditsText === 'function' && doc?.credits) {
    const t = creditsText(doc.credits);
    if (t) return t;
  }
  const letra = meta?.letraDe || '', musica = meta?.musicaDe || '';
  if (letra && musica && letra.toLowerCase() === musica.toLowerCase()) return 'Letra y música: ' + letra;
  return [letra && 'Letra: ' + letra, musica && 'Música: ' + musica].filter(Boolean).join(' · ');
}

function sesionLibro() {
  try { return typeof mcSesion === 'function' ? mcSesion() : null; } catch (_) { return null; }
}

function nombreSesionLibro() {
  const s = sesionLibro();
  return (s && (s.nombre || s.nombres || s.email)) || '';
}

async function libroGet(accion) {
  const api = libroApi();
  if (!api) throw new Error('Falta la dirección del servidor de la parroquia.');
  const res = await fetch(api + (api.includes('?') ? '&' : '?') + 'accion=' + encodeURIComponent(accion));
  const r = await res.json();
  if (!r.ok) throw new Error(r.error || 'No se pudo leer ' + accion);
  return r;
}

async function textosPorTandas(ids, aviso) {
  const api = libroApi();
  const map = new Map();
  const lote = 8;
  for (let i = 0; i < ids.length; i += lote) {
    const trozo = ids.slice(i, i + lote);
    const partes = await Promise.all(trozo.map(async id => {
      const res = await fetch(api + (api.includes('?') ? '&' : '?') + 'accion=cancion&id=' + encodeURIComponent(id));
      const r = await res.json();
      return [id, r.ok ? (r.texto || '') : ''];
    }));
    partes.forEach(([id, t]) => map.set(id, t));
    aviso?.(Math.min(i + lote, ids.length), ids.length);
  }
  return map;
}

async function cargarLibro(forzar) {
  if (libro.listo && !forzar) return;
  if (libro.cargando) return;
  libro.cargando = true;
  libro.error = '';
  libro.progreso = 'Leyendo la Biblioteca…';
  try {
    const api = libroApi();
    if (!api) throw new Error('Este editor no está conectado al servidor de la parroquia.');
    const [bib, par, agr, mis] = await Promise.all([
      libroGet('biblioteca'),
      libroGet('parroquia').catch(() => ({ parroquia: null })),
      libroGet('agradecimientos').catch(() => null),
      libroGet('misas').catch(() => ({ misas: [] }))
    ]);
    libro.parroquia = par.parroquia || window.MC_DATOS_PARROQUIA || null;
    libro.misas = mis.misas || [];
    if (!libro.anio) libro.anio = anioSugeridoLibro();
    libro.gracias = agr;
    if (!libro.resena) libro.resena = textoResenaPorDefecto(libro.parroquia);
    if (!libro.impresor) libro.impresor = nombreSesionLibro();
    const lista = bib.canciones || [];
    libro.progreso = 'Leyendo las letras…';
    let textos = null;
    try {
      const t = await libroGet('bibliotecaTextos');
      if (Array.isArray(t.canciones) && t.canciones.length) textos = new Map(t.canciones.map(c => [c.id, c.texto || '']));
    } catch (_) { /* el servidor todavía no tiene el listado: se piden de a tandas */ }
    if (!textos) textos = await textosPorTandas(lista.map(c => c.id), (n, tot) => {
      libro.progreso = 'Leyendo las letras: ' + n + ' de ' + tot;
      const st = document.getElementById('pvStatus');
      if (st) st.innerHTML = '<p>' + escapeHtml(libro.progreso) + '</p>';
    });
    const canciones = [];
    for (const meta of lista) {
      const raw = textos.get(meta.id);
      if (!raw || meta.soloAudio) continue;
      const doc = parseMarkdown(raw, (meta.titulo || 'cancion') + '.md');
      if (!String(doc.text || '').trim()) continue;
      const tags = (doc.tags && doc.tags.length ? doc.tags : meta.etiquetas) || [];
      canciones.push({
        id: meta.id,
        title: (doc.title || meta.titulo || 'Sin título').trim(),
        text: doc.text,
        tags,
        etiquetas: tags,
        titulo: (doc.title || meta.titulo || 'Sin título').trim(),
        inicio: meta.inicio || doc.text,
        audios: meta.audios || [],
        credits: doc.credits,
        creditos: creditosDe(doc, meta),
        momento: momentoDeCancion(tags),
        tiempo: tiempoDeCancion(tags),
        carpeta: meta.carpeta || '',
        carpetasExtra: Array.isArray(meta.carpetasExtra) ? meta.carpetasExtra : []
      });
    }
    const ordenM = [...libroMomentos(), 'Otros cantos'];
    const ordenT = [...libroTiempos(), 'Todo el año'];
    canciones.sort((a, b) => {
      const ma = ordenM.indexOf(a.momento), mb = ordenM.indexOf(b.momento);
      if (ma !== mb) return (ma < 0 ? 99 : ma) - (mb < 0 ? 99 : mb);
      const ta = ordenT.indexOf(a.tiempo), tb = ordenT.indexOf(b.tiempo);
      if (ta !== tb) return (ta < 0 ? 99 : ta) - (tb < 0 ? 99 : tb);
      return a.title.localeCompare(b.title, 'es');
    });
    libro.todas = canciones;
    if (libro.repertorio === 'habitual' && !libro.marcadas.size) marcarHabitualesLibro();
    aplicarSeleccionLibro();
    libro.progreso = 'Armando las sugerencias del año…';
    await prepararAnexoLibro();
    libro.listo = true;
    libro.progreso = '';
  } catch (e) {
    libro.error = e.message || String(e);
    libro.listo = false;
  } finally {
    libro.cargando = false;
  }
}

function textoResenaPorDefecto(p) {
  if (!p) return 'El Cancionero Litúrgico nació en la Parroquia Nuestra Señora del Monte Carmelo y reúne los cantos de la misa con su letra y sus acordes.';
  const partes = [p.lema, p.descripcion].map(s => String(s || '').trim()).filter(Boolean);
  if (partes.length) return partes.join('\n\n');
  return (p.nombre || 'Esta comunidad') + ' reúne en este libro los cantos de la misa con su letra y sus acordes. El Cancionero Litúrgico nació en la Parroquia Nuestra Señora del Monte Carmelo.';
}

function anioSugeridoLibro() {
  const d = new Date();
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}

function comunidadesLibro() {
  const p = libro.parroquia || {};
  if (Array.isArray(p.comunidades) && p.comunidades.length) {
    return p.comunidades.map(c => ({ slug: c.slug, nombre: c.nombre || c.slug })).filter(c => c.slug);
  }
  if (typeof MC_COMUNIDADES === 'object' && MC_COMUNIDADES) {
    return Object.entries(MC_COMUNIDADES).map(([slug, nombre]) => ({ slug, nombre: nombre || slug }));
  }
  return [];
}

function nombreDestinoLibro() {
  const p = libro.parroquia || {};
  if (libro.comunidad) {
    const c = comunidadesLibro().find(x => x.slug === libro.comunidad);
    return (c && c.nombre) || libro.comunidad;
  }
  return p.nombre || p.nombreCorto || 'Parroquia';
}

function misasDeAlcanceLibro() {
  const todas = libro.misas || [];
  if (!libro.comunidad) return todas;
  return todas.filter(m => m.comunidad === libro.comunidad);
}

function idsHabitualesLibro() {
  const ids = new Set();
  for (const m of misasDeAlcanceLibro()) {
    for (const mom of m.momentos || []) {
      for (const c of mom.canciones || []) if (c.cancionId) ids.add(c.cancionId);
    }
  }
  return ids;
}

function textoAvisoMarcasLibro() {
  const n = libro.marcadas.size;
  if (!n) return 'No hay canciones marcadas. Abre una carpeta o busca una canción para marcarla.';
  return n + (n === 1 ? ' canción marcada' : ' canciones marcadas') +
    ' para este libro. Abre una carpeta o busca una canción para marcar o desmarcar.';
}

function marcarHabitualesLibro() {
  const hab = idsHabitualesLibro();
  const enLibro = new Set((libro.todas || []).map(c => c.id));
  libro.marcadas = new Set([...hab].filter(id => enLibro.has(id)));
  const n = libro.marcadas.size;
  if (!misasDeAlcanceLibro().length) {
    libro.avisoRepertorio = 'Todavía no hay cancioneros anteriores. Marca las canciones que esta comunidad canta.';
  } else if (!n) {
    libro.avisoRepertorio = 'Los cancioneros anteriores no tienen cantos con letra en la Biblioteca. Marca las canciones a mano.';
  } else {
    libro.avisoRepertorio = 'Se marcaron ' + n + (n === 1 ? ' canción' : ' canciones') +
      ' de los cancioneros anteriores. Abre una carpeta o busca una canción para desmarcar o sumar otras.';
  }
}

function aplicarSeleccionLibro() {
  const base = libro.todas || [];
  const lista = (libro.repertorio === 'habitual' ? base.filter(c => libro.marcadas.has(c.id)) : base).map(c => ({ ...c }));
  lista.forEach((c, i) => { c.nro = i + 1; });
  libro.canciones = lista;
  libro.anexo = null;
}

function libroCambioOpciones() {
  libro.ejemplar = null;
  libro.fecha = '';
}

async function asegurarLiturgiaLibro() {
  if (libro.lit) return libro.lit;
  libro.lit = await import(new URL('../js/liturgia.js', document.baseURI).href);
  return libro.lit;
}

function bibliotecaParaSugerir() {
  // El libro impreso usa la letra: una canción sin audio también puede sugerirse si está marcada.
  return (libro.canciones || []).map(c => ({
    id: c.id,
    titulo: c.title,
    etiquetas: c.tags || c.etiquetas || [],
    inicio: c.inicio || c.text || '',
    audios: (c.audios && c.audios.length) ? c.audios : [{ url: 'https://cancioneroliturgico.cl/libro' }]
  }));
}

function misaPreviaDelDia(lit, fecha, nombre) {
  const misas = misasDeAlcanceLibro()
    .filter(m => !m.celebracion && m.fechaUso)
    .sort((a, b) => String(b.fechaUso).localeCompare(String(a.fechaUso)));
  return misas.find(m => m.fechaUso === fecha)
    || misas.find(m => lit.nombreDelDia(m.fechaUso) === nombre)
    || null;
}

function ponerCantosPrevios(lit, momentos, misa, porId) {
  if (!misa) return;
  for (const mom of momentos) {
    const k = lit.claveMomento(mom.momento);
    const previo = (misa.momentos || []).find(x => lit.claveMomento(x.momento) === k);
    const ids = (previo?.canciones || []).map(c => c.cancionId).filter(id => porId.has(id));
    if (ids.length) mom.canciones = ids.map(id => ({ cancionId: id, desplazamiento: 0 }));
  }
}

function filasDeMomentos(momentos, porId) {
  const filas = [];
  for (const mom of momentos || []) {
    const cantos = (mom.canciones || []).map(c => porId.get(c.cancionId)).filter(Boolean);
    if (!cantos.length) {
      filas.push({ tipo: 'canto', momento: mom.momento, sin: true });
      continue;
    }
    cantos.forEach(c => filas.push({ tipo: 'canto', momento: mom.momento, nro: c.nro, titulo: c.title }));
  }
  return filas;
}

function diasDelAnioLibro(anio) {
  const ini = Date.UTC(anio, 0, 1), fin = Date.UTC(anio + 1, 0, 1);
  return Math.round((fin - ini) / 86400000);
}

function tituloDiaLibro(iso, nombre) {
  const d = new Date(iso + 'T12:00:00');
  const dia = d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric' });
  return dia.charAt(0).toUpperCase() + dia.slice(1) + ' · ' + nombre;
}

let anexoLibroN = 0;
async function prepararAnexoLibro() {
  const gen = ++anexoLibroN;
  libro.anexo = null;
  libro.anexoError = '';
  if (!libro.sugerencias) return;
  if (!libro.canciones.length) {
    libro.anexoError = 'Marca al menos una canción para armar las sugerencias.';
    return;
  }
  try {
    const lit = await asegurarLiturgiaLibro();
    if (gen !== anexoLibroN) return;
    const anio = +libro.anio || anioSugeridoLibro();
    const dias = lit.calendarioLiturgico(anio + '-01-01', diasDelAnioLibro(anio));
    const biblioteca = bibliotecaParaSugerir();
    const porId = new Map(libro.canciones.map(c => [c.id, c]));
    const misas = misasDeAlcanceLibro();
    const filas = [];
    let mes = '';
    const usadasMes = new Set();
    let paso = 0;
    for (const dia of dias) {
      if (gen !== anexoLibroN) return;
      if (++paso % 18 === 0) await new Promise(r => setTimeout(r, 0));
      const mesDia = dia.fecha.slice(0, 7);
      if (mesDia !== mes) {
        mes = mesDia;
        usadasMes.clear();
        const f = new Date(dia.fecha + 'T12:00:00');
        const nomMes = f.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' });
        filas.push({ tipo: 'mes', texto: nomMes.charAt(0).toUpperCase() + nomMes.slice(1) });
      }
      const celebracion = lit.celebracionDelDia(null, dia.fecha);
      const { tiempo, momentos } = lit.momentosDeMisa(dia.fecha, null, celebracion);
      const previa = misaPreviaDelDia(lit, dia.fecha, dia.nombre);
      ponerCantosPrevios(lit, momentos, previa, porId);
      const misa = {
        id: 'libro-' + dia.fecha, comunidad: libro.comunidad || '', fechaUso: dia.fecha,
        tiempoLiturgico: tiempo, celebracion, momentos
      };
      lit.sugerirCantos(misa, null, { biblioteca, misas, evitar: usadasMes });
      for (const mom of momentos) for (const c of mom.canciones || []) if (c.cancionId) usadasMes.add(c.cancionId);
      filas.push({ tipo: 'dia', texto: tituloDiaLibro(dia.fecha, dia.nombre) });
      filas.push(...filasDeMomentos(momentos, porId));
    }

    const porCel = new Map();
    for (const m of misas) {
      if (!m.celebracion || !lit.celebracionPorId(m.celebracion)) continue;
      const prev = porCel.get(m.celebracion);
      if (!prev || String(m.fechaUso || '') > String(prev.fechaUso || '')) porCel.set(m.celebracion, m);
    }
    if (porCel.size) {
      filas.push({ tipo: 'mes', texto: 'Celebraciones preparadas' });
      for (const cel of lit.CELEBRACIONES) {
        const previa = porCel.get(cel.id);
        if (!previa) continue;
        const fecha = previa.fechaUso || anio + '-01-01';
        const { tiempo, momentos } = lit.momentosDeMisa(fecha, null, cel.id);
        ponerCantosPrevios(lit, momentos, previa, porId);
        const misa = {
          id: 'libro-cel-' + cel.id, comunidad: libro.comunidad || previa.comunidad || '',
          fechaUso: fecha, tiempoLiturgico: tiempo, celebracion: cel.id, momentos
        };
        lit.sugerirCantos(misa, null, { biblioteca, misas });
        const cuando = previa.fechaUso ? tituloDiaLibro(previa.fechaUso, cel.nombre) : cel.nombre;
        filas.push({ tipo: 'dia', texto: cuando });
        filas.push(...filasDeMomentos(momentos, porId));
      }
    }
    if (gen !== anexoLibroN) return;
    libro.anexo = filas;
  } catch (e) {
    if (gen !== anexoLibroN) return;
    libro.anexoError = e.message || String(e);
    libro.anexo = [];
  }
}

async function actualizarLibroImpreso() {
  aplicarSeleccionLibro();
  await prepararAnexoLibro();
}

function libroGeometry(o) {
  const p = PAPERS[o.papel] || PAPERS.carta;
  const land = o.orientacion === 'horizontal';
  const W = land ? p.h : p.w, H = land ? p.w : p.h;
  const innerW = W - LIBRO_MARGEN.inner - LIBRO_MARGEN.outer;
  const innerH = H - LIBRO_MARGEN.top - LIBRO_MARGEN.bottom;
  return {
    W, H, innerW, innerH,
    colH: innerH * PX_PER_MM - 2,
    colW: (innerW - SONG_PAGE.gap) / 2,
    left: n => (n % 2 ? LIBRO_MARGEN.inner : LIBRO_MARGEN.outer)
  };
}

function paginaLibro(g, n, inner, label) {
  return pageHtml(g.W, g.H, inner, label || ('Página ' + n));
}

function cajaLibro(g, n, html, extra = '') {
  return `<div class="pv-libro-caja" style="left:${g.left(n)}mm;top:${LIBRO_MARGEN.top}mm;width:${g.innerW}mm;height:${g.innerH}mm;${extra}">${html}</div>`;
}

function pieLibro(n) {
  return `<div class="pv-foot">${n}</div>`;
}

function fechaLarga(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (isNaN(d)) return '';
  const t = d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function htmlPortada(g, n, o) {
  const p = libro.parroquia || {};
  const titulo = escapeHtml((o.titulo || '').trim() || 'Cancionero Litúrgico');
  const ej = libro.ejemplar;
  const ejemplar = ej ? ('Ejemplar N.º ' + ej.n) : 'Ejemplar N.º —';
  const fecha = escapeHtml(libro.fecha || fechaLarga(ej?.cuando));
  const quien = escapeHtml(libro.impresor || ej?.nombre || '');
  const kicker = libro.comunidad ? nombreDestinoLibro() : (p.nombreCorto || p.nombre || 'Cancionero Litúrgico');
  return paginaLibro(g, n, cajaLibro(g, n, `<div class="pv-libro-portada">
      <p class="pv-libro-kicker">${escapeHtml(kicker)}</p>
      <h1>${titulo}</h1>
      <p class="pv-libro-sub">Cantos de la misa con letra y acordes</p>
      <p class="pv-libro-ej">${escapeHtml(ejemplar)}</p>
      <p>${fecha}</p>
      ${quien ? `<p>Impreso por ${quien}</p>` : '<p class="pv-libro-aviso">Indica quién imprime este ejemplar</p>'}
    </div>`), 'Portada');
}

function htmlTexto(g, n, titulo, cuerpo, label) {
  const paras = String(cuerpo || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean)
    .map(t => `<p>${escapeHtml(t).replace(/\n/g, '<br>')}</p>`).join('');
  return paginaLibro(g, n, cajaLibro(g, n, `<div class="pv-libro-prosa"><h2>${escapeHtml(titulo)}</h2>${paras}</div>`) + pieLibro(n), label);
}

function itemsIndice(filas) {
  return filas.map((f, i) => ({
    id: 'idx:' + i, line: 0,
    units: [{ html: `<div class="pv-libro-idx"><b>${f.nro}</b><span>${escapeHtml(f.titulo)}</span>` +
      (f.autor ? `<small>${escapeHtml(f.autor)}</small>` : '') + `<i></i><em>${f.pag || ''}</em></div>` }]
  }));
}

function packBloques(items, g, pt, cls) {
  if (!items.length) return [];
  const cols = packColumns(measureItems(items, g.colW, pt, cls).list, g.colH);
  return chunk(cols, 2);
}

function layoutCuerpo(g, o, lyricsOnly, pt, startPage) {
  const cls = (lyricsOnly ? 'pv-lyrics ' : '') + 'pv-libro';
  const pages = [];
  let cols = [[], []], col = 0, used = 0;
  const colLibre = () => g.colH - used;
  const hojaLibre = () => col === 0 ? colLibre() + g.colH : colLibre();
  const paginaVacia = () => !cols[0].length && !cols[1].length;
  const cerrarPagina = () => { pages.push(cols); cols = [[], []]; col = 0; used = 0; };
  const nuevaCol = () => { if (col === 0) { col = 1; used = 0; } else cerrarPagina(); };
  const asegurarImpar = () => {
    if (!paginaVacia()) cerrarPagina();
    while ((startPage + pages.length) % 2 === 0) pages.push([[], []]);
  };

  const ponerMedido = (m) => {
    if (m.it.breakBefore && (cols[0].length || cols[1].length)) nuevaCol();
    let need = m.h;
    if (m.h <= colLibre()) {
      cols[col].push({ it: m.it, from: 0, to: m.us.length });
      used += m.h;
      return;
    }
    if (cols[col].length) { nuevaCol(); }
    if (m.h <= colLibre()) {
      cols[col].push({ it: m.it, from: 0, to: m.us.length });
      used += m.h;
      return;
    }
    let from = 0;
    while (from < m.us.length) {
      let to = from, h = m.extra;
      while (to < m.us.length && h + m.us[to] <= colLibre()) h += m.us[to++];
      if (to === from) {
        if (cols[col].length) { nuevaCol(); continue; }
        h += m.us[to++];
      }
      cols[col].push({ it: m.it, from, to });
      used += h;
      from = to;
      if (from < m.us.length) nuevaCol();
    }
  };

  const ponerItems = (items) => {
    const measured = measureItems(items, g.colW, pt, cls).list;
    measured.forEach(ponerMedido);
  };

  let momento = '', tiempo = '';
  for (const c of libro.canciones) {
    if (c.momento !== momento) {
      momento = c.momento; tiempo = '';
      asegurarImpar();
      ponerItems([{
        id: 'sec:' + momento, line: 0, keepNext: true, breakBefore: true, seccion: true,
        units: [{ html: `<h2 class="pv-libro-sec">${escapeHtml(momento)}</h2>` }]
      }]);
    }
    if (c.tiempo !== tiempo) {
      tiempo = c.tiempo;
      ponerItems([{
        id: 'tmp:' + momento + ':' + tiempo, line: 0, keepNext: true,
        units: [{ html: `<h3 class="pv-libro-tmp">${escapeHtml(tiempo)}</h3>` }]
      }]);
    }
    const items = songItems(c, o, lyricsOnly);
    items[0].songStart = true;
    items[0].songId = c.id;
    const measured = measureItems(items, g.colW, pt, cls).list;
    const alto = measured.reduce((a, m) => a + m.h, 0);
    if (alto <= g.colH * 2 && alto > hojaLibre() && (cols[0].length || cols[1].length)) cerrarPagina();
    else if (measured[0] && measured[0].h + (measured[1]?.h || 0) > colLibre() && (cols[0].length || cols[1].length)
      && alto <= g.colH * 2) {
      // el título y la primera estrofa no caben: pasar de columna o de hoja
      if (col === 0 && measured[0].h + (measured[1]?.h || 0) <= g.colH) nuevaCol();
      else if (alto <= hojaLibre()) { /* sigue en esta hoja */ }
      else cerrarPagina();
    }
    measured.forEach(ponerMedido);
    c._items = items;
  }
  if (cols[0].length || cols[1].length) pages.push(cols);
  return { pages, cls, pt };
}

function primeraPaginaDe(pages, songId) {
  for (let i = 0; i < pages.length; i++) {
    for (const col of pages[i]) {
      if (col.some(s => s.it.doc === songId || s.it.songId === songId)) return i;
    }
  }
  return 0;
}

function htmlPaginaCuerpo(g, n, cols, pt, cls) {
  const wMm = g.colW;
  const colsHtml = cols.map(col => colHtml(col, pt, cls, '')).join('');
  return paginaLibro(g, n,
    `<div class="pv-cols" style="left:${g.left(n)}mm;top:${LIBRO_MARGEN.top}mm;width:${g.innerW}mm;height:${g.innerH}mm;` +
    `grid-template-columns:repeat(2, ${wMm}mm);column-gap:${SONG_PAGE.gap}mm">${colsHtml}</div>` + pieLibro(n));
}

function htmlIndicePaginas(g, start, pages, pt, titulo) {
  return pages.map((cols, i) => {
    const n = start + i;
    const wMm = g.colW;
    const colsHtml = cols.map(col => colHtml(col, pt, 'pv-libro', '')).join('');
    const head = i === 0 ? `<h2 class="pv-libro-sec" style="position:absolute;left:${g.left(n)}mm;top:${LIBRO_MARGEN.top}mm;right:${LIBRO_MARGEN.outer}mm">${escapeHtml(titulo)}</h2>` : '';
    const top = i === 0 ? LIBRO_MARGEN.top + 12 : LIBRO_MARGEN.top;
    const h = i === 0 ? g.innerH - 12 : g.innerH;
    return paginaLibro(g, n, head +
      `<div class="pv-cols" style="left:${g.left(n)}mm;top:${top}mm;width:${g.innerW}mm;height:${h}mm;` +
      `grid-template-columns:repeat(2, ${wMm}mm);column-gap:${SONG_PAGE.gap}mm">${colsHtml}</div>` + pieLibro(n),
      titulo + (pages.length > 1 ? ' · ' + (i + 1) : ''));
  }).join('');
}

function paginasIndice(filas, g, pt) {
  const items = itemsIndice(filas);
  // La primera hoja del índice lleva título; las demás usan el mismo alto para no desbordar.
  const colH = (g.innerH - 12) * PX_PER_MM - 2;
  const cols = packColumns(measureItems(items, g.colW, pt, 'pv-libro').list, colH);
  return chunk(cols, 2);
}

function textoResenaLibro() {
  const resenaTxt = (libro.resena || textoResenaPorDefecto(libro.parroquia)).trim();
  const parroquia = libro.parroquia || {};
  const caps = (parroquia.comunidades || []).map(c => c.nombre).filter(Boolean);
  const destino = nombreDestinoLibro();
  return [destino, parroquia.nombre && destino !== parroquia.nombre ? parroquia.nombre : '', resenaTxt,
    !libro.comunidad && caps.length ? 'Comunidades: ' + caps.join(', ') + '.' : '']
    .filter(Boolean).join('\n\n');
}

function bloquesAgradecimientosLibro() {
  const a = libro.gracias || {};
  const bloques = [];
  const add = (tipo, texto) => bloques.push({ tipo, texto });
  add('h2', 'Agradecimientos');
  add('p', 'El Cancionero Litúrgico existe gracias a muchas personas: quienes escribieron los cantos, quienes los grabaron y las comunidades que lo usan.');
  add('h3', 'Quienes nos inspiraron');
  add('p', 'cancionerocatolico.cl, por su trabajo de años reuniendo letras, acordes y audios. René Valencia, cuyo sitio usamos por tantos años para preparar y cantar la misa.');
  add('h3', 'Cantos propios');
  add('p', 'Marcos Mora Vitta, creador del Cancionero Litúrgico: letra y música de Gloria pal Monte y Cordero Solemne.');
  const autores = (a.autores || []).map(x => x.nombre).filter(Boolean);
  add('h3', 'Quienes escribieron los cantos');
  add('p', autores.length ? autores.join(' · ')
    : 'Todavía faltan los créditos de muchas canciones. Si sabes quién compuso alguna, cuéntanos para nombrarla aquí.');
  const colab = a.colaboradores || [];
  add('h3', 'Quienes colaboran');
  add('p', colab.length ? colab.join(' · ') : 'Gracias a quienes suben canciones, audios y cancioneros.');
  const canales = (a.canales || []).slice(0, 24).map(x => x.nombre).filter(Boolean);
  const sitios = (a.sitios || []).map(x => x.sitio).filter(Boolean);
  if (canales.length || sitios.length) {
    add('h3', 'Quienes grabaron los cantos');
    add('p', [...canales, ...sitios].join(' · '));
  }
  return bloques;
}

function htmlAgradecimientos(g, start) {
  const html = `<div class="pv-libro-prosa">${bloquesAgradecimientosLibro().map(b =>
    b.tipo === 'p' ? `<p>${escapeHtml(b.texto)}</p>` : `<${b.tipo}>${escapeHtml(b.texto)}</${b.tipo}>`).join('')}</div>`;
  // una o más páginas: si no cabe, se deja fluir en una caja con overflow visible y se parte a ojo en 2 páginas si hace falta
  return { html, paginas: 1, start };
}

const LIBRO_CARPETAS_MISA = [
  'Entrada', 'Perdón', 'Gloria', 'Salmos', 'Leccionales', 'Aleluya', 'Post evangelio',
  'Ofertorio', 'Santo', 'Padrenuestro', 'Paz', 'Cordero', 'Comunión', 'Acción de gracias',
  'Salida', 'Marianos'
];

function rutasCarpetaLibro(c) {
  const out = [];
  const add = r => { const t = String(r || '').trim(); if (t && !out.includes(t)) out.push(t); };
  add(c.carpeta);
  (c.carpetasExtra || []).forEach(add);
  return out;
}

function grupoCarpetaLibro(ruta) {
  const partes = String(ruta || '').split('/').map(s => s.trim()).filter(Boolean);
  if (partes[0] === 'Momentos litúrgicos' && partes[1]) return { tipo: 'momento', nombre: partes[1] };
  return { tipo: 'otros', nombre: 'Otros' };
}

function gruposSelectorLibro(lista) {
  const porNombre = new Map();
  const meter = (g, c, ruta) => {
    let grupo = porNombre.get(g.nombre);
    if (!grupo) {
      grupo = { tipo: g.tipo, nombre: g.nombre, canciones: [] };
      porNombre.set(g.nombre, grupo);
    }
    if (!grupo.canciones.some(x => x.id === c.id)) grupo.canciones.push({ ...c, rutaGrupo: ruta || '' });
  };
  for (const c of lista) {
    const rutas = rutasCarpetaLibro(c);
    if (!rutas.length) meter({ tipo: 'otros', nombre: 'Otros' }, c, '');
    else rutas.forEach(r => meter(grupoCarpetaLibro(r), c, r));
  }
  const grupos = [...porNombre.values()];
  const ordenMisa = nombre => {
    const i = LIBRO_CARPETAS_MISA.findIndex(x => libroNorm(x) === libroNorm(nombre));
    return i < 0 ? 999 : i;
  };
  grupos.sort((a, b) => {
    if (a.tipo !== b.tipo) return a.tipo === 'otros' ? 1 : b.tipo === 'otros' ? -1 : 0;
    if (a.tipo === 'otros') return 0;
    const ma = ordenMisa(a.nombre), mb = ordenMisa(b.nombre);
    if (ma !== mb) return ma - mb;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
  grupos.forEach(g => g.canciones.sort((a, b) => a.title.localeCompare(b.title, 'es')));
  return grupos;
}

function htmlSelectorCarpetasLibro(lista) {
  const grupos = gruposSelectorLibro(lista);
  if (!grupos.length) return '<p class="hint">No hay canciones con ese nombre.</p>';
  if (!libro.gruposAbiertos) libro.gruposAbiertos = new Set();
  const buscando = !!libroNorm(libro.filtro);
  return `<div class="pv-libro-grupos">${grupos.map(g => {
    const marcadas = g.canciones.filter(c => libro.marcadas.has(c.id)).length;
    const abierto = buscando || libro.gruposAbiertos.has(g.nombre);
    return `<details class="pv-libro-grupo" data-grupo="${escapeHtml(g.nombre)}"${abierto ? ' open' : ''}>
      <summary>
        <input type="checkbox" data-libro-grupo="${escapeHtml(g.nombre)}"${marcadas === g.canciones.length && g.canciones.length ? ' checked' : ''} title="Marcar o desmarcar esta carpeta" aria-label="Marcar o desmarcar ${escapeHtml(g.nombre)}">
        ${escapeHtml(g.nombre)} <small>${marcadas} de ${g.canciones.length}</small>
      </summary>
      <div class="pv-songs">${g.canciones.map(c => `<label data-titulo="${escapeHtml(c.title)}"><input type="checkbox" data-libro-canto="${escapeHtml(c.id)}"${libro.marcadas.has(c.id) ? ' checked' : ''}>
        ${escapeHtml(c.title)}${g.tipo === 'otros' && c.rutaGrupo ? ` <small>${escapeHtml(c.rutaGrupo)}</small>` : ''}</label>`).join('')}</div>
    </details>`;
  }).join('')}</div>`;
}

function sincronizarSelectorLibro() {
  const aviso = document.getElementById('pvLibroAviso');
  if (aviso) aviso.textContent = libro.avisoRepertorio || textoAvisoMarcasLibro();
  document.querySelectorAll('.pv-libro-grupo').forEach(g => {
    const boxes = [...g.querySelectorAll('input[data-libro-canto]')];
    let n = 0;
    boxes.forEach(b => {
      const on = libro.marcadas.has(b.dataset.libroCanto);
      b.checked = on;
      if (on) n++;
    });
    const small = g.querySelector('summary small');
    if (small) small.textContent = n + ' de ' + boxes.length;
    const cab = g.querySelector('input[data-libro-grupo]');
    if (cab) {
      cab.checked = boxes.length > 0 && n === boxes.length;
      cab.indeterminate = n > 0 && n < boxes.length;
    }
  });
}

function armarLibroDocumento() {
  const anexo = libro.anexo, anexoError = libro.anexoError;
  aplicarSeleccionLibro();
  libro.anexo = anexo;
  libro.anexoError = anexoError;
  if (!libro.canciones.length) return null;
  const o = typeof pv !== 'undefined' ? pv.opts : {};
  const lyricsOnly = !o.acordes;
  const alfa = [...libro.canciones].sort((a, b) => a.title.localeCompare(b.title, 'es'))
    .map(c => ({ nro: c.nro, titulo: c.title, autor: c.creditos }));
  const porMomento = [];
  let mom = '', tmp = '';
  for (const c of libro.canciones) {
    if (c.momento !== mom) { mom = c.momento; tmp = ''; porMomento.push({ nro: '', titulo: mom, seccion: true }); }
    if (c.tiempo !== tmp) { tmp = c.tiempo; porMomento.push({ nro: '', titulo: tmp, seccion: true, tiempo: true }); }
    porMomento.push({ nro: c.nro, titulo: c.title, autor: c.creditos });
  }
  return {
    titulo: (o.titulo || '').trim() || 'Cancionero Litúrgico',
    destino: nombreDestinoLibro(),
    subtitulo: lyricsOnly ? 'Cantos de la misa' : 'Cantos de la misa con letra y acordes',
    resena: textoResenaLibro(),
    lyricsOnly,
    comentarios: !!o.comentarios,
    secciones: o.secciones !== false,
    papel: o.papel || 'carta',
    orientacion: o.orientacion || 'vertical',
    letra: +o.letra || 11,
    alfa,
    canciones: libro.canciones.map(c => ({
      nro: c.nro, title: c.title, text: c.text, creditos: c.creditos,
      momento: c.momento, tiempo: c.tiempo, audios: c.audios || []
    })),
    porMomento,
    sugerencias: libro.sugerencias && libro.anexo && libro.anexo.length ? libro.anexo : null,
    anio: libro.anio || anioSugeridoLibro(),
    gracias: bloquesAgradecimientosLibro()
  };
}

function layoutLibro() {
  const o = pv.opts, lyricsOnly = !o.acordes;
  if (libro.cargando) return { html: '', status: '<p>' + escapeHtml(libro.progreso || 'Preparando el libro…') + '</p>' };
  if (libro.error) return { html: '', status: '<p class="pv-warn">' + escapeHtml(libro.error) + '</p>' };
  if (!libro.listo) return { html: '', status: '<p>Preparando el libro…</p>' };
  if (!libro.todas.length) return { html: '', status: '<p class="pv-warn">La Biblioteca no tiene canciones con letra para el libro.</p>' };
  if (!libro.canciones.length) return { html: '', status: '<p class="pv-warn">Marca al menos una canción para armar el libro.</p>' };

  const g = libroGeometry(o);
  const ptPedido = +o.letra || 11;
  const lyricsCls = (lyricsOnly ? 'pv-lyrics ' : '') + 'pv-libro';
  let pt = ptPedido;
  if (!lyricsOnly) {
    const muestra = libro.canciones.slice(0, 40).flatMap(c => songItems(c, o, false));
    pt = Math.min(ptPedido, fitWidth(muestra.length ? muestra : songItems(libro.canciones[0], o, false), g.colW, lyricsCls, ptPedido));
  }

  // Armar el frente: portada (1), blanco (2), reseña, índice alfabético. El cuerpo empieza en impar.
  const resenaFull = textoResenaLibro();

  const idxPt = Math.max(9, Math.min(11, pt));
  const alfa = [...libro.canciones].sort((a, b) => a.title.localeCompare(b.title, 'es'))
    .map(c => ({ nro: c.nro, titulo: c.title, autor: c.creditos, id: c.id, pag: 0 }));

  // páginas del índice: se calculan con números de página tentativos y se corrigen
  const placeholders = alfa.map(f => ({ ...f, pag: 888 }));
  let idxPages = paginasIndice(placeholders, g, idxPt);
  let nIdx = Math.max(1, idxPages.length);

  let n = 1; // portada
  n++; // blanco detrás de la portada
  n++; // reseña
  const pagResena = n; n++;
  if (n % 2 === 0) n++; // índice en impar
  const pagIdx = n;
  n += nIdx;
  if (n % 2 === 0) n++;
  let pagCuerpo = n;
  let cuerpo = layoutCuerpo(g, o, lyricsOnly, pt, pagCuerpo);
  alfa.forEach(f => { f.pag = pagCuerpo + primeraPaginaDe(cuerpo.pages, f.id); });
  libro.canciones.forEach(c => { c.pag = pagCuerpo + primeraPaginaDe(cuerpo.pages, c.id); });
  idxPages = paginasIndice(alfa, g, idxPt);
  if (idxPages.length !== nIdx) {
    nIdx = idxPages.length;
    n = pagIdx + nIdx;
    if (n % 2 === 0) n++;
    pagCuerpo = n;
    cuerpo = layoutCuerpo(g, o, lyricsOnly, pt, pagCuerpo);
    alfa.forEach(f => { f.pag = pagCuerpo + primeraPaginaDe(cuerpo.pages, f.id); });
    libro.canciones.forEach(c => { c.pag = pagCuerpo + primeraPaginaDe(cuerpo.pages, c.id); });
    idxPages = paginasIndice(alfa, g, idxPt);
  }
  const cuerpoStart = pagCuerpo;

  const porMomento = [];
  let mom = '', tmp = '';
  for (const c of libro.canciones) {
    if (c.momento !== mom) { mom = c.momento; tmp = ''; porMomento.push({ nro: '', titulo: mom, autor: '', pag: c.pag, seccion: true }); }
    if (c.tiempo !== tmp) { tmp = c.tiempo; porMomento.push({ nro: '', titulo: '    ' + tmp, autor: '', pag: c.pag, seccion: true }); }
    porMomento.push({ nro: c.nro, titulo: c.title, autor: c.creditos, pag: c.pag });
  }
  const finPages = paginasIndice(porMomento, g, idxPt);

  let html = '';
  html += htmlPortada(g, 1, o);
  html += paginaLibro(g, 2, '', 'Hoja en blanco');
  html += htmlTexto(g, pagResena, 'Nuestra comunidad', resenaFull, 'Reseña');
  let p = pagResena + 1;
  while (p < pagIdx) { html += paginaLibro(g, p, '', 'Hoja en blanco'); p++; }
  html += htmlIndicePaginas(g, pagIdx, idxPages, idxPt, 'Índice alfabético');
  p = pagIdx + idxPages.length;
  while (p < cuerpoStart) { html += paginaLibro(g, p, '', 'Hoja en blanco'); p++; }

  cuerpo.pages.forEach((cols, i) => {
    html += htmlPaginaCuerpo(g, cuerpoStart + i, cols, pt, cuerpo.cls);
  });

  let finStart = cuerpoStart + cuerpo.pages.length;
  if (finStart % 2 === 0) {
    html += paginaLibro(g, finStart, '', 'Hoja en blanco');
    finStart++;
  }
  html += htmlIndicePaginas(g, finStart, finPages, idxPt, 'Índice por momentos litúrgicos');
  let sig = finStart + finPages.length;
  if (libro.sugerencias && libro.anexo && libro.anexo.length) {
    if (sig % 2 === 0) {
      html += paginaLibro(g, sig, '', 'Hoja en blanco');
      sig++;
    }
    const anexoPages = paginasAnexo(libro.anexo, g, idxPt);
    html += htmlAnexoPaginas(g, sig, anexoPages, idxPt);
    sig += anexoPages.length;
  }
  let agStart = sig;
  if (agStart % 2 === 0) {
    html += paginaLibro(g, agStart, '', 'Hoja en blanco');
    agStart++;
  }
  const ag = htmlAgradecimientos(g, agStart);
  html += paginaLibro(g, agStart, cajaLibro(g, agStart, ag.html) + pieLibro(agStart), 'Agradecimientos');

  pv.pageW = g.W; pv.pageH = g.H;
  const total = agStart;
  const ej = libro.ejemplar ? ` · ejemplar N.º ${libro.ejemplar.n}` : '';
  const quien = escapeHtml(nombreDestinoLibro());
  const status = `<p><b>${quien} · ${libro.canciones.length} canciones · ${total} páginas · letra de ${fmtPt(pt)} pt · doble columna</b>${ej}</p>` +
    (libro.sugerencias ? `<p>Incluye las sugerencias de los domingos y fiestas de ${libro.anio}, solo con las canciones de este libro.</p>` : '') +
    (libro.anexoError ? `<p class="pv-warn">${escapeHtml(libro.anexoError)}</p>` : '') +
    (typeof pv !== 'undefined' && pv.exportar
      ? '<p>El archivo exportado lleva índices, cantos y sugerencias a doble columna, para abrirlo y personalizarlo.</p>'
      : '<p>Imprime a <b>doble cara, girando por el borde largo</b>. En el diálogo del navegador puedes elegir <b>Guardar como PDF</b>.</p>') +
    (pt < ptPedido ? `<p class="hint">La letra bajó a ${fmtPt(pt)} pt para que los acordes quepan en la columna.</p>` : '');
  return { html, status };
}

function itemsAnexo(filas) {
  return filas.map((f, i) => {
    let html;
    if (f.tipo === 'mes') html = `<h2 class="pv-libro-sec">${escapeHtml(f.texto)}</h2>`;
    else if (f.tipo === 'dia') html = `<h3 class="pv-libro-tmp">${escapeHtml(f.texto)}</h3>`;
    else if (f.sin) html = `<div class="pv-libro-sug pv-libro-sug-vacio"><b>${escapeHtml(f.momento)}</b><span>Sin canto marcado</span></div>`;
    else html = `<div class="pv-libro-sug"><b>${escapeHtml(f.momento)}</b><span>${f.nro} · ${escapeHtml(f.titulo)}</span></div>`;
    return {
      id: 'sug:' + i, line: 0,
      keepNext: f.tipo === 'mes' || f.tipo === 'dia',
      breakBefore: f.tipo === 'mes' && i > 0,
      units: [{ html }]
    };
  });
}

function paginasAnexo(filas, g, pt) {
  const items = itemsAnexo(filas);
  const colH = (g.innerH - 12) * PX_PER_MM - 2;
  const cols = packColumns(measureItems(items, g.colW, pt, 'pv-libro').list, colH);
  return chunk(cols, 2);
}

function htmlAnexoPaginas(g, start, pages, pt) {
  return pages.map((cols, i) => {
    const n = start + i;
    const wMm = g.colW;
    const colsHtml = cols.map(col => colHtml(col, pt, 'pv-libro', '')).join('');
    const titulo = 'Cancioneros sugeridos · ' + libro.anio;
    const head = i === 0 ? `<h2 class="pv-libro-sec" style="position:absolute;left:${g.left(n)}mm;top:${LIBRO_MARGEN.top}mm;right:${LIBRO_MARGEN.outer}mm">${escapeHtml(titulo)}</h2>` : '';
    const top = i === 0 ? LIBRO_MARGEN.top + 12 : LIBRO_MARGEN.top;
    const h = i === 0 ? g.innerH - 12 : g.innerH;
    return paginaLibro(g, n, head +
      `<div class="pv-cols" style="left:${g.left(n)}mm;top:${top}mm;width:${g.innerW}mm;height:${h}mm;` +
      `grid-template-columns:repeat(2, ${wMm}mm);column-gap:${SONG_PAGE.gap}mm">${colsHtml}</div>` + pieLibro(n),
      titulo + (pages.length > 1 ? ' · ' + (i + 1) : ''));
  }).join('');
}

async function registrarEjemplarLibro() {
  let nombre = (libro.impresor || '').trim() || nombreSesionLibro();
  if (!nombre) {
    nombre = (prompt('Nombre de quien imprime este ejemplar:') || '').trim();
    if (!nombre) throw new Error('Hace falta el nombre de quien imprime el libro.');
    libro.impresor = nombre;
  }
  const s = sesionLibro();
  const api = libroApi();
  try {
    const res = await fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion: 'registrarImpresionLibro', nombre, token: s?.token || '' })
    });
    const r = await res.json();
    if (!r.ok) throw new Error(r.error || 'No se pudo numerar el ejemplar');
    libro.ejemplar = { n: r.n, cuando: r.cuando, nombre: r.nombre };
    libro.fecha = fechaLarga(r.cuando);
    return r;
  } catch (e) {
    if (!confirm('No se pudo numerar el ejemplar en el servidor (' + (e.message || e) + ').\n\n¿Imprimir igual, sin número correlativo?')) throw e;
    libro.ejemplar = { n: '—', cuando: new Date().toISOString(), nombre };
    libro.fecha = fechaLarga();
    return libro.ejemplar;
  }
}

function libroSideHtml() {
  const o = pv.opts;
  const p = libro.parroquia || {};
  const coms = comunidadesLibro();
  const parroquiaNom = p.nombreCorto || p.nombre || 'Toda la parroquia';
  const anio = libro.anio || anioSugeridoLibro();
  const anios = [anio - 1, anio, anio + 1].filter((y, i, a) => y >= 2024 && a.indexOf(y) === i);
  if (!anios.includes(anio)) anios.push(anio);
  anios.sort((a, b) => a - b);
  const q = libroNorm(libro.filtro);
  const lista = [...(libro.todas || [])].sort((a, b) => a.title.localeCompare(b.title, 'es'))
    .filter(c => !q || libroNorm(c.title).includes(q));
  const repertorio = libro.repertorio === 'habitual'
    ? `<div class="pv-libro-repertorio">
        <input type="search" data-libro="filtro" value="${escapeHtml(libro.filtro)}" placeholder="Buscar una canción">
        <span class="hint">Abre una carpeta o busca una canción para marcarla o desmarcarla, también las de Otros.</span>
        ${htmlSelectorCarpetasLibro(lista)}
        <div class="pv-row">
          <button type="button" class="btn small" data-pv="libroHabituales">Las habituales</button>
          <button type="button" class="btn small" data-pv="libroTodasMarcas">Todas</button>
          <button type="button" class="btn small" data-pv="libroNinguna">Ninguna</button>
        </div>
        <span class="hint" id="pvLibroAviso">${escapeHtml(libro.avisoRepertorio || textoAvisoMarcasLibro())}</span>
      </div>`
    : '';
  return `<div class="pv-group"><b>Libro de la Biblioteca</b>
      <span class="hint">Canciones con letra, a doble columna, agrupadas por momento de la misa y tiempo litúrgico.</span></div>
    <div class="pv-group"><b>Para quién</b>
      <select data-libro="comunidad">
        <option value=""${libro.comunidad ? '' : ' selected'}>${escapeHtml(parroquiaNom)} (toda la parroquia)</option>
        ${coms.map(c => `<option value="${escapeHtml(c.slug)}"${libro.comunidad === c.slug ? ' selected' : ''}>${escapeHtml(c.nombre)}</option>`).join('')}
      </select></div>
    <div class="pv-group"><b>Qué canciones</b>${seg('libroRepertorio', libro.repertorio, [['completa', 'Biblioteca completa'], ['habitual', 'Repertorio habitual']])}
      ${repertorio}</div>
    <div class="pv-group"><b>Cancioneros sugeridos</b>
      <label class="pv-check"><input type="checkbox" data-libro="sugerencias"${libro.sugerencias ? ' checked' : ''}> Incluir las misas del año</label>
      <select data-libro="anio">${anios.map(y => `<option value="${y}"${anio === y ? ' selected' : ''}>${y}</option>`).join('')}</select>
      <span class="hint">Cada mes, con sus domingos y fiestas. Solo se proponen canciones marcadas para este libro.</span></div>
    <div class="pv-group"><b>Tinta</b>${seg('tinta', o.tinta, [['color', 'A color'], ['bn', 'Blanco y negro']])}</div>
    <div class="pv-group"><b>Contenido</b>${seg('acordes', o.acordes, [[true, 'Letra y acordes'], [false, 'Solo letra']])}
      ${o.acordes ? check('comentarios', o.comentarios, 'Comentarios') : check('secciones', o.secciones, 'Títulos de sección (Coro, Estrofa…)')}</div>
    <div class="pv-group"><b>Tamaño de letra: <span id="pvLetra">${fmtPt(o.letra)} pt</span></b>
      <input type="range" data-opt="letra" min="8" max="16" step="0.5" value="${Math.min(16, o.letra)}"></div>
    <div class="pv-group"><b>Papel</b>${paperSelect(o)}${seg('orientacion', o.orientacion, [['vertical', 'Vertical'], ['horizontal', 'Horizontal']])}</div>
    <div class="pv-group"><b>Portada</b>
      <input type="text" data-opt="titulo" value="${escapeHtml(o.titulo)}" placeholder="Título del libro">
      ${typeof pv !== 'undefined' && pv.exportar ? '' : `<input type="text" data-libro="impresor" value="${escapeHtml(libro.impresor)}" placeholder="Nombre de quien imprime">`}</div>
    <div class="pv-group"><b>Reseña de la comunidad</b>
      <textarea data-libro="resena" rows="6">${escapeHtml(libro.resena)}</textarea>
      <span class="hint">Se puede corregir aquí. No cambia la ficha de la parroquia.</span></div>`;
}
