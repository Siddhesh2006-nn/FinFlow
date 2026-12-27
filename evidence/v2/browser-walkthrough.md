# Browser QA — 27 December 2026
Actual deployed-build static source was opened in the managed preview browser. Synthetic data only.
- Overview loaded with 13 invoice records, 5 approved open, 3 pending, 3 exceptions, 2 reconciled.
- New invoice / Load sample invoice / Extract & validate created INV-NEW-75389707 as pending approval (14 total).
- Invoice details showed 13 clear validation checks.
- Approved with the reason "Synthetic browser QA: PO, receipt, and amount verified".
- Reconciliation / Load matching example / Run matching matched UTR-DEMO-1798375408820, amount INR 29,500; 1 matched, 0 review.
- Audit trail showed INGESTED, APPROVED, RECONCILED for invoice #14 with note and bank reference.
- Screenshots are genuine captured browser screenshots from this run, prior to the small follow-up display correction (closed records no longer display days overdue; decimal currency preserved).
- No application-origin errors were observed in console; browser extension metadata errors were unrelated.
- Cloud authenticated account integration remains unverified end-to-end; no real bank or payment API used.
