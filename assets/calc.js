// Pure calculation logic. No DOM access, so it runs in the browser and in Node tests.

export const CLASSES = ['preventive', 'basic', 'major'];

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Expand treatments into single visits, ordered by the month they happen.
 * month 1 = first month of coverage.
 */
function expandVisits(treatments) {
  const visits = [];
  treatments.forEach((t, index) => {
    const qty = Math.max(0, Math.floor(Number(t.qty) || 0));
    for (let i = 0; i < qty; i += 1) {
      visits.push({
        index,
        name: t.name,
        class: t.class,
        fee: Math.max(0, Number(t.fee) || 0),
        month: Math.min(12, Math.max(1, Math.floor(Number(t.month) || 1))),
      });
    }
  });
  // Stable sort keeps the user's order inside the same month.
  return visits.sort((a, b) => a.month - b.month);
}

/**
 * Simulate one benefit year on a percentage (PPO-style) plan.
 * Order of operations per visit: waiting period -> deductible -> coinsurance -> annual maximum.
 */
export function simulatePlan(plan, treatments) {
  const premiums = round2(Math.max(0, Number(plan.monthlyPremium) || 0) * 12);
  let deductibleLeft = Math.max(0, Number(plan.deductible) || 0);
  const annualMax = Number(plan.annualMax) > 0 ? Number(plan.annualMax) : Infinity;
  let maxLeft = annualMax;
  let overMax = 0;

  const lines = expandVisits(treatments).map((v) => {
    const waiting = Number(plan.waitingMonths?.[v.class]) || 0;
    const pct = Math.min(100, Math.max(0, Number(plan.coinsurance?.[v.class]) || 0)) / 100;

    if (v.month <= waiting) {
      return { ...v, planPays: 0, youPay: v.fee, note: 'waiting' };
    }
    if (pct === 0) {
      return { ...v, planPays: 0, youPay: v.fee, note: 'not-covered' };
    }

    const appliesDeductible = v.class !== 'preventive' || plan.deductibleAppliesToPreventive;
    const ded = appliesDeductible ? Math.min(deductibleLeft, v.fee) : 0;
    deductibleLeft -= ded;

    const share = (v.fee - ded) * pct;
    const planPays = Math.min(share, maxLeft);
    if (planPays < share) overMax += share - planPays;
    maxLeft -= planPays;

    let note = '';
    if (planPays < share) note = 'max-reached';
    else if (ded > 0) note = 'deductible';

    return { ...v, planPays: round2(planPays), youPay: round2(v.fee - planPays), note };
  });

  const outOfPocket = round2(lines.reduce((s, l) => s + l.youPay, 0));
  const planPaid = round2(lines.reduce((s, l) => s + l.planPays, 0));
  return {
    premiums,
    outOfPocket,
    planPaid,
    total: round2(premiums + outOfPocket),
    maxReached: Number.isFinite(annualMax) && maxLeft <= 0.005 && planPaid > 0,
    overMax: round2(overMax),
    lines,
  };
}

export function simulateCash(treatments) {
  const total = round2(expandVisits(treatments).reduce((s, v) => s + v.fee, 0));
  return { premiums: 0, outOfPocket: total, total };
}

export function simulateDiscount(discount, treatments) {
  const premiums = round2(Math.max(0, Number(discount.monthlyFee) || 0) * 12);
  const pct = Math.min(100, Math.max(0, Number(discount.discountPct) || 0)) / 100;
  const outOfPocket = round2(expandVisits(treatments).reduce((s, v) => s + v.fee * (1 - pct), 0));
  return { premiums, outOfPocket, total: round2(premiums + outOfPocket) };
}

/** Add whole months to an ISO date (YYYY-MM-DD), clamping to the last day of the month. */
export function addMonths(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/**
 * Coverage start dates per class, plus when the annual maximum next resets.
 * benefitYear: 'calendar' (resets Jan 1) or 'policy' (resets on the policy anniversary).
 */
export function waitingSchedule({ startDate, waitingMonths, benefitYear = 'calendar' }) {
  const coverage = Object.fromEntries(
    CLASSES.map((c) => [c, addMonths(startDate, Math.max(0, Number(waitingMonths?.[c]) || 0))]),
  );
  const startYear = Number(startDate.slice(0, 4));
  const firstReset = benefitYear === 'calendar' ? `${startYear + 1}-01-01` : addMonths(startDate, 12);
  // Calendar months (counting the start month) before the first reset.
  const firstYearMonths = benefitYear === 'calendar' ? 12 - Number(startDate.slice(5, 7)) + 1 : 12;
  return { coverage, firstReset, firstYearMonths };
}
