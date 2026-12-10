// Pure calculation logic. No DOM here: test.js runs this module under Node.
//
// state.params holds the editable fee values (edited in place from the UI).
// state.pick[type] selects which quote of a dollar type is used (null = median of the 10 cheapest).
// Sources are linked at the end of each path card.
//
// The ARS -> USD-in-the-US step is priced at CCL, not MEP: if you buy MEP/Oficial
// first and then deposit those dollars in a US wallet, the wallet conversion to
// CCL is the spread you pay. So using the CCL quote already includes it.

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
    // Exchange commission on top of its published quote: ARQ ~0.5%,
    // Fiwind 0% (only the network fee). Editable per user.
    usdc: { commission: 0.5, red: 0.5 },
    // Withdrawal to a US account / IBKR. Example: Global66 ACH 0% (its cost
    // is in the CCL quote); Wallbit 1% (min 5); GrabrFi 0.5% (min 1, max 10).
    // 0.5% / min 1 is an average default; each user edits their own wallet.
    ach: { pct: 0.5, min: 1 },
    safety: { margin: 2, fee: 2 },
    // Outgoing SWIFT from an Argentine bank: ~30 USD default. Real bank
    // tariffs (telex + intermediary) can be higher; each user edits it.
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

// Implicit MEP→CCL spread: what you pay if you buy MEP/Oficial first and the
// US wallet later converts those dollars to CCL. It is not an extra fee: the
// CCL quote used by the paths already includes it.
export function mepCclSpreadPct() {
  const mep = bestUsd('MEP');
  const ccl = bestUsd('CCL');
  if (!mep?.ask || !ccl?.ask) return null;
  return (ccl.ask / mep.ask - 1) * 100;
}

