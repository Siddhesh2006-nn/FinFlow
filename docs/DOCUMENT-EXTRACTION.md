# Document intake and review

## Use the feature

Sign in to the approved workspace. Choose **Invoices → New invoice**, select a document (or paste text), then choose **Extract invoice details**. Review all detected fields and line items, compare against the expandable extracted text and the original document, correct any blanks/errors, and select verified only when the values and INR currency have been checked. Click **Save & validate invoice**. Ordinary validation, duplicate detection, PO/receipt matching and supplier rules still apply. An unverified extraction stays in the exception queue.

## Node service

The hosted same-origin POST /api/extract endpoint verifies the bearer JWT through the existing Supabase access endpoint and denies pending/revoked accounts. No database migration, service-role key, OCR API key or extra server is required. Raw document bytes and OCR text are transient and not persisted by the extraction service. The UI saves only the structured invoice fields using existing authenticated Supabase endpoints. The standalone HTML preview handles text only; use the local or hosted Node workspace for OCR.

Supported uploads: searchable and scanned PDF, JPEG, PNG, WebP, TIFF, BMP, first-frame GIF/AVIF, DOCX, XLSX, CSV, TXT. Images and PDFs have bounded pixels, file sizes, and page counts. English OCR recognizes printed text; no guarantee of exact transcription, handwriting recognition, or full field extraction from every layout. Layout heuristics may require corrections, especially unfamiliar tax conventions or multiple invoices in one file. Do not upload sensitive live customer documents to this synthetic portfolio workspace. Financial validation is scoped to INR and Indian GST, not international tax rules.

Limits: 3 MiB per upload (base64 JSON stays below Vercel's default 4.5 MB request limit); 12 PDF/TIFF pages or Excel sheets; 80,000 characters. Split larger files. Password-protected/invalid files are rejected. OCR is CPU-intensive and may take longer than searchable PDF extraction.

## Tests

Run npm ci, then npm test. The tests include actual synthetic printable PDF and image fixtures, a scanned PDF, a two-page PDF, DOCX/XLSX extraction, layout parsing, missing fields, invalid uploads and authorized/unauthorized function requests (auth is mocked; real document extraction is not mocked). Legacy tests additionally use the installed system Poppler and Tesseract binaries.

The n8n Gemini extraction workflow remains a separate draft integration; this release does not require its publication or send document contents to an external AI provider.
