// Pure calculation logic. No DOM here: test.js runs this module under Node.
//
// state.params holds the editable fee values (edited in place from the UI).
// state.pick[type] selects which quote of a dollar type is used (null = median of the 10 cheapest).
// Sources are linked at the end of each path card.

// Number format requested: 1,234,567.89
export const fmt0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const fmt2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const API = {
  usd: 'https://api.comparadolar.ar/usd',
  usdc: 'https://api.comparadolar.ar/usdc',
  // BCRA "Estadísticas monetarias" v4: series 4 = minorista, 5 = mayorista de referencia.
  bcraMinor: 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/4?limit=1',
  bcraMayor: 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/5?limit=1',
};

// Latest value of a BCRA v4 series: { fecha, valor } or null.
export function bcraValue(resp) {
  const d = resp?.results?.[0]?.detalle?.[0];
  return d && d.valor != null ? { fecha: d.fecha, valor: d.valor } : null;
}

export const USD_TYPES = ['Oficial', 'MEP', 'CCL', 'Cripto'];

export const state = {
  ars: 1000000,
  usd: [],
  usdc: [],
  pick: { Oficial: null, MEP: null, CCL: null, Cripto: null, USDC: null },
  // Hand-typed price per dollar type: wins over the dropdown while set.
  manual: { Oficial: null, MEP: null, CCL: null, Cripto: null, USDC: null },
  // BCRA reference rates (daily), shown as pills only.
  bcra: { minor: null, mayor: null },
  params: {
    usdc: { red: 0.5 },
    // AR -> US conversion at Wallbit: no public rate (in-app calculator only),
    // reported band for this conversion is 3-5%, so we take the round 5.
    arrival: { haircut: 5 },
    ach: { pct: 1, min: 5 },
    safety: { margin: 2, fee: 2 },
    // Outgoing SWIFT from an Argentine bank: standard ~30 USD (private banks up to ~50).
    swift: { fee: 30 },
  },
};

// zerohash (IBKR's stablecoin provider) conversion fee: marginal tiers, 1 USD minimum.
// IBKR's own example: 25,000 -> 5,000x0.35% + 15,000x0.20% + 5,000x0.10% = 52.50
export function zerohashFee(usd) {
  if (usd <= 0) return 0;
  const t1 = Math.min(usd, 5000) * 0.0035;
  const t2 = Math.min(Math.max(usd - 5000, 0), 15000) * 0.002;
  const t3 = Math.max(usd - 20000, 0) * 0.001;
  return Math.max(t1 + t2 + t3, 1);
}

// How providers charge withdrawals: a percentage of the amount with a fixed floor.
export function pctMin(usd, pct, min) {
  return usd > 0 ? Math.max((usd * pct) / 100, min) : 0;
}

// Only quotes that work: stale ones dropped (like comparadolar does) and
// conditioned ones dropped too ("Solo para PyMEs" etc.), so the pick never
// needs a condition the user may not meet.
export const quotesOf = (type) =>
  state.usd.filter((p) => p.usdType === type && !p.stale && !p.conditions);
export const usdcQuotes = () => state.usdc.filter((p) => !p.stale && !p.conditions);

const TOP = 10;
export const top10 = (list, priceOf) =>
  [...list].sort((a, b) => priceOf(a) - priceOf(b)).slice(0, TOP);

// The pill value: median of the 10 cheapest (robust against one outlier price).
const median = (list) => list[Math.floor(list.length / 2)] || null;

// The quote in use: a hand-typed price, else the user's pick, else the median of the 10.
export function bestUsd(type) {
  const m = state.manual[type];
  if (m > 0) return { prettyName: 'a mano', ask: m, totalAsk: m };
  const all = quotesOf(type);
  if (!all.length) return null;
  const p = state.pick[type];
  return (p && all.find((q) => q.prettyName === p)) || median(top10(all, (q) => q.ask));
}

