# FinFlow n8n automation atlas
Three actual sanitized workflow exports, with original screenshots captured directly from the signed-in n8n editor. The supplementary flow diagrams are derived from the exported JSON. All flows remain drafts; import into your own n8n and configure authentication before publishing.

## FinFlow | 01 | Invoice validation and 3-way match
[Import JSON](01-invoice-validation.n8n.json) · [Actual original canvas screenshot](../evidence/n8n/01-Invoice-Validation-Canvas.jpg)

![Invoice validation original n8n canvas](../evidence/n8n/01-Invoice-Validation-Canvas.jpg)
```mermaid
flowchart LR
  N0["Run synthetic QA"]
  N1["Build QA cases"]
  N2["Validate and match"]
  N3["Verify expected result"]
  N4["Eligible for human approval?"]
  N5["Approval queue result"]
  N6["Exception queue result"]
  N7["Decision API (draft)"]
  N8["Read request"]
  N0 --> N1
  N1 --> N2
  N2 --> N3
  N3 --> N4
  N4 --> N5
  N4 --> N6
  N7 --> N8
  N8 --> N2
```

## FinFlow | 02 | AI invoice extraction
[Import JSON](02-ai-extraction.n8n.json) · [Actual original canvas screenshot](../evidence/n8n/02-AI-Invoice-Extraction-Canvas.jpg)

![AI invoice extraction original n8n canvas](../evidence/n8n/02-AI-Invoice-Extraction-Canvas.jpg)

```mermaid
flowchart LR
  N0["Test synthetic invoice"]
  N1["Synthetic invoice text"]
  N2["Extract structured fields"]
  N3["Gemini invoice extractor"]
  N4["Parse and gate AI output"]
  N5["AI extraction API (draft)"]
  N6["Untrusted text input"]
  N0 --> N1
  N1 --> N2
  N2 --> N4
  N3 --> N2
  N5 --> N6
  N6 --> N2
```

## FinFlow | 03 | Payables aging and action digest
[Import JSON](03-aging-digest.n8n.json) · [Actual original canvas screenshot](../evidence/n8n/03-Payables-Aging-Digest-Canvas.jpg)

![Payables aging and action digest original n8n canvas](../evidence/n8n/03-Payables-Aging-Digest-Canvas.jpg)

```mermaid
flowchart LR
  N0["Manual digest QA"]
  N1["Read approved snapshot"]
  N2["Calculate aging and follow-ups"]
  N3["Validate digest output"]
  N0 --> N1
  N1 --> N2
  N2 --> N3
```

## Verified executions
- 01: [14-case validation QA](../evidence/v1/n8n-validation-qa.json) and [webhook test](../evidence/v1/n8n-webhook-test.json).
- 02: [synthetic AI extraction result](../evidence/v1/n8n-live-ai-extraction.json).
- 03: [payables aging digest run](../evidence/v2/n8n-aging-digest.json).

All three screenshots above are genuine n8n editor captures. The supplementary workflow maps are generated from the actual JSON exports, and the linked receipts document genuine executions. See [capture notes](../evidence/n8n/README.md).

## FinFlow | 04 | Daily owner email digest
[Workflow SDK](04-owner-digest.sdk.ts) · [Credential setup and testing](../docs/OWNER-DIGEST.md)

```mermaid
flowchart LR
  T["Every day · 20:00 IST"] --> R["Read owner finance summary"]
  R --> G["Send HTML email via dedicated Gmail"]
```

A validated n8n draft, with the Gmail node disabled until its dedicated account is authorized. The protected summary endpoint returns only an aggregate report with the owner-configured recipient. No service-role key or original invoice files are shared with n8n.
