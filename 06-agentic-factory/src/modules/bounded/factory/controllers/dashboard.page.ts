/**
 * Dashboard de la fábrica (una sola página; los datos llegan por la API
 * con su guard y en vivo por SSE).
 */
export function renderDashboard(): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agentic Factory · Planta</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<!-- Sin bloquear el primer pintado: mientras llegan, se usan las fuentes del sistema. -->
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+Condensed:wght@400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<style>
/*
  Planta de producción: el operador entra a ver qué línea lo necesita.
  Concreto y gis para la estructura; amarillo de seguridad SOLO para "te necesito"
  (el cordón andon); verde de señal SOLO para "está corriendo". Profundidad con
  bordes (planta oscura, sin sombras). Base de espaciado: 4px.
*/
:root {
  --concrete-0: #121314;   /* piso de la planta */
  --concrete-1: #17191a;   /* bancos de trabajo */
  --concrete-2: #1d1f21;   /* paneles elevados */
  --concrete-3: #24272a;   /* controles / hover */
  --pit: #0d0e0f;          /* entradas y consola (hundidas) */
  --chalk: #e8e6e1;        /* texto principal */
  --chalk-2: #b4b1aa;      /* texto de apoyo */
  --chalk-3: #85827c;      /* metadatos */
  --chalk-4: #5d5b57;      /* deshabilitado */
  --seam: rgba(232, 230, 225, 0.08);
  --seam-soft: rgba(232, 230, 225, 0.05);
  --seam-strong: rgba(232, 230, 225, 0.16);
  --andon: #f2c230;        /* amarillo de seguridad: te necesito */
  --andon-dim: rgba(242, 194, 48, 0.12);
  --signal: #4cc38a;       /* verde de señal: corriendo */
  --signal-dim: rgba(76, 195, 138, 0.12);
  --hazard: #e5674e;       /* falla / revisión */
  --hazard-dim: rgba(229, 103, 78, 0.12);
  --steel: #7fa3c4;        /* información neutra (enlaces, ids) */
  --r-sm: 3px;
  --r-md: 5px;
  --u: 4px;
  --sans: 'IBM Plex Sans Condensed', 'Arial Narrow', sans-serif;
  --mono: 'IBM Plex Mono', ui-monospace, Consolas, monospace;
}
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body {
  background: var(--concrete-0);
  color: var(--chalk);
  font: 14px/1.45 var(--sans);
  -webkit-font-smoothing: antialiased;
}
button, input, textarea, select { font: inherit; color: inherit; }
a { color: var(--steel); text-decoration: none; }
a:hover { text-decoration: underline; }
.mono { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.label {
  font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--chalk-3);
}