export function bestUsdc() {
  const m = state.manual.USDC;
  if (m > 0) return { prettyName: 'a mano', ask: m, totalAsk: m };
  const all = usdcQuotes();
  if (!all.length) return null;
  const p = state.pick.USDC;
  return (p && all.find((q) => q.prettyName === p)) || median(top10(all, (q) => q.totalAsk));
}

export function buildPaths() {
  const ars = state.ars;
  const out = [];

  const uc = bestUsdc();
  if (uc) {
    const p = state.params.usdc;
    const bruto = ars / uc.totalAsk;
    const sinRed = bruto - p.red;
    const zf = zerohashFee(sinRed);
    out.push({
      id: 'usdc',
      type: 'USDC',
      name: 'Crypto USDC → IBKR',
      quote: `${uc.prettyName} · ${fmt2.format(uc.totalAsk)} ARS/USDC`,
      raw: bruto,
      final: sinRed - zf,
      rows: [
        { label: 'Compras', text: `${fmt2.format(bruto)} USDC` },
        {
          label: 'Red / retiro',
          fields: [{ group: 'usdc', key: 'red', unit: 'USD' }],
          hint: 'Comisión de retiro de tu exchange + gas de la red.',
        },
        {
          label: 'Conversión zerohash',
          text: `− ${fmt2.format(zf)} USD`,
          hint: '0,35% / 0,20% / 0,10% por tramo, mín 1 USD.',
        },
      ],
      tips: [
        'IBKR no cobra comisión por recibir.',
        'La red se elige en Client Portal; una equivocada puede perder los fondos.',
        'Límites: 10 USD mín · 25.000/día · 250.000/mes · hold 30 días.',
      ],
      sources: [
        { t: 'IBKR · FAQ depósito con stablecoin', u: 'https://www.interactivebrokers.com/lib/cstools/faq/content/1331500535' },
        { t: 'IBKR · Stablecoin Deposits', u: 'https://www.interactivebrokers.com/en/trading/stablecoin.php' },
      ],
    });
  }

  const mep = bestUsd('MEP');
  if (mep) {
    const a = state.params.arrival;
    const bruto = ars / mep.ask;
    const llegada = bruto * (1 - a.haircut / 100);

    const ach = state.params.ach;
    const feeAch = pctMin(llegada, ach.pct, ach.min);
    out.push({
      id: 'ach',
      type: 'MEP',
      name: 'MEP → ACH → IBKR',
      quote: `${mep.prettyName} · ${fmt2.format(mep.ask)} ARS/USD`,
      raw: bruto,
      final: llegada - feeAch,
      rows: [
        { label: 'Compras', text: `${fmt2.format(bruto)} USD MEP` },
        {
          label: `Conversión AR → EE.UU. (− ${fmt2.format(bruto - llegada)} USD)`,
          fields: [{ group: 'arrival', key: 'haircut', unit: '%' }],
          hint: 'En la billetera (Wallbit ~5%, banda 3–5%).',
        },
        {
          label: `Comisión ACH (− ${fmt2.format(feeAch)} USD)`,
          fields: [
            { group: 'ach', key: 'pct', unit: '%' },
            { group: 'ach', key: 'min', prefix: 'mín', unit: 'USD' },
          ],
          hint: 'Wallbit 1% mín 5; GrabrFi 0,3–0,5% (mín 1, máx 10).',
        },
      ],
      tips: [
        'IBKR no cobra comisión por recibir.',
        'ACH: 1 día hábil, solo dentro de EE.UU.',
        'Billeteras: Wallbit, GrabrFi, Global66, AstroPay, Dukascopy.',
      ],
      sources: [
        { t: 'IBKR · Fondear tu cuenta (ACH)', u: 'https://brokerage.ibkr.com/en/support/fund-my-account.php' },
        { t: 'Wallbit · Precios y comisiones', u: 'https://www.wallbit.io/es/pricing' },
        { t: 'Wallbit · Depósitos desde Argentina', u: 'https://help.wallbit.io/es/articles/10004412-cuanto-cuesta-depositar-usd-en-wallbit-desde-argentina' },
        { t: 'GrabrFi · Lista de comisiones', u: 'https://help.grabrfi.com/es/content/lista-completa-de-costos' },
        { t: 'Global66 · Enviar a EE.UU.', u: 'https://global66.com/ar/enviar-dinero/estados-unidos' },
        { t: 'r/merval · Comisiones reportadas', u: 'https://www.reddit.com/r/merval/comments/1fuhdzr/fondear_ibkr_con_dolares_analisis_de_alternativas/' },
      ],
    });
  }

  // SWIFT: your bank wires the MEP dollars you already hold to a US bank,
  // then ACH to IBKR (IBKR does not take wires from Argentine banks directly).
  if (mep) {
    const p = state.params.swift;
    const bruto = ars / mep.ask;
    out.push({
      id: 'swift',
      type: 'MEP',
      name: 'MEP → SWIFT → banco EE.UU. → IBKR',
      quote: `${mep.prettyName} · ${fmt2.format(mep.ask)} ARS/USD`,
      raw: bruto,
      final: bruto - p.fee,
      rows: [
        { label: 'Compras', text: `${fmt2.format(bruto)} USD MEP` },
        {
          label: `Comisión SWIFT (− ${fmt2.format(p.fee)} USD)`,
          fields: [{ group: 'swift', key: 'fee', unit: 'USD' }],
          hint: 'Estándar ~30 USD; privados hasta ~50.',
        },
      ],
      tips: [
        'IBKR no acepta cables desde bancos argentinos: primero a tu banco en EE.UU.',
        'Al girar al exterior: 90 días sin operar MEP/CCL (declaración jurada).',
        'De EE.UU. a IBKR por ACH: gratis o ~0,3–0,5%.',
      ],
      sources: [
        { t: 'BBVA · Tarifario (Swift 30 / OUR 36,30)', u: 'https://www.bbva.com.ar/tablas/comision.pdf' },
        { t: 'Wise · Transferir dólares al exterior', u: 'https://wise.com/ar/blog/transferencia-al-exterior-cuenta-propia' },
        { t: 'Clarín · Restricción de 90 días al exterior', u: 'https://clarin.com/economia/banco-central-libero-varias-capas-cepo-puso-extendio-alcance-restriccion-clave_0_iYfppq8hkJ.html' },
      ],
    });
  }

  const ccl = bestUsd('CCL');
  if (ccl) {
    const p = state.params.safety;
    const rate = ccl.ask * (1 + p.margin / 100);
    const bruto = ars / rate;
    out.push({
      id: 'safety',
      type: 'CCL',
      name: 'Pesos → SafetyPay → IBKR',
      quote: `${ccl.prettyName} · ${fmt2.format(ccl.ask)} ARS/USD`,
      raw: ars / ccl.ask,
      final: bruto - p.fee,
      rows: [
        { label: 'Tipo de cambio aplicado', text: `${fmt2.format(rate)} ARS/USD` },
        {
          label: 'Margen SafetyPay',
          fields: [{ group: 'safety', key: 'margin', unit: '%' }],
          hint: '2% sobre el CCL, según IBKR.',
        },
        {
          label: 'Comisión SafetyPay',
          fields: [{ group: 'safety', key: 'fee', unit: 'USD' }],
          hint: '2,00 USD por transacción, según IBKR.',
        },
      ],
      tips: [
        'IBKR no cobra; SafetyPay: 2,00 USD + 2% sobre el CCL.',
        'El total en pesos se ve antes de confirmar.',
        'Solo depósitos; rechazo: la reconversión corre por tu cuenta.',
      ],
      sources: [
        { t: 'IBKR · SafetyPay para LatAm', u: 'https://www.interactivebrokers.com/en/general/about/mediaRelations/8-18-26.php' },
        { t: 'IBKR · Fondear tu cuenta', u: 'https://brokerage.ibkr.com/en/support/fund-my-account.php' },
      ],
    });
  }

  return out.sort((a, b) => b.final - a.final);
}
