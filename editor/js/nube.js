'use strict';
// Nube de la parroquia: guarda el cancionero abierto en el servidor de la parroquia (/api, servidor/) y lo
// vuelve a abrir desde ahí. Cada cancionero queda en su carpeta:
//   cancionero.m3u8 · canciones/*.md · audios/* · <Título>.html (página con los audios adentro)
// Sin apiUrl en js/config.js solo funcionan las carpetas del equipo.

// La parroquia es la última que se abrió en este equipo (js/config.js): sus comunidades, su sesión y su API.
const MC_CONFIG = window.MONTECARMELO_CONFIG || {};
const MC_API = MC_CONFIG.apiUrl || '';
const MC_PARROQUIA = MC_CONFIG.parroquia || 'montecarmelo';
const MC_BASE = MC_CONFIG.base || '../';
const MC_SESION = MC_PARROQUIA === 'montecarmelo' ? 'montecarmelo.sesion' : 'mc-sesion:' + MC_PARROQUIA;
const MC_MAX_ARCHIVO = 30 * 1024 * 1024;
// slug → nombre. Primero lo guardado en el equipo (js/comunidades.js), después lo del servidor.
const MC_COMUNIDADES = {};
let MC_DATOS_PARROQUIA = null;
const MC_ROLES_TODAS = ['admin_general', 'admin_segundo', 'sacerdote'];
const mcVerUrl = htmlId => new URL(MC_BASE + 'ver?id=' + encodeURIComponent(htmlId), location.href).href;

// La pestaña y la app instalada llevan el logo de la parroquia (/<parroquia>/icono-*.png, servidor/paginas.js)
function mcPonerIcono(rel, href, sizes) {
  document.querySelectorAll(`link[rel="${rel}"]`).forEach((l) => l.remove());
  const l = document.createElement('link');
  l.rel = rel;
  l.href = href;
  if (sizes) l.sizes = sizes;
  document.head.append(l);
}
if (MC_CONFIG.parroquia) {
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/' + MC_PARROQUIA + '/editor.webmanifest');
}

function mcPonerParroquia(p) {
  if (!p || !p.slug) return;
  MC_DATOS_PARROQUIA = p;
  for (const k of Object.keys(MC_COMUNIDADES)) delete MC_COMUNIDADES[k];
  for (const c of p.comunidades || []) MC_COMUNIDADES[c.slug] = c.nombre;
  const corto = p.nombreCorto || p.nombre || '';
  document.querySelectorAll('.brand small').forEach((el) => { el.textContent = corto; });
  document.title = 'Editor de cancioneros — ' + corto;
  if (p.iconos?.['192']) mcPonerIcono('icon', p.iconos['192'], '192x192');
  if (p.iconos?.['180']) mcPonerIcono('apple-touch-icon', p.iconos['180']);
}

try {
  mcPonerParroquia(JSON.parse(localStorage.getItem('mc-parroquia-datos:' + MC_PARROQUIA) || 'null'));
} catch (_) { /* sin almacenamiento */ }
if (MC_API) {
  fetch(MC_API + '?accion=parroquia', { cache: 'no-store' }).then((r) => r.json()).then((r) => {
    if (!r.ok) return;
    try { localStorage.setItem('mc-parroquia-datos:' + MC_PARROQUIA, JSON.stringify(r.parroquia)); } catch (_) { /* sin almacenamiento */ }
    mcPonerParroquia(r.parroquia);
  }).catch(() => {});
}
// Los enlaces al sitio (../inicio.html, ../misas.html…) van a las páginas de la parroquia
document.querySelectorAll('a[href^="../"]').forEach((a) => {
  a.href = MC_BASE + a.getAttribute('href').slice(3).replace(/\.html(?=$|[?#])/, '');
});

// ============ SESIÓN (la misma del sitio: js/auth.js) ============
function mcDatosToken(token) {
  try {
    const p = String(token).split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(p + '='.repeat((4 - p.length % 4) % 4)));
  } catch (_) {
    return null;
  }
}

const mcTokenVigente = token => (mcDatosToken(token)?.exp || 0) > Date.now() + 60000;

function mcRenovarToken(nuevo) {
  try {
    const s = JSON.parse(localStorage.getItem(MC_SESION));
    if (!s?.token || s.email !== mcDatosToken(nuevo)?.email) return;
    localStorage.setItem(MC_SESION, JSON.stringify({ ...s, token: nuevo, renovada: Date.now() }));
  } catch (_) { /* sin almacenamiento: queda la sesión anterior */ }
}

// Token rechazado por el servidor: se olvida solo el token (la sesión del sitio sigue) y se pide entrar de nuevo
function mcOlvidarToken(rechazado) {
  try {
    const s = JSON.parse(localStorage.getItem(MC_SESION));
    if (s?.token && s.token === (rechazado || s.token)) localStorage.setItem(MC_SESION, JSON.stringify({ ...s, token: '' }));
  } catch (_) { /* sin almacenamiento */ }
}

// Mantiene viva la sesión mientras el editor está abierto, también al volver del reposo
const MC_RENOVAR_CADA = 30 * 60 * 1000;
let mcRenovando = false;
function mcRenovarSesion() {
  const s = mcSesion();
  if (!MC_API || !s || mcRenovando || Date.now() - (s.renovada || s.desde || 0) < MC_RENOVAR_CADA) return;
  mcRenovando = true;
  mcApi('sesion', { token: s.token }, false).catch(() => {}).finally(() => { mcRenovando = false; });
}
mcRenovarSesion();
setInterval(mcRenovarSesion, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) mcRenovarSesion(); });
addEventListener('focus', mcRenovarSesion);
addEventListener('online', mcRenovarSesion);

function mcSesion() {
  try {
    const s = JSON.parse(localStorage.getItem(MC_SESION));
    return s?.token && mcTokenVigente(s.token) ? s : null;
  } catch (_) {
    return null;
  }
}

function mcPintarSesion() {
  const s = mcSesion();
  const box = $('#mcSesion');
  box.textContent = s ? '👤 ' + (s.nombres || s.nombre || s.email) : '';
  box.title = s ? `${s.nombre || ''} · ${s.email}` : '';
}

// Si la sesión venció a mitad de un guardado, pide entrar con Google y repite el pedido sin perder nada
async function mcApi(accion, datos = {}, reingreso = true) {
  let r;
  try {
    const res = await fetch(MC_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ accion, ...datos })
    });
    r = await res.json();
  } catch (_) {
    throw new Error('No se pudo conectar con el servidor de la parroquia. Revisa tu conexión a internet.');
  }
  if (!r.ok) {
    if (/sesi[oó]n (inv[aá]lida|venci[oó])/i.test(r.error || '')) {
      mcOlvidarToken(datos.token);
      mcPintarSesion();
      if (reingreso && 'token' in datos) {
        const s = await mcEntrar('Tu sesión se cerró. No se perdió nada: al entrar se completa lo que estabas guardando.');
        if (s?.token) return mcApi(accion, { ...datos, token: s.token }, false);
      }
    }
    throw new Error(r.error || 'El servidor de la parroquia no respondió.');
  }
  if (r.token && datos.token) mcRenovarToken(r.token);
  return r;
}

// Sube un archivo tal cual (PUT /api/subir?tipo=…, sin base64); como mcApi, si la sesión venció pide entrar y repite
async function mcSubir(tipo, params, blob, token, reingreso = true) {
  let r;
  try {
    const res = await fetch(MC_API + '/subir?' + new URLSearchParams({ tipo, ...params }), {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': blob.type || 'application/octet-stream' },
      body: blob
    });
    r = await res.json();
  } catch (_) {
    throw new Error('No se pudo conectar con el servidor de la parroquia. Revisa tu conexión a internet.');
  }
  if (!r.ok) {
    if (/sesi[oó]n (inv[aá]lida|venci[oó])/i.test(r.error || '')) {
      mcOlvidarToken(token);
      mcPintarSesion();
      if (reingreso) {
        const s = await mcEntrar('Tu sesión se cerró. No se perdió nada: al entrar se completa lo que estabas guardando.');
        if (s?.token) return mcSubir(tipo, params, blob, s.token, false);
      }
    }
    throw new Error(r.error || 'El servidor de la parroquia no respondió.');
  }
  if (r.token) mcRenovarToken(r.token);
  return r;
}

function mcConfigurado() {
  if (MC_API) return true;
  showModal({
    title: 'Nube de la parroquia',
    body: `<p>El servidor de la parroquia todavía no está conectado: falta su dirección en <code>js/config.js</code>.</p>
      <p class="hint">Mientras tanto puedes guardar el cancionero en tu equipo con <b>Archivo → Guardar como (en este equipo) → Cancionero</b>.</p>`
  });
  return false;
}

function mcError(titulo, e) {
  toast('');
  showModal({ title: titulo, body: `<p>${escapeHtml(e.message || String(e))}</p>` });
}

// Devuelve la sesión con token, pidiendo entrar con Google si hace falta (null si se canceló)
async function mcEntrar(motivo) {
  const vigente = mcSesion();
  if (vigente) return vigente;
  let sesion = null;
  if ($('#modal').open) $('#modal').close();
  await showModal({
    title: 'Identificarse',
    body: `<p>${escapeHtml(motivo || 'Para usar la nube de la parroquia entra con tu cuenta de Google (no hace falta clave).')}</p>
      <div id="mcGoogle" style="min-height:44px;margin:.75rem 0"></div>
      <p class="hint">Si tu cuenta todavía no tiene permisos, pídeselos al administrador de la parroquia.</p>`,
    onOpen: d => {
      import(new URL('../js/auth.js', document.baseURI).href)
        .then(auth => auth.botonGoogle(d.querySelector('#mcGoogle'), s => {
          sesion = s;
          mcPintarSesion();
          d.close();
        }, e => modalFail(d, e.message)))
        .catch(e => modalFail(d, e.message));
    },
    buttons: [{ label: 'Cancelar' }]
  });
  return sesion;
}

// ============ GUARDAR ============
const mcFecha = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

