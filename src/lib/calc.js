// Pure calculation logic. No DOM here: test/calc.test.js runs this module under Node.
//
// state.params holds the editable fee estimates (edited from the UI).
// state.pick[type] selects which quote of a dollar type is used (null = nearest to the median).
//
// Every path starts from what the user holds (state.have) and converts it to
// the path's currency at the quotes in use, so the spread between the held
// currency and the target is priced in — never added as a separate fee. The
// direct-debit path only makes sense when starting from pesos.
//
// Provider names and prices come from the API. This file only knows the methods
// (the paths), not the vendors. Links and copy live in content.js.

import { PATH_INFO } from './content.js';

// Number format requested: 1,234,567.89
export const fmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const API = {
  usd: 'https://api.comparadolar.ar/usd',
  usdc: 'https://api.comparadolar.ar/usdc',
};

export const USD_TYPES = ['Oficial', 'MEP', 'CCL', 'Cripto'];

// Dollar-like types with a selectable quote and pairwise spreads. Pesos are
// the numeraire (price 1), so they have neither a quote nor a spread.
export const SPREAD_TYPES = ['MEP', 'CCL', 'USDC'];

// Editable fee estimates. They are averages, not provider data: each user edits
// them in the UI. Keep only the defaults here.
export const DEFAULT_PARAMS = {
  usdc: { commission: 0.5, red: 0.5, conversion: 0.35, conversionMin: 1 },
  ach: { pct: 0.5, min: 1 },
  safety: { margin: 2, fee: 2 },
  swift: { fee: 30 },
};

export const state = {
  // What the user holds ("Tengo…"): amount + currency. Paths are priced from it.
  have: { amount: 1000000, type: 'ARS' },
  usd: [],
  usdc: [],
  pick: { Oficial: null, MEP: null, CCL: null, Cripto: null, USDC: null },
  // Hand-typed price per dollar type: wins over the dropdown while set.
  manual: { Oficial: null, MEP: null, CCL: null, Cripto: null, USDC: null },
  params: structuredClone(DEFAULT_PARAMS),
};

// How providers charge withdrawals: a percentage of the amount with a fixed floor.
export function pctMin(usd, pct, min) {
  return usd > 0 ? Math.max((usd * pct) / 100, min) : 0;
}

// Only quotes that can be used: stale ones dropped (like comparadolar does),
// conditioned ones dropped ("Solo para PyMEs" etc.), and quotes without a
// positive numeric price dropped so the math never divides by null or zero.
export const quotesOf = (type) =>
  state.usd.filter(
    (p) => p.usdType === type && !p.stale && !p.conditions && Number.isFinite(p.ask) && p.ask > 0,
  );

export const usdcQuotes = () =>
  state.usdc.filter(
    (p) => !p.stale && !p.conditions && Number.isFinite(p.totalAsk) && p.totalAsk > 0,
  );

const TOP = 10;
export const top10 = (list, priceOf) =>
  [...list].sort((a, b) => priceOf(a) - priceOf(b)).slice(0, TOP);

// True median: the middle value, or the average of the two middle values.
export function medianPrice(list, priceOf) {
  if (!list.length) return null;
  const prices = list.map(priceOf).sort((a, b) => a - b);
  const mid = Math.floor(prices.length / 2);
  return prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
}

// The quote closest to the median, rounding up. Used as the default selection
// because the median itself is usually not one of the quotes.
export function nearestMedian(list, priceOf) {
  const median = medianPrice(list, priceOf);
  if (median == null) return null;
  const sorted = [...list].sort((a, b) => priceOf(a) - priceOf(b));
  return sorted.find((q) => priceOf(q) >= median) || sorted[sorted.length - 1];
}

// The default quote of a type: the cheapest 10, then the one closest to their median.
const defaultUsd = (type) => nearestMedian(top10(quotesOf(type), (q) => q.ask), (q) => q.ask);

