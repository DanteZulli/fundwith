// DOM layer: renders paths and inputs, handles inputs, quote picking and auto-refresh.
import {
  state,
  API,
  fmt0,
  fmt2,
  buildPaths,
  bestUsd,
  bestUsdc,
  quotesOf,
  usdcQuotes,
  top10,
  bcraValue,
  mepCclSpreadPct,
  USD_TYPES,
} from '../lib/calc.js';
import { TYPE_ICON, BCRA_ICON } from '../lib/icons.js';

// comparadolar refreshes its quotes every 5 minutes.
const REFRESH_MS = 5 * 60 * 1000;
const $ = (sel) => document.querySelector(sel);

// Third-party names and hints are interpolated into HTML: escape them.
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

let timer = null;
let nextAt = 0;

// Top row: one pill per dollar type, showing the median of its 10 cheapest quotes,
// plus the BCRA reference rates (daily, not selectable).
function pillsHtml() {
  const one = (type, sel, priceOf) =>
    `<div class="qbox t-${type.toLowerCase()}"><div class="qhead"><span class="ico">${TYPE_ICON[type]}</span><span class="tname">${type}</span><span class="pill">${sel ? fmt2.format(priceOf(sel)) : '—'}</span></div></div>`;
  const ref = (name, v) => {
    const date = v ? v.fecha.slice(8, 10) + '/' + v.fecha.slice(5, 7) : '';
    return `<div class="qbox t-bcra"><div class="qhead"><span class="ico">${BCRA_ICON}</span><span class="tname">${name}</span><span class="pill"${v ? ` title="BCRA · ${date}"` : ''}>${v ? fmt2.format(v.valor) : '—'}</span></div></div>`;
  };
  const usd = USD_TYPES.map((t) => one(t, bestUsd(t), (q) => q.ask)).join('');
  return (
    usd +
    one('USDC', bestUsdc(), (q) => q.totalAsk) +
    ref('BCRA min.', state.bcra.minor) +
    ref('BCRA may.', state.bcra.mayor)
  );
}

// Quote selector inside each path card: dropdown with the 10 cheapest quotes,
// plus a box to type a price by hand (typing disables the dropdown).
function pickHtml(type) {
  const isUsdc = type === 'USDC';
  const all = isUsdc ? usdcQuotes() : quotesOf(type);
  const priceOf = isUsdc ? (q) => q.totalAsk : (q) => q.ask;
  const sel = isUsdc ? bestUsdc() : bestUsd(type);
  if (!sel) return '';
  const rows = top10(all, priceOf);
  // A hand-typed price is not a quote: keep the dropdown showing real ones.
  if (sel.prettyName !== 'a mano' && !rows.some((q) => q.prettyName === sel.prettyName))
    rows.push(sel);
  const opts = rows
    .map((q) => {
      const isSel = q.prettyName === sel.prettyName;
      return `<option value="${esc(q.prettyName)}"${isSel ? ' selected' : ''}>${fmt2.format(priceOf(q))} · ${esc(q.prettyName)}</option>`;
    })
    .join('');
  const manual = state.manual[type] ?? '';
  return `<div class="qrow">
      <select class="qsel" data-type="${type}" aria-label="Cotización ${type}"${manual ? ' disabled' : ''}>${opts}</select>
      <span class="qor">o</span>
      <input class="qman" type="number" inputmode="decimal" min="0" step="0.01" data-type="${type}"
        value="${manual}" placeholder="a mano" aria-label="Precio a mano de ${type}">
    </div>`;
}

// Editable fee value: number input bound to state.params.
function fieldHtml(group, key, { prefix = '', unit = '' } = {}) {
  const v = state.params[group][key];
  const step = v % 1 === 0 ? '1' : '0.01';
  return `
    ${prefix ? `<span class="field-prefix">${prefix}</span>` : ''}
    <input class="field-num" type="number" inputmode="decimal" min="0" step="${step}"
      value="${v}" data-group="${group}" data-key="${key}" aria-label="${group}.${key}">
    <span class="field-unit">${unit}</span>`;
}

