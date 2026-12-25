# Etsy Fee & Profit Calculator — free 7-day validation

Pure-frontend, $0, no server, no Pro yet.

## Files
- `index.html` — landing + calculator + lead hook + local 7-day dashboard
- `app.js` — calculation core (unit-tested) + browser wiring
- `rates.json` — **all fee rates live here**. To adjust for an Etsy price change, edit this file only.
- `test.js` — `node test.js` (hand-checked example: $49.99 + $5.95 shipping → net $25.28 with Offsite Ads)

## Deploy (one command, needs a push approval)
```bash
git init -b main && git add -A && git commit -m "Etsy fee & profit calculator"
gh repo create stevezhaoUS/etsy-fee-calculator --public --source=. --push
gh api repos/stevezhaoUS/etsy-fee-calculator/pages -X POST -f build_type=legacy
# URL: https://stevezhaoUS.github.io/etsy-fee-calculator/
```
Alternative: Cloudflare Pages / Vercel — drag this folder in, framework preset: None.

## 7-day Go / No-go
- **Go:** ≥300 unique visitors in 7 days AND (lead rate ≥5% OR Pro-hook click ≥10%)
- **No-go:** change title / niche and re-test once. Do not build Pro.
- The in-page dashboard counts this browser only. For cross-device counts add Cloudflare Web Analytics or Plausible, then fill `validation-7day.csv` daily.

## Rates (verified 2026-12-24, Etsy Help + etsy.com/legal/fees)
Listing $0.20 · Transaction 6.5% (item + shipping charged) · US payment processing 3% + $0.25 · Offsite Ads 15% (12% after $10k/365d, cap $100) · Currency conversion 2.5%.
