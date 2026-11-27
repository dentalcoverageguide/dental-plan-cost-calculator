import { CLASSES, simulatePlan, simulateCash, simulateDiscount, waitingSchedule } from './calc.js';

const SITE = 'https://dentalcoverageguide.com';
const CLASS_LABEL = { preventive: 'Preventive', basic: 'Basic', major: 'Major' };
const NOTE_LABEL = {
  waiting: 'In waiting period',
  'not-covered': 'Not covered',
  'max-reached': 'Annual maximum reached',
  deductible: 'Deductible applied',
};

const examplePlan = (name) => ({
  name,
  monthlyPremium: 41.76,
  deductible: 50,
  annualMax: 1500,
  deductibleAppliesToPreventive: false,
  coinsurance: { preventive: 100, basic: 80, major: 50 },
  waitingMonths: { preventive: 0, basic: 6, major: 12 },
});

let procedures = [];
let state;

const $ = (sel, root = document) => root.querySelector(sel);
const money = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function defaultState() {
  const pick = (id, month, qty = 1) => {
    const p = procedures.find((x) => x.id === id);
    return { id, name: p.name, class: p.class, fee: p.fee, qty, month };
  };
  return {
    treatments: [
      pick('exam-cleaning', 1),
      pick('exam-cleaning', 7),
      pick('filling-composite', 3),
      pick('root-canal-molar', 8),
      pick('crown-porcelain', 9),
    ],
    planA: examplePlan('Plan A'),
    planB: { ...examplePlan('Plan B'), monthlyPremium: 55, waitingMonths: { preventive: 0, basic: 0, major: 0 } },
    compareB: false,
    discount: { monthlyFee: 12, discountPct: 20 },
  };
}

/* ---------- URL state (shareable scenarios) ---------- */

function encodeState(s) {
  return btoa(unescape(encodeURIComponent(JSON.stringify(s))));
}
function readStateFromHash() {
  const m = location.hash.match(/s=([^&]+)/);
  if (!m) return null;
  try {
    return JSON.parse(decodeURIComponent(escape(atob(m[1]))));
  } catch {
    return null;
  }
}

/* ---------- Treatments ---------- */

function renderTreatments() {
  const box = $('#treatments');
  if (!state.treatments.length) {
    box.innerHTML = '<p class="empty">No dental work added yet. Pick a procedure below.</p>';
    return;
  }
  box.innerHTML = state.treatments.map((t, i) => {
    const p = procedures.find((x) => x.id === t.id);
    const nameField = p
      ? `<span class="t-name">${esc(t.name)}${p.guide ? ` <a href="${p.guide}" class="t-guide" target="_blank" rel="noopener">guide</a>` : ''}</span>`
      : `<input class="t-name-input" type="text" data-k="name" value="${esc(t.name)}" aria-label="Item name">`;
    const note = p?.classNote ? `<p class="t-note">${esc(p.classNote)}</p>` : '';
    return `
      <div class="t-row" data-i="${i}">
        <div class="t-title">${nameField}${note}</div>
        <label class="field sm"><span>Class</span>
          <select data-k="class">${CLASSES.map((c) => `<option value="${c}"${c === t.class ? ' selected' : ''}>${CLASS_LABEL[c]}</option>`).join('')}</select>
        </label>
        <label class="field sm"><span>Fee</span>
          <span class="money"><input type="number" data-k="fee" min="0" step="1" value="${t.fee}" inputmode="decimal"></span>
        </label>
        <label class="field sm xs"><span>Qty</span>
          <input type="number" data-k="qty" min="1" max="20" step="1" value="${t.qty}">
        </label>
        <label class="field sm xs"><span>Month</span>
          <input type="number" data-k="month" min="1" max="12" step="1" value="${t.month}">
        </label>
        <button type="button" class="remove" data-remove="${i}" aria-label="Remove ${esc(t.name)}">&times;</button>
      </div>`;
  }).join('');
}

function onTreatmentInput(e) {
  const row = e.target.closest('.t-row');
  const k = e.target.dataset.k;
  if (!row || !k) return;
  const t = state.treatments[Number(row.dataset.i)];
  t[k] = ['fee', 'qty', 'month'].includes(k) ? Number(e.target.value) : e.target.value;
  update();
}

/* ---------- Plan forms ---------- */

