# FinFlow AI — Master blueprint v2
## Business problem
AP teams lose time on manual invoice entry, duplicate payments, PO/receipt mismatches, delayed approvals and bank-reconciliation backlogs. FinFlow's objective is to expose actionable exceptions and allow human control rather than let an AI agent make financial decisions.
## Operators
Finance owner manages policies, supplier master, purchasing references, decisions and matching. Future client deployment requires separated intake/approver/auditor roles and independent bank-detail confirmation.
## Workflows
1. Intake (manual/upload; local PDF/OCR or text, optional n8n AI fallback) → strict validation → pending or exception.
2. Exception correction → prior revision retained → deterministic revalidation.
3. Human approval → optional extra confirmation → approved, locked PO; rejection is final in this version.
4. Statement CSV batch → match exactly a unique approved invoice, amount and new reference → reconcile or review; never initiate money movement.
5. Aging → current / 1–30 / 31–60 / 61+ overdue bands → follow-up action list; review-only n8n digest.
6. Administration → policies, references, audit export, pause switch.
## Operational design
Original ink/navy rail with violet brand, white data surfaces, strong numeric hierarchy, horizontal aging bars, visible state labels, subtle entrance and chart transitions, responsive breakpoints, native focus and reduced-motion support. Prioritizes next actions and customer controls over decorative charts. Design inspiration: public UI UX Pro Max repository (https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), not a copied interface.
## Backend
Local transaction-safe SQLite JSON workspace for reproducible testing; Auth JWT verified through Supabase Auth; one workspace per user; PostgreSQL CAS commit and server-side command log. Direct anon/authenticated read/write access revoked. Edge server keeps service credential private. This is a portfolio architecture, not yet a scalable accounting ledger.
## Acceptance
40 local tests passed; live browser verified invoice lifecycle; three hosted workflows, including prior AI run; new digest workflow synthetic QA PASS; dedicated project and RLS/grants confirmed. Auth user configuration and end-to-end cloud/n8n smoke tests pending. No payment provider/ERP API or real customer data.