// Live MEP→CCL spread shown in the "Aclaraciones" section.
function renderSpread() {
  const el = $('#mep-ccl-spread');
  if (!el) return;
  const spread = mepCclSpreadPct();
  el.textContent = spread == null ? '—' : `≈ ${fmt2.format(spread)}%`;
}

function render() {
  // Remember which input was being edited: cards are rebuilt on every keystroke.
  const act = document.activeElement;
  const focus =
    act && act.classList
      ? act.classList.contains('qman')
        ? `.qman[data-type="${act.dataset.type}"]`
        : act.classList.contains('field-num')
          ? `.field-num[data-group="${act.dataset.group}"][data-key="${act.dataset.key}"]`
          : null
      : null;

  const paths = buildPaths();
  const winner = paths[0];

  $('#chips').innerHTML = pillsHtml();
  renderSpread();

  if (!winner) {
    $('#winner').innerHTML =
      '<p class="winner-title">Esperando cotizaciones…</p><p class="muted">Sin datos utilizables por ahora.</p>';
    $('#cards').innerHTML = '';
    return;
  }

  const bestRaw = Math.max(...paths.map((p) => p.raw));
  const bestFinal = winner.final;
  $('#winner').innerHTML = `
    <div class="winner-label">Camino más barato</div>
    <div class="winner-name">${esc(winner.name)}</div>
    <div class="winner-usd">${fmt2.format(winner.final)} <span>USD</span></div>
    <div class="winner-sub">Llegan a IBKR con ${fmt0.format(state.ars)} ARS · cotización ${esc(winner.quote)}</div>`;

  $('#cards').innerHTML = paths
    .map((p) => {
      const lossBest = bestFinal > 0 ? Math.max(0, (1 - p.final / bestFinal) * 100) : 0;
      const lossGross = bestRaw > 0 ? Math.max(0, (1 - p.final / bestRaw) * 100) : 0;
      const winnerTag =
        p === winner
          ? '<span class="badge badge-win">Menor pérdida</span>'
          : p.id === 'usdc'
            ? '<span class="badge badge-usdc">USDC</span>'
            : '';
      const tipText = (p.tips || []).join('\n');
      const rows = p.rows
        .map((r) => {
          const controls = r.fields
            ? r.fields
                .map(
                  (f, i) =>
                    `<span class="field${i ? ' field-sep' : ''}">${fieldHtml(f.group, f.key, f)}</span>`,
                )
                .join('')
            : r.text || '';
          const hint = r.hint
            ? ` <span class="hint" title="${esc(r.hint)}">ⓘ</span>`
            : '';
          return `<div class="row"><span class="row-label">${r.label}${hint}</span><span class="row-ctrl">${controls}</span></div>`;
        })
        .join('');
      const src = (p.sources || [])
        .map(
          (s) =>
            `<li><a href="${esc(s.u)}" target="_blank" rel="noreferrer">${esc(s.t)}</a></li>`,
        )
        .join('');
      return `
      <article class="path">
        <header class="path-head">
          <span class="badge t-${p.type.toLowerCase()}"><span class="ico">${TYPE_ICON[p.type]}</span>${p.type}</span>
          <span class="path-name">${esc(p.name)}${
            tipText ? `<span class="hint path-hint" title="${esc(tipText)}">ⓘ</span>` : ''
          }</span>
          ${winnerTag}
          <span class="path-right">
            <span class="loss${p === winner ? ' win' : ''}" title="Pérdida frente al camino que más USD deja">${
              p === winner ? '0.00' : '− ' + fmt2.format(lossBest)
            }% vs. mejor camino</span>
            <span class="loss gross" title="Pérdida frente al mayor bruto sin comisiones">− ${fmt2.format(lossGross)}% vs. bruto</span>
            <span class="usd">${fmt2.format(p.final)} USD</span>
          </span>
        </header>
        <div class="rows">${rows}</div>
        ${pickHtml(p.type)}
        ${
          src
            ? `<details class="src"><summary>Fuentes</summary><ul>${src}</ul></details>`
            : ''
        }
      </article>`;
    })
    .join('');

  syncFields();
  if (focus) {
    const el = document.querySelector(focus);
    if (el) el.focus();
  }
}