function planForm(key) {
  const p = state[key];
  const num = (path, label, cls, attrs = '') => `
    <label class="field"><span>${label}</span>
      <span class="${cls}"><input type="number" data-plan="${key}" data-path="${path}" value="${path.split('.').reduce((o, k) => o[k], p)}" ${attrs}></span>
    </label>`;
  return `
    <fieldset class="plan">
      <legend><input type="text" class="plan-name" data-plan="${key}" data-path="name" value="${esc(p.name)}" aria-label="Plan name"></legend>
      <div class="grid-3">
        ${num('monthlyPremium', 'Premium per month', 'money', 'min="0" step="0.01" inputmode="decimal"')}
        ${num('deductible', 'Annual deductible', 'money', 'min="0" step="1" inputmode="decimal"')}
        ${num('annualMax', 'Annual maximum', 'money', 'min="0" step="50" inputmode="decimal"')}
      </div>
      <div class="class-table" role="group" aria-label="Coverage by class of care">
        <span></span><span class="ct-h">Plan pays</span><span class="ct-h">Waiting period</span>
        ${CLASSES.map((c) => `
          <span class="ct-label">${CLASS_LABEL[c]}</span>
          ${num(`coinsurance.${c}`, `<span class="sr-only">${CLASS_LABEL[c]} plan pays</span>`, 'pct', 'min="0" max="100" step="5"')}
          ${num(`waitingMonths.${c}`, `<span class="sr-only">${CLASS_LABEL[c]} waiting period</span>`, 'unit" data-unit="mo', 'min="0" max="24" step="1"')}
        `).join('')}
      </div>
      <label class="toggle small">
        <input type="checkbox" data-plan="${key}" data-path="deductibleAppliesToPreventive"${p.deductibleAppliesToPreventive ? ' checked' : ''}>
        <span>Deductible also applies to preventive care</span>
      </label>
    </fieldset>`;
}

function renderPlans() {
  $('#plan-a').innerHTML = planForm('planA');
  $('#plan-b').innerHTML = planForm('planB');
  $('#plan-b').hidden = !state.compareB;
  $('#compare-b').checked = state.compareB;
}

function onPlanInput(e) {
  const { plan, path } = e.target.dataset;
  if (!plan) return;
  const keys = path.split('.');
  const last = keys.pop();
  const obj = keys.reduce((o, k) => o[k], state[plan]);
  if (e.target.type === 'checkbox') obj[last] = e.target.checked;
  else if (e.target.type === 'number') obj[last] = Number(e.target.value);
  else obj[last] = e.target.value;
  update();
}

/* ---------- Results ---------- */

function renderResults() {
  const t = state.treatments;
  const a = simulatePlan(state.planA, t);
  const b = state.compareB ? simulatePlan(state.planB, t) : null;
  const options = [
    { label: state.planA.name || 'Plan A', r: a, kind: 'plan' },
    ...(b ? [{ label: state.planB.name || 'Plan B', r: b, kind: 'plan' }] : []),
    { label: 'Discount plan', r: simulateDiscount(state.discount, t), kind: 'discount' },
    { label: 'Paying cash', r: simulateCash(t), kind: 'cash' },
  ];
  const min = Math.min(...options.map((o) => o.r.total));
  const max = Math.max(...options.map((o) => o.r.total), 1);
  const best = options.find((o) => o.r.total === min);

  $('#summary').innerHTML = `<p class="best"><span>Lowest total</span><strong>${esc(best.label)}</strong><em>${money(best.r.total)}</em></p>`;

  $('#bars').innerHTML = options.map((o) => {
    const isBest = o.r.total === min;
    const pFee = (o.r.premiums / max) * 100;
    const pOop = (o.r.outOfPocket / max) * 100;
    const feeLabel = o.kind === 'discount' ? 'membership' : 'premiums';
    return `
      <div class="bar-row${isBest ? ' is-best' : ''}">
        <div class="bar-label"><span>${esc(o.label)}</span><strong>${money(o.r.total)}</strong></div>
        <div class="bar-track" role="img" aria-label="${esc(o.label)}: ${money(o.r.premiums)} ${feeLabel}, ${money(o.r.outOfPocket)} paid at the dentist">
          <span class="seg seg-fee" style="width:${pFee}%"></span><span class="seg seg-oop" style="width:${pOop}%"></span>
        </div>
        <div class="bar-sub">${o.kind === 'cash' ? 'all at the dentist' : `${money(o.r.premiums)} ${feeLabel} + ${money(o.r.outOfPocket)} at the dentist`}</div>
      </div>`;
  }).join('') + '<p class="legend"><span><span class="sw sw-fee"></span> Premiums or membership</span><span><span class="sw sw-oop"></span> Paid at the dentist</span></p>';

  $('#insight').innerHTML = insights(a, b, options);
  $('#breakdown').innerHTML = breakdownTable(state.planA.name || 'Plan A', a) + (b ? breakdownTable(state.planB.name || 'Plan B', b) : '');
}

