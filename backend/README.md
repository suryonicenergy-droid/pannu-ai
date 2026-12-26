# PANNU AI backend foundation

This folder is a secure starter for a dedicated PANNU AI backend. It is not deployed yet.

## Free-first architecture

- GitHub Pages: public website.
- Supabase Free: database, admin authentication and server-side Edge Functions. Current published free limits include a 500 MB database, 1 GB file storage and 50,000 monthly active users; free projects can pause after a week of inactivity. Check the live plan before production use: https://supabase.com/pricing
- Edge Function: public lead intake. The service-role secret stays on the server.
- Later: AI provider connection and payment gateway, only after customer revenue or explicit budget approval.

Cloudflare Workers Free is another option for lightweight API workloads; published free limits currently include 100,000 requests/day and 10 ms CPU per request. We are not enabling a second platform now: https://www.cloudflare.com/plans/developer-platform-pricing/

## Important separation

Create a NEW Supabase project named PANNU AI. Do not reuse SURYONIC ENERGY or CKT ENTERPRISES projects.

## Setup checklist (owner action required)

1. Create a Supabase account/project at https://supabase.com/dashboard using your own email. Choose the Free plan. Do not share passwords or OTPs in ChatGPT.
2. Open the new project's SQL Editor and run the complete contents of `supabase/schema.sql`.
3. In Authentication, create your own admin user with your email and a strong password.
4. In SQL Editor, run the following after replacing the email with the exact email used for that admin account:

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'YOUR-ADMIN-EMAIL';
```

5. Deploy `supabase/functions/lead-intake/index.ts` as an Edge Function named `lead-intake`. Set the Edge Function secret `PANNU_ALLOWED_ORIGIN` to `https://suryonicenergy-droid.github.io`. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions.
6. Add only the project's public URL and publishable/anon key to the website configuration when we connect the form. Never expose the service-role key.
7. Test with a dummy enquiry before collecting real customer data.

## What is not active

- No customer form is connected to this database yet.
- No AI model is connected. A model API key may have a free tier or usage charges; never assume unlimited free access.
- No payment gateway or bank settlement is connected.
- No automatic job scraping, marketplace bidding or unsolicited customer messaging.

## Payments later

For India, a payment provider account must be opened and KYC-approved by the owner. Razorpay's official onboarding guide describes business details, KYC and bank verification; settlements go to the verified bank account after activation: https://razorpay.com/docs/payments/set-up
Do not put payment secret keys or bank details in public files. Payment confirmation must be verified server-side using provider webhooks before an order is marked paid.

## Data protection

Collect only information needed to reply to a project enquiry. Do not collect Aadhaar, PAN, bank account numbers, passwords or OTPs through this public lead form. Publish the privacy notice before enabling real customer intake.

## Connect the admin AI brain (free-first)

The secure admin chat function is at `supabase/functions/agent-chat/index.ts`.

1. Create an API key at https://aistudio.google.com/apikey using your Google account. Choose a project on Google's **Free tier**. Do not link billing or add a payment method. Free models have changing request limits; check https://ai.google.dev/gemini-api/docs/billing and your AI Studio rate-limit page.
2. In Supabase → Edge Functions → Secrets, add `GEMINI_API_KEY` with the key. Never put this key in GitHub, website HTML/JS, or a message to ChatGPT.
3. Open Supabase → Edge Functions → Deploy a new function → Via Editor. Name it exactly `agent-chat`.
4. Copy the complete code from https://github.com/suryonicenergy-droid/pannu-ai/blob/main/backend/supabase/functions/agent-chat/index.ts into the editor and Deploy. Keep **Verify JWT** enabled; the function only serves signed-in PANNU AI admins.
5. Open https://suryonicenergy-droid.github.io/pannu-ai/agent-control.html, sign in, and ask a test question such as `आज कितनी enquiries आई हैं?`.

The function reads recent PANNU AI enquiries, orders, activity and proposals, sends that limited context to Gemini, and records the admin question/answer. Free-tier quotas can be exhausted or changed by Google. If the key is missing or quota is reached, the UI will show an error. This chat can analyze and suggest; it cannot publish code, contact customers, or handle payments.


## Multi-AI admin chat: Gemini + Claude

The secure `agent-chat` Edge Function supports a provider selector in Agent Control.

- **Gemini:** set `GEMINI_API_KEY` in Supabase Edge Function Secrets. Google AI Studio may offer a limited free tier; quotas and model availability can change.
- **Claude:** set `ANTHROPIC_API_KEY` in Supabase Edge Function Secrets only if you explicitly approve Anthropic API charges. Claude app free access does not mean API calls are free. The integration uses `claude-haiku-5-5`.
- Never paste either key into GitHub, browser code, or ChatGPT.
- After updating the Edge Function, redeploy `agent-chat` in Supabase. Keep Verify JWT enabled.
- This code does not enable billing or add a payment method. Claude shows a setup message until its key is added.