// Keep every bound input in sync after a re-render (cards are rebuilt on each input).
function syncFields() {
  document.querySelectorAll('.field-num').forEach((i) => {
    if (document.activeElement === i) return;
    const v = state.params[i.dataset.group]?.[i.dataset.key];
    if (v !== undefined) i.value = v;
  });
}

function bindAmount() {
  const input = $('#ars');
  if (!input) return;
  input.addEventListener('input', () => {
    const n = parseInt(input.value.replace(/[^0-9]/g, ''), 10);
    if (!Number.isFinite(n) || n <= 0) return;
    state.ars = n;
    render();
  });
}

function bindFields() {
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.classList || !t.classList.contains('field-num')) return;
    const v = parseFloat(t.value);
    if (!Number.isFinite(v) || v < 0) return;
    state.params[t.dataset.group][t.dataset.key] = v;
    render();
  });
}

// Pick a quote from a card's dropdown.
function bindQuotePicker() {
  document.addEventListener('change', (e) => {
    const s = e.target;
    if (!s.classList || !s.classList.contains('qsel')) return;
    state.pick[s.dataset.type] = s.value;
    render();
  });
}

// A hand-typed price overrides the dropdown until the box is cleared.
function bindManual() {
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.classList || !t.classList.contains('qman')) return;
    const v = parseFloat(t.value);
    state.manual[t.dataset.type] = Number.isFinite(v) && v > 0 ? v : null;
    render();
  });
}

function setStatus(text, cls = '') {
  const el = $('#status');
  el.textContent = text;
  el.className = 'status ' + cls;
}

// Countdown to the next auto-refresh.
function tickNext() {
  const el = $('#next');
  if (!el) return;
  if (!timer || !nextAt) {
    el.textContent = '';
    return;
  }
  const s = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
  el.textContent = `· próxima en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

async function load() {
  const spinner = $('#spinner');
  if (spinner) spinner.hidden = false;
  setStatus('actualizando…', 'busy pulse');
  try {
    const [usd, usdc, minor, mayor] = await Promise.all([
      fetch(API.usd).then((r) => r.json()),
      fetch(API.usdc).then((r) => r.json()),
      fetch(API.bcraMinor).then((r) => r.json()).catch(() => null),
      fetch(API.bcraMayor).then((r) => r.json()).catch(() => null),
    ]);
    state.usd = Array.isArray(usd) ? usd : usd.data || [];
    state.usdc = Array.isArray(usdc) ? usdc : usdc.data || [];
    // BCRA is reference only: a failure never breaks the quotes.
    state.bcra.minor = bcraValue(minor);
    state.bcra.mayor = bcraValue(mayor);
    render();
    setStatus(`actualizado ${new Date().toLocaleTimeString('es-AR')}`);
    nextAt = Date.now() + REFRESH_MS;
  } catch (err) {
    setStatus('sin conexión', 'err');
    nextAt = Date.now() + REFRESH_MS;
    console.error('quote fetch failed:', err);
  } finally {
    if (spinner) spinner.hidden = true;
    tickNext();
  }
}

export function init() {
  $('#btn-refresh').addEventListener('click', () => load());
  bindAmount();
  bindFields();
  bindManual();
  bindQuotePicker();
  load();
  timer = setInterval(() => load(), REFRESH_MS);
  setInterval(tickNext, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInterval(timer);
      timer = null;
    } else if (!timer) {
      load();
      timer = setInterval(() => load(), REFRESH_MS);
    }
    tickNext();
  });
}