export function buildPaths() {
  const ars = state.ars;
  const out = [];

  const uc = bestUsdc();
  if (uc) {
    const p = state.params.usdc;
    const bruto = ars / uc.totalAsk;
    const feeBroker = bruto * (p.commission / 100);
    const sinRed = bruto - feeBroker - p.red;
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
          label: `Comisión del exchange (− ${fmt2.format(feeBroker)} USD)`,
          fields: [{ group: 'usdc', key: 'commission', unit: '%' }],
          hint: 'ARQ ~0,5%; Fiwind 0% (solo red). Editá según el exchange que uses.',
        },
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
        'La cotización más baja no siempre es la más barata: sumá comisión del exchange + red + zerohash.',
        'ARQ cobra ~0,5% (≈5 USD por 1.000); Fiwind 0% y solo ~0,50 USD de red. Ajustá la comisión según tu exchange.',
        'IBKR no cobra comisión por recibir.',
        'La red se elige en Client Portal; una equivocada puede perder los fondos.',
        'Límites: 10 USD mín · 25.000/día · 250.000/mes · hold 30 días.',
      ],
      sources: [
        { t: 'IBKR · FAQ depósito con stablecoin', u: 'https://www.interactivebrokers.com/lib/cstools/faq/content/1331500535' },
        { t: 'IBKR · Stablecoin Deposits', u: 'https://www.interactivebrokers.com/en/trading/stablecoin.php' },
        { t: 'ARQ · Costos y comisiones', u: 'https://www.arqfinance.com/es-AR/help/articles/arq-costs-and-fees-argentina' },
        { t: 'Fiwind · Comisiones', u: 'https://www.fiwind.io/comisiones' },
      ],
    });
  }

  // ACH and SWIFT both start from CCL and land in a US account before reaching
  // IBKR. If the user instead starts from local MEP/Oficial dollars, the
  // wallet conversion to CCL charges the MEP→CCL spread (explained below the
  // cards, not modeled as an extra row here).
  const ccl = bestUsd('CCL');

  if (ccl) {
    const ach = state.params.ach;
    const bruto = ars / ccl.ask;
    const feeAch = pctMin(bruto, ach.pct, ach.min);
    out.push({
      id: 'ach',
      type: 'CCL',
      name: 'CCL → ACH → IBKR',
      quote: `${ccl.prettyName} · ${fmt2.format(ccl.ask)} ARS/USD`,
      raw: bruto,
      final: bruto - feeAch,
      rows: [
        { label: 'Compras', text: `${fmt2.format(bruto)} USD CCL` },
        {
          label: `Comisión ACH (− ${fmt2.format(feeAch)} USD)`,
          fields: [
            { group: 'ach', key: 'pct', unit: '%' },
            { group: 'ach', key: 'min', prefix: 'mín', unit: 'USD' },
          ],
          hint: 'Default 0,5% / mín 1 (promedio). Ejemplo: Global66 0% (el costo va en la cotización CCL); Wallbit 1% mín 5; GrabrFi 0,5% mín 1, máx 10. Editá según tu wallet.',
        },
      ],
      tips: [
        'Depositás pesos en la wallet y te acredita USD a cotización CCL.',
        'Si partís de dólares locales (MEP/Oficial), la conversión a CCL paga el spread; mirá la aclaración debajo de las tarjetas.',
        'Comisión ACH según wallet: Global66 0% (spread en la cotización), Wallbit 1% mín 5, GrabrFi 0,5% mín 1.',
        'IBKR no cobra comisión por recibir.',
        'Billeteras: Global66, Wallbit, GrabrFi, AstroPay.',
      ],
      sources: [
        { t: 'IBKR · Fondear tu cuenta (ACH)', u: 'https://brokerage.ibkr.com/en/support/fund-my-account.php' },
        { t: 'Wallbit · Fondear IBKR desde Argentina (CCL)', u: 'https://wallbit.io/es/blog/fund-ibkr-from-argentina' },
        { t: 'Wallbit · Precios y comisiones', u: 'https://www.wallbit.io/es/pricing' },
        { t: 'Wallbit · Depósitos desde Argentina', u: 'https://help.wallbit.io/es/articles/10004412-cuanto-cuesta-depositar-usd-en-wallbit-desde-argentina' },
        { t: 'GrabrFi · Lista de comisiones', u: 'https://help.grabrfi.com/es/content/lista-completa-de-costos' },
        { t: 'Global66 · Fondea tu broker en EE.UU.', u: 'https://www.global66.com/ar/fondea-tu-broker/' },
        { t: 'r/merval · Reporte de usuario: comisiones', u: 'https://www.reddit.com/r/merval/comments/1fuhdzr/fondear_ibkr_con_dolares_analisis_de_alternativas/' },
      ],
    });
  }

  // SWIFT: from CCL to a US bank, then ACH to IBKR (IBKR does not take wires
  // from Argentine banks directly).
  if (ccl) {
    const p = state.params.swift;
    const ach = state.params.ach;
    const bruto = ars / ccl.ask;
    const feeAch = pctMin(bruto, ach.pct, ach.min);
    out.push({
      id: 'swift',
      type: 'CCL',
      name: 'CCL → SWIFT → ACH → IBKR',
      quote: `${ccl.prettyName} · ${fmt2.format(ccl.ask)} ARS/USD`,
      raw: bruto,
      final: bruto - p.fee - feeAch,
      rows: [
        { label: 'Compras', text: `${fmt2.format(bruto)} USD CCL` },
        {
          label: `Comisión SWIFT (− ${fmt2.format(p.fee)} USD)`,
          fields: [{ group: 'swift', key: 'fee', unit: 'USD' }],
          hint: 'Ejemplo: banco argentino ~30 USD. Galicia/BBVA suman telex e intermediario; cargá el fee real de tu banco.',
        },
        {
          label: `Comisión ACH EE.UU. → IBKR (− ${fmt2.format(feeAch)} USD)`,
          fields: [
            { group: 'ach', key: 'pct', unit: '%' },
            { group: 'ach', key: 'min', prefix: 'mín', unit: 'USD' },
          ],
          hint: 'Default 0,5% / mín 1 (promedio). Global66 0%; Wallbit 1% mín 5; GrabrFi 0,5% mín 1. Recepción del wire: según banco.',
        },
      ],
      tips: [
        'El camino arranca en CCL; si partís de MEP/Oficial, pagás el spread de conversión a CCL.',
        'IBKR no acepta cables desde bancos argentinos: primero a tu banco en EE.UU.',
        'Al girar al exterior: 90 días sin operar MEP/CCL (declaración jurada).',
        'De EE.UU. a IBKR por ACH: Global66 0%, Wallbit 1% mín 5, GrabrFi 0,5% mín 1.',
      ],
      sources: [
        { t: 'Wallbit · Fondear IBKR desde Argentina (SWIFT y CCL)', u: 'https://wallbit.io/es/blog/fund-ibkr-from-argentina' },
        { t: 'Wallbit · Precios y comisiones', u: 'https://www.wallbit.io/es/pricing' },
        { t: 'Wallbit · Depósitos desde Argentina', u: 'https://help.wallbit.io/es/articles/10004412-cuanto-cuesta-depositar-usd-en-wallbit-desde-argentina' },
        { t: 'BBVA · Tarifario (telex + OUR)', u: 'https://www.bbva.com.ar/tablas/comision.pdf' },
        { t: 'Galicia · Tarifario internacional', u: 'https://www.galicia.ar/content/dam/galicia/emails/personas/comisiones-minoristas/Tarifario_transferencias_Internacionales_personas_100426.pdf' },
        { t: 'Clarín · Restricción de 90 días al exterior', u: 'https://clarin.com/economia/banco-central-libero-varias-capas-cepo-puso-extendio-alcance-restriccion-clave_0_iYfppq8hkJ.html' },
      ],
    });
  }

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
        { t: 'r/merval · Reporte de usuario: SafetyPay', u: 'https://www.reddit.com/r/merval/comments/1wz2gjx/se_viene_la_posibilidad_de_fondear_ibkr_en_pesos/' },
      ],
    });
  }

  return out.sort((a, b) => b.final - a.final);
}
