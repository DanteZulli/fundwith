// Self-check of the path arithmetic. Run with: node test.js
import assert from 'node:assert';
import {
  state,
  buildPaths,
  quotesOf,
  usdcQuotes,
  top10,
  zerohashFee,
  pctMin,
  bcraValue,
  mepCclSpreadPct,
} from './src/lib/calc.js';

// Fixture quotes: stale and conditioned ones must be dropped (comparadolar does the same).
state.usd = [
  { usdType: 'Oficial', ask: 1630, prettyName: 'Balanz' },
  { usdType: 'Oficial', ask: 1575.5, stale: true, prettyName: 'Supervielle' },
  { usdType: 'MEP', ask: 1600, prettyName: 'Ualá MEP' },
  { usdType: 'MEP', ask: 1610, prettyName: 'Belo' },
  { usdType: 'MEP', ask: 1620, prettyName: 'Tango' },
  { usdType: 'MEP', ask: 1630, prettyName: 'Brubank' },
  { usdType: 'MEP', ask: 1640, prettyName: 'Invertir' },
  { usdType: 'MEP', ask: 1650, prettyName: 'Cocos' },
  { usdType: 'MEP', ask: 1660, prettyName: 'Nexo' },
  { usdType: 'MEP', ask: 1670, prettyName: 'Galicia' },
  { usdType: 'MEP', ask: 1680, prettyName: 'Aurum' },
  { usdType: 'MEP', ask: 1690, prettyName: 'Plus' },
  { usdType: 'MEP', ask: 1700, prettyName: 'Macro' },
  { usdType: 'MEP', ask: 1710, prettyName: 'Santander' },
  { usdType: 'MEP', ask: 1550, stale: true, prettyName: 'Viejo MEP' },
  { usdType: 'MEP', ask: 1560, conditions: 'Solo para PyMEs', prettyName: 'PyME' },
  { usdType: 'CCL', ask: 1700, prettyName: 'Plus' },
  { usdType: 'CCL', ask: 1751, slug: 'wallbit', bid: 1700, prettyName: 'Wallbit' },
];
state.usdc = [
  { totalAsk: 1740, prettyName: 'ARQ' },
  { totalAsk: 1750, prettyName: 'Saldoar' },
  { totalAsk: 1500, stale: true, prettyName: 'Viejo' },
];
state.ars = 1000000;

const by = (id) => buildPaths().find((p) => p.id === id);
const near = (got, want, msg) => assert.ok(Math.abs(got - want) < 0.01, `${msg}: ${got} vs ${want}`);

// BCRA series: latest value parsed, missing payload tolerated.
const bv = bcraValue({ results: [{ detalle: [{ fecha: '2026-12-01', valor: 1641.58 }] }] });
near(bv.valor, 1641.58, 'bcra minorista value');
assert.strictEqual(bv.fecha, '2026-12-01', 'bcra fecha');
assert.strictEqual(bcraValue(null), null, 'bcra null payload');
assert.strictEqual(bcraValue({ results: [{ detalle: [] }] }), null, 'bcra empty series');

// Stale and conditioned quotes are both dropped; the rest stay.
assert.strictEqual(quotesOf('Oficial').length, 1, 'stale quote dropped');
assert.strictEqual(usdcQuotes().length, 2, 'stale usdc quote dropped');
assert.strictEqual(quotesOf('MEP').length, 12, 'conditioned quote dropped, clean ones kept');

// The list the user picks from = the 10 cheapest clean quotes.
assert.strictEqual(top10(quotesOf('MEP'), (q) => q.ask).length, 10, 'top10 caps at 10');

// ACH and SWIFT use the CCL quote: the ARS -> USD-in-the-US step is CCL,
// not MEP. Median CCL = Wallbit 1751 (2 clean quotes).
assert.ok(by('ach').quote.includes('Wallbit'), 'ach uses the median CCL quote');
assert.ok(by('swift').quote.includes('Wallbit'), 'swift uses the median CCL quote');
assert.ok(!by('ach').quote.includes('Cocos'), 'ach no longer uses MEP');
assert.ok(
  !by('ach').rows.some((r) => r.label.includes('Conversión')),
  'ach card has no MEP→CCL conversion row',
);
assert.ok(
  !by('swift').rows.some((r) => r.label.includes('Conversión')),
  'swift card has no MEP→CCL conversion row',
);
assert.strictEqual(state.params.arrival, undefined, 'no arbitrary arrival haircut');
assert.ok(by('usdc').quote.includes('Saldoar'), 'usdc uses the median quote');

