// Self-check of the path arithmetic. Run with: node --test
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  state,
  DEFAULT_PARAMS,
  buildPaths,
  quotesOf,
  usdcQuotes,
  top10,
  medianPrice,
  nearestMedian,
  pctMin,
  spreadPct,
  arsPrice,
  bestUsd,
  bestUsdc,
} from '../src/lib/calc.js';

// Fixture quotes: stale, conditioned and price-less ones must be dropped.
const USD = [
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
  { usdType: 'CCL', ask: null, prettyName: 'Sin precio' },
];

const USDC = [
  { totalAsk: 1740, prettyName: 'ARQ' },
  { totalAsk: 1750, prettyName: 'Saldoar' },
  { totalAsk: 1500, stale: true, prettyName: 'Viejo' },
  { totalAsk: 0, prettyName: 'Sin precio' },
];

function reset() {
  state.usd = structuredClone(USD);
  state.usdc = structuredClone(USDC);
  state.have = { amount: 1000000, type: 'ARS' };
  state.pick = { Oficial: null, MEP: null, CCL: null, Cripto: null, USDC: null };
  state.manual = { Oficial: null, MEP: null, CCL: null, Cripto: null, USDC: null };
  state.params = structuredClone(DEFAULT_PARAMS);
}

beforeEach(reset);

const by = (id) => buildPaths().find((p) => p.id === id);
const near = (got, want, msg) => assert.ok(Math.abs(got - want) < 0.01, `${msg}: ${got} vs ${want}`);

test('stale, conditioned and price-less quotes are dropped', () => {
  assert.equal(quotesOf('Oficial').length, 1, 'stale quote dropped');
  assert.equal(usdcQuotes().length, 2, 'stale and zero-price usdc quotes dropped');
  assert.equal(quotesOf('MEP').length, 12, 'conditioned quote dropped, clean ones kept');
  assert.equal(quotesOf('CCL').length, 2, 'null-price quote dropped');
  assert.ok(quotesOf('CCL').every((q) => Number.isFinite(q.ask) && q.ask > 0));
});

test('median is the true median and the default pick rounds up', () => {
  const ccl = top10(quotesOf('CCL'), (q) => q.ask);
  assert.equal(medianPrice(ccl, (q) => q.ask), 1725.5, 'even list averages the middle values');
  assert.equal(nearestMedian(ccl, (q) => q.ask).prettyName, 'Wallbit', 'rounds up');
  assert.equal(medianPrice([], (q) => q.ask), null);
  assert.equal(nearestMedian([], (q) => q.ask), null);

  const mep = top10(quotesOf('MEP'), (q) => q.ask);
  assert.equal(medianPrice(mep, (q) => q.ask), 1645, 'ten quotes average the middle pair');
  assert.equal(nearestMedian(mep, (q) => q.ask).prettyName, 'Cocos', 'nearest upward');
  assert.equal(top10(quotesOf('MEP'), (q) => q.ask).length, 10, 'top10 caps at 10');

  assert.equal(bestUsd('CCL').prettyName, 'Wallbit');
  assert.equal(bestUsdc().prettyName, 'Saldoar');
});

test('ACH and SWIFT use the CCL quote', () => {
  assert.ok(by('ach').quote.includes('Wallbit'));
  assert.ok(by('swift').quote.includes('Wallbit'));
  assert.ok(!by('ach').quote.includes('Cocos'), 'ach no longer uses MEP');
  assert.ok(!by('ach').rows.some((r) => r.label.includes('Conversión')));
  assert.ok(!by('swift').rows.some((r) => r.label.includes('Conversión')));
  assert.ok(by('usdc').quote.includes('Saldoar'));
});

test('arsPrice prices each type at the quote in use', () => {
  assert.equal(arsPrice('ARS'), 1, 'pesos are the numeraire');
  near(arsPrice('MEP'), 1650, 'MEP at its picked quote');
  near(arsPrice('CCL'), 1751, 'CCL at its picked quote');
  near(arsPrice('USDC'), 1750, 'USDC at totalAsk');

  state.usd = [];
  assert.equal(arsPrice('MEP'), null, 'no quote means no price');
  assert.equal(arsPrice('ARS'), 1, 'pesos never need a quote');
});

test('spreadPct is the generic from→to spread, with no spread from pesos', () => {
  near(spreadPct('MEP', 'CCL'), (1751 / 1650 - 1) * 100, 'mep→ccl');
  near(spreadPct('CCL', 'MEP'), (1650 / 1751 - 1) * 100, 'ccl→mep is the reciprocal');
  near(spreadPct('USDC', 'CCL'), (1751 / 1750 - 1) * 100, 'usdc→ccl');
  assert.equal(spreadPct('ARS', 'CCL'), null, 'buying with pesos is a quote, not a spread');
  assert.equal(spreadPct('CCL', 'ARS'), null, 'selling to pesos is not a spread either');
  state.usd = [];
  state.usdc = [];
  assert.equal(spreadPct('MEP', 'CCL'), null, 'missing quotes mean no spread');
});