async function driveSaveDialog() {
  if (!mcConfigurado()) return;
  syncFromEditor();
  const songs = bookSongs();
  if (!songs.length) { toast('No hay canciones abiertas para guardar'); return; }
  const s = await mcEntrar();
  if (!s) return;
  if (s.rol === 'visitante') {
    showModal({
      title: 'Nube de la parroquia',
      body: `<p>Entraste como <b>${escapeHtml(s.email)}</b>, que todavía no tiene permisos para guardar cancioneros.</p>
        <p class="hint">Pídele al administrador de la parroquia que te los asigne en <b>Identificarse → Administradores y permisos</b>.</p>`
    });
    return;
  }
  const prev = state.mcDrive;
  const todas = MC_ROLES_TODAS.includes(s.rol) || !MC_COMUNIDADES[s.comunidad];
  const opciones = Object.entries(MC_COMUNIDADES).filter(([slug]) => todas || slug === s.comunidad);
  if (!opciones.length) {
    showModal({
      title: 'Nube de la parroquia',
      body: '<p>La parroquia todavía no tiene comunidades. Un responsable las agrega en <b>Identificarse → Datos de la parroquia</b>.</p>'
    });
    return;
  }
  const elegida = prev?.comunidad && opciones.some(([slug]) => slug === prev.comunidad) ? prev.comunidad
    : MC_COMUNIDADES[s.comunidad] ? s.comunidad : opciones[0][0];
  const conAudios = songs.some(d => d.audios.some(canEmbed));
  const res = await showModal({
    title: 'Guardar en la nube de la parroquia',
    wide: true,
    body: `<p>Se guardan las <b>${songs.length}</b> canciones abiertas, en el orden de las pestañas, con sus audios.</p>
      <ol class="book-list">${songs.map(d => `<li>${escapeHtml(d.title.trim() || 'Sin título')}</li>`).join('')}</ol>
      <div class="mc-campos">
        <label for="mcTitulo">Nombre del cancionero</label>
        <input type="text" id="mcTitulo" value="${escapeHtml(prev?.titulo || state.cancioneroName || 'Cancionero')}">
        <label for="mcComunidad">Comunidad</label>
        <select id="mcComunidad">${opciones.map(([slug, nombre]) =>
          `<option value="${slug}"${slug === elegida ? ' selected' : ''}>${escapeHtml(nombre)}</option>`).join('')}</select>
        <label for="mcFechaCel">Fecha de la celebración</label>
        <input type="date" id="mcFechaCel" value="${escapeHtml(prev?.fecha || mcFecha())}">
        <label for="mcComentario">Comentario (opcional)</label>
        <input type="text" id="mcComentario" value="${escapeHtml(prev?.comentario || '')}" placeholder="Misa de las 11, ensayo el sábado…">
      </div>
      ${conAudios ? `<label class="export-embed"><input type="checkbox" id="mcEmbed" checked>
        Incluir los audios dentro de la página para compartir (suenan sin internet, pero el archivo pesa más)</label>` : ''}
      ${prev?.folderId ? `<label class="support-check"><input type="checkbox" id="mcActualizar" checked>
        Reemplazar el guardado anterior «${escapeHtml(prev.titulo)}» (${escapeHtml(MC_COMUNIDADES[prev.comunidad] || '')})</label>` : ''}`,
    onOpen: d => d.querySelector('#mcTitulo').select(),
    buttons: [
      { label: 'Cancelar' },
      {
        label: 'Guardar en la nube', primary: true,
        onClick: d => {
          const titulo = d.querySelector('#mcTitulo').value.trim();
          if (!titulo) return modalFail(d, 'Escribe un nombre para el cancionero.');
          return {
            titulo,
            comunidad: d.querySelector('#mcComunidad').value,
            fecha: d.querySelector('#mcFechaCel').value || mcFecha(),
            comentario: d.querySelector('#mcComentario').value.trim(),
            embed: !!d.querySelector('#mcEmbed')?.checked,
            actualizar: !!d.querySelector('#mcActualizar')?.checked
          };
        }
      }
    ]
  });
  if (res) await mcGuardar(songs, res, s);
}

// Audios dentro de la página: comprimidos si el reproductor del PC está activo; si no, solo los
// archivos del equipo tal cual (sin preguntar a 127.0.0.1 en la web pública). YouTube queda como enlace.
async function mcIncrustar(songs) {
  if ((await extractorStatus())?.liviano) return collectEmbedded(songs);
  const embedded = new Map();
  let failed = 0;
  for (const d of songs) {
    for (const a of d.audios.filter(canEmbed)) {
      const blob = a.objectUrl ? await fetch(a.objectUrl).then(r => r.blob()).catch(() => null) : null;
      if (blob && blob.size <= EMBED_MAX_BYTES) embedded.set(a.id, await blobDataUrl(blob));
      else failed++;
    }
  }
  return { embedded, failed };
}