function insights(a, b, options) {
  const out = [];
  const cash = options.find((o) => o.kind === 'cash').r.total;
  [[state.planA, a], ...(b ? [[state.planB, b]] : [])].forEach(([plan, r]) => {
    const name = esc(plan.name);
    const waiting = r.lines.filter((l) => l.note === 'waiting');
    if (waiting.length) {
      const cost = waiting.reduce((s, l) => s + l.youPay, 0);
      out.push(`<li><strong>${name}:</strong> ${waiting.length === 1 ? 'one visit falls' : `${waiting.length} visits fall`} inside a waiting period, so you pay ${money(cost)} for ${waiting.length === 1 ? 'it' : 'them'} in full. See <a href="${SITE}/dental-insurance-waiting-period-guide/" target="_blank" rel="noopener">how waiting periods work</a> or check the Waiting periods tab.</li>`);
    }
    if (r.maxReached) {
      out.push(`<li><strong>${name}:</strong> the plan stops paying at its ${money(Number(plan.annualMax))} annual maximum, which adds ${money(r.overMax)} to your share. Work that can safely wait may be worth moving into the next benefit year. <a href="${SITE}/what-is-annual-maximum-dental-insurance/" target="_blank" rel="noopener">How the annual maximum works</a>.</li>`);
    }
    const diff = r.total - cash;
    if (Math.abs(diff) >= 1) {
      out.push(`<li><strong>${name}</strong> costs ${money(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than paying cash for this year's work.</li>`);
    }
  });
  if (!out.length) return '';
  return `<h3>What stands out</h3><ul>${out.join('')}</ul><p class="more">More on the trade-off: <a href="${SITE}/dental-discount-plan-vs-insurance/" target="_blank" rel="noopener">discount plan vs. insurance</a> and <a href="${SITE}/is-dental-insurance-worth-it/" target="_blank" rel="noopener">is dental insurance worth it?</a></p>`;
}

function breakdownTable(name, r) {
  if (!r.lines.length) return '';
  const rows = r.lines.map((l) => `
    <tr>
      <td>${l.month}</td>
      <td>${esc(l.name)}<span class="cls">${CLASS_LABEL[l.class]}</span>${l.note ? `<span class="tag tag-${l.note}">${NOTE_LABEL[l.note]}</span>` : ''}</td>
      <td class="num">${money(l.fee)}</td>
      <td class="num">${money(l.planPays)}</td>
      <td class="num">${money(l.youPay)}</td>
    </tr>`).join('');
  return `
    <div class="table-wrap">
      <table>
        <caption>${esc(name)}</caption>
        <thead><tr><th scope="col">Mo.</th><th scope="col">Item</th><th scope="col" class="num">Fee</th><th scope="col" class="num">Plan pays</th><th scope="col" class="num">You pay</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><th scope="row" colspan="3">Total at the dentist</th><td class="num">${money(r.planPaid)}</td><td class="num">${money(r.outOfPocket)}</td></tr></tfoot>
      </table>
    </div>`;
}

/* ---------- Waiting period planner ---------- */

const fmtDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

function renderWaiting() {
  const startDate = $('#w-start').value;
  if (!startDate) {
    $('#timeline').innerHTML = '<li>Pick a start date.</li>';
    $('#w-insight').innerHTML = '';
    return;
  }
  const benefitYear = $('#w-year').value;
  const s = waitingSchedule({
    startDate,
    benefitYear,
    waitingMonths: { preventive: 0, basic: Number($('#w-basic').value), major: Number($('#w-major').value) },
  });
  const events = [
    { date: s.coverage.preventive, text: 'Preventive care covered (exams, cleanings, X-rays)' },
    { date: s.coverage.basic, text: 'Basic care covered (fillings, simple extractions, root canals on some plans)' },
    { date: s.coverage.major, text: 'Major care covered (crowns, dentures, bridges, implants if included)' },
    { date: s.firstReset, text: 'Annual maximum and deductible reset', reset: true },
  ].sort((x, y) => x.date.localeCompare(y.date));
  $('#timeline').innerHTML = events.map((e) => `<li class="${e.reset ? 'reset' : ''}"><time datetime="${e.date}">${fmtDate(e.date)}</time><span>${e.text}</span></li>`).join('');

  const notes = [];
  if (s.coverage.basic >= s.firstReset) {
    notes.push(`Until your first reset on ${fmtDate(s.firstReset)}, only preventive care is covered. Annual maximum you don't use by then is lost, unless your plan has a rollover benefit (some carriers offer one).`);
  } else if (s.coverage.major >= s.firstReset) {
    notes.push(`Major care starts after your first reset on ${fmtDate(s.firstReset)}, so in the first benefit year the annual maximum can only go toward preventive and basic care.`);
  }
  if (benefitYear === 'calendar' && s.firstYearMonths < 12) {
    notes.push(`Your first benefit year runs only ${s.firstYearMonths} month${s.firstYearMonths === 1 ? '' : 's'}. Ask the insurer whether the full annual maximum applies to it.`);
  }
  notes.push('Splitting large treatment across the reset date gives you two annual maximums, at the cost of a second deductible. Only do this for work your dentist says can wait.');
  $('#w-insight').innerHTML = `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul><p class="more">Plans that skip the wait: <a href="${SITE}/best-dental-insurance-with-no-waiting-period/" target="_blank" rel="noopener">dental insurance with no waiting period</a>.</p>`;
}

