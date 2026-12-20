// DOM layer: renders paths and inputs, handles inputs, quote picking and auto-refresh.
import {
  state,
  DEFAULT_PARAMS,
  API,
  fmt2,
  buildPaths,
  bestUsd,
  bestUsdc,
  quotesOf,
  usdcQuotes,
  top10,
  medianPrice,
  spreadPct,
  SPREAD_TYPES,
  USD_TYPES,
} from '../lib/calc.js';
import { TYPE_ICON } from '../lib/icons.js';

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

// Persist what the user entered/chose (holding, quote picks, hand prices and
// fees) so a reload — or coming back another day — does not lose it. Storage
// is best-effort: private-mode/quota errors just fall back to the defaults.
const STORAGE_KEY = 'fundwith:v1';
const HAVE_TYPES = ['ARS', 'MEP', 'CCL', 'USDC'];

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        have: state.have,
        pick: state.pick,
        manual: state.manual,
        params: state.params,
      }),
    );
  } catch {
    // Storage unavailable: keep working with in-memory state only.
  }
}

function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return;
  }
  if (!saved || typeof saved !== 'object') return;
  const have = saved.have;
  if (
    have &&
    HAVE_TYPES.includes(have.type) &&
    Number.isFinite(have.amount) &&
    have.amount >= 0
  )
    state.have = { amount: have.amount, type: have.type };
  for (const key of Object.keys(state.pick))
    if (typeof saved.pick?.[key] === 'string') state.pick[key] = saved.pick[key];
  for (const key of Object.keys(state.manual)) {
    const v = saved.manual?.[key];
    if (v == null) state.manual[key] = null;
    else if (Number.isFinite(v) && v > 0) state.manual[key] = v;
  }
  for (const group of Object.keys(DEFAULT_PARAMS))
    for (const key of Object.keys(DEFAULT_PARAMS[group])) {
      const v = saved.params?.[group]?.[key];
      if (Number.isFinite(v) && v >= 0) state.params[group][key] = v;
    }
}

// Top row: one pill per dollar type, showing the true median of its cheapest quotes.
function pillsHtml() {
  const entry = (list, priceOf) => {
    const top = top10(list, priceOf);
    return { value: medianPrice(top, priceOf), n: top.length };
  };
  const one = (type, { value, n }) => {
    const title = n ? `Mediana de las ${n} cotizaciones más baratas` : 'Sin cotizaciones';
    return `<div class="qbox t-${type.toLowerCase()}"><div class="qhead"><span class="ico">${TYPE_ICON[type]}</span><span class="tname">${type}</span><span class="pill" title="${title}">${value == null ? '—' : fmt2.format(value)}</span></div></div>`;
  };
  const usd = USD_TYPES.map((t) => one(t, entry(quotesOf(t), (q) => q.ask))).join('');
  return usd + one('USDC', entry(usdcQuotes(), (q) => q.totalAsk));
}

// Quote picker for one type (shared by every path and spread): dropdown with
// the 10 cheapest quotes, plus a box to type a price by hand (typing disables
// the dropdown).
function pickHtml(type) {
  const isUsdc = type === 'USDC';
  const all = isUsdc ? usdcQuotes() : quotesOf(type);
  const priceOf = isUsdc ? (q) => q.totalAsk : (q) => q.ask;
  const sel = isUsdc ? bestUsdc() : bestUsd(type);
  if (!sel) return '<span class="rate-pick muted">—</span>';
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
  return `<span class="rate-pick">
      <select class="qsel" data-type="${type}" aria-label="Cotización ${type}"${manual ? ' disabled' : ''}>${opts}</select>
      <span class="qor">o</span>
      <input class="qman" type="text" inputmode="decimal" data-type="${type}"
        value="${manual}" placeholder="a mano" aria-label="Precio a mano de ${type}">
    </span>`;
}

// Top table rows: the currencies a path can land in (CCL, USDC), plus the
// held dollar-like currency when it is not one of those (MEP) because its
// quote is what values the holding. Buying MEP first, with pesos, is not
// shown as an option: no path ends in MEP, so it would only add its later
// conversion spread on top. Pesos have no spread: buying with pesos is just
// the quote.
function rateTypes() {
  return SPREAD_TYPES.filter((t) => t !== 'MEP' || state.have.type === 'MEP');
}

