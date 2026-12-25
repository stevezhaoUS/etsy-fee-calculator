const { calculate, findBreakEven, DEFAULT_RATES } = require('./app.js');
const assert = require('node:assert');
const base = { price: 49.99, shippingCharged: 5.95, shippingCost: 4.50, productCost: 12.00, salesTax: 0, country: 'US', listingPerSale: true, offsite: true, over10k: false, currencyConversion: false, etsyAdsPct: 0 };
// Hand-checked: order 55.94; txn 3.64; processing 1.93; listing 0.20; offsite 8.39; ship 4.50; product 12.00 => net 25.28
const r = calculate(base);
assert.strictEqual(r.netProfit, 25.28, `net ${r.netProfit}`);
assert.strictEqual(r.lines[1].amount, -3.64); assert.strictEqual(r.lines[2].amount, -1.93);
const noOffsite = calculate({ ...base, offsite: false });
assert.strictEqual(noOffsite.netProfit, 33.67);
const over10k = calculate({ ...base, over10k: true }); // 12% = 6.71 vs 8.39
assert.strictEqual(over10k.netProfit, 26.96);
const cap = calculate({ ...base, price: 1000, shippingCharged: 0 }); // offsite capped at 100
assert.ok(cap.lines.find(l => l.label.includes('Offsite')).amount === -100);
const be = findBreakEven(base, DEFAULT_RATES, 30);
assert.ok(calculate({ ...base, price: be }).marginPct >= 30 - 0.01, `breakeven margin at ${be}`);
assert.ok(calculate({ ...base, price: be - 0.1 }).marginPct < 30 || Math.abs(be) < 0.1);
// --- rates.json v2 ---
const rates = require('./rates.json');
assert.strictEqual(rates.version, '2026-12-24-v2');
assert.strictEqual(rates.checked_date, '2026-12-24');
assert.strictEqual(Object.keys(rates.payment_processing_by_country).length, 61);
// CA domestic 3%+0.25 vs international 4%+0.25 on 55.94+0 tax: 1.93 vs 2.49
const caDom = calculate({ ...base, country: 'CA', orderType: 'domestic', offsite: false, listingPerSale: false }, rates);
const caInt = calculate({ ...base, country: 'CA', orderType: 'international', offsite: false, listingPerSale: false }, rates);
assert.strictEqual(caDom.lines[2].amount, -1.93); assert.strictEqual(caInt.lines[2].amount, -2.49);
// DE/EUR 4%+0.30: 55.94*4%+0.30 = 2.54 ; GB 4%+0.20 = 2.44
assert.strictEqual(calculate({ ...base, country: 'DE', offsite: false, listingPerSale: false }, rates).lines[2].amount, -2.54);
assert.strictEqual(calculate({ ...base, country: 'GB', offsite: false, listingPerSale: false }, rates).lines[2].amount, -2.44);
// FR regulatory 1.14% of 55.94 = 0.64, present only for FR
const fr = calculate({ ...base, country: 'FR', offsite: false, listingPerSale: false }, rates);
assert.ok(fr.lines.some(l => l.label.includes('Regulatory') && l.amount === -0.64), JSON.stringify(fr.lines));
assert.ok(!calculate({ ...base, country: 'US', offsite: false, listingPerSale: false }, rates).lines.some(l => l.label.includes('Regulatory')));
// giftWrap joins the order base: 55.94 + 5.00 = 60.94 -> txn 3.96 (was 3.64)
const gw = calculate({ ...base, giftWrap: 5 }, rates);
assert.strictEqual(Math.round(gw.orderBase * 100) / 100, 60.94); assert.strictEqual(gw.lines[1].amount, -3.96);
// USPS label: retail 10.00 at 30% => shipping cost 7.00 (replaces shippingCost 4.50)
const lab = calculate({ ...base, offsite: false, listingPerSale: false, useEtsyLabel: true, retailShippingCost: 10, shippingCarrier: 'USPS', shippingCost: 99 }, rates);
assert.strictEqual(lab.lines.find(l => l.label === 'Shipping cost').amount, -7.00);
// UPS has no single % => shippingCost used as-is
const ups = calculate({ ...base, offsite: false, listingPerSale: false, useEtsyLabel: true, retailShippingCost: 10, shippingCarrier: 'UPS', shippingCost: 4.50 }, rates);
assert.strictEqual(ups.lines.find(l => l.label === 'Shipping cost').amount, -4.50);
// Monthly fixed cost amortised: $10 / 50 sales = 0.20 per sale
const mf = calculate({ ...base, offsite: false, listingPerSale: false, monthlyFixedCost: 10, expectedSalesPerMonth: 50 }, rates);
assert.strictEqual(mf.lines.find(l => l.label === 'Monthly fixed cost per sale').amount, -0.20);
console.log('PASS net=25.28 noOffsite=33.67 over10k=26.96 breakeven(30%)=', be, '| v2: 61 countries, CA dom/intl, DE/GB, FR regulatory, giftWrap, USPS label, monthly amortisation');