// The quote in use: a hand-typed price, else the user's pick, else the quote
// closest to the median of the 10 cheapest.
export function bestUsd(type) {
  const m = state.manual[type];
  if (m > 0) return { prettyName: 'a mano', ask: m, totalAsk: m };
  const all = quotesOf(type);
  if (!all.length) return null;
  const p = state.pick[type];
  return (p && all.find((q) => q.prettyName === p)) || defaultUsd(type);
}

export function bestUsdc() {
  const m = state.manual.USDC;
  if (m > 0) return { prettyName: 'a mano', ask: m, totalAsk: m };
  const all = usdcQuotes();
  if (!all.length) return null;
  const p = state.pick.USDC;
  return (
    (p && all.find((q) => q.prettyName === p)) ||
    nearestMedian(top10(all, (q) => q.totalAsk), (q) => q.totalAsk)
  );
}

// ARS price of one unit of a type, at the quote in use: 1 for pesos, the ask
// for dollar types, totalAsk for USDC. Null when there is no usable quote.
export function arsPrice(type) {
  if (type === 'ARS') return 1;
  const q = type === 'USDC' ? bestUsdc() : bestUsd(type);
  const p = type === 'USDC' ? q?.totalAsk : q?.ask;
  return p > 0 ? p : null;
}

// Spread between two dollar-like types: what you pay to go from one to the
// other at the quotes in use, e.g. MEP→CCL when a US wallet converts local
// dollars. Pesos have no spread (buying with pesos is just the quote), so any
// pair involving ARS — or a missing quote — yields null.
export function spreadPct(from, to) {
  if (from === 'ARS' || to === 'ARS') return null;
  const a = arsPrice(from);
  const b = arsPrice(to);
  if (!a || !b) return null;
  return (b / a - 1) * 100;
}

// The holding expressed in a path's currency, at the quotes in use. Null while
// either side has no usable quote.
function fromHave(target) {
  const a = arsPrice(state.have.type);
  const b = arsPrice(target);
  return a == null || b == null ? null : (state.have.amount * a) / b;
}

// First card row: buying with pesos, starting with the target currency, or
// converting from another currency (the amounts show the spread applied).
function startRow(target, bruto, targetLabel) {
  const { amount, type } = state.have;
  if (type === 'ARS') return { label: 'Compras', text: `${fmt2.format(bruto)} ${targetLabel}` };
  if (type === target)
    return { label: 'Monto inicial', text: `${fmt2.format(amount)} ${targetLabel}` };
  return {
    label: `Conversión ${type} → ${target}`,
    text: `${fmt2.format(amount)} ${type} → ${fmt2.format(bruto)} ${targetLabel}`,
  };
}

