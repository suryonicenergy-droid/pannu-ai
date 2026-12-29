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
| Partial | 30 |
| Unverified | 4 |
| Pending | 28 |
| External | 2 |
| **Total** | **132** |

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
| 11 | User onboarding and guided tour | Pending |
| 12 | User profile and preferences | Pending |

### AI Assistant

| # | Audit item | Status |
|---:|---|---|
| 13 | Secure admin AI chat route | Complete |
| 14 | Gemini API key kept server-side | Complete |
| 15 | Admin JWT validation for AI chat | Complete |
| 16 | Persistent chat message storage | Complete |
| 17 | Chat history loading | Complete |
| 18 | Voice input/output controls | Partial |
| 19 | File attachment understanding | Unverified |
| 20 | Hindi question handling | Partial |
| 21 | Conversation memory service | Partial |
| 22 | Context-aware business record analysis | Partial |
| 23 | Provider quota/error handling and retry | Partial |
| 24 | Public visitor AI chat access | Pending |

### Creative Studio

| # | Audit item | Status |
|---:|---|---|
| 25 | Creative brief generator | Complete |
| 26 | Poster/campaign prompt planning | Complete |
| 27 | Brand and audience brief fields | Partial |
| 28 | AI image rendering | Pending |
| 29 | Image editing workflow | Pending |
| 30 | Generated asset library | Pending |
| 31 | Download/export finished creative assets | Pending |
| 32 | Multi-language creative output | Partial |
| 33 | Template gallery | Pending |
| 34 | Creative project history | Pending |

### Website Builder

| # | Audit item | Status |
|---:|---|---|
| 35 | Business website input form | Complete |
| 36 | Responsive one-page HTML generation | Complete |
| 37 | Sandboxed preview | Complete |
| 38 | Editable HTML source | Complete |
| 39 | Copy/download HTML export | Complete |
| 40 | Multi-page site generation | Pending |
| 41 | Custom domain publishing | Pending |
| 42 | Hosted website management | Pending |
| 43 | Built-in enquiry form and inbox per generated site | Pending |
| 44 | Website builder project persistence | Pending |

### Business & finance

| # | Audit item | Status |
|---:|---|---|
| 45 | Public business enquiry form endpoint | Partial |
| 46 | Lead validation and spam honeypot | Complete |
| 47 | Lead admin dashboard | Complete |
| 48 | Lead status tracking | Complete |
| 49 | Order review dashboard | Complete |
| 50 | Agent work queue | Complete |
| 51 | Work estimate / price draft creation | Complete |
| 52 | Customer CRM records | Partial |
| 53 | Follow-up draft preparation | Partial |
| 54 | Quotation builder | Complete |
| 55 | Invoice-style draft builder | Complete |
| 56 | Secure quote/invoice draft save and reload | Complete |
| 57 | Branded print-ready PANNU AI document layout | Complete |
| 58 | Expense ledger | Complete |
| 59 | Payment record visibility | Partial |
| 60 | CSV export for available finance records | Complete |

### Master Agent & engineering

| # | Audit item | Status |
|---:|---|---|
| 61 | Master Agent control dashboard | Complete |
| 62 | Website health audit action | Complete |
| 63 | Deeper engineering audit workflow | Partial |
| 64 | Engineering proposal creation | Complete |
| 65 | Admin proposal approval flow | Complete |
| 66 | Engineering change draft storage | Partial |
| 67 | Automated code repair and PR creation | Pending |
| 68 | Automated browser regression suite | Partial |
| 69 | Website builder and business workflow agent routing | Partial |
| 70 | Agent activity history | Complete |
| 71 | Agent run/task status tracking | Complete |
| 72 | Agent lessons/memory storage | Partial |
| 73 | Role-specific specialist agents | Partial |

### Automation & scheduling