/* ── Tablero andon ─────────────────────────────── */
.andon {
  display: flex; align-items: stretch; gap: 0;
  border-bottom: 1px solid var(--seam);
  background: var(--concrete-0);
  position: sticky; top: 0; z-index: 5;
}
.brand {
  padding: calc(var(--u)*3) calc(var(--u)*5);
  border-right: 1px solid var(--seam);
  display: flex; flex-direction: column; justify-content: center; min-width: 170px;
}
.brand b { font-size: 16px; font-weight: 700; letter-spacing: 0.02em; }
.brand span { font-size: 11px; color: var(--chalk-3); letter-spacing: 0.06em; text-transform: uppercase; }
.lamps { display: flex; flex: 1; overflow-x: auto; }
.lamp {
  min-width: 168px; max-width: 220px; padding: calc(var(--u)*3) calc(var(--u)*4);
  border: 0; border-right: 1px solid var(--seam); background: transparent; text-align: left;
  cursor: pointer; display: flex; flex-direction: column; gap: 2px; position: relative;
}
.lamp:hover { background: var(--concrete-1); }
.lamp[aria-current="true"] { background: var(--concrete-2); }
.lamp[aria-current="true"]::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; background: var(--chalk);
}
.lamp .name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lamp .state { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--chalk-3); }
.bulb { width: 8px; height: 8px; border-radius: 50%; background: var(--chalk-4); flex: none; }
.bulb.run { background: var(--signal); box-shadow: 0 0 0 3px var(--signal-dim); animation: pulse 1.6s ease-in-out infinite; }
.bulb.help { background: var(--andon); box-shadow: 0 0 0 3px var(--andon-dim); }
.bulb.fault { background: var(--hazard); }
.bulb.idle { background: var(--chalk-3); }
.bulb.off { background: transparent; border: 1px solid var(--chalk-4); }
@keyframes pulse { 50% { box-shadow: 0 0 0 5px rgba(76,195,138,0.04); } }
.shift {
  display: flex; align-items: center; gap: calc(var(--u)*4); padding: 0 calc(var(--u)*5);
  border-left: 1px solid var(--seam); white-space: nowrap;
}
.shift .metric { display: flex; flex-direction: column; }
.shift .metric b { font-family: var(--mono); font-size: 15px; font-weight: 500; }
.cord {
  border: 1px solid var(--seam-strong); background: transparent; border-radius: var(--r-sm);
  padding: 6px 10px; cursor: pointer; display: flex; gap: 8px; align-items: center;
}
.cord.pulled { border-color: var(--andon); color: var(--andon); background: var(--andon-dim); }
.btn {
  border: 1px solid var(--seam-strong); background: var(--concrete-2); border-radius: var(--r-sm);
  padding: 6px 12px; cursor: pointer; font-weight: 500;
}
.btn:hover { background: var(--concrete-3); }
.btn:focus-visible, .lamp:focus-visible, .cord:focus-visible, input:focus-visible, textarea:focus-visible, select:focus-visible {
  outline: 2px solid var(--steel); outline-offset: 1px;
}
.btn:disabled { color: var(--chalk-4); cursor: not-allowed; }
.btn.primary { background: var(--chalk); color: var(--concrete-0); border-color: var(--chalk); }
.btn.primary:hover { background: #fff; }
.btn.andon-btn { border-color: var(--andon); color: var(--andon); background: var(--andon-dim); }
.btn.ghost { background: transparent; }
.btn.danger { color: var(--hazard); }

/* ── Distribución ─────────────────────────────── */
.floor { display: grid; grid-template-columns: minmax(0, 1fr) 360px; min-height: calc(100vh - 62px); }
.line { padding: calc(var(--u)*6); display: flex; flex-direction: column; gap: calc(var(--u)*6); min-width: 0; }
.rail { border-left: 1px solid var(--seam); display: flex; flex-direction: column; min-width: 0; }
.rail section { border-bottom: 1px solid var(--seam); padding: calc(var(--u)*5); }
.rail h2, .panel h2 { margin: 0 0 calc(var(--u)*3); font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--chalk-3); display: flex; justify-content: space-between; align-items: center; }
.panel { border: 1px solid var(--seam); border-radius: var(--r-md); background: var(--concrete-1); }
.panel > header { padding: calc(var(--u)*3) calc(var(--u)*4); border-bottom: 1px solid var(--seam-soft); display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.panel > header h2 { margin: 0; }
.panel > .body { padding: calc(var(--u)*4); }

/* ── Cabecera de la línea + estaciones ─────────── */
.line-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.line-head h1 { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.1; }
.line-head .sub { color: var(--chalk-3); font-size: 13px; margin-top: 4px; display: flex; gap: 12px; flex-wrap: wrap; }
.controls { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.toggle { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; padding: 6px 10px; border: 1px solid var(--seam-strong); border-radius: var(--r-sm); }
.toggle .track { width: 28px; height: 16px; border-radius: 8px; background: var(--pit); border: 1px solid var(--seam-strong); position: relative; transition: background .15s ease-out; }
.toggle .track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%; background: var(--chalk-3); transition: transform .15s ease-out; }
.toggle[aria-checked="true"] .track { background: var(--signal-dim); border-color: var(--signal); }
.toggle[aria-checked="true"] .track::after { transform: translateX(12px); background: var(--signal); }
select { background: var(--pit); border: 1px solid var(--seam-strong); border-radius: var(--r-sm); padding: 6px 8px; }

.stations { display: grid; grid-template-columns: repeat(4, 1fr) auto; align-items: center; position: relative; }
.station { display: flex; flex-direction: column; gap: 6px; position: relative; padding-top: 18px; }
.station::before { content: ''; position: absolute; top: 5px; left: 0; right: 0; height: 2px; background: var(--seam-strong); }
.station:first-child::before { left: 6px; }
.station .node { position: absolute; top: 0; left: 0; width: 12px; height: 12px; border-radius: 50%; background: var(--concrete-0); border: 2px solid var(--chalk-4); }
.station.done::before { background: var(--chalk-3); }
.station.done .node { border-color: var(--chalk-3); background: var(--chalk-3); }
.station.here .node { border-color: var(--chalk); background: var(--chalk); box-shadow: 0 0 0 4px rgba(232,230,225,0.1); }
.station .t { font-weight: 600; font-size: 13px; }
.station .d { font-size: 12px; color: var(--chalk-3); padding-right: 12px; }
.station:not(.here):not(.done) .t { color: var(--chalk-3); }
.stopped-tag { margin-left: 16px; font-size: 12px; color: var(--chalk-3); border: 1px dashed var(--chalk-4); padding: 4px 8px; border-radius: var(--r-sm); }
.stopped-tag.on { color: var(--hazard); border-color: var(--hazard); border-style: solid; }
.banner { border: 1px solid var(--andon); background: var(--andon-dim); color: var(--andon); padding: 8px 12px; border-radius: var(--r-sm); font-size: 13px; }

/* ── Órdenes de trabajo ─────────────────────────── */
.orders { display: grid; grid-template-columns: repeat(5, minmax(150px, 1fr)); gap: 0; overflow-x: auto; }
.col { border-right: 1px solid var(--seam-soft); min-height: 160px; display: flex; flex-direction: column; }
.col:last-child { border-right: 0; }
.col > h3 { margin: 0; padding: 10px 12px; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--chalk-3); display: flex; justify-content: space-between; border-bottom: 1px solid var(--seam-soft); }
.col > h3 .n { font-family: var(--mono); font-weight: 500; }
.col.help > h3 { color: var(--andon); }
.col.run > h3 { color: var(--signal); }
.col.fault > h3 { color: var(--hazard); }
.col .list { padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.ticket { border: 1px solid var(--seam); border-radius: var(--r-sm); background: var(--concrete-2); padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
.ticket:hover { border-color: var(--seam-strong); }
.ticket .top { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--chalk-3); }
.ticket .title { font-size: 13px; line-height: 1.3; }
.ticket .tags { display: flex; gap: 4px; flex-wrap: wrap; }
.tag { font-family: var(--mono); font-size: 10.5px; padding: 1px 5px; border-radius: 2px; border: 1px solid var(--seam); color: var(--chalk-2); }
.tag.p0 { color: var(--hazard); border-color: rgba(229,103,78,.4); }
.tag.p1 { color: var(--andon); border-color: rgba(242,194,48,.35); }
.tag.role { color: var(--steel); border-color: rgba(127,163,196,.35); }
.empty { color: var(--chalk-4); font-size: 12px; padding: 8px 4px; }

/* ── Consola en vivo ─────────────────────────────── */
.console-wrap { display: grid; grid-template-columns: 240px minmax(0, 1fr); min-height: 360px; }
.runs { border-right: 1px solid var(--seam-soft); max-height: 460px; overflow: auto; }
.run-row { width: 100%; border: 0; border-bottom: 1px solid var(--seam-soft); background: transparent; text-align: left; padding: 8px 12px; cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
.run-row:hover { background: var(--concrete-2); }
.run-row[aria-current="true"] { background: var(--concrete-3); }
.run-row .l1 { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.run-row .l2 { font-size: 11px; color: var(--chalk-3); font-family: var(--mono); }
.console { background: var(--pit); font-family: var(--mono); font-size: 12px; line-height: 1.55; padding: 12px 14px; overflow: auto; max-height: 460px; white-space: pre-wrap; word-break: break-word; border-bottom-right-radius: var(--r-md); }
.ev { display: grid; grid-template-columns: 34px 78px minmax(0, 1fr); gap: 8px; padding: 1px 0; }
.ev .s { color: var(--chalk-4); text-align: right; }
.ev .k { color: var(--chalk-3); }
.ev.text .m { color: var(--chalk); }
.ev.tool_call .k { color: var(--steel); }
.ev.tool_result .m { color: var(--chalk-3); }
.ev.err .k, .ev.err .m { color: var(--hazard); }
.ev.ok .k { color: var(--signal); }
.ev.publish .k { color: var(--signal); }

/* ── Riel: bandeja y feed ─────────────────────── */
.need { border: 1px solid rgba(242,194,48,.35); border-left: 3px solid var(--andon); border-radius: var(--r-sm); padding: 10px 12px; background: var(--concrete-1); display: flex; flex-direction: column; gap: 8px; }
.need + .need { margin-top: 8px; }
.need .meta { font-size: 12px; color: var(--chalk-3); display: flex; justify-content: space-between; gap: 8px; }
.need .title { font-weight: 600; }
.need .ask { font-size: 12.5px; color: var(--chalk-2); max-height: 120px; overflow: auto; white-space: pre-wrap; border-left: 2px solid var(--seam-strong); padding-left: 8px; }
.need.review { border-color: rgba(229,103,78,.35); border-left-color: var(--hazard); }
.need.blocked { border-color: var(--seam); border-left-color: var(--chalk-3); }
textarea, input[type=text], input[type=password] { width: 100%; background: var(--pit); border: 1px solid var(--seam-strong); border-radius: var(--r-sm); padding: 7px 9px; resize: vertical; }
textarea::placeholder, input::placeholder { color: var(--chalk-4); }
.row { display: flex; gap: 8px; align-items: center; }
.feed { font-size: 12px; display: flex; flex-direction: column; gap: 6px; max-height: 360px; overflow: auto; }
.feed div { display: grid; grid-template-columns: 52px minmax(0,1fr); gap: 8px; color: var(--chalk-2); }
.feed time { font-family: var(--mono); color: var(--chalk-4); }
.secret-list { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }

/* ── Modal ─────────────────────────────── */
dialog { border: 1px solid var(--seam-strong); border-radius: var(--r-md); background: var(--concrete-2); color: var(--chalk); padding: 0; width: min(560px, calc(100vw - 32px)); }
dialog::backdrop { background: rgba(5,5,5,.6); }
dialog form { padding: 20px; display: flex; flex-direction: column; gap: 12px; }
dialog h2 { margin: 0; font-size: 18px; }
dialog p { margin: 0; color: var(--chalk-3); font-size: 13px; }
.welcome { padding: 48px; color: var(--chalk-3); max-width: 560px; }
.welcome h1 { color: var(--chalk); font-size: 26px; margin: 0 0 8px; }
.toast { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); background: var(--concrete-3); border: 1px solid var(--seam-strong); padding: 8px 14px; border-radius: var(--r-sm); font-size: 13px; z-index: 20; }
.toast.err { border-color: var(--hazard); color: var(--hazard); }

@media (max-width: 1100px) {
  .floor { grid-template-columns: 1fr; }
  .rail { border-left: 0; border-top: 1px solid var(--seam); }
  .console-wrap { grid-template-columns: 1fr; }
  .runs { max-height: 180px; border-right: 0; border-bottom: 1px solid var(--seam-soft); }
}
@media (max-width: 640px) {
  .line { padding: 16px; }
  .brand { min-width: 0; padding: 12px 16px; }
  .shift .metric:not(.keep) { display: none; }
  .stations { grid-template-columns: 1fr 1fr; row-gap: 12px; }
}
</style>
</head>
<body>
<header class="andon">
  <div class="brand"><b>Agentic Factory</b><span>Planta</span></div>
  <nav class="lamps" id="lamps" aria-label="Líneas de producción"></nav>
  <div class="shift">
    <div class="metric"><span class="label">Corriendo</span><b id="m-active">0</b></div>
    <div class="metric" id="m-pause-wrap" title=""><span class="label">Claude</span><b id="m-pause">—</b></div>
    <button class="cord" id="cord" type="button" title="Issues que te necesitan"><span class="bulb idle" id="cord-bulb"></span><span>Te necesitan <b class="mono" id="m-need">0</b></span></button>
    <button class="btn primary" id="new-line" type="button">Nueva línea</button>
  </div>
</header>

<div class="floor">
  <main class="line" id="line">
    <div class="welcome" id="welcome">
      <h1>Ninguna línea todavía</h1>
      <p>Una línea es un proyecto: un repo en GitHub que los agentes construyen issue por issue. Arranca una con una idea, en una frase.</p>
      <p><button class="btn primary" type="button" onclick="openIdea()">Nueva línea desde una idea</button></p>
    </div>
  </main>
  <aside class="rail">
    <section id="inbox-section">
      <h2>Te necesitan <span class="mono" id="inbox-count">0</span></h2>
      <div id="inbox"><div class="empty">Nadie te necesita. Las líneas siguen solas.</div></div>
    </section>
    <section>
      <h2>Turno</h2>
      <div class="feed" id="feed"></div>
    </section>
  </aside>
</div>

<dialog id="idea-dialog">
  <form method="dialog" id="idea-form">
    <h2>Nueva línea</h2>
    <p>Describe el producto en tus palabras. El agente de descubrimiento te preguntará lo que falte, escribirá la visión y el planificador armará el backlog.</p>
    <textarea name="idea" rows="5" required minlength="10" placeholder="Quiero una app que…"></textarea>
    <div class="row">
      <input type="text" name="name" placeholder="Nombre (opcional)">
      <select name="agent" aria-label="Agente">
        <option value="">Agente por defecto</option>
        <option value="claude-code">Claude Code</option>
        <option value="opencode">OpenCode</option>
      </select>
    </div>
    <div class="row" style="justify-content:flex-end">
      <button class="btn ghost" value="cancel" formnovalidate type="submit">Cancelar</button>
      <button class="btn primary" value="ok" type="submit" id="idea-submit">Arrancar línea</button>
    </div>
  </form>
</dialog>

<dialog id="key-dialog">
  <form method="dialog" id="key-form">
    <h2>Llave de la planta</h2>
    <p>Esta fábrica tiene API_KEY. Escríbela; se guarda solo en este navegador.</p>
    <input type="password" name="key" required autocomplete="off">
    <div class="row" style="justify-content:flex-end"><button class="btn primary" type="submit">Entrar</button></div>
  </form>
</dialog>

<script>
'use strict';
const PHASES = [
  ['discovery', 'Descubrimiento', 'Preguntas y visión'],
  ['planning', 'Planeación', 'Arquitectura y backlog'],
  ['building', 'Construcción', 'Issue → código → siguiente'],
  ['maintenance', 'Mantenimiento', 'Solo issues nuevos'],
];
const COLUMNS = [
  ['ready', 'En cola', ''],
  ['in-progress', 'En curso', 'run'],
  ['needs-human', 'Te necesita', 'help'],
  ['review', 'Revisión', 'fault'],
  ['blocked', 'Bloqueado', ''],
];
const state = { dailyRuns: {}, projects: [], activeRuns: [], pause: null, inbox: [], inboxLoaded: false, issuesLoaded: false, selected: null, issues: [], runs: [], runId: null, stream: null, secrets: [] };
let key = safeGet('factory.key') || '';

// ── utilidades ─────────────────────────────
function safeGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function safeSet(k, v) { try { localStorage.setItem(k, v); } catch {} }
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
function toast(msg, err) {
  const t = h('div', { class: 'toast' + (err ? ' err' : ''), role: 'status' }, msg);
  document.body.append(t); setTimeout(() => t.remove(), 3500);
}
function hhmm(date) { return new Date(date).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); }
function ago(date) {
  const s = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return \`\${Math.floor(s)}s\`; if (s < 3600) return \`\${Math.floor(s / 60)}m\`;
  if (s < 86400) return \`\${Math.floor(s / 3600)}h\`; return \`\${Math.floor(s / 86400)}d\`;
}
function clock(date) { return new Date(date).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); }
async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { 'content-type': 'application/json', ...(key ? { 'x-api-key': key } : {}), ...(options.headers || {}) },
  });
  if (res.status === 401) { askKey(); throw new Error('Falta la llave de la planta'); }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error((data && (Array.isArray(data.message) ? data.message.join(', ') : data.message)) || res.statusText);
  return data;
}
function withKey(url) { return key ? \`\${url}\${url.includes('?') ? '&' : '?'}key=\${encodeURIComponent(key)}\` : url; }
function askKey() { const d = document.getElementById('key-dialog'); if (!d.open) d.showModal(); }

// ── estado de cada línea ─────────────────────
function lampOf(project) {
  const running = state.activeRuns.some((r) => r.projectId === project.id);
  const needs = state.inbox.filter((i) => i.project === project.slug && i.status === 'needs-human').length;
  const faults = state.inbox.filter((i) => i.project === project.slug && i.status === 'review').length;
  if (project.phase === 'stopped') return ['off', 'Detenida'];
  if (running) return ['run', 'Corriendo'];
  if (needs) return ['help', \`Te necesita (\${needs})\`];
  if (faults) return ['fault', \`Revisión (\${faults})\`];
  if (project.pausedReason) return ['fault', 'Pausada sola'];
  if (!project.autopilot) return ['off', 'Autopilot apagado'];
  const quota = state.dailyRuns[project.slug];
  if (quota && quota.freesAt) return ['off', 'Tope diario · vuelve ' + hhmm(quota.freesAt)];
  return ['idle', project.phase === 'maintenance' ? 'En espera' : 'Esperando turno'];
}
const PHASE_NAMES = Object.fromEntries([...PHASES.map((p) => [p[0], p[1]]), ['stopped', 'Detenida']]);

// ── render ─────────────────────────────
function renderAndon() {
  const lamps = document.getElementById('lamps');
  lamps.replaceChildren(...state.projects.map((p) => {
    const [bulb, label] = lampOf(p);
    return h('button', { class: 'lamp', type: 'button', 'aria-current': String(p.slug === state.selected), onclick: () => select(p.slug) },
      h('span', { class: 'name' }, p.name),
      h('span', { class: 'state' }, h('span', { class: \`bulb \${bulb}\` }), \`\${PHASE_NAMES[p.phase] || p.phase} · \${label}\`));
  }));
  document.getElementById('m-active').textContent = String(state.activeRuns.length);
  const pause = document.getElementById('m-pause');
  pause.textContent = state.pause ? 'En pausa' : 'Disponible';
  pause.style.color = state.pause ? 'var(--andon)' : '';
  document.getElementById('m-pause-wrap').title = state.pause || 'La ventana de 5 h de tu suscripción tiene margen';
  const needs = state.inbox.filter((i) => i.status === 'needs-human').length;
  document.getElementById('m-need').textContent = state.inboxLoaded ? String(needs) : '…';
  document.getElementById('cord').classList.toggle('pulled', needs > 0);
  document.getElementById('cord-bulb').className = 'bulb ' + (needs > 0 ? 'help' : 'idle');
  const welcome = document.getElementById('welcome'); // desaparece al pintar una línea
  if (welcome) welcome.hidden = state.projects.length > 0;
}

function renderLine() {
  const main = document.getElementById('line');
  const project = state.projects.find((p) => p.slug === state.selected);
  if (!project) { renderAndon(); return; }
  const repo = project.repository ? \`\${project.repository.owner}/\${project.repository.name}\` : null;
  const phaseIndex = PHASES.findIndex((p) => p[0] === project.phase);

  const head = h('div', { class: 'line-head' },
    h('div', {},
      h('h1', {}, project.name),
      h('div', { class: 'sub' },
        repo ? h('a', { href: \`https://github.com/\${repo}\`, target: '_blank', rel: 'noopener', class: 'mono' }, repo) : h('span', {}, 'solo local'),
        h('span', {}, \`agente: \${project.agent || 'por defecto'}\`),
        h('span', {}, \`creada hace \${ago(project.createdAt)}\`))),
    h('div', { class: 'controls' },
      h('span', { class: 'toggle', role: 'switch', tabindex: '0', 'aria-checked': String(project.autopilot),
        onclick: () => patch(project, { autopilot: !project.autopilot }),
        onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); patch(project, { autopilot: !project.autopilot }); } } },
        h('span', { class: 'track' }), 'Autopilot'),
      agentSelect(project),
      project.phase === 'stopped'
        ? h('button', { class: 'btn', type: 'button', onclick: () => patch(project, { phase: 'building' }) }, 'Reactivar')
        : h('button', { class: 'btn danger', type: 'button', onclick: () => confirm(\`¿Detener \${project.name}? Nada correrá hasta reactivarla.\`) && patch(project, { phase: 'stopped' }) }, 'Detener'),
      project.phase === 'building'
        ? h('button', { class: 'btn ghost', type: 'button', onclick: () => patch(project, { phase: 'maintenance' }) }, 'Pasar a mantenimiento')
        : project.phase === 'maintenance'
          ? h('button', { class: 'btn ghost', type: 'button', onclick: () => patch(project, { phase: 'building' }) }, 'Volver a construcción')
          : null));

  const stations = h('div', { class: 'stations', 'aria-label': 'Fase del proyecto' },
    ...PHASES.map(([id, title, desc], i) => h('div', {
      class: \`station\${i === phaseIndex ? ' here' : ''}\${i < phaseIndex ? ' done' : ''}\`,
    }, h('span', { class: 'node' }), h('span', { class: 't' }, title), h('span', { class: 'd' }, desc))),
    h('span', { class: 'stopped-tag' + (project.phase === 'stopped' ? ' on' : '') }, project.phase === 'stopped' ? 'Detenida' : 'Detener'));

  const quota = state.dailyRuns[project.slug];
  const banner = project.pausedReason
    ? h('div', { class: 'banner' }, \`Autopilot pausado por la fábrica: \${project.pausedReason} Enciéndelo cuando lo revises.\`)
    : quota && quota.freesAt
      ? h('div', { class: 'banner' }, \`Tope diario alcanzado: \${quota.used} de \${quota.limit} corridas en las últimas 24 h. La siguiente arranca hacia las \${hhmm(quota.freesAt)}; lo que está en cola espera.\`)
      : null;

  main.replaceChildren(head, stations, banner || '', ordersPanel(project), consolePanel(), secretsPanel(project));
  renderAndon();
  renderConsole();
}

function agentSelect(project) {
  const sel = h('select', { 'aria-label': 'Agente de la línea', onchange: (e) => patch(project, { agent: e.target.value || null }) },
    h('option', { value: '' }, 'Agente por defecto'),
    h('option', { value: 'claude-code' }, 'Claude Code'),
    h('option', { value: 'opencode' }, 'OpenCode'));
  sel.value = project.agent || '';
  return sel;
}

function ordersPanel(project) {
  const byStatus = Object.fromEntries(COLUMNS.map((c) => [c[0], []]));
  for (const issue of state.issues) if (byStatus[issue.status]) byStatus[issue.status].push(issue);
  const repo = project.repository ? \`https://github.com/\${project.repository.owner}/\${project.repository.name}/issues/\` : null;
  const cols = COLUMNS.map(([id, title, tone]) => h('div', { class: \`col \${tone}\` },
    h('h3', {}, title, h('span', { class: 'n' }, String(byStatus[id].length))),
    h('div', { class: 'list' }, byStatus[id].length === 0 ? h('div', { class: 'empty' }, state.issuesLoaded ? '—' : 'Cargando…') : byStatus[id].map((issue) => ticket(issue, repo)))));
  const add = project.repository ? h('button', { class: 'btn ghost', type: 'button', onclick: () => newIssue(project) }, '+ Orden de trabajo') : null;
  const untriaged = state.issues.filter((i) => !i.status && !i.labels.includes('factory:ignore')).length;
  return h('section', { class: 'panel', id: 'orders-panel' },
    h('header', {}, h('h2', {}, \`Órdenes de trabajo\${untriaged ? \` · \${untriaged} sin triaje\` : ''}\`), add || ''),
    h('div', { class: 'orders' }, cols));
}

function ticket(issue, repo) {
  const tags = issue.labels.filter((l) => l.startsWith('priority:') || l.startsWith('type:') || l.startsWith('role:'))
    .map((l) => h('span', { class: 'tag ' + (l === 'priority:p0' ? 'p0' : l === 'priority:p1' ? 'p1' : l.startsWith('role:') ? 'role' : '') }, l.split(':')[1]));
  return h('article', { class: 'ticket' },
    h('div', { class: 'top' }, repo ? h('a', { href: repo + issue.number, target: '_blank', rel: 'noopener', class: 'mono' }, \`#\${issue.number}\`) : \`#\${issue.number}\`, h('span', {}, ago(issue.createdAt))),
    h('div', { class: 'title' }, issue.title),
    tags.length ? h('div', { class: 'tags' }, tags) : null);
}

function runList() {
  return h('div', { class: 'runs', id: 'runs' }, state.runs.length === 0 ? h('div', { class: 'empty', style: 'padding:12px' }, 'Sin corridas todavía.') :
    state.runs.map((run) => h('button', { class: 'run-row', type: 'button', 'aria-current': String(run.id === state.runId), onclick: () => openRun(run.id) },
      h('span', { class: 'l1' }, h('span', { class: 'bulb ' + (run.status === 'running' ? 'run' : run.status === 'succeeded' ? (run.outcome === 'needs-human' ? 'help' : 'idle') : 'fault') }),
        run.issueNumber ? \`#\${run.issueNumber}\` : 'manual', h('span', { style: 'color:var(--chalk-3)' }, run.role || '')),
      h('span', { class: 'l2' }, \`\${run.agent}\${run.model ? '/' + run.model : ''} · \${run.outcome || run.status} · \${ago(run.startedAt)}\`))));
}

function consolePanel() {
  const list = runList();
  return h('section', { class: 'panel' },
    h('header', {}, h('h2', {}, 'Consola'), h('span', { class: 'label mono', id: 'console-title' }, state.runId ? state.runId.slice(0, 8) : '')),
    h('div', { class: 'console-wrap' }, list, h('div', { class: 'console', id: 'console', 'aria-live': 'polite' })));
}

function secretsPanel(project) {
  const form = h('form', { class: 'row', onsubmit: async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      state.secrets = await api(\`/projects/\${project.slug}/secrets/\${encodeURIComponent(f.name.value.trim())}\`, { method: 'PUT', body: JSON.stringify({ value: f.value.value }) });
      f.reset(); toast('Secreto guardado en el .env de la línea'); renderLine();
    } catch (err) { toast(err.message, true); }
  } },
    h('input', { type: 'text', name: 'name', placeholder: 'NOMBRE_VARIABLE', required: true, pattern: '[A-Z_][A-Z0-9_]*', class: 'mono', style: 'max-width:220px' }),
    h('input', { type: 'password', name: 'value', placeholder: 'valor (no sale de esta máquina)', required: true, autocomplete: 'off' }),
    h('button', { class: 'btn', type: 'submit' }, 'Guardar'));
  return h('section', { class: 'panel' },
    h('header', {}, h('h2', {}, 'Secretos (.env, nunca se commitea)')),
    h('div', { class: 'body' },
      h('div', { class: 'secret-list' }, state.secrets.length ? state.secrets.map((s) => h('span', { class: 'tag' }, s)) : h('span', { class: 'empty' }, 'Sin secretos.')),
      form));
}

function renderInbox() {
  const box = document.getElementById('inbox');
  document.getElementById('inbox-count').textContent = String(state.inbox.length);
  if (!state.inboxLoaded) { box.replaceChildren(h('div', { class: 'empty' }, 'Consultando GitHub…')); return; }
  if (state.inbox.length === 0) { box.replaceChildren(h('div', { class: 'empty' }, 'Nadie te necesita. Las líneas siguen solas.')); return; }
  box.replaceChildren(...state.inbox.map((item) => {
    const ask = h('div', { class: 'ask' }, 'Cargando lo que pide…');
    loadAsk(item, ask);
    const text = h('textarea', { rows: '3', placeholder: item.status === 'needs-human' ? 'Tu respuesta (va como comentario en el issue)' : 'Comentario opcional' });
    return h('article', { class: \`need \${item.status}\` },
      h('div', { class: 'meta' }, h('span', {}, item.project), h('a', { href: item.url, target: '_blank', rel: 'noopener', class: 'mono' }, \`#\${item.number}\`)),
      h('div', { class: 'title' }, item.title),
      ask, text,
      h('div', { class: 'row' },
        h('button', { class: 'btn andon-btn', type: 'button', title: 'Publica tu respuesta y el mismo issue vuelve a la cola', onclick: (e) => settle(e, item, 'resume', text.value, \`#\${item.number} vuelve a la cola\`) },
          item.status === 'needs-human' ? 'Responder y reanudar' : 'Devolver a la cola'),
        h('button', { class: 'btn', type: 'button', title: 'No se hace (o no por ahora): publica tu comentario y cierra el issue', onclick: (e) => settle(e, item, 'close', text.value, \`#\${item.number} cerrado\`) }, 'Cerrar'),
        h('span', { class: 'label' }, item.status === 'needs-human' ? 'te necesita' : item.status === 'review' ? 'revisión' : 'bloqueado')));
  }));
}

// Reanudar o cerrar desde la bandeja: el issue sale de la bandeja en el acto,
// sin esperar a que GitHub refleje el cambio.
async function settle(e, item, action, comment, done) {
  const buttons = e.target.parentElement.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  try {
    await api(\`/projects/\${item.project}/issues/\${item.number}/\${action}\`, { method: 'POST', body: JSON.stringify({ comment }) });
    state.inbox = state.inbox.filter((i) => !(i.project === item.project && i.number === item.number));
    inboxSeq++;
    renderInbox(); renderAndon(); toast(done);
    if (item.project === state.selected) loadIssues(true);
  } catch (err) { toast(err.message, true); buttons.forEach((b) => { b.disabled = false; }); }
}

async function loadAsk(item, el) {
  try {
    const comments = await api(\`/projects/\${item.project}/issues/\${item.number}/comments\`);
    const last = [...comments].reverse().find((c) => c.fromFactory);
    el.textContent = last ? last.body.replace('<!-- agentic-factory -->', '').trim().slice(0, 1200) : (item.body || '').slice(0, 600) || 'Sin detalle.';
  } catch { el.textContent = 'No se pudo cargar el detalle.'; }
}

function pushFeed(event) {
  const feed = document.getElementById('feed');
  const d = event.data || {};
  const text = {
    'run.started': \`\${event.project}: arranca \${d.issueNumber ? '#' + d.issueNumber : 'corrida'} (\${d.role || 'manual'}, \${d.agent})\`,
    'run.finished': \`\${event.project}: termina \${d.issueNumber ? '#' + d.issueNumber : 'corrida'} · \${d.status}\${d.commitSha ? ' · ' + String(d.commitSha).slice(0, 7) : ''}\`,
    'issue.updated': \`\${event.project}: #\${d.number} → \${d.status}\`,
    'project.created': \`\${event.project}: línea creada (\${d.phase})\`,
    'project.updated': \`\${event.project}: \${d.secret ? 'secreto ' + d.secret : \`fase \${d.phase}, autopilot \${d.autopilot ? 'sí' : 'no'}\`}\${d.pausedReason ? ' · ' + d.pausedReason : ''}\`,
    'orchestrator.pause': \`Pausa: \${d.reason}\`,
    'orchestrator.resume': 'La ventana de Claude tiene margen otra vez',
  }[event.type] || event.type;
  feed.prepend(h('div', {}, h('time', {}, clock(event.at)), h('span', {}, text)));
  while (feed.children.length > 80) feed.lastChild.remove();
}

// ── consola en vivo ─────────────────────────
function renderConsole() {
  const el = document.getElementById('console');
  if (!el) return;
  if (state.runId) openRun(state.runId);
  else el.replaceChildren(h('div', { class: 'empty' }, 'Elige una corrida.'));
}
function eventLine(ev) {
  const p = ev.payload || {};
  let cls = ev.kind, msg = '';
  switch (ev.kind) {
    case 'session': msg = \`sesión \${p.sessionId || ''} \${p.model ? '· ' + p.model : ''}\`; break;
    case 'text': msg = p.text; break;
    case 'tool_call': msg = \`\${p.tool} \${typeof p.input === 'string' ? p.input : JSON.stringify(p.input || {})}\`.slice(0, 600); break;
    case 'tool_result': msg = (p.output || '').slice(0, 600); if (p.isError) cls += ' err'; break;
    case 'usage': msg = \`tokens in \${p.inputTokens} · out \${p.outputTokens}\`; break;
    case 'rate_limit': msg = \`ventana \${p.window}: \${p.status}\${p.utilization != null ? ' · ' + Math.round(p.utilization * 100) + '%' : ''}\`; break;
    case 'result': msg = p.text || ''; cls += p.ok ? ' ok' : ' err'; break;
    case 'error': msg = p.message; cls += ' err'; break;
    case 'verify': msg = \`\${p.ok ? 'tests OK' : 'tests FALLAN'} · \${p.command || ''}\${p.ok ? '' : '\\n' + (p.output || '').slice(-1500)}\`; cls += p.ok ? ' ok' : ' err'; break;
    case 'publish': msg = p.secrets && p.secrets.length ? \`push BLOQUEADO por secretos: \${p.secrets.join(', ')}\` : p.commitSha ? \`push \${p.commitSha.slice(0, 7)}\` : 'sin cambios'; if (p.secrets && p.secrets.length) cls += ' err'; break;
    default: msg = JSON.stringify(p);
  }
  return h('div', { class: \`ev \${cls}\` }, h('span', { class: 's' }, ev.seq), h('span', { class: 'k' }, ev.kind), h('span', { class: 'm' }, msg));
}
function openRun(id) {
  state.runId = id;
  if (state.stream) { state.stream.close(); state.stream = null; }
  document.querySelectorAll('.run-row').forEach((b, i) => b.setAttribute('aria-current', String(state.runs[i] && state.runs[i].id === id)));
  const title = document.getElementById('console-title'); if (title) title.textContent = id.slice(0, 8);
  const el = document.getElementById('console');
  el.replaceChildren();
  const stick = () => el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const es = new EventSource(withKey(\`/runs/\${id}/stream\`));
  state.stream = es;
  const onEvent = (msg) => {
    if (!msg.data) return; // el "error" nativo de EventSource no trae datos
    const ev = JSON.parse(msg.data);
    const atBottom = stick();
    el.append(eventLine(ev));
    if (atBottom) el.scrollTop = el.scrollHeight;
  };
  ['session', 'text', 'tool_call', 'tool_result', 'usage', 'rate_limit', 'result', 'error', 'verify', 'publish'].forEach((k) => es.addEventListener(k, onEvent));
  es.onerror = () => { es.close(); if (state.stream === es) state.stream = null; };
}

// ── acciones ─────────────────────────
async function patch(project, body) {
  try {
    const saved = await api(\`/projects/\${project.slug}\`, { method: 'PATCH', body: JSON.stringify(body) });
    Object.assign(project, saved); renderLine();
  } catch (err) { toast(err.message, true); }
}
async function newIssue(project) {
  const title = prompt('Título de la orden de trabajo (la fábrica la toma sola):');
  if (!title) return;
  const body = prompt('Detalle y criterios de aceptación (opcional):') || '';
  try { const r = await api(\`/projects/\${project.slug}/issues\`, { method: 'POST', body: JSON.stringify({ title, body }) }); toast(\`#\${r.number} en cola\`); loadIssues(true); }
  catch (err) { toast(err.message, true); }
}
function openIdea() { document.getElementById('idea-dialog').showModal(); }

async function select(slug) {
  state.selected = slug; safeSet('factory.selected', slug);
  state.issues = []; state.issuesLoaded = false; state.runs = []; state.secrets = []; state.runId = null;
  if (state.stream) { state.stream.close(); state.stream = null; }
  renderLine();
  await Promise.all([loadIssues(), loadRuns(), loadSecrets()]);
  renderLine();
  const live = state.runs.find((r) => r.status === 'running') || state.runs[0];
  if (live) openRun(live.id);
}
async function loadIssues(fresh) {
  const project = state.projects.find((p) => p.slug === state.selected);
  if (!project || !project.repository) return;
  try { state.issues = await api(\`/projects/\${project.slug}/issues\${fresh ? '?fresh=1' : ''}\`); } catch { state.issues = []; }
  state.issuesLoaded = true;
  const panel = document.getElementById('orders-panel');
  if (project.slug === state.selected && panel) panel.replaceWith(ordersPanel(project));
}
async function loadRuns() {
  if (!state.selected) return;
  try { state.runs = await api(\`/projects/\${state.selected}/runs\`); } catch { state.runs = []; }
  const list = document.getElementById('runs');
  if (list) list.replaceWith(runList());
}
async function loadSecrets() {
  if (!state.selected) return;
  try { state.secrets = await api(\`/projects/\${state.selected}/secrets\`); } catch { state.secrets = []; }
}

let inboxSeq = 0;
async function refresh() {
  try {
    const s = await api('/state');
    state.projects = s.projects; state.activeRuns = s.activeRuns; state.pause = s.pause; state.dailyRuns = s.dailyRuns || {};
    if (!state.selected || !state.projects.some((p) => p.slug === state.selected)) {
      const saved = safeGet('factory.selected');
      state.selected = state.projects.some((p) => p.slug === saved) ? saved : state.projects[0] && state.projects[0].slug;
    }
    renderAndon();
    // Las respuestas pueden llegar desordenadas (la bandeja recorre todos los repos):
    // solo cuenta la de la petición más reciente.
    const seq = ++inboxSeq;
    api('/inbox').then((items) => { if (seq !== inboxSeq) return; state.inbox = items; state.inboxLoaded = true; renderInbox(); renderAndon(); }).catch(() => {});
    return s;
  } catch (err) { toast(err.message, true); return null; }
}

// ── eventos de la planta en vivo ─────────────
let refreshTimer = null;
let headDirty = false;
function scheduleRefresh(slug, type) {
  if (type === 'project.updated' && slug === state.selected) headDirty = true;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    await refresh();
    if (headDirty) { headDirty = false; renderLine(); }
    if (slug && slug === state.selected) { await loadRuns(); await loadIssues(true); }
  }, 600);
}
function connectFactory() {
  const es = new EventSource(withKey('/events'));
  ['project.created', 'project.updated', 'run.started', 'run.finished', 'issue.updated', 'orchestrator.pause', 'orchestrator.resume'].forEach((type) =>
    es.addEventListener(type, (msg) => {
      const event = JSON.parse(msg.data);
      pushFeed(event);
      scheduleRefresh(event.project, event.type);
      if (event.type === 'run.started' && event.project === state.selected) setTimeout(() => openRun(event.data.runId), 900);
    }));
  es.onerror = () => { es.close(); setTimeout(connectFactory, 5000); };
}

document.getElementById('new-line').addEventListener('click', openIdea);
document.getElementById('cord').addEventListener('click', () => document.getElementById('inbox-section').scrollIntoView({ behavior: 'smooth' }));
document.getElementById('idea-form').addEventListener('submit', async (e) => {
  if (e.submitter && e.submitter.value === 'cancel') return;
  e.preventDefault();
  const f = e.target; const btn = document.getElementById('idea-submit');
  btn.disabled = true; btn.textContent = 'Creando repo…';
  try {
    const r = await api('/projects/from-idea', { method: 'POST', body: JSON.stringify({ idea: f.idea.value, name: f.name.value || undefined, agent: f.agent.value || undefined }) });
    document.getElementById('idea-dialog').close(); f.reset();
    toast(\`Línea \${r.project.name} arrancada (#\${r.issue} descubrimiento)\`);
    await refresh(); select(r.project.slug);
  } catch (err) { toast(err.message, true); }
  finally { btn.disabled = false; btn.textContent = 'Arrancar línea'; }
});
document.getElementById('key-form').addEventListener('submit', (e) => {
  key = e.target.key.value.trim(); safeSet('factory.key', key); boot();
});

async function boot() {
  const s = await refresh();
  if (!s) return;
  for (const ev of s.recentEvents || []) pushFeed(ev);
  if (state.selected) select(state.selected);
  connectFactory();
  setInterval(refresh, 30000);
  setInterval(() => { if (state.selected) loadIssues(); }, 45000);
}
boot();
</script>
</body>
</html>
`;
}
