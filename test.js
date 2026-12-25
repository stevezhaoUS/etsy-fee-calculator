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
console.log('PASS net=25.28 noOffsite=33.67 over10k=26.96 breakeven(30%)=', be);
