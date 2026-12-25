# Reddit launch posts — Day 1 (2026-12-24)

Canonical calculator (permanent, GitHub Pages — do NOT use the ~1h Vercel tmp link):
https://stevezhaoUS.github.io/etsy-fee-calculator/

Tracked link for r/Etsy:
https://stevezhaoUS.github.io/etsy-fee-calculator/?utm_source=reddit&utm_medium=post&utm_campaign=etsy_launch_7day&utm_content=r_etsy

Tracked link for r/etsysellers (swap utm_content=r_etsysellers).

## r/Etsy — pinned / self-promo post

**Title:** I built a free Etsy profit calculator that stacks *all* the fees — listing, 6.5%, processing, Offsite Ads, shipping cost — plus a break-even price finder

**Body:**

Sellers keep asking "what do I actually keep?" The fee you forget is usually Offsite Ads (15%!) or your shipping cost eating the margin.

Free tool, no signup, no server, no cookies:
https://stevezhaoUS.github.io/etsy-fee-calculator/?utm_source=reddit&utm_medium=post&utm_campaign=etsy_launch_7day&utm_content=r_etsy

It shows every line separately (61 bank countries for payment processing, regulatory fees, Etsy label discounts) and finds the minimum price to hit your target margin (e.g. 30%). Rates live in a public JSON file, so an Etsy fee change is one data edit — and you can check my numbers.

Honest request: if a fee is wrong for your bank country, say so in the comments — I want to fix the table this week. I'm testing whether there's enough demand for a Pro version (multi-SKU / bulk margin planner) before building anything paid, so click the Pro button on the page if that would help.

— not affiliated with Etsy, Inc.

## r/etsysellers — variant (shorter, ask-first tone)

**Title:** What fee do you usually forget when pricing? (built a free stacked-fee calculator to check)

**Body:**

For me it was Offsite Ads at 15% on top of the 6.5% transaction fee. Made a free calculator that stacks listing + transaction + payment processing (61 countries) + Offsite Ads + shipping + product cost into one net profit, and solves for the minimum price at a target margin:

https://stevezhaoUS.github.io/etsy-fee-calculator/?utm_source=reddit&utm_medium=post&utm_campaign=etsy_launch_7day&utm_content=r_etsysellers

Free, no signup. Tell me if a fee looks wrong for your country — rates are in a public JSON file.

## Publish checklist (needs a logged-in Reddit account — not in this environment)

1. Create a Formspree form (formspree.io, free) → paste its endpoint into `ETSY_CONFIG.formspreeEndpoint` in `index.html` → push. Until then leads queue in the browser only.
2. Optional: Plausible (plausible.io) or Cloudflare Web Analytics → set `plausibleDomain` or `cloudflareToken`. Until then the on-page dashboard is per-browser only.
3. Post r/Etsy first, then r/etsysellers 2–3h later (don't cross-post the same minute).
4. Reply to every comment in the first 2 hours. Pin the post if the sub allows it.
5. Each morning: open the page, note Today unique / leads / Pro clicks into `validation-7day.csv`.
