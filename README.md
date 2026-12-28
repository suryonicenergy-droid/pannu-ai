# PANNU AI

**Your Vision. Powered by AI.**

PANNU AI is an independent AI workspace with three product areas:

1. AI Assistant
2. Creative Studio
3. Website Builder

## Live website

https://suryonicenergy-droid.github.io/pannu-ai/

## Current modules

- `index.html` — main website and product demos
- `business-agent.html` — business service overview and customer enquiry intake
- `opportunity-finder.html` — free-first public search launcher for freelance jobs and potential customers, plus an admin-only Supabase cloud prospect tracker and CSV export
- `admin.html` — admin enquiry/order dashboard
- `agent-control.html` — admin activity, proposals and AI operations chat
- `backend/supabase/` — database schema and supporting Edge Function sources; `supabase/functions/agent-worker/` is the canonical version-controlled source for the scheduled task worker
- `privacy.html`, `terms.html` — public policy pages

## Opportunity Finder: honest capability limits

The Opportunity Finder builds search links for public websites such as Google Search, Google Maps, Upwork, Freelancer and LinkedIn Jobs. The admin reviews results manually and may save prospects in the current browser and export a CSV.

It does **not** scrape listings, access private accounts, submit bids, send outreach, accept work, or guarantee earnings. Marketplace rules and fees apply. Do not automate contact or commitments without approved, compliant integrations and admin review.

## Security and cost

- Keep Gemini and other provider keys only in Supabase Edge Function secrets.
- Never commit service-role keys, passwords, OTPs or private customer data.
- Keep the project on free tiers unless the owner explicitly approves a paid service.
- Free services have usage limits and may change their terms.
- Customer outreach, publishing, payments and other high-impact actions require admin approval.

## Hosting

GitHub Pages from the `main` branch, root folder.

## Agent reliability and release workflow

- Opportunity research now canonicalizes result URLs, removes common tracking parameters, de-duplicates repeated titles/links, and labels source provenance. Domain/platform labels are not treated as proof that an individual listing is genuine or still open; owner verification remains required.
- The task worker guards result commits against status changes and allows one automatic retry only for the read-only website, business-growth and opportunity-research review task types. Other stale tasks are moved to owner review; customer contact, bids, payments and deployments are never retried.
- `scripts/mobile-smoke.mjs` runs Chromium browser checks at narrow mobile widths and a desktop width. This is simulated viewport automation, not a physical Android-device test.
- `.github/workflows/site-quality.yml` runs static and browser checks on main pushes and pull requests.
- `.github/workflows/production-pages.yml` provides a manual production deployment path. It requires an explicit confirmation input and a reviewed `main` branch; pushes do not automatically publish the live site.
- The Supabase worker source must be deployed separately after the code is reviewed and tested. WhatsApp Meta remains intentionally deferred.