export function buildPaths() {
  const out = [];

  const uc = bestUsdc();
  const usdcBruto = uc ? fromHave('USDC') : null;
  if (uc && usdcBruto != null) {
    const p = state.params.usdc;
    const bruto = usdcBruto;
    const feeBroker = bruto * (p.commission / 100);
    const sinRed = bruto - feeBroker - p.red;
    const conversion = pctMin(sinRed, p.conversion, p.conversionMin);
    out.push({
      id: 'usdc',
      type: 'USDC',
      ...PATH_INFO.usdc,
      quote: `${uc.prettyName} · ${fmt2.format(uc.totalAsk)} ARS/USDC`,
      raw: bruto,
      final: sinRed - conversion,
      rows: [
        startRow('USDC', bruto, 'USDC'),
        {
          label: `Comisión del exchange (− ${fmt2.format(feeBroker)} USD)`,
          fields: [{ group: 'usdc', key: 'commission', unit: '%' }],
          hint: PATH_INFO.usdc.hints.commission,
        },
        {
          label: 'Red / retiro',
          fields: [{ group: 'usdc', key: 'red', unit: 'USD' }],
          hint: PATH_INFO.usdc.hints.network,
        },
        {
          label: `Conversión (− ${fmt2.format(conversion)} USD)`,
          fields: [
            { group: 'usdc', key: 'conversion', unit: '%' },
            { group: 'usdc', key: 'conversionMin', prefix: 'mín', unit: 'USD' },
          ],
          hint: PATH_INFO.usdc.hints.conversion,
        },
      ],
    });
  }

  // ACH and SWIFT both land in CCL in a US account before reaching IBKR. The
  // holding converts to CCL in the first row, spread included.
  const ccl = bestUsd('CCL');
  const cclBruto = ccl ? fromHave('CCL') : null;

  if (ccl && cclBruto != null) {
    const ach = state.params.ach;
    const bruto = cclBruto;
    const feeAch = pctMin(bruto, ach.pct, ach.min);
    out.push({
      id: 'ach',
      type: 'CCL',
      ...PATH_INFO.ach,
      quote: `${ccl.prettyName} · ${fmt2.format(ccl.ask)} ARS/USD`,
      raw: bruto,
      final: bruto - feeAch,
      rows: [
        startRow('CCL', bruto, 'USD CCL'),
        {
          label: `Comisión ACH (− ${fmt2.format(feeAch)} USD)`,
          fields: [
            { group: 'ach', key: 'pct', unit: '%' },
            { group: 'ach', key: 'min', prefix: 'mín', unit: 'USD' },
          ],
          hint: PATH_INFO.ach.hints.fee,
        },
      ],
    });
  }

  // SWIFT: from CCL to a US bank, then ACH to IBKR (IBKR does not take wires
  // from Argentine banks directly).
  if (ccl && cclBruto != null) {
    const p = state.params.swift;
    const ach = state.params.ach;
    const bruto = cclBruto;
    const feeAch = pctMin(bruto, ach.pct, ach.min);
    out.push({
      id: 'swift',
      type: 'CCL',
      ...PATH_INFO.swift,
      quote: `${ccl.prettyName} · ${fmt2.format(ccl.ask)} ARS/USD`,
      raw: bruto,
      final: bruto - p.fee - feeAch,
      rows: [
        startRow('CCL', bruto, 'USD CCL'),
        {
          label: `Comisión SWIFT (− ${fmt2.format(p.fee)} USD)`,
          fields: [{ group: 'swift', key: 'fee', unit: 'USD' }],
          hint: PATH_INFO.swift.hints.wire,
        },
        {
          label: `Comisión ACH EE.UU. → IBKR (− ${fmt2.format(feeAch)} USD)`,
          fields: [
            { group: 'ach', key: 'pct', unit: '%' },
            { group: 'ach', key: 'min', prefix: 'mín', unit: 'USD' },
          ],
          hint: PATH_INFO.swift.hints.ach,
        },
      ],
    });
  }

  // Direct debit takes pesos from a local account: only offered from ARS.
  if (ccl && state.have.type === 'ARS') {
    const p = state.params.safety;
    const rate = ccl.ask * (1 + p.margin / 100);
    const bruto = state.have.amount / rate;
    out.push({
      id: 'safety',
      type: 'CCL',
      ...PATH_INFO.safety,
      quote: `${ccl.prettyName} · ${fmt2.format(ccl.ask)} ARS/USD`,
      raw: state.have.amount / ccl.ask,
      final: bruto - p.fee,
      rows: [
        { label: 'Tipo de cambio aplicado', text: `${fmt2.format(rate)} ARS/USD` },
        {
          label: 'Margen del proveedor',
          fields: [{ group: 'safety', key: 'margin', unit: '%' }],
          hint: PATH_INFO.safety.hints.margin,
        },
        {
          label: 'Comisión fija',
          fields: [{ group: 'safety', key: 'fee', unit: 'USD' }],
          hint: PATH_INFO.safety.hints.fee,
        },
      ],
    });
  }

  return out.sort((a, b) => b.final - a.final);
}
