# PANNU AI — deployment and operations guide

Last verified: 27 December 2026.

## Live project

- Public website: https://suryonicenergy-droid.github.io/pannu-ai/
- GitHub repository: https://github.com/suryonicenergy-droid/pannu-ai
- Dedicated Supabase project: `gcbankbkopjonxajiedx`
- Hosting: GitHub Pages.
- Database, authentication and Edge Functions: Supabase.
- Keep PANNU AI separate from SURYONIC ENERGY and CKT ENTERPRISES.

## Deployed Edge Functions

The following functions were confirmed ACTIVE in the PANNU AI Supabase project:

| Function | Purpose | Guard / state |
|---|---|---|
| `lead-intake-` | Public website enquiry intake | Active; validates fields, applies a request-size guard and honeypot; verify the form end-to-end before launch |
| `agent-chat` | Admin AI chat and application-context analysis | Admin JWT required; Gemini calls depend on API key and current quota |
| `agent-orchestrator` | Queue internal agent work from new leads, orders, stale leads and opportunities | Worker-secret authenticated; scheduled |
| `agent-worker` | Scheduled health checks, task execution and daily summary | Worker-secret authenticated; scheduled |
| `engineering-agent` | Engineering workflow support | JWT verification enabled |
| `whatsapp-send` | Send an already approved, opted-in WhatsApp draft | Admin JWT required; Meta setup and secrets still required |
| `whatsapp-webhook` | Verify and process Meta webhook events | Meta signature verification; Meta setup and secrets still required |

Do not expose Supabase service-role credentials, worker secrets, Gemini keys, Meta access tokens, App Secrets or webhook verification tokens in browser code, GitHub, screenshots or chat.

## Scheduled jobs

All four jobs were confirmed active:

| Job | Schedule | Responsibility |
|---|---|---|
| Website health monitor | Every 15 minutes | Checks 15 site pages for availability, title/H1, description, viewport and basic accessibility signals; records database table counts |
| Task executor | Every 5 minutes | Processes up to five internally approved agent tasks |
| Autonomous operations | Every 30 minutes | Creates internal review tasks from new leads, orders, stale leads and opportunities |
| Daily operations summary | 09:00 IST | Summarizes the last 24 hours of website and business activity |

The task executor currently supports:
- Lead intake triage and preliminary quote preparation (no price commitment).
- Opportunity research using free public search results (results require owner verification).
- Order intake review (no order or payment changes).
- Stale-lead follow-up draft preparation (draft only; nothing is sent).

Research search uses public DuckDuckGo HTML/Lite endpoints. Public providers can change markup, rate-limit or block automated requests. A search result is a lead for human verification, not proof that a business identity or claim is correct.

## Important automation boundaries

Automation may prepare internal research, drafts, reports and review tasks. It does **not** automatically:
- Send customer email or WhatsApp messages.
- Contact businesses, scrape private data or submit marketplace bids.
- Approve customer-facing prices or make contractual commitments.
- Collect payments, issue paid invoices or mark orders as paid.
- Publish website code or deploy engineering changes.

Owner review is required before external communication, customer commitments, payments, destructive changes or production releases. Never send unsolicited bulk messages.

## AI service availability

The secure `agent-chat` function can call Gemini when `GEMINI_API_KEY` is configured and the provider quota is available. Free-tier quotas and model availability can change; a quota/rate-limit error means the live AI response is temporarily unavailable. Do not enable billing, add a payment method or configure a paid provider without explicit owner approval.

The public Assistant, Creative Studio and Website Builder pages currently provide local, browser-based planning/brief templates. They do not claim to produce live AI answers, finished images or deployed websites. The homepage also labels its interactive areas as previews.

## Website scope and current limitations

- Public enquiry intake is implemented in the Business Agent page; verify the form configuration and perform a controlled test enquiry before advertising it.
- Opportunity Finder stores manually reviewed prospect records for signed-in admins. Public search links do not automatically contact prospects or submit bids.
- Agent Center is an internal workflow manager with saved drafts and work estimates.
- WhatsApp functions are deployed but cannot send until the owner finishes Meta onboarding, adds the required Supabase secrets, verifies templates and explicitly approves an opted-in draft.
- Payment gateway, bank settlement, automatic invoicing and customer self-service accounts are not connected.
- Static scheduled audits do not click every button, execute every form, inspect every browser/device combination or constitute a penetration test. A human acceptance test is still required before public production use.

## Admin and security

- Permanent admin account is managed through Supabase Auth and the `public.admin_users` allowlist.
- Training access is separate and must be time-limited; remove training grants after supervised sessions.
- Do not weaken Row Level Security to hide expected unauthenticated/unauthorized 401/403 responses.
- Supabase Security Advisor currently reports leaked-password protection as disabled. An owner must enable it in Supabase Dashboard → Authentication → Settings / Password Security. This cannot be safely changed through the available project tools.
- Supabase also warns that authenticated users can execute `public.is_pannu_admin()`. This function is intentionally used by existing RLS policies; do not revoke its execution without first redesigning and testing those policies.
- The admin pages are marked noindex and omitted from the public sitemap. robots.txt allows crawlers to read those noindex directives. This is not an access-control mechanism; Supabase authorization remains mandatory.
- The worker secret is stored in Supabase Vault and its hash in the private `agent_worker_auth` table. Never print or retrieve the raw secret for troubleshooting.

## Free-first operating policy

Use GitHub Pages and Supabase Free where their current limits are sufficient. Do not create paid infrastructure, enable billing, purchase domains/services, add payment methods or incur API/messaging costs without explicit owner approval. Free provider limits can change and may temporarily prevent AI or search requests.

## Owner actions still required before full commercial launch

1. Confirm the public enquiry form end-to-end with a test submission and verify the record appears in the admin dashboard.
2. If live AI is required, check Google AI Studio quota and model availability; do not enable billing without approval.
3. Complete Meta WhatsApp onboarding and template approval only if the owner wants WhatsApp API messaging.
4. Choose and approve a payment provider, complete business KYC and verify webhook handling before accepting online payments.
5. Manually test every public flow on mobile and desktop, including admin sign-in, enquiry submission, opportunity saving, draft review and error states.
6. Review privacy/terms content against the actual data collected and obtain appropriate legal advice before commercial launch.

## Reference SQL and source

- Database schema: `backend/supabase/schema.sql`
- Opportunity Finder schema: `backend/supabase/opportunity-finder.sql`
- Worker/orchestrator schedules: `backend/supabase/agent-orchestrator-schedule.sql`
- Edge Function sources: `backend/supabase/functions/`