/* ---------- Wiring ---------- */

function update() {
  renderResults();
  history.replaceState(null, '', `#s=${encodeState(state)}`);
}

function setupTabs() {
  const tabs = [...document.querySelectorAll('.tab')];
  const select = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
    });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      select(next);
      next.focus();
    });
  });
  // Deep link: ?tab=waiting opens the waiting period planner.
  if (new URLSearchParams(location.search).get('tab') === 'waiting') select($('#tab-wait'));
}

function setupEmbed() {
  const base = location.href.split('#')[0].split('?')[0];
  $('#embed-code').value = `<iframe src="${base}?embed=1" title="Dental Plan Cost Calculator" width="100%" height="900" style="border:0;max-width:1100px" loading="lazy"></iframe>\n<p style="font-size:14px">Dental cost calculator by <a href="${SITE}/">Dental Coverage Guide</a></p>`;
  $('#embed-copy').addEventListener('click', () => copy($('#embed-code').value, $('#embed-copy'), 'Copy embed code'));
  if (new URLSearchParams(location.search).has('embed')) document.body.classList.add('is-embed');
}

async function copy(text, btn, label) {
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Copy failed: select and copy manually';
  }
  setTimeout(() => { btn.textContent = label; }, 2000);
}

async function init() {
  const res = await fetch('data/procedures.json');
  procedures = (await res.json()).procedures;

  state = readStateFromHash() || defaultState();

  $('#add-procedure').innerHTML = CLASSES.map((c) => `
    <optgroup label="${CLASS_LABEL[c]}">
      ${procedures.filter((p) => p.class === c).map((p) => `<option value="${p.id}">${esc(p.name)} (${money(p.fee)})</option>`).join('')}
    </optgroup>`).join('');

  renderTreatments();
  renderPlans();
  $('#disc-fee').value = state.discount.monthlyFee;
  $('#disc-pct').value = state.discount.discountPct;

  $('#treatments').addEventListener('input', onTreatmentInput);
  $('#treatments').addEventListener('change', onTreatmentInput);
  $('#treatments').addEventListener('click', (e) => {
    const i = e.target.dataset.remove;
    if (i === undefined) return;
    state.treatments.splice(Number(i), 1);
    renderTreatments();
    update();
  });
  $('#add-btn').addEventListener('click', () => {
    const p = procedures.find((x) => x.id === $('#add-procedure').value);
    state.treatments.push({ id: p.id, name: p.name, class: p.class, fee: p.fee, qty: 1, month: 1 });
    renderTreatments();
    update();
  });
  $('#custom-btn').addEventListener('click', () => {
    state.treatments.push({ id: null, name: 'Custom item', class: 'basic', fee: 100, qty: 1, month: 1 });
    renderTreatments();
    update();
    $('#treatments .t-row:last-child .t-name-input')?.select();
  });

  for (const id of ['#plan-a', '#plan-b']) {
    $(id).addEventListener('input', onPlanInput);
    $(id).addEventListener('change', onPlanInput);
  }
  $('#compare-b').addEventListener('change', (e) => {
    state.compareB = e.target.checked;
    $('#plan-b').hidden = !state.compareB;
    update();
  });
  $('#disc-fee').addEventListener('input', (e) => { state.discount.monthlyFee = Number(e.target.value); update(); });
  $('#disc-pct').addEventListener('input', (e) => { state.discount.discountPct = Number(e.target.value); update(); });

  $('#share-btn').addEventListener('click', () => copy(location.href, $('#share-btn'), 'Copy link to this scenario'));
  $('#reset-btn').addEventListener('click', () => {
    state = defaultState();
    renderTreatments();
    renderPlans();
    $('#disc-fee').value = state.discount.monthlyFee;
    $('#disc-pct').value = state.discount.discountPct;
    update();
  });

  // Waiting period planner
  $('#w-start').value = new Date().toISOString().slice(0, 10);
  $('#w-basic').value = state.planA.waitingMonths.basic;
  $('#w-major').value = state.planA.waitingMonths.major;
  for (const id of ['#w-start', '#w-year', '#w-basic', '#w-major']) $(id).addEventListener('input', renderWaiting);

  setupTabs();
  setupEmbed();
  renderResults();
  renderWaiting();
}

init().catch((err) => {
  $('#summary').innerHTML = `<p class="error">The calculator could not load its data file (${esc(err.message)}). If you opened index.html from disk, serve the folder instead: <code>npm run serve</code>.</p>`;
});
