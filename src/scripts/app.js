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
  medianPrice,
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
let loading = false;

// Parse a decimal typed with a comma or a dot. Returns null when it is not a number.
function parseDecimal(value) {
  const s = String(value ?? '').trim();
  if (!s) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const fmtAmount = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US') : '');

// Place the caret after the same number of digits it had before formatting.
function caretAfterDigits(text, digits) {
  if (digits <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i])) seen += 1;
    if (seen === digits) return i + 1;
  }
  return text.length;
}

// Top row: one pill per dollar type, showing the true median of its cheapest
// quotes, plus the BCRA reference rates (daily, not selectable).
function pillsHtml() {
  const entry = (list, priceOf) => {
    const top = top10(list, priceOf);
    return { value: medianPrice(top, priceOf), n: top.length };
  };
  const one = (type, { value, n }) => {
    const title = n ? `Mediana de las ${n} cotizaciones más baratas` : 'Sin cotizaciones';
    return `<div class="qbox t-${type.toLowerCase()}"><div class="qhead"><span class="ico">${TYPE_ICON[type]}</span><span class="tname">${type}</span><span class="pill" title="${title}">${value == null ? '—' : fmt2.format(value)}</span></div></div>`;
  };
  const ref = (name, v) => {
    const date = v?.fecha ? v.fecha.slice(8, 10) + '/' + v.fecha.slice(5, 7) : '';
    return `<div class="qbox t-bcra"><div class="qhead"><span class="ico">${BCRA_ICON}</span><span class="tname">${name}</span><span class="pill"${v ? ` title="BCRA · ${date}"` : ''}>${v ? fmt2.format(v.valor) : '—'}</span></div></div>`;
  };
  const usd = USD_TYPES.map((t) => one(t, entry(quotesOf(t), (q) => q.ask))).join('');
  return (
    usd +
    one('USDC', entry(usdcQuotes(), (q) => q.totalAsk)) +
    ref('BCRA min.', state.bcra.minor) +
    ref('BCRA may.', state.bcra.mayor)
  );
}

