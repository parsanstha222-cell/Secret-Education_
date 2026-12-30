# Secret Education Finance — Architecture & Implementation Plan

## 1. Product boundary

This repository is the Phase 1 finance platform foundation for one or more Secret Education organisations. It is intentionally empty of student, employee, invoice, payment and expense demo data. Organisation setup creates only a standard chart of accounts and a zero-balance Cash in Hand account.

The application is split into:

- **Static frontend:** HTML, CSS and ES modules. It can be hosted on GitHub Pages or another static host.
- **Identity:** Supabase Auth email/password sessions and password-reset flow.
- **Application data:** Supabase PostgreSQL. Every operational record carries an `org_id`.
- **Authorization:** PostgreSQL RLS policies, least-privilege grants, role checks inside security-definer RPCs, and tenant-consistent composite foreign keys.
- **Financial posting:** Database RPCs create operational postings and balanced journal entries within one database transaction.
- **Files:** private Supabase Storage bucket with organisation-prefixed object paths; upload UI is a later phase.
- **Charts:** Chart.js for dashboard visualisations.

The browser uses only the Supabase publishable/anon key. A service-role key, database password or other privileged secret must never be placed in this repository.

## 2. Runtime architecture

```text
Browser
  ├── index.html
  ├── css/styles.css
  └── js modules
       ├── app.js          navigation, forms, page rendering, actions
       ├── auth.js         sign-in, sign-out, session and reset
       ├── supabase.js     public client configuration
       ├── db.js           scoped queries, pagination and RPC calls
       ├── financeMath.js  tested pure financial calculations
       ├── charts.js       Chart.js lifecycle and rendering
       └── utils.js        formatting, date and UI helpers
              │
              ▼ HTTPS + authenticated user JWT
       Supabase API
         ├── Auth
         ├── PostgreSQL + RLS
         │    ├── organisation membership
         │    ├── operational records
         │    ├── accounting records
         │    ├── audit log
         │    └── transactional posting functions
         └── private Storage bucket
```

GitHub Pages serves only the frontend files. It is not a database, authentication server or secure place for private financial records. Supabase remains the data and identity service.

## 3. Data model

### Identity and organisation

- `organizations`: institute identity, contact details, PAN/VAT fields, currency, fiscal-year start month and timezone.
- `profiles`: minimal user profile connected to Supabase Auth.
- `memberships`: user-to-organisation relationship, role and active status.

### Academic operations

- `courses`: +2, NEB, BBS, MBS, BBA, BHM and custom programmes.
- `batches`: intake, academic year, semester and course group.
- `students`: student identity and guardian/contact details.
- `enrollments`: course, batch, academic year, semester, fee and discount for an enrolled student.
- `fee_heads`: configurable fee category catalogue.

### Receivables and cash operations

- `fee_invoices`: student invoice, date, due date, period, totals and state.
- `fee_invoice_items`: invoice line detail.
- `payments`: numbered fee receipts, cash account, method, reference and idempotency key.
- `cash_accounts`: cash, bank and wallet accounts with masked account metadata and opening balance.
- `expenses`: expense vouchers and their posting state.
- `other_income`: non-fee income vouchers.
- `vendors`: supplier identity and contact details.

### HR and payroll

- `staff`: staff number, profile, subjects, employment state and base salary.
- `payroll_entries`: staff payroll by explicit period, gross pay, allowances, bonus, deductions and generated net salary.
- `salary_payments`: partial/full payments against an approved payroll entry.

### Accounting and controls

- `chart_of_accounts`: account codes and account types.
- `journal_entries`: numbered accounting vouchers.
- `journal_lines`: debit and credit details.
- `audit_logs`: actor, operation, table, record identity and before/after data.

All organisation-scoped parent-child links use composite foreign keys so a record in one organisation cannot reference another organisation's course, student, batch, invoice, staff member, payroll entry, cash account, vendor or ledger account.

## 4. Financial posting rules

The application does not allow browser code to write journal lines directly. Posting functions perform the operational update and journal creation atomically.

| Business event | Debit | Credit |
|---|---|---|
| Issue student fee invoice | Student fee receivable | Course fee revenue |
| Receive student payment | Cash / bank | Student fee receivable |
| Post paid operating expense | Operating expense | Cash / bank |
| Receive other income | Cash / bank | Other income |
| Approve payroll | Salary expense | Salary payable |
| Pay approved salary | Salary payable | Cash / bank |
| Add a cash/bank account with opening funds | Cash / bank | Opening balance equity |

