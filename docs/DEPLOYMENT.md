# FinFlow release · Deployment and owner playbook

## Run locally in VS Code
Open FinFlow.code-workspace or the folder. Node.js 24 and npm. The new Node extraction endpoint bundles PDF.js and Tesseract WASM; native Poppler and Tesseract are required only by the legacy OCR regression tests. Run npm ci, npm test, npm start. Debug with the “FinFlow — Local demo API” launch configuration. The sandbox is separate from hosted signed-in data. Do not commit runtime/, .env, tokens, user information or customer records.

## New Supabase project
1. Apply the ordered migrations from supabase/migrations in a dedicated project. Do not use the Real Estate CRM project.
2. Provision the sole original owner with a verified email address in the private project SQL editor (replace the placeholder privately, **never commit live address**):
   ```sql
   insert into public.finflow_access_owner(singleton,email)
   values(true,lower('owner@example.com'));
   ```
3. Supabase Auth: enable email confirmations and configure exact Site URL/redirect allowlist for the final hosted origin, and SMTP as appropriate. Do not disable confirmation; Google OAuth only if separately provisioned with the proper client configuration. The owner ID binds after first verified sign-in from the configured address. Recovery/change of owner is an explicit administrator action, not a self-serve feature.
4. Deploy supabase/functions/finflow with JWT verification. The Edge Function receives Supabase-generated server environment credentials. Do not expose service role/secret keys in frontend code.
5. In Vercel select Other preset, npm run build, dist. Configure FINFLOW_SUPABASE_URL and FINFLOW_SUPABASE_PUBLISHABLE_KEY, using the enabled publishable key. The build fails closed if these are missing or a secret key is supplied. The Node function at /api/extract uses the same environment variables and verifies Supabase owner-approved access before processing uploads. No separate OCR service or OCR API key is needed. Use Node.js 24 and retain the function asset glob in vercel.json. Add final Vercel domain to appropriate Auth redirect settings after deployment.
6. Sign up and verify the owner email, then sign in. Use a separate verified synthetic test user to request access; owner Settings → Access requests → Approve. Confirm tester can access their own workspace only. Revoke and confirm UI locks on next API/poll; direct API call must deny. Verify email confirmation and session expiry. Do not share the test user's password in GitHub or chat.

## Actual hosted project status
Dedicated project provisioned, both migrations applied, original owner email configured (waiting for verified sign-in), Edge v2 active with JWT verification. All nine SQL checks passed. Vercel project imported from the public GitHub repository; production URL https://finflow-ten-jade.vercel.app/ returned the owner-approved sign-in screen. The Supabase Site URL and sole redirect allowlist entry are the exact production URL; email confirmation and signup are enabled, anonymous login is disabled. Actual account signup, email delivery, owner approval and second-user revocation still need end-to-end verification.

## n8n
- Three draft workflows: invoice validation, AI extraction, and payables aging. Import exports from workflows or inspect SDK source.
- Dedicated Header Auth credential X-FinFlow-Key on each webhook before publication; use a random secret. Set FINFLOW_N8N_URL, FINFLOW_N8N_AI_URL and FINFLOW_N8N_KEY **server-side** for the local Node adapter. Never publish unauthenticated draft endpoints. Local integration supports only HTTPS.
- The manual digest is review-only. It is not scheduled against real data. Configure a narrowly scoped server-to-server identity for hosted integration; do not expose service role.
- Test unexpected network errors, idempotency, duplicate submissions and recovery using synthetic data. The n8n executions are independently verified; the hosted dashboard-to-n8n connection is not yet verified.

## Portfolio
Run the demo, check the actual screenshots and proof video, and link to sanitized execution receipts. The GitHub release should contain no credentials or personal live workflow configuration. The video is screenshot-based, not a continuous capture. Do not represent a mock/diagram as an n8n screenshot.