// Quote selector inside each path card: dropdown with the 10 cheapest quotes,
// plus a box to type a price by hand (typing disables the dropdown).
function pickHtml(type, path) {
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
      <select class="qsel" data-type="${type}" data-path="${path}" aria-label="Cotización ${type}"${manual ? ' disabled' : ''}>${opts}</select>
      <span class="qor">o</span>
      <input class="qman" type="text" inputmode="decimal" data-type="${type}" data-path="${path}"
        value="${manual}" placeholder="a mano" aria-label="Precio a mano de ${type}">
    </div>`;
}

// Editable fee value: input bound to state.params. data-path keeps focus in the
// right card when two cards share a group (ACH appears in ACH and SWIFT).
function fieldHtml(group, key, { prefix = '', unit = '', path = '' } = {}) {
  const v = state.params[group][key];
  return `
    ${prefix ? `<span class="field-prefix">${prefix}</span>` : ''}
    <input class="field-num" type="text" inputmode="decimal"
      value="${v}" data-group="${group}" data-key="${key}" data-path="${path}" aria-label="${group}.${key}">
    <span class="field-unit">${unit}</span>`;
}

// Live MEP→CCL spread shown in the "Aclaraciones" section.
function renderSpread() {
  const el = $('#mep-ccl-spread');
  if (!el) return;
  const spread = mepCclSpreadPct();
  el.textContent = spread == null ? '—' : `≈ ${fmt2.format(spread)}%`;
  el.classList.toggle('neg', spread != null && spread < 0);
}

function render() {
  // Remember which input was being edited: cards are rebuilt on every keystroke.
  const act = document.activeElement;
  let focus = null;
  let raw = null;
  let caret = null;
  if (act && act.classList) {
    if (act.classList.contains('qman')) focus = `.qman[data-path="${act.dataset.path}"]`;
    else if (act.classList.contains('field-num'))
      focus = `.field-num[data-path="${act.dataset.path}"][data-group="${act.dataset.group}"][data-key="${act.dataset.key}"]`;
    else if (act.classList.contains('qsel')) focus = `.qsel[data-path="${act.dataset.path}"]`;
    if (focus) {
      raw = act.value;
      caret = typeof act.selectionStart === 'number' ? act.selectionStart : null;
    }
  }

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
  const winnerCls = winner.final < 0 ? ' neg' : '';
  $('#winner').innerHTML = `
    <div class="winner-label">Camino más barato</div>
    <div class="winner-name">${esc(winner.name)}</div>
    <div class="winner-usd${winnerCls}">${fmt2.format(winner.final)} <span>USD</span></div>
    <div class="winner-sub">Llegan a IBKR con ${fmt0.format(state.ars)} ARS · cotización ${esc(winner.quote)}</div>`;

  $('#cards').innerHTML = paths
    .map((p) => {
      const lossBest = bestFinal > 0 ? Math.max(0, (1 - p.final / bestFinal) * 100) : 0;
      const lossGross = bestRaw > 0 ? Math.max(0, (1 - p.final / bestRaw) * 100) : 0;
      const lossCls = p.final < 0 ? ' neg' : '';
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
                    `<span class="field${i ? ' field-sep' : ''}">${fieldHtml(f.group, f.key, { ...f, path: p.id })}</span>`,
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
            <span class="loss${lossCls}${p === winner ? ' win' : ''}" title="Pérdida frente al camino que más USD deja">${
              p === winner ? '0.00' : '− ' + fmt2.format(lossBest)
            }% vs. mejor camino</span>
            <span class="loss gross${lossCls}" title="Pérdida frente al mayor bruto sin comisiones">− ${fmt2.format(lossGross)}% vs. bruto</span>
            <span class="usd${lossCls}">${fmt2.format(p.final)} USD</span>
          </span>
        </header>
        <div class="rows">${rows}</div>
        ${pickHtml(p.type, p.id)}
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
    if (el) {
      el.focus();
      if (raw !== null) el.value = raw;
      if (caret !== null) {
        try {
          el.setSelectionRange(caret, caret);
        } catch {
          // Some input types do not support selection ranges.
        }
      }
    }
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

// Amount input: thousands separators while typing, but the user can clear it.
function bindAmount() {
  const input = $('#ars');
  if (!input) return;
  input.value = fmtAmount(state.ars);
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '');
    if (!digits) {
      input.value = '';
      return;
    }
    const before = input.value.slice(0, input.selectionStart ?? 0).replace(/\D/g, '').length;
    const n = parseInt(digits, 10);
    if (!Number.isFinite(n)) return;
    state.ars = n;
    const formatted = fmtAmount(n);
    input.value = formatted;
    const pos = caretAfterDigits(formatted, before);
    input.setSelectionRange(pos, pos);
    render();
  });
  input.addEventListener('blur', () => {
    input.value = fmtAmount(state.ars);
  });
}

// Fee inputs accept comma or dot decimals and keep the caret while typing.
function bindFields() {
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.classList || !t.classList.contains('field-num')) return;
    const v = parseDecimal(t.value);
    if (v === null || v < 0) return;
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
    const v = parseDecimal(t.value);
    if (v !== null && v > 0) state.manual[t.dataset.type] = v;
    else if (!t.value.trim()) state.manual[t.dataset.type] = null;
    else return; // invalid intermediate value: keep what the user typed
    render();
  });
}

// Restore the last valid value when an input is left invalid or empty, and
// normalize comma decimals to a dot once the field loses focus.
function bindBlur() {
  document.addEventListener('focusout', (e) => {
    const t = e.target;
    if (!t.classList) return;
    if (t.classList.contains('field-num')) {
      // The input handler already stored valid values; this normalizes display.
      t.value = state.params[t.dataset.group][t.dataset.key];
    } else if (t.classList.contains('qman')) {
      const v = parseDecimal(t.value);
      if (v === null && t.value.trim()) t.value = state.manual[t.dataset.type] ?? '';
      else if (v !== null) t.value = state.manual[t.dataset.type] ?? '';
    }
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

async function jsonOrNull(url) {
  const r = await fetch(url);
  return r.ok ? r.json() : null;
}

async function load() {
  if (loading) return;
  loading = true;
  const spinner = $('#spinner');
  if (spinner) spinner.hidden = false;
  setStatus('actualizando…', 'busy pulse');
  try {
    const [usd, usdc, minor, mayor] = await Promise.all([
      fetch(API.usd).then((r) => r.json()),
      fetch(API.usdc).then((r) => r.json()),
      jsonOrNull(API.bcraMinor).catch(() => null),
      jsonOrNull(API.bcraMayor).catch(() => null),
    ]);
    state.usd = Array.isArray(usd) ? usd : (usd?.data ?? []);
    state.usdc = Array.isArray(usdc) ? usdc : (usdc?.data ?? []);
    // BCRA is reference only: a failure never breaks the quotes.
    state.bcra.minor = bcraValue(minor);
    state.bcra.mayor = bcraValue(mayor);
    render();
    setStatus(`actualizado ${new Date().toLocaleTimeString('es-AR')}`);
  } catch (err) {
    setStatus('sin conexión', 'err');
    console.error('quote fetch failed:', err);
  } finally {
    loading = false;
    nextAt = Date.now() + REFRESH_MS;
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
  bindBlur();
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