Amounts use `NUMERIC(14,2)`. Receipt, invoice and voucher numbers are generated by database sequences. Fee and payroll payment functions validate the remaining balance and accept idempotency keys to protect against duplicate submissions.

**Accounting boundary:** the current expense and other-income workflows post when paid/received, while fee invoices recognise course-fee revenue when issued. This is a mixed operational posting model, not a complete accrual accounting package. Vendor bill accruals, refunds/credit notes, tax provisions, fixed assets/depreciation, close procedures and statutory report sign-off are not yet implemented.

## 5. Role model

| Role | Intended access |
|---|---|
| Owner | Full institute access and membership administration |
| Administrator | Institute settings and operational administration |
| Accountant | Student receivables, fee transactions, staff/payroll, expenses, income, cash/bank, accounting and audit |
| Fee officer | Student, course, batch, invoice and fee collection workflows |
| HR officer | Staff and payroll workflows |
| Auditor | Read-only operational and accounting records plus audit history |

The menu is filtered by role for usability. This is not the security boundary: RLS and the database functions independently enforce data access and write privileges. Cash account names and masked account data are visible to organisation members for collection/payment forms; do not store full bank account numbers in the masked field.

## 6. Transaction and security principles

1. Every business record is scoped to an organisation.
2. Every organisation-to-child relationship is checked by composite foreign keys.
3. RLS is enabled on exposed business tables.
4. Public/anonymous roles receive no business-data access.
5. No authenticated client `DELETE` grant is provided for accounting records.
6. Posted accounting rows are not editable through ordinary forms; reversals/void workflows are planned before production use.
7. High-impact posting functions re-check membership and role in PostgreSQL.
8. Payment RPCs validate balances, lock the invoice/payroll row and use unique idempotency keys.
9. Audit triggers capture insert/update/delete activity for operational and ledger tables.
10. Only publishable browser credentials belong in frontend configuration.

## 7. Phase plan

### Phase 1 — Current repository foundation

- Sign-in, sign-out and password reset.
- Organisation membership and six role types.
- Student, course, batch and staff directory workflows.
- Fee invoice issue, collection and printable invoice/receipt.
- Expense and other-income vouchers.
- Payroll draft, approval/accrual and partial salary payment.
- Cash/bank account list and opening-balance journal.
- Double-entry journals, operational dashboard, initial reports and audit history.
- Organisation JSON export, CSV export and responsive interface.

### Phase 2 — Complete finance operations

- Multi-line fee plans, recurring instalment schedules, scholarships, waivers, credit notes, refunds and controlled reversals.
- Vendor bills and accounts-payable workflow.
- Cash/bank transfer vouchers and bank statement import/reconciliation.
- Full student ledger and statement-of-account screen.
- Staff salary structures, payslips, advances and settlement, tax/deduction configuration.
- Owner-facing user invitations, deactivation and role assignment.
- Secure document upload/download UI and per-document access rules.
- Fiscal-year close, full Balance Sheet and configurable reporting periods.

### Phase 3 — Nepal localisation and integrations

- Bikram Sambat date display and verified conversion workflow alongside Gregorian storage.
- Accountant-reviewed PAN/VAT invoice and tax handling for applicable cases.
- eSewa, Khalti and Fonepay server-side checkout/webhook integration.
- Scheduled encrypted backups with restore drills.
- Notifications, fee reminders and configurable approval workflows.

### Phase 4 — Verification and release hardening

- Run migration against a disposable Supabase project.
- Test every role against every RLS-protected table (positive and negative matrix).
- Integration tests for invoice, payment, expense, income, payroll and reversal transactions.
- Browser end-to-end tests for every menu, form, pagination, printing and export workflow.
- Concurrency tests for duplicate submissions and simultaneous fee payments.
- Security review, accessibility review, mobile browser QA and accountant sign-off.

## 8. Local verification

Run the included calculation tests:

```bash
npm test
```

Run a local static server from the project root:

```bash
python -m http.server 8000
```

Open `http://localhost:8000`, configure `js/config.js`, apply the SQL migration to a new Supabase project and create the first Owner membership using the steps in `README.md`.

The JavaScript syntax and six pure calculation tests are checked in the delivered build. A live database migration, Auth/RLS matrix, payment concurrency and browser end-to-end run still require a configured Supabase project and must be completed before real institute records are used.
