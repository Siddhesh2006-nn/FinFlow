# Document intake and review

## Use the feature

Sign in to the approved workspace. Choose **Home → Add one document** (PDF, photo, Word or text) or **Import many invoices** (CSV / Excel).

### Individual document
- Read the document, check the basic fields, and choose **Save document**. All document types and currencies are supported by the saved records library.
- Open Items, Tax & amounts, Supplier/customer/order, and Notes only as needed. Credit-note amounts remain visible for credit notes. Incomplete documents are saved as drafts rather than discarded.
- Open the saved record from **All documents** to edit it. Only an Indian INR invoice can use **Save & check for approval**, after checking the original and completing GSTIN, PO, received items, dates and taxes. It enters deterministic validation, not automatic approval.
- International invoices, credit notes and other documents stay in their original currency and never enter the Indian payable ledger. They can be saved, edited and exported.

### Bulk CSV / Excel
- Download the CSV template. One row = one document. Essential columns: Invoice number, Supplier, Total, Currency. Include Country and Document type if known; optionally include dates (YYYY-MM-DD), PO, tax IDs, item and tax amounts.
- Upload CSV or a single non-empty .xlsx sheet (maximum 100 invoice rows; 3 MB). Preview and edit basics, deselect rows, and save selected documents. Duplicate and invalid rows are reported individually; successful rows are not re-imported.
- Earlier FinFlow Field/Value single-document CSV exports are also recognized. Review each resulting record; spreadsheet uploads never automatically send documents for approval.

## Node service

The hosted same-origin POST /api/extract endpoint verifies the bearer JWT through the existing Supabase access endpoint and denies pending/revoked accounts. No database migration, service-role key, OCR API key or extra server is required. Raw document bytes and OCR text are transient and not persisted by the extraction service. The UI saves structured document fields in the authenticated owner workspace using new document-save, bulk-save and submit commands; original files and full OCR text are not stored. The standalone HTML preview handles text only; use the local or hosted Node workspace for OCR.

Supported uploads: searchable and scanned PDF, JPEG, PNG, WebP, TIFF, BMP, first-frame GIF/AVIF, DOCX, XLSX, CSV, TXT. Images and PDFs have bounded pixels, file sizes, and page counts. English OCR recognizes printed text; the parser recognizes selected translated Latin-script headings, but OCR is not multilingual. No guarantee of exact transcription, handwriting recognition, or full field extraction from every layout. Layout heuristics may require corrections, especially unfamiliar tax conventions or multiple invoices in one file. Do not upload sensitive live customer documents to this synthetic portfolio workspace. Financial validation is scoped to INR and Indian GST, not international tax rules.

Limits: 3 MiB per upload (base64 JSON stays below Vercel's default 4.5 MB request limit); 12 PDF/TIFF pages or Excel sheets; 80,000 characters. Split larger files. Password-protected/invalid files are rejected. OCR is CPU-intensive and may take longer than searchable PDF extraction.

## Tests

Run npm ci, then npm test. The tests include actual synthetic printable PDF and image fixtures, a scanned PDF, a two-page PDF, DOCX/XLSX extraction, layout parsing, real synthetic credit-note OCR, regional invoice cases (IN, US, DE, AE, CA), ambiguous dates/currencies, missing fields, invalid uploads and authorized/unauthorized function requests (auth is mocked; real document extraction is not mocked). Legacy tests additionally use the installed system Poppler and Tesseract binaries.

The n8n Gemini extraction workflow remains a separate draft integration; this release does not require its publication or send document contents to an external AI provider.
