# Daily owner email & original document vault

## Workflow 04: Daily owner summary
Schedule: 20:00 every day, time zone Asia/Kolkata. Uses only aggregate document counts, currency-separated daily amounts and INR approval/overdue metrics. Recipient is configured by the verified FinFlow owner in the private database, not hardcoded in the repository. No original files or vendor identifiers are included in notifications.

### Connect the automation
1. Sign in as the approved owner. Open **Analytics → Manage email connection**, verify the destination email and choose **Generate connection key**. Click **Copy key**. The key is hidden by default, available only while this dialog is open, and optionally revealed for 15 seconds. Rotating revokes the previous key; revoking stops reporting access.
2. In n8n workflow **FinFlow | 04 | Daily owner email digest**, open **Read owner finance summary**. Select or create the dedicated Templated Custom Auth credential **FinFlow Daily Digest Key**. Set its template to `{"headers":{"Authorization":"Bearer {{api_key}}"}}` and provide the report key as the secret value of `api_key`. Do not put the key in node parameters, the repository or chat. The endpoint rejects missing, unknown and revoked keys; its only permitted action is the read-only owner summary.
3. Open **Send daily owner email**. Create a new Gmail OAuth2 credential named **FinFlow Gmail - dedicated** and authorize the correct Google account. Do not reuse any other project's credentials. Replace any automatically suggested credential, then enable the Gmail node.
4. Execute the HTTP request alone and verify that its response has the intended recipient, subject and HTML. Run an authorized delivery test. Publish the workflow only after a successful test. It is intentionally inactive until credentials are connected. Workflow settings use Asia/Kolkata and do not retain execution data.
5. To stop deliveries, unpublish the workflow and use the dashboard's Revoke key action.

### Security and limitations
- Main Edge API retains JWT authentication and existing access approvals. Original files are stored in a private Supabase bucket; direct anonymous/authenticated access is not permitted. Server retrieves the file by a record from the authenticated user's workspace, not a user-provided object key. A bulk batch shares one file. Limit 3 MiB per upload.
- The original-document timestamp is server-recorded when saved. Printed invoice dates remain separate; reattaching an old file does not reset the record date. Old originals were not retained and must be reattached.
- PDF/images have native browser previews. CSV/XLSX show bounded worksheet cells (101 rows, 30 columns; Excel formulas are shown only as cached values). Download preserves the exact file. DOCX, TIFF and unsupported native preview types can be downloaded. Offline HTML demo previews text and CSV and does not retain originals.
- Report numbers are extracted/saved amounts, not tax filings or bank payments. The daily email excludes seeded synthetic invoices and reports the number excluded. Cross-currency amounts are not added. The scheduled delivery has not been verified until the dedicated Gmail account and read-only key are connected.
