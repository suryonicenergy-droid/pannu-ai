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


## Opportunity Finder: private cloud prospect records

The public Opportunity Finder search buttons open public search pages only. To save reviewed prospects permanently in the PANNU AI database:

1. Open the dedicated PANNU AI Supabase project (not SURYONIC or CKT).
2. Open SQL Editor.
3. Copy and run the complete SQL from `supabase/opportunity-finder.sql`: https://github.com/suryonicenergy-droid/pannu-ai/blob/main/backend/supabase/opportunity-finder.sql
4. Open https://suryonicenergy-droid.github.io/pannu-ai/opportunity-finder.html.
5. Sign in using the same PANNU AI admin email and password already authorized in `public.admin_users`.
6. Save a test prospect with dummy/non-sensitive details, then refresh the page. It should still be present after refresh.
7. If you previously saved prospects on this browser before cloud storage was added, use **Import old device records** after signing in. The local copy is removed only after Supabase confirms the import.

The `opportunities` table has Row Level Security enabled. Only authenticated users recognized by `public.is_pannu_admin()` can read or manage records. The page uses only the public publishable key; never add the service-role key to it. CSV export is available after sign-in.

This feature stores prospects you manually review. It does not automatically scrape search engines, contact businesses, bid on jobs or guarantee work. Ask for admin approval before any outreach, bid, payment or commitment.


## Agent Center: outreach approval and work queue

The private Agent Center is available at:
https://suryonicenergy-droid.github.io/pannu-ai/agent-center.html

The dedicated PANNU AI Supabase project now has three admin-only workflow tables:
- `agent_runs`: research run history and results.
- `agent_outreach`: customer outreach drafts, admin approval state and manually recorded replies.
- `agent_work_queue`: customer scope, admin-approved pricing and delivery workflow.

All three tables have Row Level Security enabled and are restricted to PANNU AI admins. The Agent Center is linked from the main navigation and Admin page. The `agent-chat` Edge Function has been redeployed (version 7) and can now read saved opportunities, outreach drafts, work queue items and agent run history.

**Current limitation:** the Agent Center is a secure workflow manager, not yet a fully autonomous prospecting/sales worker. It does not run background web searches or send customer messages automatically. The email/WhatsApp buttons open the prepared message for the admin to review and send manually. A compliant search provider, scheduled server-side runner, verified sender identity, WhatsApp Business Platform setup and owner notification channel must be configured before unattended prospecting or messaging can be activated. Never bypass platform rules or send unsolicited bulk messages. Do not promise a fixed number of orders per day.


## WhatsApp Cloud API (optional activation)

The PANNU AI backend now includes:
- `whatsapp-send`: admin-JWT protected sender. It only sends an already approved WhatsApp outreach draft when explicit customer opt-in is recorded.
- `whatsapp-webhook`: Meta signature-verified webhook for inbound messages and optional admin WhatsApp alerts.
- `agent_whatsapp_messages`: private message history shown in Agent Center.

The functions are deployed, but sending is **not active until the owner completes Meta onboarding and adds secrets**. Do not paste access tokens or App Secrets into GitHub or ChatGPT.

### Meta setup checklist

1. Open [Meta for Developers](https://developers.facebook.com/) and create/select a Meta app owned by the business.
2. Add the WhatsApp product and complete the WhatsApp Business Account / phone-number onboarding. Record the **Phone Number ID**. If you want to keep using the same number in the WhatsApp Business mobile app, confirm that Meta offers the supported coexistence onboarding for that account/number; otherwise use a separate API number.
3. In WhatsApp Manager, create and get approval for two message templates:
   - `pannu_ai_outreach`: a marketing template whose body includes one text variable `{{1}}` for the approved draft text.
   - `pannu_ai_admin_alert`: a utility template whose body includes one text variable `{{1}}` for the sender and reply preview.
   Template names and language must match the environment secrets below. Meta must approve the templates before use.
4. In the PANNU AI Supabase project, add these Edge Function secrets (never put them in frontend code):
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_OUTREACH_TEMPLATE=pannu_ai_outreach`
   - `WHATSAPP_ADMIN_ALERT_TEMPLATE=pannu_ai_admin_alert`
   - `WHATSAPP_TEMPLATE_LANGUAGE=en` (change to the exact approved template language if needed)
   - `META_APP_SECRET`
   - `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (choose a long random value; use the same value in Meta webhook setup)
5. In Meta App > WhatsApp > Configuration, set the callback URL to:
   `https://gcbankbkopjonxajiedx.supabase.co/functions/v1/whatsapp-webhook`
   Set the verify token to the exact `WHATSAPP_WEBHOOK_VERIFY_TOKEN` secret and subscribe to the `messages` webhook field. Keep App Secret private.
6. In Agent Center, make sure the Personal WhatsApp number saved for alerts is a number that can receive messages. The customer must have explicitly opted in before you tick the consent checkbox on an outreach draft. Do not send bulk, unsolicited, or misleading messages.
7. Approve a draft, then use **Send via WhatsApp API**. This uses an approved template; it is not a free-form message sender.

Meta Cloud API reference: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview

**Cost and limits:** Meta's WhatsApp Business Platform may charge based on message category/market and current rate card. Review the current pricing in WhatsApp Manager before enabling a paid messaging route. This integration does not purchase credits or enable billing.