| # | Audit item | Status |
|---:|---|---|
| 74 | Website health monitor scheduled every 15 minutes | Complete |
| 75 | Task executor scheduled every 5 minutes | Complete |
| 76 | Autonomous operations cycle every 30 minutes | Complete |
| 77 | Daily operations summary scheduled | Complete |
| 78 | Stale-task recovery scheduled | Complete |
| 79 | Worker secret authentication | Complete |
| 80 | Task approval gate | Complete |
| 81 | Limited safe retry policy | Complete |
| 82 | No automatic customer contact or bidding | Complete |
| 83 | No automatic payment or price commitment | Complete |
| 84 | Automatic recovery for every provider failure | Partial |
| 85 | Monitoring alerts delivered to owner | Partial |
| 86 | Task SLA/deadline escalation | Pending |
| 87 | User-configurable automation schedules | Pending |

### Security & governance

| # | Audit item | Status |
|---:|---|---|
| 88 | Supabase Auth admin login | Complete |
| 89 | Admin allowlist authorization | Complete |
| 90 | Row Level Security enabled on public tables | Complete |
| 91 | Admin-only finance/quote policies | Complete |
| 92 | Worker secret stored server-side | Complete |
| 93 | Service role key absent from frontend source | Complete |
| 94 | WhatsApp send requires admin JWT | Complete |
| 95 | WhatsApp send requires approved draft and opt-in | Complete |
| 96 | Audit event table and admin read policy | Complete |
| 97 | Training admin access controls | Partial |
| 98 | Leaked-password protection enabled | Pending |
| 99 | SECURITY DEFINER exposure warning reviewed and redesigned | Pending |
| 100 | Security penetration test | Pending |
| 101 | Privacy/retention policy independently reviewed | Pending |

### Integrations & growth

| # | Audit item | Status |
|---:|---|---|
| 102 | Public opportunity search links | Complete |
| 103 | Opportunity cloud tracker | Complete |
| 104 | Opportunity provenance fields | Complete |
| 105 | Duplicate URL/title handling | Complete |
| 106 | CSV export for prospects | Complete |
| 107 | Owner verification before outreach | Complete |
| 108 | Customer discovery backend function | Partial |
| 109 | WhatsApp Cloud API send function deployed | Partial |
| 110 | WhatsApp webhook function deployed | Partial |
| 111 | Meta onboarding, secrets and templates | External |
| 112 | Email provider integration | Pending |
| 113 | Payment gateway and verified webhooks | Pending |
| 114 | Customer self-service portal | Pending |

### Testing, release & operations

| # | Audit item | Status |
|---:|---|---|
| 115 | HTML and safety quality gate | Complete |
| 116 | Pinned browser dependency install | Complete |
| 117 | Chromium mobile smoke test | Complete |
| 118 | Chromium desktop smoke test | Complete |
| 119 | Production deployment requires manual confirmation | Complete |
| 120 | Main-branch quality workflow | Complete |
| 121 | Supabase project healthy | Complete |
| 122 | Core database migrations applied | Complete |
| 123 | Scheduled cron jobs active | Complete |
| 124 | Live enquiry end-to-end acceptance test | Unverified |
| 125 | Live Gemini quota/availability test | Unverified |
| 126 | Live WhatsApp end-to-end test | External |
| 127 | Payment end-to-end test | Pending |
| 128 | Physical Android/iOS device testing | Pending |
| 129 | Full accessibility audit | Pending |
| 130 | Backup/restore drill | Pending |
| 131 | Incident alert and response runbook | Partial |
| 132 | Production release checklist | Partial |

## Priority order
1. Resolve the two warning-level Auth/RPC security findings with a policy-safe design; review the three RLS tables without policies.
2. Run controlled end-to-end tests for public enquiry intake, admin lead visibility, quote save/reload/print, Gemini quota behavior, and scheduled worker execution.
3. Reconcile the homepage preview wording with actual secure admin-only AI capabilities; keep Creative Studio and Website Builder limitations explicit.
4. Finish customer-discovery function verification without enabling automatic outreach or paid APIs.
5. Complete Meta WhatsApp onboarding only if the owner chooses to use it; keep opt-in and approval checks mandatory.
6. Add missing core product features: rendered image generation, multi-page website generation/hosting, customer portal, payment gateway, and email integration only when free/approved paths are available.

## Safety and budget boundaries
Keep the project free-first. Do not enable billing, purchase services, contact customers, submit bids, send messages, accept work, issue invoices, take payments, or publish production changes without the required owner approval. Opportunity search results remain unverified signals until a person checks the source.
