# FinFlow AI — Master blueprint
**Portfolio implementation | 27 Dec 2026 | Synthetic data only**

## Business problem
Accounts-payable teams receive inconsistent invoices, manually verify purchase orders and goods receipts, approve exceptions, and reconcile payments. A mistake can cause duplicate payment, incorrect posting, or loss of auditability.

## Architecture and boundary
1. Dashboard upload accepts a small PDF, PNG, JPEG, plain text or structured JSON. Local text extraction uses pdftotext, falling back to Tesseract for scanned PDFs/images. A deterministic parser handles the documented invoice template; ambiguous extraction goes to review. A separate n8n LLM extraction adapter can be connected for diverse formats.
2. The shared validation engine normalizes invoice numbers and supplier tax IDs, checks required fields and dates, validates GST arithmetic and split tax, calculates integer paise totals, flags supplier and bank-detail changes, and performs line-level invoice / PO / goods-receipt comparison for a demo full-receipt invoice.
3. n8n decision workflow receives normalized invoice and trusted context from a server-side adapter; produces checks, exceptions, and human approval route. The standalone local dashboard uses the identical portable core and can call the n8n webhook when authenticated and published. No untrusted UI payload provides master data.
4. SQLite stores master data, invoices, unique invoice keys, statuses, bank references, and audit events. Transactions prevent overlapping approvals and duplicate posting. A PostgreSQL/Supabase migration is a future deployment adapter; do not share Real Estate credentials or tables.
5. Users review exception evidence; clean invoices await explicit approval, rejected invoices are not payable. No payment initiation. Bank statement matches only approved invoices by exact amount and reference; ambiguous or duplicate transactions are held. Simulated roles are local only.
6. Dashboard supplies invoice totals, approval queue, exception reasons, bank reconciliation and an audit trail.

## Workflow contracts
- Intake: POST /api/intake with raw text, document (base64), or structured invoice; returns normalized invoice and status.
- Decision: input {invoice, context:{vendors, purchaseOrders, receipts, existingKeys}, expected?}; output {invoice, checks, exceptions, status, key}. n8n draft uses manual test plus webhook adapter.
- Approval: POST /api/invoices/:id/decision {action, note}; approval allowed only for clean pending invoice, rejection for pending/review invoice.
- Bank: POST /api/reconcile {reference, invoiceNumber, amount}; exact single approved match only, repeat reference blocked.
- Audit: append-only application events; no bank credentials or sensitive production data in demonstration.

## Controls and non-goals
- This is not GST filing, GSTIN government-registry checking, a bank integration, or a production accounting system. GST rules are deliberately narrow and synthetic. Reverse charge, cess, withholding, credits, partial receipts and tolerances require domain validation.
- Human review cannot override failed matching in the MVP; reject; a controlled same-key correction/revision workflow remains a future feature. No actual money moves.
- Local app binds to loopback by default; production requires real auth/RBAC, tenant isolation, TLS, signed webhooks, rate limits, malware scanning, backups, encrypted storage, data retention, accounting connector sandbox and review of tax rules.
- Keep secrets in n8n credentials / environment variables; never in exports. Approval identity in local demo is fixed, not production authentication.
- Keep all existing real-estate workflows untouched.

## Acceptance tests
Clean invoice, invalid GSTIN format, invalid date, invalid totals, duplicate invoice, unknown supplier, changed bank details, missing PO/receipt, price and quantity mismatch, invalid tax split, missing amount, malformed text, low confidence, approval guard, duplicate transaction, bank mismatch, exact reconciliation, audit trace, actual PDF and image extraction, browser integration, and n8n test execution. Evidence records actual runs separately from planned integrations.

## Portfolio evidence
Repository-ready code plus workflow exports, synthetic fixture documents, reproducible tests, screenshots, demo video and execution receipts. Mark any unavailable live integrations unverified.

## Deployment gate
A dedicated FinFlow n8n header-auth credential and outbound HTTPS access are needed for dashboard-to-hosted-n8n traffic. Public hosting of the dashboard is optional and requires production controls. Dedicated FinFlow Supabase project/credentials are required if upgrading SQLite. AI adapter needs a credential approved for FinFlow, or a project-scoped key. Accounting/ERP and Gmail ingestion need sandbox accounts and explicitly selected labels.

## Implementation update (27 Dec 2026)
- Hosted n8n workflow 01: validated and created; pinned QA execution 35696 (14/14 cases passed), webhook trigger test 35698 (success). Workflow remains a draft until authenticated.
- Hosted n8n workflow 02: created and live Gemini extraction test 35702 passed on synthetic invoice, all expected fields exactly matched. Candidate confidence is set conservatively to 0.85 to require review.
- 28/28 local automated tests passed, including actual PDF/PNG OCR, duplicate full-PO approval blocking, state transitions, HTTP flow and audit.
- Dedicated Supabase project creation rejected by free-project limit; no changes made to existing projects. PostgreSQL schema proposal included, not applied or tested.
- Browser UI QA could not execute because Chromium binary was missing; hosted n8n page was blank. The evidence package contains real execution receipts and silent API walkthrough video, not fabricated live UI screenshots.
- GitHub connector sees no accessible repositories. Source is packaged for public repository, but no remote push performed.
