// Pure calculation core (unit-testable in Node) + browser wiring.
// Source of truth is rates.json (fetched in the browser); DEFAULT_RATES is a
// US-only fallback for Node tests / offline use. See rates.json "formulas".
const DEFAULT_RATES = {
  listing_fee_per_listing: 0.20, transaction_fee_pct: 6.5,
  payment_processing_pct: 3.0, payment_processing_fixed: 0.25,
  offsite_ads_pct: 15.0, offsite_ads_pct_after_10k_trailing_365d: 12.0,
  offsite_ads_cap_per_order: 100.0, currency_conversion_pct: 2.5,
  payment_processing_by_country: {
    US: { currency: 'USD', domestic: { pct: 3.0, fixed: 0.25 }, international: null }
  },
  regulatory_operating_fee_pct_by_country: {},
  shipping_labels: {}
};
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

// Accept both the v2 shape ({domestic, international}) and the old flat {pct, fixed}.
function processingRate(countryEntry, isInternational, fallback) {
  if (!countryEntry) return fallback;
  if (countryEntry.domestic) {
    const r = (isInternational && countryEntry.international) ? countryEntry.international : countryEntry.domestic;
    return r;
  }
  return { pct: countryEntry.pct, fixed: countryEntry.fixed };
}

function calculate(input, rates = DEFAULT_RATES) {
  const price = Math.max(0, +input.price || 0);
  const shippingCharged = Math.max(0, +input.shippingCharged || 0);
  const giftWrap = Math.max(0, +input.giftWrap || 0);
  const salesTax = Math.max(0, +input.salesTax || 0);
  const orderBase = price + shippingCharged + giftWrap;      // transaction / Offsite / conversion base
  const processingBase = orderBase + salesTax;               // payment processing base
  const d = rates.defaults || rates;                         // v2 nests rates under .defaults
  const countryEntry = rates.payment_processing_by_country?.[input.country];
  const country = processingRate(countryEntry, input.orderType === 'international',
    { pct: d.payment_processing_pct ?? 3.0, fixed: d.payment_processing_fixed ?? 0.25 });
  const lines = [
    { label: 'Gross (item + shipping charged + gift wrap)', amount: round2(orderBase) },
    { label: 'Transaction fee', amount: -round2(orderBase * (d.transaction_fee_pct ?? 6.5) / 100) },
    { label: 'Payment processing', amount: -round2(processingBase * country.pct / 100 + country.fixed) }
  ];
  const regPct = rates.regulatory_operating_fee_pct_by_country?.[input.country];
  if (regPct > 0) lines.push({ label: `Regulatory operating fee (${regPct}%)`, amount: -round2(orderBase * regPct / 100) });
  if (input.listingPerSale) lines.push({ label: 'Listing fee (renewal)', amount: -round2(d.listing_fee_per_listing ?? 0.20) });
  if (input.offsite) {
    const pct = input.over10k ? (d.offsite_ads_pct_after_10k_trailing_365d ?? 12.0) : (d.offsite_ads_pct ?? 15.0);
    const cap = d.offsite_ads_cap_per_order_usd ?? d.offsite_ads_cap_per_order ?? 100.0;
    lines.push({ label: `Offsite Ads (${pct}%, cap $${cap})`, amount: -round2(Math.min(orderBase * pct / 100, cap)) });
  }
  if (input.currencyConversion) lines.push({ label: 'Currency conversion', amount: -round2(orderBase * (d.currency_conversion_pct ?? 2.5) / 100) });
  if (+input.etsyAdsPct > 0) lines.push({ label: `Etsy Ads (${input.etsyAdsPct}%)`, amount: -round2(orderBase * +input.etsyAdsPct / 100) });
  // Shipping cost: Etsy label discount only when a retail price + carrier with a published max % is given.
  let shippingCost = Math.max(0, +input.shippingCost || 0);
  const label = rates.shipping_labels?.[input.shippingCarrier];
  if (input.useEtsyLabel && +input.retailShippingCost > 0 && label && label.max_discount_pct_off_retail != null) {
    shippingCost = +input.retailShippingCost * (1 - label.max_discount_pct_off_retail / 100);
  }
  lines.push(
    { label: 'Shipping cost', amount: -round2(shippingCost) },
    { label: 'Product / materials cost', amount: -round2(Math.max(0, +input.productCost || 0)) }
  );
  if (+input.monthlyFixedCost > 0 && +input.expectedSalesPerMonth > 0) {
    lines.push({ label: 'Monthly fixed cost per sale', amount: -round2(+input.monthlyFixedCost / +input.expectedSalesPerMonth) });
  }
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
  function populateCountries(j) {
    const sel = document.getElementById('country'); if (!sel || !j.payment_processing_by_country) return;
    const prev = sel.value;
    sel.innerHTML = Object.entries(j.payment_processing_by_country).map(([code, e]) => {
      const r = e.domestic || e; const ri = e.international || r;
      const label = e.name ? `${code} — ${e.name}` : code;
      const detail = e.international ? `dom ${r.pct}% + ${r.fixed} ${e.currency} / intl ${ri.pct}% + ${ri.fixed} ${e.currency}` : `${r.pct}% + ${r.fixed} ${e.currency}`;
      return `<option value="${code}">${label} — ${detail}</option>`;
    }).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
  }
  fetch('rates.json').then(r => r.ok ? r.json() : Promise.reject()).then(j => { if (j && j.defaults) RATES = j; populateCountries(j); const v = document.getElementById('rates-version'); if (v) v.textContent = `rates.json v${j.version || '?'} (checked ${j.checked_date || '?'})`; recalc(); }).catch(() => recalc());

  const $ = id => document.getElementById(id);
  const num = id => parseFloat($(id).value) || 0;
  const readInput = () => ({ price: num('price'), shippingCharged: num('shippingCharged'), giftWrap: num('giftWrap'), shippingCost: num('shippingCost'), retailShippingCost: num('retailShippingCost'), shippingCarrier: $('shippingCarrier').value, useEtsyLabel: $('useEtsyLabel').checked, productCost: num('productCost'), salesTax: num('salesTax'), country: $('country').value, orderType: $('orderType').value, listingPerSale: $('listingPerSale').checked, offsite: $('offsite').checked, over10k: $('over10k').checked, currencyConversion: $('currencyConversion').checked, etsyAdsPct: num('etsyAdsPct'), monthlyFixedCost: num('monthlyFixedCost'), expectedSalesPerMonth: num('expectedSalesPerMonth') });
  const money = n => (n < 0 ? '−$' : '$') + Math.abs(n).toFixed(2);

  // Analytics: persistent visitor id + one visit per visitor per UTC day.
  // Local events are the always-on source of truth for this browser; Plausible /
  // Cloudflare (if configured in ETSY_CONFIG) give cross-device counts.
  const CFG = window.ETSY_CONFIG || {};
  const KEY = 'etsyCalcEventsV1';
  const VID_KEY = 'etsyCalcVisitorId', LAST_VISIT_KEY = 'etsyCalcLastVisitDay', LEAD_QUEUE_KEY = 'etsyCalcLeadQueue';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } };
  const save = e => localStorage.setItem(KEY, JSON.stringify(e));
  const getVisitorId = () => {
    let id = localStorage.getItem(VID_KEY);
    if (!id) { id = 'v_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem(VID_KEY, id); }
    return id;
  };
  const utm = () => { const q = new URLSearchParams(location.search); return { utm_source: q.get('utm_source') || '', utm_medium: q.get('utm_medium') || '', utm_campaign: q.get('utm_campaign') || '', utm_content: q.get('utm_content') || '', referrer: document.referrer || '' }; };
  const track = type => {
    const e = load();
    e.push({ ts: new Date().toISOString(), day: new Date().toISOString().slice(0, 10), type, visitor: getVisitorId(), ...utm() });
    save(e);
    if (typeof window.plausible === 'function') window.plausible(type, { props: { source: document.referrer || 'direct' } });
    renderKpis();
  };
  const uniqVisitors = evts => new Set(evts.filter(x => x.type === 'visit').map(x => x.visitor)).size;
  const rate = (n, d) => d ? (n / d * 100).toFixed(1) + '%' : '—';
  const renderKpis = () => {
    const e = load(), today = new Date().toISOString().slice(0, 10);
    const t = e.filter(x => x.day === today);
    const tu = uniqVisitors(t);
    $('kpiTodayVisitors').textContent = tu;
    $('kpiTodayLeads').textContent = t.filter(x => x.type === 'lead').length;
    $('kpiTodayPro').textContent = t.filter(x => x.type === 'pro_hook' || x.type === 'pro_notify').length;
    $('kpiTodayLeadRate').textContent = rate(t.filter(x => x.type === 'lead').length, tu);
    const uniq = uniqVisitors(e);
    $('kpiVisitors').textContent = uniq; $('kpiEvents').textContent = e.length;
    $('kpiLeadRate').textContent = rate(e.filter(x => x.type === 'lead').length, uniq);
    $('kpiProRate').textContent = rate(e.filter(x => x.type === 'pro_hook' || x.type === 'pro_notify').length, uniq);
    const parts = [];
    parts.push(CFG.plausibleDomain ? 'Plausible: ' + CFG.plausibleDomain : 'Plausible: not set');
    parts.push(CFG.cloudflareToken ? 'Cloudflare Web Analytics: on' : 'Cloudflare: not set');
    parts.push(CFG.formspreeEndpoint ? 'Lead form: ' + CFG.formspreeEndpoint : 'Lead form: local queue only (set formspreeEndpoint)');
    $('configStatus').textContent = 'Config — ' + parts.join(' · ') + '. Local panel above is today/all-time for this browser.';
  };
  const initAnalyticsSnippets = () => {
    if (CFG.plausibleDomain && !document.querySelector('script[data-plausible]')) {
      const s = document.createElement('script'); s.defer = true; s.dataset.plausible = '1';
      s.src = 'https://plausible.io/js/script.js'; s.dataset.domain = CFG.plausibleDomain; document.head.appendChild(s);
    }
    if (CFG.cloudflareToken && !document.querySelector('script[data-cf-beacon]')) {
      const s = document.createElement('script'); s.defer = true; s.dataset.cfBeacon = '1';
      s.src = 'https://static.cloudflareinsights.com/beacon.min.js'; s.dataset.token = CFG.cloudflareToken; document.head.appendChild(s);
    }
  };

  function recalc() {
    const input = readInput(); const r = calculate(input, RATES);
    const np = $('netProfit'); np.textContent = money(r.netProfit); np.className = 'result ' + (r.netProfit >= 0 ? 'pos' : 'neg');
    $('marginLine').textContent = `Net margin: ${r.marginPct}% on ${money(r.orderBase)} gross (item + shipping charged)`;
    $('breakdown').querySelector('tbody').innerHTML = r.lines.map(l => `<tr><td>${l.label}</td><td>${money(l.amount)}</td></tr>`).join('') + `<tr><th>Net profit</th><th>${money(r.netProfit)}</th></tr>`;
    const target = num('targetMargin'); if (target > 0 && target < 100) $('breakeven').textContent = `Break-even finder: charge at least ${money(findBreakEven(input, RATES, target))} for the item to hit ${target}% net margin (shipping charged held at ${money(input.shippingCharged)}).`;
  }
  $('calc').addEventListener('submit', e => { e.preventDefault(); recalc(); track('calculate'); });
  $('proHook').addEventListener('click', () => { track('pro_hook'); $('proTeaser').hidden = false; $('proNote').textContent = 'Pro hook counted — preview revealed below.'; });
  $('proNotify').addEventListener('click', () => { track('pro_notify'); $('proNote').textContent = 'Pro interest noted. Leave your email below and we will tell you at launch.'; document.getElementById('leadForm').scrollIntoView?.({ behavior: 'smooth' }); });
  $('leadForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('email').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { $('leadMsg').textContent = 'Please enter a valid email.'; return; }
    const payload = { email, ts: new Date().toISOString(), visitor: getVisitorId(), ...utm() };
    if (CFG.formspreeEndpoint) {
      try {
        const r = await fetch(CFG.formspreeEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email, _replyto: email, source: payload.utm_source || 'direct', campaign: payload.utm_campaign || '' }) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        $('leadMsg').textContent = 'Sent — thank you, ' + email + '. Fee-change alerts are on.';
      } catch { $('leadMsg').textContent = 'Send failed (check connection) — saved locally instead: ' + email; queueLead(payload); }
    } else {
      queueLead(payload);
      $('leadMsg').textContent = 'Saved locally: ' + email + ' (add a Formspree endpoint in ETSY_CONFIG for cross-device capture).';
    }
    track('lead');
  });
  function queueLead(payload) { try { const q = JSON.parse(localStorage.getItem(LEAD_QUEUE_KEY)) || []; q.push(payload); localStorage.setItem(LEAD_QUEUE_KEY, JSON.stringify(q)); } catch {} }
  $('exportCsv').addEventListener('click', () => { const rows = [['ts', 'day', 'type', 'visitor', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer'], ...load().map(e => [e.ts, e.day || '', e.type, e.visitor, e.utm_source || '', e.utm_medium || '', e.utm_campaign || '', e.utm_content || '', e.referrer || ''])]; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n')], { type: 'text/csv' })); a.download = 'etsy-calc-7day.csv'; a.click(); });
  $('resetData').addEventListener('click', () => { localStorage.removeItem(KEY); localStorage.removeItem(VID_KEY); localStorage.removeItem(LAST_VISIT_KEY); localStorage.removeItem(LEAD_QUEUE_KEY); renderKpis(); });
  initAnalyticsSnippets();
  // One visit per visitor per UTC day (reloads / tab reopens do not inflate uniques).
  if (localStorage.getItem(LAST_VISIT_KEY) !== new Date().toISOString().slice(0, 10)) { localStorage.setItem(LAST_VISIT_KEY, new Date().toISOString().slice(0, 10)); track('visit'); } else { renderKpis(); }
  recalc();
}
