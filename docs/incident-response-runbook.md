# PANNU AI — Incident Response & Release Runbook

**Scope:** Free-tier PANNU AI website, GitHub Pages, Supabase project and connected AI providers.  
**Owner:** PANNU AI project owner.  
**Last reviewed:** 29 December 2026.

## 1. Safety rules

- Keep all changes within the PANNU AI repository and Supabase project.
- Never expose API keys, service-role keys, worker secrets, passwords, OTPs or customer personal data in issues, logs, screenshots or public commits.
- Never enable billing, purchase services, raise quotas through a paid plan or configure paid providers without explicit owner approval.
- Never send customer messages, submit bids, accept work, issue invoices, take payments or publish a protected production release without the required owner approval.
- Treat public search results and automated research as unverified signals until a person checks the original source.

## 2. Severity and response

| Severity | Examples | Immediate action |
|---|---|---|
| Critical | Suspected secret exposure, unauthorized customer-data access, account compromise | Stop affected workflow; revoke/rotate exposed credential in provider dashboard; preserve sanitized evidence; notify owner. |
| High | Production site unavailable, admin authentication failure, database write/access failure | Check GitHub Pages deployment and Supabase project health; pause risky automation; notify owner with affected feature and timestamp. |
| Medium | AI quota/5xx errors, one module unavailable, repeated task failures | Check provider status/quota and Edge Function logs; use bounded retry only where safe; keep tasks in review if uncertain. |
| Low | Visual defect, broken non-critical link, copy issue | Record reproducible steps and prepare a reviewed patch. |

## 3. Triage sequence

1. Record UTC/IST timestamp, affected URL/function, error code and reproducible steps. Remove personal data and secrets.
2. Check GitHub Actions for the latest site-quality and Pages deployment run.
3. Check Supabase project health, Edge Function status and sanitized function/Postgres logs.
4. Identify whether the issue is frontend, authentication, RLS, database, provider quota or third-party availability.
5. Do not disable RLS, bypass admin checks, expose service-role credentials or switch off approval gates as a quick fix.
6. If data integrity or access control is uncertain, stop the affected write path and ask the owner to review before resuming.

## 4. Recovery and verification

- Frontend: reproduce on mobile and desktop viewport; run repository HTML/safety and browser smoke checks; inspect the deployed URL after a successful Pages run.
- Supabase: inspect schema, RLS policies and function logs; make the smallest reversible change; verify with a read-only query and a controlled authenticated test.
- AI provider: check current provider quota/status; return a clear retry-later message for quota/5xx errors; do not silently switch to a paid provider.
- Worker: confirm secret authentication, task claim status and bounded retry policy. Leave uncertain tasks in owner review.
- After recovery, verify the exact user journey and record the evidence. A passing build alone is not an end-to-end acceptance test.

## 5. Release checklist

- [ ] Change is limited to PANNU AI repository/project.
- [ ] No credentials or customer data are included.
- [ ] Existing routes, navigation and data flows are preserved.
- [ ] HTML/safety checks pass.
- [ ] Mobile and desktop browser smoke checks pass.
- [ ] Database/RLS changes have been reviewed and tested, if applicable.
- [ ] No paid service or billing setting was enabled.
- [ ] No customer contact, bid, payment, invoice issuance or external commitment is triggered.
- [ ] Pull request diff and CI are reviewed before merge.
- [ ] Protected production deployment confirmation is not bypassed.
- [ ] After deployment, verify the public URL and key page content.
- [ ] Record commit, workflow run, deployment result and remaining limitations.

## 6. Owner notification template

**PANNU AI incident:** [short title]  
**Severity:** [critical/high/medium/low]  
**Started:** [IST timestamp]  
**Affected area:** [URL/function]  
**Observed:** [sanitized error]  
**Actions taken:** [safe steps only]  
**Current status:** [open/mitigated/resolved]  
**Owner action needed:** [specific approval or provider action, if any]

## 7. External dependencies

Some tasks cannot be completed from repository code alone: Supabase Auth dashboard security settings, Gemini provider quota, Meta WhatsApp business verification/templates, payment provider onboarding, and physical-device acceptance. Mark these as blocked/external until the owner or provider completes the required step. Do not report them as complete based only on deployed code.
