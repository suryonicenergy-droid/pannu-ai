# PANNU AI — 122-item master-plan audit

**Audit date:** 29 December 2026  
**Repository:** `suryonicenergy-droid/pannu-ai`  
**Supabase project:** `gcbankbkopjonxajiedx`  
**Scope:** Reconstructed from the agreed PANNU AI master plan and current repository/database evidence. This is not represented as the missing original 122-item checklist.

## Status key
- **Complete** — implementation or configuration is present and supported by current repository, Supabase state, or passing CI evidence. Does not necessarily mean every live user journey was manually acceptance-tested.
- **Partial** — some implementation exists but is limited, incomplete, or not fully verified.
- **Pending** — not implemented or not enabled.
- **Unverified** — implementation may exist, but end-to-end behavior has not been confirmed with a safe live test.
- **External** — requires owner/provider onboarding, credentials, approvals, or a third-party service.

## Snapshot

| Status | Count |
|---|---:|
| Complete | 68 |
| Partial | 28 |
| Unverified | 4 |
| Pending | 20 |
| External | 2 |
| **Total** | **122** |

**Evidence checked:** repository README and backend operations guide; public and admin page source; GitHub main branch and recent release/CI history; Supabase project health, public table/RLS inventory, applied migration list, active Edge Functions, active cron jobs, and Supabase security/performance/health issues.

## Important findings

1. Supabase project is currently **ACTIVE_HEALTHY**. Twenty-one public tables were visible and all had RLS enabled. Five scheduled jobs were active: health monitor, daily summary, autonomous operations, task executor, and stale-task recovery.
2. Ten Edge Functions were reported ACTIVE, including agent-chat, agent-worker, agent-orchestrator, agent-memory, engineering-agent, lead-intake, customer-discovery, public-opportunity-discovery, whatsapp-send and whatsapp-webhook. Function status alone does not prove provider credentials or end-to-end behavior.
3. The public homepage still describes the workspace areas as previews and says live AI services are not connected there. The secure live assistant is routed through the admin control room. Creative Studio currently produces a local text brief, not a rendered image. Website Builder exports a one-page HTML file; it does not host or publish a multi-page site.
4. The Business Agent page includes browser-local lead handling, while the Business Agent public enquiry intake endpoint exists separately. End-to-end submission and admin visibility remain unverified.
5. Quote/invoice drafts and expense ledger are present. Drafts are not issued statutory invoices, and the finance screen is not tax/accounting software. Payment gateway settlement is not connected.
6. WhatsApp functions are deployed, but Meta onboarding, secrets and approved templates are outstanding. Sending must remain opt-in and admin-approved.
7. Supabase reported two warning-level security findings: leaked-password protection disabled; authenticated execution of `public.is_pannu_admin()`. It also reported three RLS-enabled tables without policies and 14 unindexed foreign keys. Do not weaken RLS to silence warnings; review each finding safely.
8. GitHub Pages production deployment is manual-confirmation gated. Passing CI and successful deployment history do not imply the app is fully autonomous or that all live journeys are tested.

## 122-item checklist

### Platform & UX

| # | Audit item | Status |
|---:|---|---|
| 1 | Responsive public website and product landing page | Complete |
| 2 | Shared navigation across pages | Complete |
| 3 | Mobile and desktop layout smoke checks | Complete |
| 4 | Privacy and terms pages | Partial |
| 5 | Search indexing metadata and sitemap | Partial |
| 6 | Admin pages marked noindex | Complete |
| 7 | Unified user workspace | Partial |
| 8 | Hindi-first full interface | Partial |
| 9 | Accessible keyboard navigation across all pages | Unverified |
| 10 | Consistent brand identity and visual system | Partial |
| 11 | User profile and preferences | Pending |

### AI Assistant

| # | Audit item | Status |
|---:|---|---|
| 12 | Secure admin AI chat route | Complete |
| 13 | Gemini API key kept server-side | Complete |
| 14 | Admin JWT validation for AI chat | Complete |
| 15 | Persistent chat message storage | Complete |
| 16 | Chat history loading | Complete |
| 17 | Voice input/output controls | Partial |
| 18 | File attachment understanding | Unverified |
| 19 | Hindi question handling | Partial |
| 20 | Conversation memory service | Partial |
| 21 | Context-aware business record analysis | Partial |
| 22 | Provider quota/error handling and retry | Partial |