// Arma los archivos del cancionero: audios del equipo, una .md por canción, la lista y la página
async function mcArmarArchivos(songs, opts, avance) {
  const files = [], usados = new Set(), audioRuta = new Map();
  const unico = (carpeta, base, ext) => {
    let n = base + ext;
    for (let i = 2; usados.has((carpeta + n).toLowerCase()); i++) n = `${base} (${i})${ext}`;
    usados.add((carpeta + n).toLowerCase());
    return carpeta + n;
  };
  let faltan = 0, grandes = 0;
  for (const d of songs) {
    for (const a of d.audios) {
      if (a.kind !== 'local') continue;
      const blob = a.objectUrl ? await fetch(a.objectUrl).then(r => r.blob()).catch(() => null) : null;
      if (!blob) { faltan++; continue; }
      if (blob.size > MC_MAX_ARCHIVO) { grandes++; continue; }
      const ext = mediaExt(a.src) || mediaExt(a.name) || (blob.type.split('/')[1] || 'bin').replace(/[;+].*/, '');
      const ruta = unico('audios/', safeFileName(fileBase(a.src) || a.name || 'audio'), '.' + ext);
      audioRuta.set(a.id, ruta);
      files.push({ ruta, blob, mime: blob.type || 'application/octet-stream', audio: true });
    }
  }

  const mdRuta = new Map();
  for (const d of songs) {
    const ruta = unico('canciones/', safeFileName(d.title.trim() || 'Sin título'), '.md');
    mdRuta.set(d, ruta);
    const audios = d.audios.map(a => ({
      name: a.name, src: audioRuta.has(a.id) ? encodePath('../' + audioRuta.get(a.id)) : audioExportSrc(a),
      voice: a.voice, extractor: a.extractor, speed: a.speed, origin: a.origin
    }));
    files.push({ ruta, blob: new Blob([buildMarkdown(d, audios)], { type: 'text/markdown' }), mime: 'text/markdown' });
  }

  for (const d of docs) for (const a of d.audios) a.path = m3uAudioPath(a, audioRuta.get(a.id) || a.src.replace(/^\.\//, ''));
  try {
    const m3u = await buildM3u8(opts.titulo, async d => mdRuta.get(d));
    files.push({ ruta: 'cancionero.m3u8', blob: new Blob([m3u], { type: 'audio/x-mpegurl' }), mime: 'audio/x-mpegurl' });
  } finally {
    for (const d of docs) for (const a of d.audios) delete a.path;
  }

  avance(opts.embed ? 'Preparando la página con los audios adentro…' : 'Preparando la página del cancionero…');
  let embedded = new Map(), sinIncluir = 0, pesada = false;
  if (opts.embed) ({ embedded, failed: sinIncluir } = await mcIncrustar(songs));
  const { pkg } = buildSharePackage(songs, opts.titulo);
  const share = { pkg, link: await packToLink(pkg) };
  await preloadGuitarDb();
  let html = new Blob([buildAtrilHtml(songs, { titulo: opts.titulo, embedded, share })], { type: 'text/html' });
  if (html.size > MC_MAX_ARCHIVO && embedded.size) {
    html = new Blob([buildAtrilHtml(songs, { titulo: opts.titulo, share })], { type: 'text/html' });
    pesada = true;
  }
  const htmlRuta = unico('', safeFileName(opts.titulo), '.html');
  files.push({ ruta: htmlRuta, blob: html, mime: 'text/html' });
  return { files, htmlRuta, audios: audioRuta.size, faltan, grandes, sinIncluir, pesada };
}

// Arma y sube la carpeta del cancionero (opts.folderId: la reemplaza si todavía existe) y lo publica
// en la lista de la comunidad. Sin reingreso, una sesión vencida corta con error en vez de pedir entrar.
async function mcSubirCancionero(songs, opts, s, avance, seguir = () => {}, reingreso = true) {
  const armado = await mcArmarArchivos(songs, opts, avance);
  seguir();
  avance('Conectando con la nube…');
  const base = { token: s.token, comunidad: opts.comunidad, titulo: opts.titulo, fecha: opts.fecha };
  let ini;
  if (opts.folderId) ini = await mcApi('iniciarCancionero', { ...base, folderId: opts.folderId }, reingreso).catch(() => null);
  ini ||= await mcApi('iniciarCancionero', base, reingreso);
  const existentes = new Map((ini.existentes || []).map(f => [f.ruta, f.size]));
  const total = armado.files.reduce((n, f) => n + f.blob.size, 0) || 1;
  let hecho = 0;
  for (const [i, f] of armado.files.entries()) {
    seguir();
    avance(`Subiendo ${i + 1} de ${armado.files.length}: ${f.ruta}`, hecho, total);
    if (!(f.audio && existentes.get(f.ruta) === f.blob.size)) {
      await mcSubir('cancionero', { folderId: ini.folderId, ruta: f.ruta, mime: f.mime }, f.blob, s.token, reingreso);
    }
    hecho += f.blob.size;
  }
  seguir();
  avance('Publicando en la lista de la comunidad…', 1, 1);
  const fin = await mcApi('cerrarCancionero', {
    token: s.token, folderId: ini.folderId, conservar: armado.files.map(f => f.ruta), htmlRuta: armado.htmlRuta,
    canciones: songs.length, audios: armado.audios, comentario: opts.comentario
  }, reingreso);
  return { armado, folderId: ini.folderId, htmlId: fin.cancionero.htmlId };
}

async function mcGuardar(songs, opts, s) {
  let terminado = false;
  let cancelado = false;
  // Solo cancela el botón o Escape: si hay que volver a entrar, ese diálogo reemplaza a este y el guardado sigue
  showModal({
    title: 'Guardando en la nube de la parroquia',
    body: `<p class="mc-paso">Preparando el cancionero…</p><progress class="mc-progreso" max="1" value="0"></progress>
      <p class="hint">No cierres esta página hasta que termine.</p>`,
    buttons: [{ label: 'Cancelar' }]
  }).then(() => { if (!terminado) cancelado = true; });
  const dlg = $('#modal');
  const avance = (texto, hecho = 0, total = 1) => {
    if (!dlg.querySelector('.mc-progreso')) return;
    dlg.querySelector('.mc-paso').textContent = texto;
    dlg.querySelector('.mc-progreso').value = total ? hecho / total : 0;
  };
  const seguir = () => { if (cancelado) throw new Error('cancelado'); };

  try {
    const folderId = opts.actualizar ? state.mcDrive?.folderId : '';
    const { armado, folderId: nuevaCarpeta, htmlId } = await mcSubirCancionero(songs, { ...opts, folderId }, s, avance, seguir);
    terminado = true;
    state.mcDrive = { folderId: nuevaCarpeta, titulo: opts.titulo, comunidad: opts.comunidad, fecha: opts.fecha, comentario: opts.comentario, htmlId };
    songs.forEach(d => markClean(d));
    setActiveBook(opts.titulo, null, `Nube · ${MC_COMUNIDADES[opts.comunidad]}`);
    refresh();
    dlg.close();
    mcGuardado(opts, songs.length, armado, htmlId);
  } catch (e) {
    terminado = true;
    if (dlg.open) dlg.close();
    if (e.message === 'cancelado') toast('Guardado en la nube cancelado', 3000);
    else mcError('No se pudo guardar en la nube', e);
  }
}

function mcGuardado(opts, nCanciones, armado, htmlId) {
  const url = htmlId ? mcVerUrl(htmlId) : '';
  const notas = [
    armado.faltan && `${armado.faltan} audio(s) de este equipo no se encontraron (pulsa «Activar audios de la carpeta» y vuelve a guardar).`,
    armado.grandes && `${armado.grandes} audio(s) pesan más de 30 MB y no se subieron.`,
    armado.sinIncluir && `${armado.sinIncluir} audio(s) quedaron como enlace en la página.`,
    armado.pesada && 'La página quedó sin audios adentro porque pesaba más de 30 MB (los audios sí están en la carpeta).'
  ].filter(Boolean);
  const mensaje = `Cancionero «${opts.titulo}» (${MC_COMUNIDADES[opts.comunidad]}, ${opts.fecha}): ${url}`;
  showModal({
    title: 'Guardado en la nube ✓',
    body: `<p>«${escapeHtml(opts.titulo)}» quedó en la nube de la parroquia, en <b>${escapeHtml(MC_COMUNIDADES[opts.comunidad])}</b>:
        ${nCanciones} ${nCanciones === 1 ? 'canción' : 'canciones'} y ${armado.audios} ${armado.audios === 1 ? 'audio' : 'audios'}.</p>
      ${notas.length ? `<ul class="book-list">${notas.map(n => `<li>${escapeHtml(n)}</li>`).join('')}</ul>` : ''}
      ${url ? `<p>Ya aparece en la página de la comunidad. Enlace para verlo:<br><a href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(url)}</a></p>` : ''}`,
    buttons: [
      { label: 'Cerrar' },
      ...(url ? [
        { label: 'Copiar enlace', onClick: d => { navigator.clipboard?.writeText(url).then(() => modalFail(d, 'Enlace copiado ✓'), () => modalFail(d, url)); return false; } },
        { label: 'Por correo', onClick: () => { location.href = mcCorreoCancionero(opts.titulo, MC_COMUNIDADES[opts.comunidad], url); } },
        { label: 'Enviar por WhatsApp', primary: true, onClick: () => { window.open('https://wa.me/?text=' + encodeURIComponent(mensaje), '_blank', 'noopener'); } }
      ] : [])
    ]
  });
}

// ============ BIBLIOTECA DE LA PARROQUIA (canciones sueltas) ============
// Archivo → Abrir → Canción de la Biblioteca y Archivo → Guardar canción en la Biblioteca. Es la misma
// Biblioteca de la pantalla Misas: una canción subida ahí solo con su audio se abre aquí, se le escribe
// la letra y al guardarla queda completa y unida a sus audios (el servidor la reconoce por el título).
const mcAudioUrl = fileId => MC_API + '/audio/' + encodeURIComponent(fileId);
const mcIdCancion = titulo => 'c-' + (String(titulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'cancionero');

// Abrir → Canción de la Biblioteca: la vista Biblioteca del editor (ytm.js)
function mcAbrirCancionBib() {
  ytmIrA('biblioteca');
  setTimeout(() => $('#bibBuscar')?.focus(), 50);
}

// Una canción de la Biblioteca lista para una pestaña (con sus partituras)
async function mcDocDeBiblioteca(id) {
  const r = await mcLeerPublico({ accion: 'cancion', id });
  const data = parseMarkdown(r.texto, (r.cancion?.titulo || 'cancion') + '.md');
  if (!data.tags?.length && r.cancion?.etiquetas) data.tags = r.cancion.etiquetas;
  const d = makeDoc({ ...data, title: data.title || r.cancion?.titulo || 'Sin título' });
  addBibSheets(d, r.cancion?.partituras || []);
  d.bibId = id;
  d.bibCapos = { ...(d.capos || {}) };
  const tonoBib = detectKey(d.text);
  d.bibTono = tonoBib ? tonoBib.idx : null;
  d.bibTexto = d.text;
  d.bibTitulo = d.title;
  d.bibAudios = d.audios.map(a => a.src).join('|');
  d.bibTags = (d.tags || []).join();
  d.bibLetra = d.credits?.letra || '';
  d.bibMusica = d.credits?.musica || '';
  d.bibHojas = d.sheets.map(h => h.src).join('|');
  markClean(d);
  return d;
}

const mcIdBiblioteca = d => d?.mc?.cancionId || d?.bibId || '';

// En un cancionero de misa la letra se ve en el tono de esa misa. La Biblioteca guarda el tono original.
function mcTextoBiblioteca(d) {
  const tono = d?.mc?.tonoOriginal ?? d?.bibTono;
  if (tono == null) return d.text;
  const key = detectKey(d.text);
  if (!key) return d.text;
  const delta = signedSemis(key.idx - tono);
  return delta ? transposeText(d.text, -delta, keyPrefersFlats(tono, key.minor)) : d.text;
}

function mcDocParaBiblioteca(d) {
  return { ...d, text: mcTextoBiblioteca(d), capos: d.mc && d.bibCapos ? d.bibCapos : d.capos, sheets: [] };
}

function mcBibliotecaCambiada(d) {
  if (!d || isBlank(d) || !isDirty(d)) return false;
  if (d.bibTexto == null) return true;
  const tono = d.mc?.tonoOriginal ?? d.bibTono;
  const key = detectKey(d.text);
  const delta = tono != null && key ? signedSemis(key.idx - tono) : 0;
  // El tono de la misa no cuenta como cambio de la Biblioteca: se compara con la letra ya transpuesta
  const esperado = delta ? transposeText(d.bibTexto, delta, keyPrefersFlats(key.idx, key.minor)) : d.bibTexto;
  return d.title !== d.bibTitulo
    || d.text !== esperado
    || d.audios.map(a => a.src).join('|') !== d.bibAudios
    || (d.tags || []).join() !== (d.bibTags || '')
    || (d.credits?.letra || '') !== (d.bibLetra || '')
    || (d.credits?.musica || '') !== (d.bibMusica || '')
    || d.sheets.map(h => h.src).join('|') !== (d.bibHojas || '');
}

function mcOlvidarBiblioteca() {
  if (typeof ytmBibPromesa !== 'undefined') ytmBibPromesa = null;
}

async function mcGuardarCancion(opts = {}) {
  if (opts instanceof Event) opts = {};
  if (!mcConfigurado()) return false;
  syncFromEditor();
  const d = opts.d || cur();
  if (isBlank(d)) { toast('La canción está vacía'); return false; }
  const titulo = d.title.trim();
  if (!titulo) { toast('Escribe el título de la canción antes de guardarla', 4000); titleEl.focus(); return false; }
  const s = opts.sesion || await mcEntrar('Para guardar la canción en la Biblioteca de la parroquia entra con tu cuenta de Google.');
  if (!s) return false;
  if (s.rol === 'visitante') {
    showModal({
      title: 'Biblioteca de la parroquia',
      body: `<p>Entraste como <b>${escapeHtml(s.email)}</b>, que todavía no tiene permisos para guardar canciones.</p>
        <p class="hint">Pídeselos al administrador de la parroquia. Mientras tanto puedes guardarla en este equipo.</p>`,
      buttons: [{ label: 'Cerrar' }, { label: 'Guardar en este equipo…', primary: true, onClick: () => { setTimeout(() => saveSong(true)); } }]
    });
    return false;
  }
  let previa = null;
  try {
    const lista = (await mcLeerPublico({ accion: 'biblioteca' })).canciones || [];
    const idAbierto = mcIdBiblioteca(d);
    previa = (idAbierto && lista.find(c => c.id === idAbierto)) || lista.find(c => c.id === mcIdCancion(titulo)) || null;
  } catch (e) { mcError('No se pudo guardar en la Biblioteca', e); return false; }
  if (!opts.reemplazar && previa && !previa.soloAudio) {
    const seguir = await showModal({
      title: 'Ya está en la Biblioteca',
      body: `<p>Ya hay una canción <b>«${escapeHtml(previa.titulo)}»</b> en la Biblioteca. ¿Reemplazar su letra, acordes y audios con los de esta pestaña?</p>
        <p class="hint">Así la ven todos los equipos. Si es otra canción, cancela y cámbiale el título.</p>`,
      buttons: [{ label: 'Cancelar' }, { label: 'Reemplazar', primary: true, value: true }]
    });
    if (!seguir) return false;
  }
  // Sin audios en la pestaña: no borrar los de la Biblioteca sin preguntar
  let conservarPrevios = false;
  if (!d.audios.length && previa?.audios?.length) {
    const eleccion = await showModal({
      title: 'Sin audios en esta pestaña',
      body: `<p>Esta pestaña no tiene audios y «${escapeHtml(previa.titulo)}» tiene <b>${previa.audios.length}</b> en la Biblioteca. ¿Quitar todos los audios de la Biblioteca?</p>`,
      buttons: [
        { label: 'Cancelar' },
        { label: 'Conservar los de la Biblioteca', value: 'conservar' },
        { label: 'Quitar todos', primary: true, value: 'quitar' }
      ]
    });
    if (!eleccion) return false;
    conservarPrevios = eleccion === 'conservar';
  }

  showModal({
    title: 'Guardando en la Biblioteca',
    body: `<p class="mc-paso">Preparando «${escapeHtml(titulo)}»…</p><progress class="mc-progreso" max="1" value="0"></progress>
      <p class="hint">No cierres esta página hasta que termine.</p>`,
    buttons: []
  });
  const dlg = $('#modal');
  const avance = (texto, valor = 0) => {
    if (!dlg.querySelector('.mc-progreso')) return;
    dlg.querySelector('.mc-paso').textContent = texto;
    dlg.querySelector('.mc-progreso').value = valor;
  };
  try {
    const voz = a => (a.voice && a.voice !== 'todas' ? a.voice : '');
    const idDeAudioSrc = src => String(src || '').match(/\/api\/audio\/([^/?#]+)/)?.[1] || '';
    const enviados = [], enMd = [];
    let faltan = 0;
    const locales = d.audios.filter(a => a.kind === 'local');
    let conv = null;
    for (const a of d.audios) {
      if (a.kind !== 'local') {
        const fileId = idDeAudioSrc(a.src);
        if (fileId) {
          enviados.push({ nombre: a.name, voz: voz(a), fileId });
          enMd.push({ name: a.name, src: mcAudioUrl(fileId), voice: a.voice });
        } else {
          enviados.push({ nombre: a.name, voz: voz(a), url: a.src });
          enMd.push({ name: a.name, src: a.src, voice: a.voice });
        }
        continue;
      }
      const n = locales.indexOf(a) + 1;
      const blob = a.objectUrl ? await fetch(a.objectUrl).then(r => r.blob()).catch(() => null) : null;
      if (!blob) { faltan++; continue; }
      conv ||= await import(new URL('../js/audio-aac.js', document.baseURI).href);
      const archivo = new File([blob], fileBase(a.src, true) || (a.name || 'audio') + '.' + (mediaExt(a.src) || 'mp3'), { type: blob.type });
      const r = await conv.aM4a(archivo, x => avance(`Audio ${n} de ${locales.length}: convirtiendo a .m4a ${Math.round(x * 100)} %`, (n - 1 + x * 0.7) / (locales.length + 1)),
        { titulo, alEstado: t => avance(t, (n - 1) / (locales.length + 1)) });
      if (r.archivo.size > MC_MAX_ARCHIVO) throw new Error(`El audio «${a.name}» pesa más de 30 MB.`);
      avance(`Audio ${n} de ${locales.length}: subiendo…`, (n - 0.3) / (locales.length + 1));
      const sub = await mcSubir('audio', { nombre: r.archivo.name, mime: r.archivo.type || 'audio/mp4', cancion: titulo, voz: voz(a) },
        r.archivo, s.token);
      enviados.push({ nombre: a.name, voz: voz(a), fileId: sub.fileId });
      enMd.push({ name: a.name, src: mcAudioUrl(sub.fileId), voice: a.voice });
      // Los tiempos marcados con el audio local pasan al audio subido
      const marcados = d.sincro?.[sincroKey(a.src)];
      if (marcados) d.sincro = { ...d.sincro, [sub.fileId]: marcados };
    }
    // Solo si la pestaña quedó sin audios y el usuario eligió conservarlos
    if (conservarPrevios) {
      for (const a of previa.audios || []) {
        enviados.push(a.fileId ? { nombre: a.nombre, voz: a.voz, fileId: a.fileId } : { nombre: a.nombre, voz: a.voz, url: a.url });
        enMd.push({ name: a.nombre || 'Audio', src: a.fileId ? mcAudioUrl(a.fileId) : a.url, voice: a.voz || 'todas' });
      }
    }
    avance('Guardando la canción en la Biblioteca…', locales.length / (locales.length + 1));
    // Las partituras y tablaturas no van en el .md: quedan en la canción de la Biblioteca (cancion.partituras)
    const lib = mcDocParaBiblioteca(d);
    const r = await mcApi('subirCancion', {
      token: s.token, md: buildMarkdown(lib, enMd), nombre: titulo + '.md', id: previa?.id || mcIdBiblioteca(d),
      comunidad: previa?.comunidad || s.comunidad || '', audios: enviados
    });
    const hojas = await mcSubirHojas(d, r.cancion, s.token, avance);
    d.bibId = (hojas.cancion || r.cancion).id;
    if (!d.mc) d.bibCapos = { ...(d.capos || {}) };
    d.bibTexto = mcTextoBiblioteca(d);
    d.bibTitulo = d.title;
    d.bibAudios = d.audios.map(a => a.src).join('|');
    d.bibTags = (d.tags || []).join();
    d.bibLetra = d.credits?.letra || '';
    d.bibMusica = d.credits?.musica || '';
    d.bibHojas = d.sheets.map(h => h.src).join('|');
    const tonoBib = detectKey(d.bibTexto);
    if (tonoBib) d.bibTono = tonoBib.idx;
    markClean(d);
    mcOlvidarBiblioteca();
    refresh();
    dlg.close();
    const c = hojas.cancion || r.cancion;
    const nHojas = (c.partituras || []).length;
    const momentos = (c.etiquetas || []).filter(t => typeof TAG_FAMILIES !== 'undefined' &&
      TAG_FAMILIES.catolico.groups[0].tags.some(m => tagNorm(m) === tagNorm(t)));
    // Una canción propia agregada a un cancionero de misa abierto: se ofrece dejarla también en la misa
    const aMisa = state.mcMisa && !d.mc && !EFIMERO;
    if (opts.silencioso) return c;
    showModal({
      title: 'Guardada en la Biblioteca ✓',
      body: `<p>«${escapeHtml(c.titulo)}» quedó en la Biblioteca de la parroquia con ${(c.audios || []).length} ${(c.audios || []).length === 1 ? 'audio' : 'audios'}${nHojas ? ` y ${nHojas} ${nHojas === 1 ? 'partitura o tablatura' : 'partituras y tablaturas'}` : ''}${previa?.soloAudio ? ', ya unida a los audios que se habían subido solos' : ''}.</p>
        ${hojas.fallidas.length ? `<p class="hint">No se pudieron subir: ${escapeHtml(hojas.fallidas.join('; '))}. Siguen en esta pestaña.</p>` : ''}
        <p>La letra, los acordes y el audio ya están en la Biblioteca: al abrirla en otro equipo se ve esta versión.</p>
        <p>${momentos.length ? `En la pantalla Misas aparece en: <b>${escapeHtml(momentos.join(', '))}</b>.`
          : 'Para que aparezca en los momentos de la pantalla Misas, ponle sus etiquetas (Editar → Tags: Entrada, Comunión…) y vuelve a guardarla.'}</p>
        ${faltan ? `<p class="hint">${faltan} audio(s) de este equipo no se encontraron (pulsa «Activar audios de la carpeta» y vuelve a guardar).</p>` : ''}`,
      buttons: aMisa ? [
        { label: 'Cerrar' },
        { label: `Agregar a «${state.cancioneroName || 'la misa'}»`, primary: true, onClick: () => { setTimeout(() => mcAgregarAMisa(d, c.id, momentos[0] || '')); } }
      ] : undefined
    });
    return c;
  } catch (e) {
    if (dlg.open) dlg.close();
    mcError('No se pudo guardar en la Biblioteca', e);
    return false;
  }
}

// El archivo que recibe el servidor: su nombre tiene que terminar en una extensión que acepta (servidor/biblioteca.js)
const MC_HOJA_EXT = /\.(pdf|png|jpe?g|webp|musicxml|xml|mxl|gp|gp3|gp4|gp5|gpx|gp7|alphatex|atex)$/i;
function mcArchivoHoja(h, bytes) {
  const empieza = (...b) => b.every((x, i) => bytes[i] === x);
  let ext;
  if (h.formato === 'pdf') ext = 'pdf';
  else if (h.formato === 'imagen') {
    ext = empieza(0x89, 0x50, 0x4e, 0x47) ? 'png' : empieza(0xff, 0xd8) ? 'jpg' : empieza(0x52, 0x49, 0x46, 0x46) ? 'webp' : '';
    if (!ext) throw new Error('la Biblioteca acepta fotos PNG, JPG o WEBP');
  } else if (h.formato === 'musicxml') ext = empieza(0x50, 0x4b) ? 'mxl' : 'musicxml';
  else if (h.formato === 'gp') ext = empieza(0x50, 0x4b) ? 'gp' : empieza(0x42, 0x43, 0x46) ? 'gpx' : 'gp5';
  else if (h.formato === 'alphatex') ext = 'alphatex';
  else throw new Error('formato desconocido');
  const deSrc = fileBase(h.kind === 'url' ? h.src.split(/[?#]/)[0] : h.src, true);
  const nombre = MC_HOJA_EXT.test(deSrc) && deSrc.toLowerCase().endsWith('.' + ext) ? deSrc : `${safeFileName(h.name || sheetLabel(h.tipo))}.${ext}`;
  return new File([bytes], nombre, { type: 'application/octet-stream' });
}

// Sube las hojas de la pestaña que la canción todavía no tiene en la Biblioteca y quita las que estaban al abrirla
// y se quitaron en el editor. Devuelve la canción actualizada (o null si no cambió nada).
async function mcSubirHojas(d, c, token, avance) {
  const enCancion = new Set((c.partituras || []).map(p => p.fileId));
  const nuevas = d.sheets.filter(h => !h.fileId || !enCancion.has(h.fileId));
  const fallidas = [];
  let cancion = null;
  for (const [i, h] of nuevas.entries()) {
    avance(`${sheetLabel(h.tipo)} ${i + 1} de ${nuevas.length}: subiendo «${h.name}»…`, (i + 0.5) / nuevas.length);
    try {
      const archivo = mcArchivoHoja(h, await sheetBytes(h));
      if (archivo.size > 15 * 1024 * 1024) throw new Error('pesa más de 15 MB');
      const r = await mcSubir('partitura', { cancionId: c.id, nombre: archivo.name, clase: h.tipo, voz: h.voz || '',
        ...(h.tono != null ? { tono: h.tono } : {}) }, archivo, token);
      cancion = r.cancion;
      const p = cancion.partituras[cancion.partituras.length - 1];
      Object.assign(h, { fileId: p.fileId, kind: 'url', src: bibSheetSrc(p.fileId), formato: p.formato || h.formato });
    } catch (e) {
      fallidas.push(`${h.name} (${e.message || e})`);
    }
  }
  const quedan = new Set(d.sheets.map(h => h.fileId).filter(Boolean));
  for (const id of d.hojasBib || []) {
    if (quedan.has(id) || !enCancion.has(id)) continue;
    try { cancion = (await mcApi('quitarPartitura', { token, cancionId: c.id, fileId: id })).cancion; } catch (_) {}
  }
  d.hojasBib = [...quedan];
  return { cancion, fallidas };
}

// ============ COMPARTIR (WhatsApp o correo) ============
const mcCorreoCancionero = (titulo, comunidad, url) => `mailto:?subject=${encodeURIComponent('Cancionero: ' + titulo)}&body=${encodeURIComponent(
  `Hola:\n\nTe comparto el cancionero «${titulo}»${comunidad ? ` de ${comunidad}` : ''}, con la letra, los acordes y los audios:\n\n${url}\n\nSe abre en el navegador, sin instalar nada.`)}`;

// Con el cancionero guardado en la nube se comparte el vínculo a su página; si no, se ofrece guardarlo
// primero o enviar el archivo .html (Compartir → Enviar el archivo).
async function mcCompartir(medio) {
  syncFromEditor();
  const songs = docs.filter(d => !isBlank(d));
  if (!songs.length) { toast('No hay canciones abiertas para compartir'); return; }
  const drive = state.mcDrive;
  const sinCambios = drive?.htmlId && songs.every(d => !isDirty(d));
  if (!drive?.htmlId || !sinCambios) {
    const eleccion = await showModal({
      title: medio === 'correo' ? 'Compartir por correo' : 'Compartir por WhatsApp',
      body: drive?.htmlId
        ? `<p>El cancionero tiene cambios que todavía no están en la nube. ¿Guardarlo antes de compartir el vínculo?</p>`
        : `<p>Para compartir un vínculo web, el cancionero tiene que estar guardado en la nube de la parroquia.</p>
          <p class="hint">También puedes enviar el archivo .html con las canciones (se abre sin internet).</p>`,
      buttons: [
        { label: 'Cancelar' },
        ...(drive?.htmlId ? [{ label: 'Compartir el vínculo igual', value: 'igual' }] : []),
        { label: 'Enviar el archivo', value: 'archivo' },
        { label: 'Guardar en la nube', primary: true, value: 'guardar' }
      ]
    });
    if (!eleccion) return;
    if (eleccion === 'archivo') return shareBookDialog();
    // Al terminar de guardar, el aviso «Guardado en la nube» trae los botones para enviarlo: abrir WhatsApp
    // o el correo desde aquí, después de esperar al servidor, el navegador ya no lo permite
    if (eleccion === 'guardar') return driveSaveDialog();
  }
  const d = state.mcDrive;
  const url = mcVerUrl(d.htmlId);
  const titulo = d.titulo || state.cancioneroName || 'Cancionero';
  const comunidad = MC_COMUNIDADES[d.comunidad] || '';
  const texto = `Cancionero «${titulo}»${comunidad ? ` (${comunidad}${d.fecha ? ', ' + d.fecha : ''})` : ''}: ${url}`;
  if (medio === 'correo') {
    location.href = mcCorreoCancionero(titulo, comunidad, url);
  } else {
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
  }
}

// ============ PUBLICAR DESDE LA PANTALLA MISAS ============
// misas.html abre oculto editor/?misa=<id>&publicar=1: se arman las canciones del cancionero de misa (en el
// orden de sus momentos y en el tono elegido) y se suben como «Guardar en la nube». El avance va a la página
// de Misas por postMessage.
async function mcLeerPublico(params) {
  let r;
  try {
    r = await fetch(MC_API + '?' + new URLSearchParams(params), { cache: 'no-store' }).then(res => res.json());
  } catch (_) {
    throw new Error('No se pudo conectar con el servidor de la parroquia. Revisa tu conexión a internet.');
  }
  if (!r.ok) throw new Error(r.error || 'El servidor de la parroquia no respondió.');
  return r;
}

// Canciones de un cancionero de misa, en el orden de sus momentos, en el tono elegido y con la cejilla y las
// velocidades que se guardaron para esa misa. d.mc recuerda de dónde vino cada una para volver a guardarlas.
async function mcCancionesDeMisa(misa, avance) {
  const elegidas = misa.momentos.flatMap((m, mi) => m.canciones.map((c, ci) => ({ ...c, momento: m.momento, mi, ci })));
  const leidas = new Array(elegidas.length);
  let hechas = 0, sig = 0;
  // De a cuatro a la vez: un cancionero de quince canciones se abre en un par de segundos
  await Promise.all(Array.from({ length: Math.min(4, elegidas.length) }, async () => {
    while (sig < elegidas.length) {
      const i = sig++;
      try { leidas[i] = await mcLeerPublico({ accion: 'cancion', id: elegidas[i].cancionId }); } catch (_) { leidas[i] = null; }
      avance(hechas++, elegidas.length);
    }
  }));
  const songs = [];
  for (const [i, c] of elegidas.entries()) {
    const r = leidas[i];
    if (!r) continue;
    const data = parseMarkdown(r.texto, (r.cancion?.titulo || 'cancion') + '.md');
    const orig = detectKey(data.text);
    const textoBib = data.text;
    const caposBib = { ...(data.capos || {}) };
    if (orig && c.desplazamiento) {
      const idx = mod12(orig.idx + c.desplazamiento);
      data.text = transposeText(data.text, c.desplazamiento, keyPrefersFlats(idx, orig.minor));
    }
    if (!data.tags?.length && r.cancion?.etiquetas) data.tags = r.cancion.etiquetas;
    if (c.capo) data.capos = { ...(data.capos || {}), [(data.instruments?.[0] || DEFAULT_INSTRUMENT).id]: c.capo };
    const d = makeDoc({ ...data, title: data.title || r.cancion?.titulo || 'Sin título', clean: true });
    if (c.velocidad && c.velocidad !== 1) d.audios.forEach(a => { a.speed = clampSpeed(c.velocidad); });
    if (c.scroll) d.scrollSpeed = clampLevel(c.scroll);
    addBibSheets(d, r.cancion?.partituras || []);
    d.bibId = c.cancionId;
    d.bibCapos = caposBib;
    d.bibTono = orig ? orig.idx : null;
    d.bibTexto = textoBib;
    d.bibTitulo = d.title;
    d.bibAudios = d.audios.map(a => a.src).join('|');
    d.bibTags = (d.tags || []).join();
    d.bibLetra = d.credits?.letra || '';
    d.bibMusica = d.credits?.musica || '';
    d.bibHojas = d.sheets.map(h => h.src).join('|');
    markClean(d);
    d.mc = {
      cancionId: c.cancionId, momento: c.momento, mi: c.mi, ci: c.ci, tonoOriginal: orig ? orig.idx : null,
      base: { desplazamiento: c.desplazamiento || 0, capo: c.capo || 0, velocidad: c.velocidad || 1, scroll: c.scroll || 0 }
    };
    // Recién abierta no tiene cambios, aunque su .md traiga otra velocidad de audio o cejilla
    d.mc.base = mcValores(d);
    songs.push(d);
  }
  return { songs, faltantes: elegidas.length - songs.length };
}

// Ajustes actuales de una canción de misa: el tono se mide contra el de la Biblioteca
function mcValores(d) {
  const key = detectKey(d.text);
  const a = currentAudio(d) || d.audios[0];
  return {
    desplazamiento: d.mc.tonoOriginal != null && key ? signedSemis(key.idx - d.mc.tonoOriginal) : d.mc.base.desplazamiento,
    capo: capoPrincipal(d),
    velocidad: a?.speed || 1,
    scroll: d.scrollSpeed || 0
  };
}
const mcCambio = d => {
  if (!d.mc) return false;
  if (d.mc.enMisa && d.mc.enMisa !== d.mc.cancionId) return true;
  const v = mcValores(d), b = d.mc.base;
  return v.desplazamiento !== b.desplazamiento || v.capo !== b.capo || v.velocidad !== b.velocidad || (v.scroll || 0) !== (b.scroll || 0);
};
const mcCancionMisaSucia = d => !!(d.mc && !isBlank(d) && (mcCambio(d) || isDirty(d)));
const mcCambiosMisa = () => (state.mcMisa ? docs.filter(mcCancionMisaSucia) : []);

// Doble clic en una canción de un cancionero de misa (en la cola): la Biblioteca con las canciones de ese
// momento, para cambiarla por otra. d.mc.enMisa recuerda la que está guardada en la misa hasta «Guardar en la misa».
async function mcCambiarCancion(docId) {
  const d = docs.find(x => x.id === docId);
  if (!d?.mc || !state.mcMisa) return;
  if (EFIMERO) { toast('Este atril no guarda cambios: ábrelo con «Editar en el editor» desde Misas.', 5000); return; }
  let lista, lit;
  try {
    toast('Leyendo la Biblioteca…', 30000);
    [lista, lit] = await Promise.all([ytmBiblioteca(), ytmLiturgia()]);
    toast('');
  } catch (e) { toast(''); mcError('No se pudo leer la Biblioteca', e); return; }
  const momento = d.mc.momento;
  // Las del momento primero, según el tiempo litúrgico y la celebración de la misa (en Cuaresma la Dolorosa…)
  const m = state.mcMisa;
  const candidatas = lit.candidatosMomento(lista, momento, { fechaUso: m.fechaUso, tiempoLiturgico: m.tiempoLiturgico, celebracion: m.celebracion || '' });
  const delMomento = candidatas.filter(x => x.delMomento).map(x => x.cancion);
  const ordenadas = candidatas.map(x => x.cancion);
  const enCola = new Set(docs.filter(x => x !== d).map(x => x.mc?.cancionId || x.bibId).filter(Boolean));
  let elegida = null;

  const fila = c => {
    const actual = c.id === d.mc.cancionId;
    const n = (c.audios || []).length;
    const sub = [subBib(c), n ? `♪ ${n}` : 'sin audio', MC_COMUNIDADES[c.comunidad] || '', enCola.has(c.id) ? 'ya está en este cancionero' : '']
      .filter(Boolean).join(' · ');
    return `<li><span>${escapeHtml(c.titulo)}<small>${escapeHtml(sub)}</small></span>
      ${actual ? '<button type="button" class="btn" disabled>Es la actual</button>'
        : `<button type="button" class="btn primary" data-elegir="${escapeHtml(c.id)}">Elegir</button>`}</li>`;
  };
  const pintar = dlg => {
    const q = dlg.querySelector('#mcCambiarBuscar').value;
    const todas = dlg.querySelector('#mcCambiarTodas').checked;
    let halladas = todas ? ordenadas : delMomento;
    if (q.trim()) halladas = buscarCanciones(halladas, q);
    dlg.querySelector('#mcCambiarCuenta').textContent = `${halladas.length} ${halladas.length === 1 ? 'canción' : 'canciones'}`;
    dlg.querySelector('#mcCambiarLista').innerHTML = halladas.slice(0, 150).map(fila).join('')
      || `<li><span><small>${todas ? 'No hay canciones que coincidan.' : `No hay canciones de «${escapeHtml(momento)}» que coincidan: marca «Toda la Biblioteca».`}</small></span></li>`;
  };
  await showModal({
    title: `Cambiar «${escapeHtml(d.title)}»`,
    wide: true,
    body: `<p>${escapeHtml(momento)} · ${escapeHtml(state.cancioneroName || 'Cancionero de misa')}</p>
      <div class="mc-cambiar-filtros">
        <input type="search" id="mcCambiarBuscar" autocomplete="off" placeholder="Buscar por título, etiqueta o una frase de la letra">
        <label><input type="checkbox" id="mcCambiarTodas"${delMomento.length ? '' : ' checked'}> Toda la Biblioteca</label>
        <small id="mcCambiarCuenta"></small>
      </div>
      <ul class="mc-lista" id="mcCambiarLista"></ul>`,
    onOpen: dlg => {
      pintar(dlg);
      dlg.querySelector('#mcCambiarBuscar').addEventListener('input', () => pintar(dlg));
      dlg.querySelector('#mcCambiarTodas').addEventListener('change', () => pintar(dlg));
      dlg.querySelector('#mcCambiarLista').addEventListener('click', e => {
        const b = e.target.closest('[data-elegir]');
        if (b) { elegida = b.dataset.elegir; dlg.close(); }
      });
      dlg.querySelector('#mcCambiarBuscar').focus();
    },
    buttons: [{ label: 'Cancelar' }]
  });
  if (!elegida || elegida === d.mc.cancionId) return;
  let n;
  try {
    toast('Abriendo la canción…', 30000);
    n = await mcDocDeBiblioteca(elegida);
    toast('');
  } catch (e) { toast(''); mcError('No se pudo abrir la canción', e); return; }
  const key = detectKey(n.text);
  n.mc = { cancionId: elegida, momento, mi: d.mc.mi, ci: d.mc.ci, tonoOriginal: key ? key.idx : null,
    base: { desplazamiento: 0, capo: 0, velocidad: 1, scroll: 0 }, enMisa: d.mc.enMisa || d.mc.cancionId };
  n.mc.base = mcValores(n);
  delete n.bibId;
  const i = docs.indexOf(d);
  if (i < 0) return;
  const activa = activeId === d.id;
  if (activa) syncFromEditor();
  docs.splice(i, 1, n);
  revokeDocAudios(d);
  revokeDocSheets(d);
  if (activa) activate(n.id); else refresh();
  scheduleSave();
  const ahora = await showModal({
    title: '¿Guardar el cambio en la misa ahora?',
    body: `<p>«${escapeHtml(n.title)}» va en lugar de «${escapeHtml(d.title)}» (${escapeHtml(momento)}).</p>
      <p class="hint">Si lo guardas, el cancionero «${escapeHtml(state.cancioneroName || 'de misa')}» cambia para todos. Si no, queda en este
      editor hasta «Guardar cambios».</p>`,
    buttons: [{ label: 'Más tarde', value: 'despues' }, { label: 'Guardar cambios', primary: true, value: 'guardar' }]
  });
  if (ahora === 'guardar') await mcGuardarEnMisa();
  else toast(`«${n.title}» en lugar de «${d.title}». Toca «Guardar cambios» para que quede en el cancionero.`, 5000);
}

async function mcPublicarMisa(id) {
  const avisar = (tipo, datos = {}) => {
    if (parent !== window) parent.postMessage({ mcPublicar: tipo, misa: id, ...datos }, location.origin);
  };
  const avance = (texto, hecho = 0, total = 1) => avisar('avance', { texto, valor: total ? hecho / total : 0 });
  try {
    if (!MC_API) throw new Error('El servidor de la parroquia todavía no está conectado.');
    const s = mcSesion();
    if (!s) throw new Error('Tu sesión se cerró: vuelve a identificarte y publica de nuevo.');
    avance('Leyendo el cancionero…');
    const misa = ((await mcLeerPublico({ accion: 'misas' })).misas || []).find(m => m.id === id);
    if (!misa) throw new Error('No se encontró el cancionero.');
    const { songs, faltantes } = await mcCancionesDeMisa(misa, (i, n) =>
      avance(`Preparando la canción ${i + 1} de ${n}…`, i, n * 4));
    if (!songs.length) throw new Error('Ninguna canción del cancionero está en la Biblioteca.');
    docs = songs;
    activate(songs[0].id);
    const opts = {
      titulo: misa.nombre, comunidad: misa.comunidad, fecha: misa.fechaUso || mcFecha(),
      comentario: misa.tiempoLiturgico || '', embed: false, folderId: misa.drive?.folderId || ''
    };
    const fin = await mcSubirCancionero(songs, opts, s, (texto, hecho, total) =>
      avance(texto, 1 + 3 * (total ? hecho / total : 0), 4), () => {}, false);
    avisar('listo', { folderId: fin.folderId, htmlId: fin.htmlId, faltantes });
  } catch (e) {
    avisar('error', { mensaje: e.message || String(e) });
  }
}

// Botones «Atril» y «Editar en el editor» de la pantalla Misas: editor/?misa=<id>&foco=<momento>.<canción>[&atril=1].
// Usan la copia que la pantalla Misas deja en este navegador (con los cambios todavía sin guardar) o, si se
// abre desde otro lado, la guardada en la nube. Con atril=1 el editor es efímero: no guarda nada.
const MC_ATRIL_KEY = 'mc-atril';
const MC_GUARDADA_KEY = 'mc-misa-guardada';

function mcCopiaDeMisas(id) {
  try {
    const copia = JSON.parse(localStorage.getItem(MC_ATRIL_KEY));
    if (copia?.id === id && Date.now() - copia.t < 12 * 3600e3) return copia;
  } catch (_) {}
  return null;
}

const mcLeerFoco = f => {
  const m = /^(\d+)\.(\d+)$/.exec(String(f || ''));
  return m ? { momento: +m[1], indice: +m[2] } : null;
};

// Antes de cambiar de cancionero: los ajustes de la misa sin guardar o las canciones propias sin guardar
async function mcAntesDeReemplazar(titulo) {
  const cambios = mcCambiosMisa();
  if (cambios.length) {
    const eleccion = await showModal({
      title: titulo,
      body: `<p>En «${escapeHtml(state.cancioneroName || 'el cancionero de misa')}» hay cambios sin guardar en
        ${cambios.length === 1 ? 'una canción' : cambios.length + ' canciones'}: letra, acordes, audio, tono, cejilla o velocidades.</p>
        <p class="hint">Guardar deja la letra, los acordes y el audio en la Biblioteca para todos los equipos, y el tono de esta misa en el cancionero.</p>`,
      buttons: [
        { label: 'Cancelar' },
        { label: 'Descartar los cambios', value: 'descartar' },
        { label: 'Guardar cambios', primary: true, value: 'guardar' }
      ]
    });
    if (!eleccion) return false;
    if (eleccion === 'guardar' && !await mcGuardarEnMisa()) return false;
    if (eleccion === 'descartar') cambios.forEach(markClean);
  }
  // En un cancionero de misa solo preguntan las canciones propias que se le agregaron
  if (state.mcMisa && !docs.some(d => !d.mc && !isBlank(d) && isDirty(d))) return true;
  return saveBeforeClosing(titulo);
}

// Abre un cancionero de misa en el editor, en la canción con foco (la que se estaba mirando en Misas)
async function mcAbrirMisa(id, foco = null, { atril = false, misa = null } = {}) {
  try {
    if (!MC_API) throw new Error('El servidor de la parroquia todavía no está conectado.');
    misa ||= mcCopiaDeMisas(id);
    if (!misa) {
      toast('Buscando el cancionero…', 60000);
      misa = ((await mcLeerPublico({ accion: 'misas' })).misas || []).find(m => m.id === id);
    }
    if (!misa) throw new Error('No se encontró el cancionero: puede que lo hayan borrado.');
    foco ||= misa.foco || null;
    if (!EFIMERO && !await mcAntesDeReemplazar(`Abrir «${misa.nombre || 'Cancionero de misa'}»`)) { toast(''); return false; }
    const { songs, faltantes } = await mcCancionesDeMisa(misa, (i, n) =>
      toast(`Abriendo «${misa.nombre}»: canción ${i + 1} de ${n}…`, 60000));
    if (!songs.length) throw new Error('Ninguna canción del cancionero está en la Biblioteca.');
    mcQuitarAvisoActivo();
    previa = null;
    if (EFIMERO) { docs = songs; activate(songs[0].id); } else replaceOrAddTabs(songs, true);
    setActiveBook(misa.nombre || 'Cancionero de misa', null, `Misas · ${MC_COMUNIDADES[misa.comunidad] || 'Parroquia'}`);
    // Lo que se guarde en la nube desde aquí es un cancionero nuevo, no el que estaba abierto antes
    state.mcDrive = null;
    state.mcMisa = { id: misa.id, t: misa.t || Date.now(), comunidad: misa.comunidad || '', fechaUso: misa.fechaUso || '',
      tiempoLiturgico: misa.tiempoLiturgico || '', celebracion: misa.celebracion || '' };
    state.cancioneroClean = bookSignature();
    const enfocada = foco && songs.find(d => d.mc.mi === foco.momento && d.mc.ci === foco.indice);
    switchTab((enfocada || songs[0]).id);
    setMode('atril');
    ytmIrA('cancionero');
    refresh();
    toast(faltantes ? `${faltantes} ${faltantes === 1 ? 'canción ya no está' : 'canciones ya no están'} en la Biblioteca.`
      : `«${misa.nombre}» abierto${enfocada ? ` en «${enfocada.title}»` : ''}`, faltantes ? 5000 : 2500);
    if (atril) abrirAtril();
    return true;
  } catch (e) {
    toast('');
    mcError(atril ? 'No se pudo abrir el atril' : 'No se pudo abrir el cancionero de Misas', e);
    return false;
  }
}

function mcAtrilMisa(id, foco) {
  return mcAbrirMisa(id, mcLeerFoco(foco), { atril: true });
}

// editor/?misa=<id>&foco=…: se abre una sola vez (recargar la página no lo vuelve a pedir).
// Con editar=1 (desde Sonando) queda en modo Editar y sube o baja `tono` semitonos sobre el tono de la misa.
async function mcAbrirMisaDeUrl(id, foco, { editar = false, tono = 0 } = {}) {
  history.replaceState(null, '', location.pathname + location.hash);
  if (state.mcMisa?.id === id && !mcCopiaDeMisas(id) && docs.some(mcCancionMisaSucia)) {
    const f = mcLeerFoco(foco);
    const d = f && docs.find(x => x.mc?.mi === f.momento && x.mc?.ci === f.indice);
    if (d) switchTab(d.id);
    ytmIrA('cancionero');
  } else if (!await mcAbrirMisa(id, mcLeerFoco(foco))) return;
  if (editar) mcEditarEnTono(tono);
}

function mcEditarEnTono(tono) {
  setMode('edit');
  const actual = tono ? detectKey(editor.value) : null;
  if (actual) transposeTo(mod12(actual.idx + tono));
  toast(`${actual ? `En el tono de Sonando (${keyLabel({ idx: mod12(actual.idx + tono), minor: actual.minor })}). ` : ''}`
    + '«Guardar cambios» deja la letra, los acordes y el audio en la Biblioteca para todos, y el tono en esta misa.', 7000);
}

// Guarda la letra, los acordes y el audio en la Biblioteca (para todos los equipos) y, en la misa,
// qué canción va en cada lugar y su tono, cejilla y velocidades.
async function mcGuardarEnMisa() {
  if (!state.mcMisa) { mcGuardarCancion(); return false; }
  if (EFIMERO) { toast('Este atril no guarda cambios: ábrelo con «Editar en el editor» desde Misas.', 5000); return false; }
  if (!mcConfigurado()) return false;
  syncFromEditor();
  const s = await mcEntrar('Para guardar los cambios entra con tu cuenta de Google.');
  if (!s) return false;
  if (s.rol === 'visitante') {
    showModal({
      title: 'Biblioteca de la parroquia',
      body: `<p>Entraste como <b>${escapeHtml(s.email)}</b>, que todavía no tiene permisos para guardar canciones.</p>
        <p class="hint">Pídeselos al administrador de la parroquia.</p>`
    });
    return false;
  }
  const deBiblioteca = docs.filter(d => d.mc && mcBibliotecaCambiada(d));
  try {
    for (const d of deBiblioteca) {
      switchTab(d.id);
      const guardada = await mcGuardarCancion({ d, sesion: s, reemplazar: true, silencioso: true });
      if (!guardada) return false;
    }
  } catch (e) {
    mcError('No se pudo guardar la canción en la Biblioteca', e);
    return false;
  }
  toast('Guardando en el cancionero de misa…', 60000);
  try {
    const misa = ((await mcLeerPublico({ accion: 'misas' })).misas || []).find(m => m.id === state.mcMisa.id);
    if (!misa) throw new Error('El cancionero ya no está en la parroquia: puede que lo hayan borrado.');
    const guardadas = [];
    let perdidas = 0;
    let cambiadas = 0;
    for (const d of docs.filter(x => x.mc)) {
      const v = mcValores(d);
      const id = d.mc.enMisa || d.mc.cancionId;
      let c = misa.momentos[d.mc.mi]?.canciones[d.mc.ci];
      if (c?.cancionId !== id) {
        c = misa.momentos.find(m => m.momento === d.mc.momento)?.canciones.find(x => x.cancionId === id) ||
          misa.momentos.flatMap(m => m.canciones).find(x => x.cancionId === id);
      }
      if (!c) { perdidas++; continue; }
      if (c.cancionId !== d.mc.cancionId) {
        c.cancionId = d.mc.cancionId;
        delete c.sugerida;
        cambiadas++;
      }
      c.desplazamiento = v.desplazamiento;
      if (v.capo) c.capo = v.capo; else delete c.capo;
      if (v.velocidad !== 1) c.velocidad = v.velocidad; else delete c.velocidad;
      if (v.scroll) c.scroll = v.scroll; else delete c.scroll;
      guardadas.push([d, v]);
    }
    // Sin «drive» ni «lecturas»: el servidor conserva la página publicada y las lecturas como estaban
    const { drive, lecturas, ...datos } = misa;
    await mcApi('guardarMisa', { token: s.token, misa: datos });
    for (const [d, v] of guardadas) { d.mc.base = v; delete d.mc.enMisa; markClean(d); }
    state.mcMisa.t = Date.now();
    try { localStorage.setItem(MC_GUARDADA_KEY, JSON.stringify({ id: misa.id, t: state.mcMisa.t })); } catch (_) {}
    colaFirma = '';
    refresh();
    const avisos = [
      perdidas ? `${perdidas} ${perdidas === 1 ? 'canción ya no está' : 'canciones ya no están'} en la misa` : '',
      cambiadas && drive?.folderId ? 'la página publicada se actualiza al volver a «Publicar» en Misas' : ''
    ].filter(Boolean);
    const bib = deBiblioteca.length
      ? ` ${deBiblioteca.length === 1 ? 'La canción quedó' : deBiblioteca.length + ' canciones quedaron'} en la Biblioteca para todos los equipos.`
      : '';
    toast(`Guardado en «${misa.nombre}».${bib}${avisos.length ? ' ' + avisos.join('; ') + '.' : ''}`, avisos.length || bib ? 7000 : 3000);
    return true;
  } catch (e) {
    mcError('No se pudo guardar en el cancionero de misa', e);
    return false;
  }
}

// Una canción de la Biblioteca abierta en una pestaña pasa al cancionero de misa abierto, en su momento (si la
// misa no lo tiene, se agrega en el orden de la misa). Desde ahí se guarda con «Guardar en la misa» como las demás.
async function mcAgregarAMisa(d, cancionId, momento) {
  if (!state.mcMisa || d.mc) return;
  let lit, mn;
  try {
    [lit, mn] = await Promise.all([ytmLiturgia(), import(new URL('../js/momento-nuevo.js', document.baseURI).href)]);
  } catch (e) { mcError('No se pudo preparar el cancionero de misa', e); return; }
  if (!momento) {
    // Los de esta misa, los que faltan, los de cada celebración y «Otro» (escrito)
    const enMisa = [...new Set(docs.filter(x => x.mc).map(x => x.mc.momento))];
    const grupos = mn.gruposDeMomentos(enMisa.map(m => ({ momento: m })), { celebracion: state.mcMisa.celebracion || '' });
    const opciones = (enMisa.length ? `<optgroup label="De esta misa">${enMisa.map(m => `<option>${escapeHtml(m)}</option>`).join('')}</optgroup>` : '')
      + mn.opcionesMomento(grupos).replace(/^<option value="">[^<]*<\/option>/, '');
    momento = await showModal({
      title: 'Agregar al cancionero de misa',
      body: `<label class="field"><span>¿En qué momento de la misa va «${escapeHtml(d.title)}»?</span>
        <select id="mcMomentoNuevo">${opciones}</select></label>
        <label class="field" id="mcMomentoOtroCaja" hidden><span>Nombre del momento nuevo</span>
          <input type="text" id="mcMomentoOtro" maxlength="60" placeholder="Por ejemplo: Saludo a los cumpleañeros"></label>`,
      onOpen: dlg => {
        const sel = dlg.querySelector('#mcMomentoNuevo');
        sel.addEventListener('change', () => {
          dlg.querySelector('#mcMomentoOtroCaja').hidden = sel.value !== '__otro';
          if (sel.value === '__otro') dlg.querySelector('#mcMomentoOtro').focus();
        });
      },
      buttons: [{ label: 'Cancelar' }, { label: 'Agregar', primary: true, onClick: dlg => {
        const v = dlg.querySelector('#mcMomentoNuevo').value;
        return v === '__otro' ? dlg.querySelector('#mcMomentoOtro').value.trim().slice(0, 60) : v;
      } }]
    });
    if (!momento) return;
  }
  const s = await mcEntrar('Para cambiar el cancionero de misa entra con tu cuenta de Google.');
  if (!s) return;
  toast('Agregando al cancionero de misa…', 60000);
  try {
    const misa = ((await mcLeerPublico({ accion: 'misas' })).misas || []).find(m => m.id === state.mcMisa.id);
    if (!misa) throw new Error('El cancionero ya no está en la parroquia: puede que lo hayan borrado.');
    let mi = misa.momentos.findIndex(m => lit.claveMomento(m.momento) === lit.claveMomento(momento));
    if (mi < 0) {
      mi = lit.posicionMomento(misa.momentos, momento);
      misa.momentos.splice(mi, 0, { momento, canciones: [] });
      for (const x of docs) if (x.mc && x.mc.mi >= mi) x.mc.mi++;
    }
    const ci = misa.momentos[mi].canciones.push({ cancionId, desplazamiento: 0 }) - 1;
    const { drive, lecturas, ...datos } = misa;
    await mcApi('guardarMisa', { token: s.token, misa: datos });
    const key = detectKey(d.text);
    d.mc = { cancionId, momento: misa.momentos[mi].momento, mi, ci, tonoOriginal: key ? key.idx : null,
      base: { desplazamiento: 0, capo: 0, velocidad: 1, scroll: 0 } };
    d.mc.base = mcValores(d);
    d.bibId = cancionId;
    markClean(d);
    state.mcMisa.t = Date.now();
    try { localStorage.setItem(MC_GUARDADA_KEY, JSON.stringify({ id: misa.id, t: state.mcMisa.t })); } catch (_) {}
    state.cancioneroClean = bookSignature();
    colaFirma = '';
    refresh();
    scheduleSave();
    toast(`«${d.title}» quedó en «${misa.nombre}» (${d.mc.momento})`, 4000);
  } catch (e) {
    mcError('No se pudo agregar al cancionero de misa', e);
  }
}

// Atril del editor con el cancionero vacío: ofrece el cancionero abierto en la pantalla Misas, que lo deja
// en «mc-activo» (js/misas.js, guardarActivo). «t» es su versión: cambia solo cuando cambia el contenido.
const MC_ACTIVO_KEY = MC_PARROQUIA === 'montecarmelo' ? 'mc-activo' : 'mc-activo:' + MC_PARROQUIA;
const MC_ACTIVO_VISTO = 'mc-activo-visto';

function mcLeerActivo() {
  try {
    const a = JSON.parse(localStorage.getItem(MC_ACTIVO_KEY));
    return a?.id && Array.isArray(a.momentos) && Date.now() - a.t < 12 * 3600e3 ? a : null;
  } catch (_) {
    return null;
  }
}

const mcActivoCargado = a => state.mcMisa?.id === a.id && state.mcMisa.t >= a.t;

// Devuelve true si se ocupó de abrir el atril (con el cancionero de Misas)
async function mcAtrilActivo() {
  const a = EFIMERO ? null : mcLeerActivo();
  if (!a || mcActivoCargado(a) || bookSongs().length || sessionStorage.getItem(MC_ACTIVO_VISTO) === a.id + '@' + a.t) return false;
  const eleccion = await showModal({
    title: 'Cancionero activo en Misas',
    body: `<p>En la pantalla Misas está abierto <b>«${escapeHtml(a.nombre || 'Cancionero')}»</b>${a.fechaUso ? ` (${escapeHtml(a.fechaUso)})` : ''}.</p>
      <p class="hint">¿Lo abrimos en el atril?</p>`,
    buttons: [
      { label: 'No, gracias', value: 'seguir' },
      { label: `Abrir «${a.nombre || 'Cancionero'}»`, primary: true, value: 'abrir' }
    ]
  });
  if (eleccion === 'abrir') { await mcAbrirMisa(a.id, null, { atril: true, misa: a }); return true; }
  if (eleccion === 'seguir') sessionStorage.setItem(MC_ACTIVO_VISTO, a.id + '@' + a.t);
  return false;
}

async function mcCargarActivo(a) {
  mcQuitarAvisoActivo();
  const d = cur();
  const foco = d?.mc ? { momento: d.mc.mi, indice: d.mc.ci } : null;
  await mcAbrirMisa(a.id, foco, { misa: a });
}

// Si el cancionero cargado cambia en Misas con el editor abierto, se avisa para actualizarlo
function mcQuitarAvisoActivo() {
  $('#mcAvisoActivo')?.remove();
}

function mcAvisarActivo() {
  if (EFIMERO) return;
  const a = mcLeerActivo();
  if (!a || state.mcMisa?.id !== a.id || mcActivoCargado(a)) return;
  mcQuitarAvisoActivo();
  const aviso = el('div', 'install-hint');
  aviso.id = 'mcAvisoActivo';
  aviso.innerHTML = `<span>«${escapeHtml(a.nombre || 'Cancionero')}» cambió en Misas</span>
    <button type="button" class="btn primary">Actualizar</button>
    <button type="button" class="panel-close" aria-label="Cerrar">×</button>`;
  aviso.querySelector('.btn').onclick = () => mcCargarActivo(mcLeerActivo() || a);
  aviso.querySelector('.panel-close').onclick = mcQuitarAvisoActivo;
  document.body.appendChild(aviso);
}

// ============ ABRIR ============
async function mcListar() {
  let r;
  try {
    r = await fetch(MC_API + '?accion=listar').then(res => res.json());
  } catch (_) {
    throw new Error('No se pudo conectar con el servidor de la parroquia. Revisa tu conexión a internet.');
  }
  if (!r.ok) throw new Error(r.error || 'El servidor de la parroquia no respondió.');
  return r.cancioneros || [];
}

async function driveOpenDialog() {
  if (!mcConfigurado()) return;
  toast('Buscando cancioneros en la nube…', 30000);
  let lista;
  try { lista = await mcListar(); } catch (e) { mcError('No se pudo abrir la nube', e); return; }
  toast('');
  if (!lista.length) {
    showModal({ title: 'Abrir desde la nube', body: '<p>Todavía no hay cancioneros guardados en la nube de la parroquia.</p>' });
    return;
  }
  let elegido = null;
  await showModal({
    title: 'Abrir desde la nube de la parroquia',
    wide: true,
    body: `<div class="mc-campos"><label for="mcFiltro">Comunidad</label>
        <select id="mcFiltro"><option value="">Todas</option>${Object.entries(MC_COMUNIDADES).map(([slug, nombre]) =>
          `<option value="${slug}">${escapeHtml(nombre)}</option>`).join('')}</select></div>
      <ul class="mc-lista">${lista.map(c => `<li data-c="${escapeHtml(c.comunidad)}">
        <span>${escapeHtml(c.titulo || 'Cancionero')}
          <small>${escapeHtml([c.fecha, c.comunidadNombre, `${c.canciones || 0} canciones`, c.comentario].filter(Boolean).join(' · '))}</small></span>
        <button type="button" class="btn primary" data-folder="${escapeHtml(c.folderId)}">Abrir</button></li>`).join('')}</ul>`,
    onOpen: d => {
      d.querySelector('#mcFiltro').onchange = e => d.querySelectorAll('.mc-lista li').forEach(li => {
        li.hidden = !!e.target.value && li.dataset.c !== e.target.value;
      });
      d.querySelectorAll('[data-folder]').forEach(b => { b.onclick = () => { elegido = b.dataset.folder; d.close(); }; });
    },
    buttons: [{ label: 'Cancelar' }]
  });
  if (elegido) await driveOpenFolder(elegido);
}

// Carpeta "virtual" con la forma de las del navegador (getDirectoryHandle / getFileHandle / getFile):
// así loadM3u8 abre el cancionero de la nube igual que uno de la carpeta de canciones. Cada archivo se
// descarga solo cuando se pide.
function mcCarpetaVirtual(archivos) {
  const noExiste = n => new DOMException(`No existe «${n}»`, 'NotFoundError');
  const carpeta = name => ({
    kind: 'directory', name, dirs: new Map(), files: new Map(),
    async getDirectoryHandle(n) { if (!this.dirs.has(n)) throw noExiste(n); return this.dirs.get(n); },
    async getFileHandle(n) { if (!this.files.has(n)) throw noExiste(n); return this.files.get(n); }
  });
  const raiz = carpeta('');
  for (const f of archivos) {
    const partes = f.ruta.split('/');
    let dir = raiz;
    for (const p of partes.slice(0, -1)) {
      if (!dir.dirs.has(p)) dir.dirs.set(p, carpeta(p));
      dir = dir.dirs.get(p);
    }
    const nombre = partes.at(-1);
    let archivo = null;
    dir.files.set(nombre, {
      kind: 'file', name: nombre,
      async getFile() {
        if (!archivo) {
          toast(`Descargando «${nombre}» de la nube…`, 120000);
          const res = await fetch(MC_API + '/archivo/' + encodeURIComponent(f.id));
          if (!res.ok) throw new Error(`No se pudo descargar «${nombre}»`);
          archivo = new File([await res.blob()], nombre, { type: f.mime || res.headers.get('Content-Type') || '' });
        }
        return archivo;
      }
    });
  }
  return raiz;
}

async function driveOpenFolder(folderId) {
  if (new URLSearchParams(location.search).has('drive')) history.replaceState(null, '', location.pathname + location.hash);
  if (!mcConfigurado()) return;
  const s = await mcEntrar();
  if (!s) return;
  toast('Abriendo el cancionero desde la nube…', 60000);
  try {
    const r = await mcApi('abrir', { token: s.token, folderId });
    const lista = r.archivos.find(f => /\.m3u8$/i.test(f.ruta) && !f.ruta.includes('/'));
    if (!lista) throw new Error('La carpeta del cancionero no tiene su lista cancionero.m3u8.');
    const raiz = mcCarpetaVirtual(r.archivos);
    const texto = await (await (await raiz.getFileHandle(lista.ruta)).getFile()).text();
    toast('');
    const antes = docs;
    const c = r.cancionero;
    await loadM3u8(parseM3u8(texto), raiz, [], null, { handle: null, path: `Nube · ${c.comunidadNombre || MC_COMUNIDADES[c.comunidad] || ''}` });
    if (docs !== antes) {
      state.mcDrive = { folderId, titulo: c.titulo, comunidad: c.comunidad, fecha: c.fecha, comentario: c.comentario || '', htmlId: c.htmlId };
      scheduleSave();
    }
  } catch (e) {
    mcError('No se pudo abrir el cancionero', e);
  }
}

// ============ INICIO ============
function driveInit() {
  mcPintarSesion();
  window.addEventListener('storage', e => {
    if (e.key === MC_SESION) mcPintarSesion();
    if (e.key === MC_ACTIVO_KEY) mcAvisarActivo();
  });
}
