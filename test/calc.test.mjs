import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { simulatePlan, simulateCash, simulateDiscount, addMonths, waitingSchedule, CLASSES } from '../assets/calc.js';

const plan = (over = {}) => ({
  monthlyPremium: 0,
  deductible: 50,
  annualMax: 1500,
  coinsurance: { preventive: 100, basic: 80, major: 50 },
  waitingMonths: { preventive: 0, basic: 0, major: 0 },
  ...over,
});
const t = (cls, fee, month = 1, qty = 1) => ({ name: cls, class: cls, fee, month, qty });

test('root canal at 80% after a $50 deductible costs $260 (worked example on root-canal-cost-with-insurance)', () => {
  const r = simulatePlan(plan(), [t('basic', 1100)]);
  assert.equal(r.outOfPocket, 260);
});

test('the same root canal at 50% costs $575', () => {
  const r = simulatePlan(plan({ coinsurance: { preventive: 100, basic: 50, major: 50 } }), [t('basic', 1100)]);
  assert.equal(r.outOfPocket, 575);
});

test('a $1,000 annual maximum caps a $1,175 plan share and adds $175 to the bill', () => {
  const r = simulatePlan(plan({ annualMax: 1000 }), [t('major', 2400)]);
  assert.equal(r.planPaid, 1000);
  assert.equal(r.outOfPocket, 1400);
  assert.equal(r.overMax, 175);
  assert.equal(r.maxReached, true);
});

test('premiums are added for twelve months', () => {
  const r = simulatePlan(plan({ monthlyPremium: 35 }), []);
  assert.equal(r.premiums, 420);
  assert.equal(r.total, 420);
});

test('work inside the waiting period is paid in full by the patient and does not use the deductible', () => {
  const p = plan({ waitingMonths: { preventive: 0, basic: 6, major: 12 } });
  const r = simulatePlan(p, [t('basic', 200, 6), t('basic', 200, 7)]);
  assert.equal(r.lines[0].note, 'waiting');
  assert.equal(r.lines[0].youPay, 200);
  // Month 7: deductible still unused, so $50 + 20% of $150.
  assert.equal(r.lines[1].youPay, 80);
});

test('preventive care skips the deductible unless the plan says otherwise', () => {
  assert.equal(simulatePlan(plan(), [t('preventive', 203)]).outOfPocket, 0);
  assert.equal(simulatePlan(plan({ deductibleAppliesToPreventive: true }), [t('preventive', 203)]).outOfPocket, 50);
});

test('visits are processed in month order, so the maximum runs out on the later visit', () => {
  const r = simulatePlan(plan({ annualMax: 1000, deductible: 0 }), [t('major', 1400, 9), t('major', 1400, 2)]);
  assert.equal(r.lines[0].month, 2);
  assert.equal(r.lines[0].planPays, 700);
  assert.equal(r.lines[1].planPays, 300);
  assert.equal(r.lines[1].note, 'max-reached');
});

test('quantity expands into separate visits', () => {
  const r = simulatePlan(plan({ deductible: 0 }), [t('preventive', 203, 1, 2)]);
  assert.equal(r.lines.length, 2);
  assert.equal(simulateCash([t('preventive', 203, 1, 2)]).total, 406);
});

test('a 0% class is reported as not covered', () => {
  const r = simulatePlan(plan({ coinsurance: { preventive: 100, basic: 80, major: 0 } }), [t('major', 2695)]);
  assert.equal(r.lines[0].note, 'not-covered');
  assert.equal(r.outOfPocket, 2695);
});

test('discount plan applies the percentage to every fee and adds twelve monthly fees', () => {
  const r = simulateDiscount({ monthlyFee: 10, discountPct: 20 }, [t('basic', 1000)]);
  assert.equal(r.total, 920);
});

test('addMonths clamps to the end of shorter months', () => {
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2026-01-15', 12), '2027-01-15');
});

test('waiting schedule on a calendar-year plan', () => {
  const s = waitingSchedule({ startDate: '2026-03-01', waitingMonths: { preventive: 0, basic: 6, major: 12 } });
  assert.deepEqual(s.coverage, { preventive: '2026-03-01', basic: '2026-09-01', major: '2027-03-01' });
  assert.equal(s.firstReset, '2027-01-01');
  assert.equal(s.firstYearMonths, 10);
});

test('procedure data is complete and every fee has a source', () => {
  const data = JSON.parse(readFileSync(new URL('../data/procedures.json', import.meta.url), 'utf8'));
  const ids = new Set();
  for (const p of data.procedures) {
    assert.ok(!ids.has(p.id), `duplicate id ${p.id}`);
    ids.add(p.id);
    assert.ok(CLASSES.includes(p.class), `${p.id} class`);
    assert.ok(p.fee > 0, `${p.id} fee`);
    assert.match(p.source.url, /^https:\/\//, `${p.id} source`);
    assert.match(p.guide, /^https:\/\/dentalcoverageguide\.com\//, `${p.id} guide`);
  }
});