### Creative Studio

| # | Audit item | Status |
|---:|---|---|
| 23 | Creative brief generator | Complete |
| 24 | Poster/campaign prompt planning | Complete |
| 25 | Brand and audience brief fields | Partial |
| 26 | AI image rendering | Pending |
| 27 | Image editing workflow | Pending |
| 28 | Generated asset library | Pending |
| 29 | Download/export finished creative assets | Pending |
| 30 | Multi-language creative output | Partial |
| 31 | Creative project history | Pending |

### Website Builder

| # | Audit item | Status |
|---:|---|---|
| 32 | Business website input form | Complete |
| 33 | Responsive one-page HTML generation | Complete |
| 34 | Sandboxed preview | Complete |
| 35 | Editable HTML source | Complete |
| 36 | Copy/download HTML export | Complete |
| 37 | Multi-page site generation | Pending |
| 38 | Custom domain publishing | Pending |
| 39 | Built-in enquiry form and inbox per generated site | Pending |
| 40 | Website builder project persistence | Pending |

### Business & finance

| # | Audit item | Status |
|---:|---|---|
| 41 | Public business enquiry form endpoint | Partial |
| 42 | Lead validation and spam honeypot | Complete |
| 43 | Lead admin dashboard | Complete |
| 44 | Lead status tracking | Complete |
| 45 | Order review dashboard | Complete |
| 46 | Agent work queue | Complete |
| 47 | Work estimate / price draft creation | Complete |
| 48 | Follow-up draft preparation | Partial |
| 49 | Quotation builder | Complete |
| 50 | Invoice-style draft builder | Complete |
| 51 | Secure quote/invoice draft save and reload | Complete |
| 52 | Branded print-ready PANNU AI document layout | Complete |
| 53 | Expense ledger | Complete |
| 54 | Payment record visibility | Partial |
| 55 | CSV export for available finance records | Complete |

### Master Agent & engineering

| # | Audit item | Status |
|---:|---|---|
| 56 | Master Agent control dashboard | Complete |
| 57 | Website health audit action | Complete |
| 58 | Deeper engineering audit workflow | Partial |
| 59 | Engineering proposal creation | Complete |
| 60 | Admin proposal approval flow | Complete |
| 61 | Engineering change draft storage | Partial |
| 62 | Automated code repair and PR creation | Pending |
| 63 | Automated browser regression suite | Partial |
| 64 | Website builder and business workflow agent routing | Partial |
| 65 | Agent activity history | Complete |
| 66 | Agent run/task status tracking | Complete |
| 67 | Agent lessons/memory storage | Partial |

### Automation & scheduling

| # | Audit item | Status |
|---:|---|---|
| 68 | Website health monitor scheduled every 15 minutes | Complete |
| 69 | Task executor scheduled every 5 minutes | Complete |
| 70 | Autonomous operations cycle every 30 minutes | Complete |
| 71 | Daily operations summary scheduled | Complete |
| 72 | Stale-task recovery scheduled | Complete |
| 73 | Worker secret authentication | Complete |
| 74 | Task approval gate | Complete |
| 75 | Limited safe retry policy | Complete |
| 76 | No automatic customer contact or bidding | Complete |
| 77 | No automatic payment or price commitment | Complete |
| 78 | Automatic recovery for every provider failure | Partial |
| 79 | Monitoring alerts delivered to owner | Partial |
| 80 | Task SLA/deadline escalation | Pending |

### Security & governance

| # | Audit item | Status |
|---:|---|---|
| 81 | Supabase Auth admin login | Complete |
| 82 | Admin allowlist authorization | Complete |
| 83 | Row Level Security enabled on public tables | Complete |
| 84 | Admin-only finance/quote policies | Complete |
| 85 | Worker secret stored server-side | Complete |
| 86 | Service role key absent from frontend source | Complete |
| 87 | WhatsApp send requires admin JWT | Complete |
| 88 | WhatsApp send requires approved draft and opt-in | Complete |
| 89 | Audit event table and admin read policy | Complete |
| 90 | Training admin access controls | Partial |
| 91 | Leaked-password protection enabled | Pending |
| 92 | SECURITY DEFINER exposure warning reviewed and redesigned | Pending |
| 93 | Security penetration test | Pending |