test('paths start from what is held, spread included ("Tengo…")', () => {
  // 1,000 MEP at 1,650 converts to CCL/USDC at 1,751/1,750: less than 1,000.
  state.have = { amount: 1000, type: 'MEP' };
  near(by('ach').raw, (1000 * 1650) / 1751, 'ach raw priced from 1,000 MEP');
  near(by('usdc').raw, (1000 * 1650) / 1750, 'usdc raw priced from 1,000 MEP');
  assert.equal(by('ach').rows[0].label, 'Conversión MEP → CCL');
  assert.ok(by('ach').rows[0].text.includes('1,000.00 MEP'));
  assert.ok(by('ach').rows[0].text.includes('942.32 USD CCL'));
  assert.equal(by('safety'), undefined, 'direct debit needs pesos, not MEP');

  // Holding the target currency converts 1:1, with no conversion row.
  state.have = { amount: 1000, type: 'CCL' };
  near(by('ach').raw, 1000, 'ach raw from 1,000 CCL');
  assert.equal(by('ach').rows[0].label, 'Monto inicial');
  assert.equal(by('safety'), undefined, 'direct debit needs pesos, not CCL');

  state.have = { amount: 1000, type: 'USDC' };
  near(by('usdc').raw, 1000, 'usdc raw from 1,000 USDC');
  assert.equal(by('usdc').rows[0].label, 'Monto inicial');

  // No quote for the held currency: nothing can be priced from it.
  state.have = { amount: 1000, type: 'MEP' };
  state.usd = [];
  assert.deepEqual(buildPaths(), []);
});

test('path arithmetic on the median quotes', () => {
  // 1,000,000 / 1751 = 571.10 -> ACH 0.5% (above the 1 USD floor)
  near(by('ach').raw, 571.1022, 'ach raw');
  near(by('ach').final, 568.2467, 'ach final');
  // 1,000,000 / 1750 = 571.43 -> -0.5% exchange -> -0.50 network -> conversion tier
  near(by('usdc').raw, 571.4286, 'usdc raw');
  near(by('usdc').final, 566.0832, 'usdc final');
  // 1,000,000 / (1751 * 1.02) = 559.90 -> -2 USD
  near(by('safety').final, 557.9, 'safety final');
  // SWIFT: same CCL dollars, flat 30 USD cable + ACH 0.5% (2.86)
  near(by('swift').final, 571.1022 - 30 - 2.8555, 'swift final');
  assert.equal(buildPaths()[0].id, 'ach', 'default winner');
});

test('picking a quote overrides the median', () => {
  state.pick.CCL = 'Plus';
  state.pick.USDC = 'ARQ';
  near(by('ach').raw, 588.2353, 'ach raw with the picked quote');
  near(by('ach').final, 585.2941, 'ach final with the picked quote');
  near(by('usdc').final, 569.3394, 'usdc final with the picked ARQ quote');
  assert.equal(buildPaths()[0].id, 'ach');

  state.pick.CCL = 'No existe';
  assert.ok(by('safety').quote.includes('Wallbit'), 'missing pick falls back to the median');
  assert.ok(by('ach').quote.includes('Wallbit'), 'missing CCL pick falls back to the median');
});

test('a hand-typed price overrides everything until cleared', () => {
  state.manual.USDC = 1700;
  assert.ok(by('usdc').quote.includes('a mano'));
  near(by('usdc').raw, 588.2353);
  assert.equal(bestUsd('CCL').prettyName, 'Wallbit');
  state.manual.USDC = null;
  state.pick.USDC = 'ARQ';
  assert.ok(by('usdc').quote.includes('ARQ'), 'clearing the manual price falls back to the pick');
});

test('the exchange commission is editable', () => {
  state.pick.USDC = 'ARQ';
  state.params.usdc.commission = 0;
  near(by('usdc').final, 572.2029, 'usdc final without the exchange commission');
  state.params.usdc.commission = 0.5;
});

test('a hand-typed CCL price drives every CCL path', () => {
  state.manual.CCL = 2000;
  assert.equal(bestUsd('CCL').prettyName, 'a mano');
  near(by('ach').raw, 500);
  near(by('swift').raw, 500);
  near(by('safety').raw, 500);
  state.manual.CCL = null;
  assert.ok(by('ach').quote.includes('Wallbit'), 'clearing the manual CCL falls back to the median');
});

test('percentage fee with a fixed floor', () => {
  assert.equal(pctMin(100, 1, 25), 25, 'floor wins on small amounts');
  assert.equal(pctMin(5000, 1, 25), 50, 'percentage wins on big amounts');
  assert.equal(pctMin(0, 1, 25), 0, 'no fee on zero');
});

test('no usable quotes means no paths', () => {
  state.usd = [];
  state.usdc = [];
  assert.deepEqual(buildPaths(), []);
  assert.equal(bestUsdc(), null);
});

test('invalid prices never produce NaN or Infinity', () => {
  state.usd = [
    { usdType: 'CCL', ask: null, prettyName: 'Sin precio' },
    { usdType: 'CCL', ask: 1751, prettyName: 'Wallbit' },
  ];
  state.usdc = [];
  const paths = buildPaths();
  assert.ok(paths.length > 0);
  assert.ok(paths.every((p) => Number.isFinite(p.final)), 'all finals are finite');
});

test('small amounts keep their negative result instead of hiding it', () => {
  state.have = { amount: 100, type: 'ARS' };
  const paths = buildPaths();
  assert.ok(paths.every((p) => Number.isFinite(p.final)));
  assert.ok(paths.some((p) => p.final < 0), 'negative results are kept for the red style');
  assert.equal(paths[0].id, 'usdc', 'the least negative path wins');
});
