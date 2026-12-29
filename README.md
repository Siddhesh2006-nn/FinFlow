# FinFlow AI · Accounts Payable Control Center

**From invoice intake to verified reconciliation.** A business automation engineering portfolio project using n8n, deterministic financial validation, AI extraction, Supabase and a responsive finance dashboard.

[Live Vercel dashboard](https://finflow-ten-jade.vercel.app/) · [Watch the latest 77-second project demo](evidence/v5/FinFlow-AI-Demo.mp4) · [Original dashboard walkthrough](evidence/v2/FinFlow-v2-Proof-Walkthrough.mp4) · [Explore the n8n workflows](workflows/README.md) · [Run locally](#run-the-demo) · [Deployment & authentication](docs/DEPLOYMENT.md)

## Demo video

[![Watch the FinFlow AI demo video](evidence/v5/FinFlow-demo-cover.jpg)](evidence/v5/FinFlow-AI-Demo.mp4)

[Play or download the MP4](evidence/v5/FinFlow-AI-Demo.mp4) · [Download directly](https://raw.githubusercontent.com/Siddhesh2006-nn/FinFlow/main/evidence/v5/FinFlow-AI-Demo.mp4)

The 77-second, silent, captioned proof walkthrough includes genuine synthetic dashboard captures from earlier releases, all four original n8n editor screenshots, and the latest test and published SMTP workflow evidence. It is a screenshot-based walkthrough, not a continuous live screen recording.

![FinFlow AI dashboard with synthetic invoice data (v2)](evidence/v2/screenshots/FinFlow-v2-overview.jpg)

> This is a working synthetic-data portfolio prototype. It does not initiate real bank payments or file tax returns. Use synthetic documents until your organization has validated security, retention and the finance process.

## Latest release — original documents and analytics

- The document register shows **Added to FinFlow (IST)** with server-recorded date/time, plus a separate invoice/document date. Editing a record or attaching an old file never rewrites its creation timestamp.
- Upload PDF, supported images, DOCX, TXT, CSV or XLSX (up to 3 MiB). Save preserves the original in a private, owner-isolated vault. Open the record to view/download the original; spreadsheet previews show cached cell values, not macros or live formulas. Older records have an **Attach original** action because previous versions did not retain file bytes.
- **Analytics**: today’s added records, approval/exception queue, overdue approved INR, 7/30-day intake charts, status counts, original-file coverage and currency-separated amounts. Demo invoices are excluded by default; an explicit toggle shows the portfolio fixtures. No cross-currency total is calculated.
- **Daily owner email**: the deployed workflow 04 is published, configured for 20:00 Asia/Kolkata using a scoped report key and dedicated Gmail SMTP credential; Gmail accepted a manual test message. Automatic scheduled delivery and inbox receipt have not yet been independently verified. See [setup guide](docs/OWNER-DIGEST.md). Recipient settings stay private; no keys, addresses or business records belong in Git.
- [85 automated tests passed, zero failed](evidence/v5/test-results.log) (29 December 2026). Older screenshots document the prior dashboard releases; the new workflow 04 screenshot is from the published SMTP automation.

## Business problems and solutions

| Problem | FinFlow solution |
| --- | --- |
| Manual invoice processing | Hosted Node document intake, multipage PDF/image OCR, Office/text extraction and field review |
| Duplicate or invalid billing | 13 deterministic checks, GSTIN format and arithmetic, supplier/PO/GRN match |
| Approval delays | Review queue, audit notes, configurable extra confirmation |
| Lost exceptions | Correction and revision history, mandatory revalidation |
| Bank matching backlog | Batch CSV, unique bank reference, exact approved invoice matching |
| Overdue payables | Aging buckets, follow-up list and n8n action digest |
| Lack of accountability | Policy controls, audit exports, approved-access gate and per-user workspaces |
| Lost originals and unclear dates | Private original-file storage, added timestamp in IST and separate printed invoice date |
| Limited reporting | Analytics and a dedicated daily HTML email workflow (credential setup required) |

| Validation workbench | Bank reconciliation |
| --- | --- |
| ![Validation checks](evidence/v2/screenshots/FinFlow-v2-validation.jpg) | ![Bank matching](evidence/v2/screenshots/FinFlow-v2-reconciliation.jpg) |

![Audit trail for a synthetic browser walkthrough](evidence/v2/screenshots/FinFlow-v2-audit.jpg)

These are genuine browser captures from the synthetic v2 lifecycle test. The proof videos are screenshot-based walkthroughs, not continuous real-time recordings. The v3 video includes the actual production login screen and a genuine n8n editor canvas.

## Architecture

```mermaid
flowchart LR
    UI[Finance dashboard] --> AUTH[Supabase Auth]
    AUTH --> GATE[Verified email and owner approval]
    GATE --> EDGE[JWT-verified Edge Function]
    UI --> NODE[Authenticated Node extraction API]
    NODE --> GATE
    NODE --> OCR[PDF / image / Office extraction]
    OCR --> UI
    EDGE --> DB[(RLS-protected workspace and audit log)]
    LOCAL[Node.js local demo] --> OCR
    LOCAL --> SQL[(SQLite)]
    OCR --> VALIDATE[Deterministic validation]
    VALIDATE --> REVIEW[Human decision and correction]
    REVIEW --> MATCH[Bank matching and aging]
    MATCH --> UI
    LOCAL -. optional authenticated endpoints .-> N8N[n8n draft workflows]
    N8N --> VALIDATE
```

The local engine and Edge Function share the validation and workspace business logic. Financial calculations use integer paise. Hosted mode never falls back to browser-local data on authorization failures.

## n8n automation evidence

| Workflow | What was tested |
| --- | --- |
| [01 · Invoice validation and 3-way match](workflows/01-invoice-validation.n8n.json) | 14 synthetic validation scenarios, pinned webhook test |
| [02 · AI invoice extraction](workflows/02-ai-extraction.n8n.json) | Live synthetic Gemini extraction; human-review policy |
| [03 · Payables aging and action digest](workflows/03-aging-digest.n8n.json) | Hosted manual QA execution 35747, self-test PASS |
| [04 · Daily owner email digest](workflows/04-owner-digest.sdk.ts) | Validated n8n workflow, 20:00 IST; dedicated SMTP and report credentials required; live delivery test passed |

All four sanitized workflow exports and their Workflow SDK source are included. The first three workflows are tested drafts; workflow 04 is published in the project instance, and Gmail accepted its manual test message. The portable SMTP export remains inactive with delivery disabled until the importer configures their own credentials and recipient. No real bank payments were initiated. Do not publish unauthenticated endpoints. The [evidence directory](evidence/) contains sanitized actual execution receipts, test logs, browser captures and scope notes. [Workflow maps](workflows/README.md) describe the genuine exported nodes; they are not claimed to be n8n canvas screenshots. All four original n8n editor screenshots are available in the [workflow atlas](workflows/README.md). Here is the invoice validation canvas:

![Original n8n invoice validation workflow](evidence/n8n/01-Invoice-Validation-Canvas.jpg)

**More genuine n8n editor captures:** [02 — AI invoice extraction](evidence/n8n/02-AI-Invoice-Extraction-Canvas.jpg) · [03 — Payables aging and action digest](evidence/n8n/03-Payables-Aging-Digest-Canvas.jpg) · [04 — Published daily SMTP owner digest](evidence/n8n/04-Daily-Owner-Digest-Canvas.jpg) · [Canvas capture notes](evidence/n8n/README.md).

![Original published SMTP daily digest workflow](evidence/n8n/04-Daily-Owner-Digest-Canvas.jpg)

## Run the demo

Requirements: Node.js 24, npm. The new Node document service uses PDF.js, packaged Tesseract WASM, and local language data; no separate OCR executable or API key is needed. Poppler and native Tesseract are needed only for the legacy OCR regression tests and direct legacy intake API. Windows users can install these tools in PATH or run WSL.

```sh
git clone https://github.com/Siddhesh2006-nn/FinFlow.git
cd FinFlow
npm ci
npm test
npm start
```

Open http://127.0.0.1:4173. Select **Home → Add one document → Read document → Check & save document → Save document**. Open any saved INR invoice later and choose **Save & check for approval** after verifying its full details. Confirm fields against the original, approve with a note, select **Reconciliation → Load matching example → Run matching** and inspect Audit trail. The 13 starting records and all invoice documents are fictional.

For VS Code, open the cloned folder or `FinFlow.code-workspace`. See the preconfigured launch profile and tasks in `.vscode/`.

```sh
npm run preview  # standalone synthetic HTML; no credentials
npm run verify   # tests + preview build
```

## Quick start — simplified workflow

1. **Add one document**: PDF, image, Word or text; alternatively enter details manually.
2. **Check & save**: only essential fields appear first; open Items, Tax & amounts, or Supplier, customer & purchase order if needed. Save is available for every currency. Incomplete documents are saved as drafts.
3. **Import many invoices**: download the CSV template, fill one invoice per row, upload CSV or Excel (.xlsx), inspect the preview, and save selected rows. A bulk import creates separate document records, not approved invoices.
4. **All documents**: search by document number or supplier, reopen and edit saved records. For Indian INR invoices, complete all fields, verify the original, and use **Save & check for approval**. Failed checks appear under Fix issues; otherwise review under Approve invoices.
5. **Match payments**: upload bank CSV or paste records; only exact matches against approved invoices are reconciled. More tools & settings contains suppliers/orders/receipts, reports, policies and activity.

The existing n8n workflow contracts are unchanged. The new document register and spreadsheet parser are application-side, before the deterministic approval workflow. No automated payments. Existing Supabase owner isolation and access approvals remain in place; document records are stored in the owner's workspace JSON; original bytes are stored separately in the private Supabase Storage bucket and retrieved only through the approved owner API.

## Document extraction (hosted and local)

- **PDF:** built-in text extraction plus page-by-page OCR for scanned or mixed PDFs.
- **Images:** PNG, JPEG, WebP, TIFF (including multiple pages), BMP, GIF (first frame), and AVIF.
- **Office and text:** DOCX, XLSX, CSV and TXT; extraction operates on document text/cells, not Office macros or external links.
- Maximum **3 MiB** per file and **12 PDF/TIFF pages or workbook sheets** (bounded compute and platform upload limits). English OCR; password-protected files, unreadable handwriting, damaged files and unsupported formats are rejected or require manual correction.
- Universal document review detects document type, jurisdiction, source currency, localized dates/numbers, parties, identifiers, PO/reference, line items, taxes, discounts, charges and credit/balance fields. The form adapts to India GSTIN/HSN, US sales tax, EU/UK/UAE VAT, Canadian GST/HST and other tax labels; add/edit arbitrary line items, tax entries and custom fields, reveal optional fields, and export JSON or CSV. Only reviewed Indian INR invoices enter the existing GST validation/approval ledger. Other documents can now be saved, reopened, edited and exported from All documents; no FX conversion or international statutory validation. Uncertain values stay editable and must be verified.
- Hosted `POST /api/extract` is a Node.js Vercel Function, checks the same verified, approved Supabase identity, and does not persist the upload during extraction. When the user chooses Save, the existing workspace API securely retains the original byte-for-byte and stores its record metadata. OCR runs in the service, not via an external OCR provider.
- [Document processing guide](docs/DOCUMENT-EXTRACTION.md) · [Regression report](evidence/v3/document-extraction-tests.log)

## Hosted access and Vercel

**Live:** [finflow-ten-jade.vercel.app](https://finflow-ten-jade.vercel.app/). The GitHub-backed Vercel deployment completed on December 27, 2026 and the public login screen was verified. No signed-in customer data is exposed from the public page.

![Actual live Vercel authentication screen](evidence/v3/FinFlow-v3-Live-Authentication.jpg)

The hosted build has a separate Supabase-authenticated login gate with verified email, pending requests, owner-only approval/revocation and session refresh. New verified users remain pending; the owner opens **Settings → Access requests** to approve them. Each user operates an isolated synthetic workspace rather than a shared client ledger. Revocation locks the UI at the next API call or access check (20-second poll), and the database rechecks approval before any workspace commit.

Set the following Vercel environment variables, then import the repo using the Other framework preset. `vercel.json` builds `dist/`.

```env
FINFLOW_SUPABASE_URL=https://your-project-ref.supabase.co
FINFLOW_SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
```

Use **only an enabled publishable key** in frontend configuration. A new project needs the ordered migrations, a provisioned owner address, Auth email confirmation and redirect settings, and the JWT-verified Edge Function. [Full deployment and operating guide](docs/DEPLOYMENT.md).

## Repository structure

```
FinFlow/
├── api/                  # Authenticated hosted Node document extraction
├── public/               # Dashboard, login, CSS and access controls
├── src/                  # Rules, OCR, local API/store, Vercel and preview builds
├── supabase/
│   ├── migrations/       # Workspace, audit, owner approval and access grants
│   └── functions/finflow/ # JWT-verified Edge Function
├── workflows/            # Actual sanitized n8n exports and SDK sources
├── fixtures/             # Synthetic documents and reference records
├── tests/                # Validation, persistence, API and auth/build tests
├── evidence/             # Actual screenshots/video, tests and execution receipts
├── docs/                 # Blueprint, deployment, employer research
├── .github/workflows/    # CI
├── .vscode/              # Debugger and development tasks
├── FinFlow.code-workspace
├── vercel.json
└── README.md
```

## Verification and limits

- **85 local tests passing**, including digital PDF, real PNG/JPEG OCR, scanned/multipage PDF, DOCX/XLSX, actual synthetic credit-note image, US/Indian/German/UAE/Canadian invoice cases, ambiguous currency safeguards and hosted access checks with simulated Auth responses.
- Actual PDF, scanned PDF and PNG/JPEG OCR, API lifecycle, batch matching, corrections, reference locks and restart persistence tested.
- Actual browser walkthrough of invoice intake, approval, bank matching and audit trail passed.
- Dedicated Supabase project migration, Edge Function v2 deployment, owner configuration and database access checks verified. Unknown/unverified users denied; public browser roles cannot access approval tables or RPCs.
- Vercel deployment and the public sign-in gate were verified. Supabase has email confirmation enabled, anonymous sign-ins disabled, and the exact production URL saved as its Site URL and only redirect. Cloud signup, email verification delivery, live approval/revocation and authenticated n8n-to-dashboard integration still require end-to-end verification. Google OAuth is not configured. No independent maker-checker RBAC, ERP posting, real bank API, partial PO billing, tax registry or calibrated AI confidence. The extra approval threshold is an additional confirmation, not a second independent role.
- Security advisor informational notices about RLS with no policies are intentional for backend-only tables. Production use requires dedicated role segregation, privacy/retention, backup/recovery, secure uploads and real integration acceptance testing.

[Master blueprint](docs/CLIENT-BLUEPRINT.md) · [Release checks](evidence/v3/) · [Local test log](evidence/v2/release-regression.log)
