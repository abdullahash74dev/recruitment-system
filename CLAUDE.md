# Project instructions

## Working with the owner
- Reply in Arabic (plain, direct, Gulf-friendly), even when the request is short or the code is English.
- The owner is not technical: explain impact ("وش ممكن يصير") and give exact click paths for dashboards.
- Never ask the owner to paste secrets into the chat. Public anon/publishable keys are the only exception.
- Merging to `main` deploys (Vercel + the Supabase deploy workflow). Open the PR, then merge only after the owner approves in the conversation.

## Action plan (mandatory on every request)
- `docs/ACTION_PLAN.md` is the living plan. On every request or update: change item statuses, add new items (keep existing IDs stable: A-, S-, P-, Q-, F-), update "آخر تحديث", add a row to "المنجز" for shipped work, and append a dated line to "سجل تحديثات الخطة".
- Include the plan update in the same PR as the work.

## Security
- `docs/security/SECURITY_AUDIT_PROMPT.md` is the full audit procedure (40 checks). The admin "فاحص الأمان" tab copies this file and its grid uses the same numbering (`src/lib/securityAuditPrompt.ts`).
- `docs/security/SECURITY_SKILL.md` is the shareable single-file skill: intro, the audit prompt (Part 1, copied verbatim minus its last line), the generic security action plan (Part 2) and templates (Part 3). Edit the prompt file first, then copy it into Part 1; `src/test/securitySkill.test.ts` fails if they drift. The same file is installed as the project skill `.claude/skills/security-audit/SKILL.md` (must stay identical).
- Audit findings use stable IDs S-001… in the action plan; when a fix ships, mark it ✅ and update `security_code_audit_items` status via a migration if the seeded row changes.
- RLS policies must call row-independent helpers as `(SELECT has_role(auth.uid(), ...))`, never per-row. A per-row helper call on `applicants` (100k+ rows) causes statement timeouts.
- SECURITY DEFINER functions: `REVOKE ... FROM PUBLIC` is not enough on Supabase; revoke from `anon, authenticated` unless the browser calls it.
- In edge functions, check the caller's role with `rpcAsCaller(req, "has_role" | "is_admin_or_hr", ...)` from `_shared/callerAuth.ts`, never with the service-role client (that skips the server-side 2FA rule).
- The dashboard keeps only `APPLICANT_LIST_COLUMNS` per applicant in memory (`ApplicantListItem`). Anything needing long text or document links fetches it with `fetchApplicantsByIds` / `useApplicantDetailQuery`; never widen the list select to `*`.
- Credits are spent only through the `consume_client_credit` RPC (atomic). Never write back a balance read earlier.
- Client-facing and public edge functions return generic error messages; log details with `console.error`.

## Database migrations
- Production's migration history was once repaired by hand and has gaps. Make migrations idempotent and create the prerequisites they rely on (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `DROP POLICY IF EXISTS` before `CREATE POLICY`).
- A failed migration rolls back as one transaction and is not recorded, so it can be edited and re-pushed.
- Test new migrations locally with `@electric-sql/pglite` (stub the `auth`, `storage` and `cron` schemas) before pushing, including running them twice.

## Commands
- CI (`.github/workflows/ci.yml`) runs type check, tests and build on every PR; keep it green.
- `npm ci`, then create `.env` from `.env.example` (gitignored; needed by vitest and build).
- `node scripts/check-types.mjs` (real type check; `npx tsc --noEmit` alone checks nothing because the root tsconfig has `"files": []`), `npx vitest run`, `npx vite build`.
- Edge functions: `npx -y deno@latest check <function>/index.ts` in a scratch copy with `{"nodeModulesDir":"auto"}`.