// The spread lives in the clarifications section, computed live from the quotes.
near(mepCclSpreadPct(), (1751 / 1650 - 1) * 100, 'mep→ccl spread');

// 1,000,000 / 1751 = 571.10 -> ACH 0.5% (above the 1 USD floor)
near(by('ach').raw, 571.1022, 'ach raw on the median CCL quote');
near(by('ach').final, 568.2467, 'ach final');
// 1,000,000 / 1750 = 571.43 -> -0.5% exchange -> -0.50 network -> zerohash 0.35% tier
near(by('usdc').raw, 571.4286, 'usdc raw on the median quote');
near(by('usdc').final, 566.0832, 'usdc final with the exchange commission');
// 1,000,000 / (1751 * 1.02) = 559.90 -> -2 USD
near(by('safety').final, 557.9, 'safety final on the median CCL quote');
// SWIFT: same CCL dollars, flat 30 USD cable + ACH 0.5% (2.86)
near(by('swift').final, 571.1022 - 30 - 2.8555, 'swift final on the median quote');

// With the average 0.5% ACH fee, ACH edges USDC at 1M ARS; SWIFT is the most expensive.
assert.strictEqual(buildPaths()[0].id, 'ach', 'default winner');

// Picking a quote overrides the median. CCL drives ACH, SWIFT and SafetyPay.
state.pick.CCL = 'Plus';
state.pick.USDC = 'ARQ';
near(by('ach').raw, 588.2353, 'raw ach with the picked Plus quote');
near(by('ach').final, 585.2941, 'ach final with the picked Plus quote');
near(by('usdc').final, 569.3394, 'usdc final with the picked ARQ quote');
assert.strictEqual(buildPaths()[0].id, 'ach', 'winner after picking (ARQ commission included)');

// A pick that disappears falls back to the median.
state.pick.CCL = 'No existe';
assert.ok(by('safety').quote.includes('Wallbit'), 'missing pick falls back to the median');
assert.ok(by('ach').quote.includes('Wallbit'), 'missing CCL pick falls back to the median for ach');

// A hand-typed price overrides everything until the box is cleared.
state.manual.USDC = 1700;
assert.ok(by('usdc').quote.includes('a mano'), 'manual price is the quote in use');
near(by('usdc').raw, 588.2353, 'usdc raw on the manual price');
state.manual.USDC = null;
assert.ok(by('usdc').quote.includes('ARQ'), 'clearing the manual price falls back to the pick');

// The exchange commission is editable: Fiwind-style 0% vs ARQ-style 0.5%.
state.params.usdc.commission = 0;
near(by('usdc').final, 572.2029, 'usdc final without the exchange commission');
state.params.usdc.commission = 0.5;

// A hand-typed CCL price drives every CCL path (and is not overwritten).
state.manual.CCL = 2000;
near(by('ach').raw, 500, 'manual CCL drives ach');
near(by('swift').raw, 500, 'manual CCL drives swift');
near(by('safety').raw, 500, 'manual CCL drives safety');
state.manual.CCL = null;
assert.ok(by('ach').quote.includes('Wallbit'), 'clearing the manual CCL falls back to the median');

// zerohash conversion fee: marginal tiers with a 1 USD minimum (IBKR's own example: 52.50)
near(zerohashFee(25000), 52.5, 'zerohash tiers on 25,000');
assert.strictEqual(zerohashFee(100), 1, 'zerohash minimum fee is 1 USD');
assert.strictEqual(zerohashFee(0), 0, 'zerohash fee on zero');

// Percentage fee with a fixed floor
assert.strictEqual(pctMin(100, 1, 25), 25, 'floor wins on small amounts');
assert.strictEqual(pctMin(5000, 1, 25), 50, 'percentage wins on big amounts');
assert.strictEqual(pctMin(0, 1, 25), 0, 'no fee on zero');

console.log('ok —', buildPaths().map((p) => `${p.id} ${p.final.toFixed(2)}`).join(' | '));
