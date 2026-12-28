# Document intake and review

## Use the feature

Sign in to the approved workspace. Choose **Invoices → New invoice**, select a document (or paste text), then choose **Extract invoice details**. The universal review form adapts to the detected document type, supplier country, currency and tax regime. Correct any detection using the editable identity fields.

- Indian GST: GSTINs, HSN/SAC, units, CGST/SGST/IGST, PO and bank-ending fields.
- US and Canada: source currency, month-first US dates, sales tax, EIN or GST/HST identifiers.
- Europe, UK, UAE and other jurisdictions: source VAT/TRN/tax IDs, literal tax labels, decimal-comma quantities and totals when unambiguous.
- Credit/debit notes, pro forma invoices and receipts: document-specific number/date; credit used and remaining for credit notes.
- Any format: add or remove line items, taxes and custom source fields; show optional fields, compare raw text, and download JSON or CSV.

All extraction requires review. Unknown jurisdiction, unspecified dollar currency and ambiguous dates are not silently resolved. The jurisdiction is a heuristic inferred from document identifiers and address text; review cross-border invoices carefully. When the original clearly describes a foreign currency or credit/debit document, it cannot be posted to the Indian ledger. Only an Indian INR invoice can use **Save & validate INR invoice**. Ordinary validation, duplicate detection, PO/receipt matching and supplier rules still apply. Unconfirmed Indian invoices stay in the exception queue. All other documents are review/export-only; there is no global payable ledger, currency conversion or foreign statutory validation in this release.

## Node service

The hosted same-origin POST /api/extract endpoint verifies the bearer JWT through the existing Supabase access endpoint and denies pending/revoked accounts. No database migration, service-role key, OCR API key or extra server is required. Raw document bytes and OCR text are transient and not persisted by the extraction service. The UI saves only the structured invoice fields using existing authenticated Supabase endpoints. The standalone HTML preview handles text only; use the local or hosted Node workspace for OCR.

Supported uploads: searchable and scanned PDF, JPEG, PNG, WebP, TIFF, BMP, first-frame GIF/AVIF, DOCX, XLSX, CSV, TXT. Images and PDFs have bounded pixels, file sizes, and page counts. English OCR recognizes printed text; the parser recognizes selected translated Latin-script headings, but OCR is not multilingual. No guarantee of exact transcription, handwriting recognition, or full field extraction from every layout. Layout heuristics may require corrections, especially unfamiliar tax conventions or multiple invoices in one file. Do not upload sensitive live customer documents to this synthetic portfolio workspace. Financial validation is scoped to INR and Indian GST, not international tax rules.

Limits: 3 MiB per upload (base64 JSON stays below Vercel's default 4.5 MB request limit); 12 PDF/TIFF pages or Excel sheets; 80,000 characters. Split larger files. Password-protected/invalid files are rejected. OCR is CPU-intensive and may take longer than searchable PDF extraction.

## Tests

Run npm ci, then npm test. The tests include actual synthetic printable PDF and image fixtures, a scanned PDF, a two-page PDF, DOCX/XLSX extraction, layout parsing, real synthetic credit-note OCR, regional invoice cases (IN, US, DE, AE, CA), ambiguous dates/currencies, missing fields, invalid uploads and authorized/unauthorized function requests (auth is mocked; real document extraction is not mocked). Legacy tests additionally use the installed system Poppler and Tesseract binaries.

The n8n Gemini extraction workflow remains a separate draft integration; this release does not require its publication or send document contents to an external AI provider.
