// Pure calculation core (unit-testable in Node) + browser wiring.
const DEFAULT_RATES = {
  listing_fee_per_listing: 0.20, transaction_fee_pct: 6.5,
  payment_processing_pct: 3.0, payment_processing_fixed: 0.25,
  offsite_ads_pct: 15.0, offsite_ads_pct_after_10k_trailing_365d: 12.0,
  offsite_ads_cap_per_order: 100.0, currency_conversion_pct: 2.5,
  payment_processing_by_country: {
    US: { pct: 3.0, fixed: 0.25 }, GB: { pct: 4.0, fixed: 0.20 },
    CA: { pct: 3.0, fixed: 0.30 }, AU: { pct: 3.0, fixed: 0.30 }
  }
};
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

function calculate(input, rates = DEFAULT_RATES) {
  const price = Math.max(0, +input.price || 0);
  const shippingCharged = Math.max(0, +input.shippingCharged || 0);
  const salesTax = Math.max(0, +input.salesTax || 0);
  const orderBase = price + shippingCharged;                 // transaction fee base
  const processingBase = orderBase + salesTax;               // payment processing base
  const country = rates.payment_processing_by_country?.[input.country] || { pct: rates.payment_processing_pct, fixed: rates.payment_processing_fixed };
  const lines = [
    { label: 'Gross (item + shipping charged)', amount: round2(orderBase) },
    { label: 'Transaction fee', amount: -round2(orderBase * rates.transaction_fee_pct / 100) },
    { label: 'Payment processing', amount: -round2(processingBase * country.pct / 100 + country.fixed) }
  ];
  if (input.listingPerSale) lines.push({ label: 'Listing fee (renewal)', amount: -round2(rates.listing_fee_per_listing) });
  if (input.offsite) {
    const pct = input.over10k ? rates.offsite_ads_pct_after_10k_trailing_365d : rates.offsite_ads_pct;
    lines.push({ label: `Offsite Ads (${pct}%, cap $${rates.offsite_ads_cap_per_order})`, amount: -round2(Math.min(orderBase * pct / 100, rates.offsite_ads_cap_per_order)) });
  }
  if (input.currencyConversion) lines.push({ label: 'Currency conversion', amount: -round2(orderBase * rates.currency_conversion_pct / 100) });
  if (+input.etsyAdsPct > 0) lines.push({ label: `Etsy Ads (${input.etsyAdsPct}%)`, amount: -round2(orderBase * +input.etsyAdsPct / 100) });
  lines.push(
    { label: 'Shipping cost', amount: -round2(Math.max(0, +input.shippingCost || 0)) },
    { label: 'Product / materials cost', amount: -round2(Math.max(0, +input.productCost || 0)) }
  );
  const netProfit = round2(lines.reduce((s, l) => s + l.amount, 0));
  return { lines, netProfit, marginPct: orderBase > 0 ? round2(netProfit / orderBase * 100) : 0, orderBase };
}

// Find smallest item price (shipping charged fixed) achieving target margin % of (price+shipping).
function findBreakEven(input, rates, targetMarginPct) {
  let lo = 0, hi = Math.max(100, (+input.price || 0) * 4 + 100);
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const r = calculate({ ...input, price: mid }, rates);
    if (r.marginPct < targetMarginPct) lo = mid; else hi = mid;
  }
  return round2(hi);
}

if (typeof module !== 'undefined') module.exports = { calculate, findBreakEven, DEFAULT_RATES };

/* ---------- browser wiring ---------- */
if (typeof document !== 'undefined') {
  let RATES = DEFAULT_RATES;
  fetch('rates.json').then(r => r.ok ? r.json() : Promise.reject()).then(j => { RATES = { ...DEFAULT_RATES, ...j.defaults, payment_processing_by_country: j.payment_processing_by_country || DEFAULT_RATES.payment_processing_by_country }; const v = document.getElementById('rates-version'); if (v) v.textContent = `rates.json v${j.version || '?'}`; recalc(); }).catch(() => recalc());

  const $ = id => document.getElementById(id);
  const num = id => parseFloat($(id).value) || 0;
  const readInput = () => ({ price: num('price'), shippingCharged: num('shippingCharged'), shippingCost: num('shippingCost'), productCost: num('productCost'), salesTax: num('salesTax'), country: $('country').value, listingPerSale: $('listingPerSale').checked, offsite: $('offsite').checked, over10k: $('over10k').checked, currencyConversion: $('currencyConversion').checked, etsyAdsPct: num('etsyAdsPct') });
  const money = n => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);

  // local-only analytics
  const KEY = 'etsyCalcEventsV1';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } };
  const save = e => localStorage.setItem(KEY, JSON.stringify(e));
  const track = type => { const e = load(); e.push({ ts: new Date().toISOString(), type, visitor: sessionStorage.getItem('etsyCalcVisitor') || (sessionStorage.setItem('etsyCalcVisitor', Math.random().toString(36).slice(2)), sessionStorage.getItem('etsyCalcVisitor')) }); save(e); renderKpis(); };
  const renderKpis = () => {
    const e = load(); const uniq = new Set(e.filter(x => x.type === 'visit').map(x => x.visitor)).size || (e.length ? 1 : 0);
    const leads = e.filter(x => x.type === 'lead').length, pro = e.filter(x => x.type === 'pro_hook').length;
    $('kpiVisitors').textContent = uniq; $('kpiEvents').textContent = e.length;
    $('kpiLeadRate').textContent = uniq ? (leads / uniq * 100).toFixed(1) + '%' : '—';
    $('kpiProRate').textContent = uniq ? (pro / uniq * 100).toFixed(1) + '%' : '—';
  };

  function recalc() {
    const input = readInput(); const r = calculate(input, RATES);
    const np = $('netProfit'); np.textContent = money(r.netProfit); np.className = 'result ' + (r.netProfit >= 0 ? 'pos' : 'neg');
    $('marginLine').textContent = `Net margin: ${r.marginPct}% on ${money(r.orderBase)} gross (item + shipping charged)`;
    $('breakdown').querySelector('tbody').innerHTML = r.lines.map(l => `<tr><td>${l.label}</td><td>${money(l.amount)}</td></tr>`).join('') + `<tr><th>Net profit</th><th>${money(r.netProfit)}</th></tr>`;
    const target = num('targetMargin'); if (target > 0 && target < 100) $('breakeven').textContent = `Break-even finder: charge at least ${money(findBreakEven(input, RATES, target))} for the item to hit ${target}% net margin (shipping charged held at ${money(input.shippingCharged)}).`;
  }
  $('calc').addEventListener('submit', e => { e.preventDefault(); recalc(); track('calculate'); });
  $('proHook').addEventListener('click', () => { track('pro_hook'); $('proNote').textContent = 'Noted — Pro hook click counted. (This is a validation hook; no checkout yet.)'; });
  $('leadForm').addEventListener('submit', e => { e.preventDefault(); track('lead'); $('leadMsg').textContent = `Saved in this browser: ${$('email').value}. In production this posts to your email provider.`; });
  $('exportCsv').addEventListener('click', () => { const rows = [['ts', 'type', 'visitor'], ...load().map(e => [e.ts, e.type, e.visitor])]; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' })); a.download = 'etsy-calc-7day.csv'; a.click(); });
  $('resetData').addEventListener('click', () => { localStorage.removeItem(KEY); sessionStorage.removeItem('etsyCalcVisitor'); renderKpis(); });
  track('visit'); recalc(); renderKpis();
}