function ratesHtml() {
  const from = state.have.type;
  return rateTypes().map((type) => {
    const held = from === type;
    const pct = held ? null : spreadPct(from, type);
    const cost = held
      ? '<span class="rate-cost held">— la que tenés</span>'
      : pct == null
        ? `<span class="rate-cost none" title="${from === 'ARS' ? 'Sin spread desde pesos: comprás a la cotización elegida' : 'Sin cotización utilizable'}">—</span>`
        : `<span class="rate-cost${pct < 0 ? ' neg' : ''}" title="Spread ${from} → ${type} a las cotizaciones elegidas">≈ ${fmt2.format(pct)}%</span>`;
    return `<div class="rate-row t-${type.toLowerCase()}${held ? ' held' : ''}"><span class="rate-name"><span class="ico">${TYPE_ICON[type]}</span>${type}</span>${pickHtml(type)}${cost}</div>`;
  }).join('');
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

function render() {
  // Remember which input was being edited: cards are rebuilt on every keystroke.
  const act = document.activeElement;
  let focus = null;
  let raw = null;
  let caret = null;
  if (act && act.classList) {
    if (act.classList.contains('qman')) focus = `.qman[data-type="${act.dataset.type}"]`;
    else if (act.classList.contains('field-num'))
      focus = `.field-num[data-path="${act.dataset.path}"][data-group="${act.dataset.group}"][data-key="${act.dataset.key}"]`;
    else if (act.classList.contains('qsel') && act.dataset.type)
      focus = `.qsel[data-type="${act.dataset.type}"]`;
    if (focus) {
      raw = act.value;
      caret = typeof act.selectionStart === 'number' ? act.selectionStart : null;
    }
  }

  saveState();

  const paths = buildPaths();
  const winner = paths[0];

  $('#chips').innerHTML = pillsHtml();
  $('#rates').innerHTML = ratesHtml();
  // With MEP hidden the table has 2 rows: the "Tengo…" buttons go single-row
  // (in quarters) so both columns keep the same height bands.
  $('.top-bar').classList.toggle('rates-2', rateTypes().length === 2);

  if (!winner) {
    $('#winner').innerHTML =
      '<p class="winner-name">Calculando cotizaciones…</p><p class="winner-sub">Sin datos utilizables por ahora.</p>';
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
    <div class="winner-sub"><em>(aproximadamente)</em></div>`;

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

// "Tengo…" input: what is typed stays exactly as typed (no formatting, no
// separators) and accepts a comma or a dot like the fee inputs. Only the
// parsed value is stored; the paths are priced from it in buildPaths. The
// currency is picked with the quarter-buttons on desktop and the joined
// selector on mobile — both write the same state and mirror each other.
function bindHave() {
  const input = $('#have-amount');
  const sel = $('#have-type');
  if (!input || !sel) return;
  const btns = document.querySelectorAll('.have-btn');
  const syncType = (type) => {
    state.have.type = type;
    sel.value = type;
    btns.forEach((b) => {
      const on = b.dataset.have === type;
      b.classList.toggle('sel', on);
      b.setAttribute('aria-pressed', String(on));
    });
  };
  syncType(state.have.type);
  input.value = state.have.amount;
  input.addEventListener('input', () => {
    const v = parseDecimal(input.value);
    if (v === null || v < 0) return;
    state.have.amount = v;
    render();
  });
  sel.addEventListener('change', () => {
    syncType(sel.value);
    render();
  });
  btns.forEach((b) =>
    b.addEventListener('click', () => {
      syncType(b.dataset.have);
      render();
    }),
  );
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

// Pick a quote from a rates-table dropdown (the "Tengo…" selector is
// also a .qsel but carries no data-type and is bound in bindHave).
function bindQuotePicker() {
  document.addEventListener('change', (e) => {
    const s = e.target;
    if (!s.classList || !s.classList.contains('qsel') || !s.dataset.type) return;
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

// Auto-refresh only: this label is just the countdown to the next tick.
// The fetch itself changes nothing on screen (no shift, no state styles).
function updateTimer() {
  const label = $('#refresh-label');
  if (!label || !nextAt) return;
  const s = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
  label.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

async function load() {
  if (loading) return;
  loading = true;
  try {
    const [usd, usdc] = await Promise.all([
      fetch(API.usd).then((r) => r.json()),
      fetch(API.usdc).then((r) => r.json()),
    ]);
    state.usd = Array.isArray(usd) ? usd : (usd?.data ?? []);
    state.usdc = Array.isArray(usdc) ? usdc : (usdc?.data ?? []);
    render();
  } catch (err) {
    console.error('quote fetch failed:', err);
  } finally {
    loading = false;
    nextAt = Date.now() + REFRESH_MS;
    updateTimer();
  }
}

export function init() {
  loadState();
  bindHave();
  bindFields();
  bindManual();
  bindQuotePicker();
  bindBlur();
  load();
  timer = setInterval(() => load(), REFRESH_MS);
  setInterval(updateTimer, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInterval(timer);
      timer = null;
    } else if (!timer) {
      load();
      timer = setInterval(() => load(), REFRESH_MS);
    }
    updateTimer();
  });
}