### Integrations & growth

| # | Audit item | Status |
|---:|---|---|
| 94 | Public opportunity search links | Complete |
| 95 | Opportunity cloud tracker | Complete |
| 96 | Opportunity provenance fields | Complete |
| 97 | Duplicate URL/title handling | Complete |
| 98 | CSV export for prospects | Complete |
| 99 | Owner verification before outreach | Complete |
| 100 | Customer discovery backend function | Partial |
| 101 | WhatsApp Cloud API send function deployed | Partial |
| 102 | WhatsApp webhook function deployed | Partial |
| 103 | Meta onboarding, secrets and templates | External |
| 104 | Payment gateway and verified webhooks | Pending |
| 105 | Customer self-service portal | Pending |

### Testing, release & operations

| # | Audit item | Status |
|---:|---|---|
| 106 | HTML and safety quality gate | Complete |
| 107 | Pinned browser dependency install | Complete |
| 108 | Chromium mobile smoke test | Complete |
| 109 | Chromium desktop smoke test | Complete |
| 110 | Production deployment requires manual confirmation | Complete |
| 111 | Main-branch quality workflow | Complete |
| 112 | Supabase project healthy | Complete |
| 113 | Core database migrations applied | Complete |
| 114 | Scheduled cron jobs active | Complete |
| 115 | Live enquiry end-to-end acceptance test | Unverified |
| 116 | Live Gemini quota/availability test | Unverified |
| 117 | Live WhatsApp end-to-end test | External |
| 118 | Payment end-to-end test | Pending |
| 119 | Physical Android/iOS device testing | Pending |
| 120 | Backup/restore drill | Pending |
| 121 | Incident alert and response runbook | Partial |
| 122 | Production release checklist | Partial |

## Deferred items — skip for the current free-first release

The owner has asked to defer features that require difficult provider onboarding, unavailable credentials, or paid services. Do not block other work on these items:

- **#26 AI image rendering:** deferred. No connected no-cost image-generation provider is configured.
- **#27 Generative AI image editing:** deferred. The local browser image editor is not generative AI editing.
- **#28 Generated asset library:** deferred until real AI-generated assets exist and can be stored safely.
- **#29 AI-generated asset export:** deferred as an AI feature. The current local image editor can export browser-edited PNG files.
- **Generative AI video:** deferred. The current Video Maker creates a local photo slideshow and WebM, not AI-generated video.
- **#103 WhatsApp Meta onboarding:** deferred until the owner chooses to complete provider onboarding, secrets and template approval.
- **#104 Payment gateway:** deferred until a compliant provider and owner-approved setup are available.
- **#116 Live Gemini availability/quota test:** deferred where it requires owner credentials or quota-consuming requests.

These deferrals do not prevent work on local browser features, documentation, accessibility, safe UI fixes, code-quality checks, or other free and verifiable tasks. Do not silently change a deferred item to Complete.

## Latest verified browser-test evidence

On 29 December 2026, PR #49 added Chromium checks for Creative Studio's local image load, rotate and PNG export, plus slideshow validation and WebM readiness. The GitHub Actions site-quality run completed successfully, and the PR was squash-merged into main as `c67bfc147432a346b3405fe47e8c096f2c1e626d`. This is automated Chromium testing, not physical-device acceptance testing.

## Priority order
1. Resolve the two warning-level Auth/RPC security findings with a policy-safe design; review the three RLS tables without policies.
2. Run controlled end-to-end tests for public enquiry intake, admin lead visibility, quote save/reload/print, Gemini quota behavior, and scheduled worker execution.
3. Reconcile the homepage preview wording with actual secure admin-only AI capabilities; keep Creative Studio and Website Builder limitations explicit.
4. Finish customer-discovery function verification without enabling automatic outreach or paid APIs.
5. Complete Meta WhatsApp onboarding only if the owner chooses to use it; keep opt-in and approval checks mandatory.
6. Add missing core product features: rendered image generation, multi-page website generation/hosting, customer portal, payment gateway, and email integration only when free/approved paths are available.

## Safety and budget boundaries
Keep the project free-first. Do not enable billing, purchase services, contact customers, submit bids, send messages, accept work, issue invoices, take payments, or publish production changes without the required owner approval. Opportunity search results remain unverified signals until a person checks the source.
