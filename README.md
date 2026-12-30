# Secret Education — Finance & Management System

A modular, English-language finance-management starter for Secret Education, Nepal. The frontend is plain HTML/CSS/vanilla JavaScript. Supabase provides authentication, PostgreSQL, row-level security and private file storage. Chart.js 4.6.4 powers the dashboard; Supabase JS 2.121.0 provides the browser client.

> **Deployment status:** this is a secure Phase 1 foundation, not a certified or fully audited accounting package. Database-backed flows in this repository are implemented in the SQL migration and frontend, but a live Supabase project must be configured and tested before real financial records are entered. No demo student or financial records are seeded.

## Included in this build

- Secure email/password sign-in and password-reset email flow.
- Organisation membership and role model: owner, administrator, accountant, fee officer, HR officer and read-only auditor.
- PostgreSQL row-level security, role-specific read policies, least-privilege grants and composite organisation-scoped foreign keys; the browser cannot delete financial rows or write journal lines directly.
- Student directory, course catalogue, batch register and staff directory.
- Fee invoices with one invoice line in the current UI, invoice issuance and a journal posting.
- Student fee collection with database-side balance validation, unique receipt numbers and idempotency protection.
- Expense and other-income vouchers with transactional posting to the general ledger.
- Payroll period entries, approval/accrual and salary payment posting.
- Cash and bank account records, including a balanced opening-balance journal entry.
- Double-entry journal tables, chart of accounts, audit history and private document-storage bucket policies.
- Dashboard: income vs expenses, financial composition, admissions, fee collection vs receivables, expenses, salary paid/payable, course billing, expense categories, cash flow, P&L trend and receivables ageing.
- Printable invoice/receipt windows, CSV report export and organisation JSON backup export.
- Responsive layout for desktop, tablet and mobile.

## Role access model

The interface and database read/write policies are scoped by the current organisation membership:

| Role | Access scope |
|---|---|
| Owner | Institute settings, all workspace modules and administration through Supabase Auth / membership setup |
| Administrator | Institute settings, admissions, finance, payroll and operational modules |
| Accountant | Student receivables, fee collection, staff/payroll records, expenses, income, accounts, reports and audit history |
| Fee officer | Student, course, batch, invoice and fee-collection workflows; no staff/payroll or operating-expense ledger |
| HR officer | Staff and payroll workflows; no student fee or operating-expense ledger |
| Auditor | Read-only access to operational and accounting records, plus audit history |

The role matrix is enforced by PostgreSQL RLS as well as the navigation. `cash_accounts` are visible to institute members because fee and payroll collection forms need account choices; bank account numbers should only be stored in masked form.

## Important limitations before production use

The following items are intentionally not represented as complete:

1. **Refunds, reversals and void approvals:** posted transactions are not deletable, but an end-user reversal workflow and approval matrix still need to be completed before production.
2. **Full billing:** the current invoice UI creates one line item; multi-line templates, fee plans, recurring invoices, scholarships, installment schedules, credit notes and refunds are not fully implemented.
3. **Enrolment/batch operations:** student admission creates a course enrolment and supports optional batch assignment; batch records can be maintained. Full subject/semester timetabling, transfers, multiple concurrent enrolments and enrolment-history screens remain to be built.
4. **Payroll advances and HR:** monthly accrual and partial payment are supported; advance settlement, allowances policies, tax withholding, leave, attendance, payslips and approvals need further work.
5. **Bank reconciliation:** account-level cash movements exist; importing bank statements and reconciling unmatched statement lines is not yet implemented.
6. **Nepal compliance:** NPR, institute PAN/VAT profile fields and Kathmandu timezone are present. Verified VAT invoice rules, tax withholding, IRD integration and a reliable Bikram Sambat date-conversion workflow are not implemented. Ask a qualified Nepal accountant to define the required tax treatment.
7. **Payment gateways:** eSewa, Khalti and Fonepay are payment-method labels only. They do not initiate or verify a live payment. Never mark a gateway payment paid without server-side signature/webhook verification.
8. **Storage UI:** a private storage bucket and policies are created, but upload/download screens and per-document metadata workflows remain to be added.
9. **User administration:** role storage and RLS are ready for assigned users. An owner-facing invite, deactivate and role-management screen is not yet included.
10. **Backup operations:** the UI can export a JSON snapshot. Configure provider-level scheduled backups and test restores separately; browser export is not an automated disaster-recovery plan.
11. **Formal accounting statements:** the included income/expense and trial-balance views are operational reports from posted journals. Expense and other-income workflows currently post when paid/received, while fee invoices accrue revenue when issued; this is not a complete accrual accounting system. Vendor bills, accounts-payable accruals, fixed assets, depreciation, tax provisions, opening-balance review, period close and accountant validation are still required before statutory use.
12. **Automated verification:** pure calculation unit tests are included. Live Supabase integration, RLS role-matrix tests and browser end-to-end tests must be run against the actual project before production release.

## 1. Create the Supabase project

1. Create a new project at [Supabase](https://supabase.com/).
2. Open **Project Settings → API** and copy the Project URL and the publishable key (or legacy anon key).
3. Open **Authentication → Providers → Email** and enable email/password sign-in.
4. Turn off public sign-ups after the initial owner account is created. This is an internal institute system; user creation should be controlled by an administrator.
5. Under **Authentication → URL Configuration**, add your local development URL and your final GitHub Pages/custom-domain URL to the allowed redirect URLs.

The browser key is a publishable/anon key. It is safe to be visible only when all exposed tables are protected with the supplied RLS policies. **Never use a `service_role` key in this repository.**

## 2. Apply the database migration

1. In Supabase, open **SQL Editor → New query**.
2. Copy the complete contents of `supabase/migrations/0001_initial_schema.sql`.
3. Run it once against a **new/empty project**.
4. Confirm the query completes successfully. If it reports an error, stop and resolve the SQL error before deploying the frontend.

The migration creates the schema, default chart of accounts, a zero-balance Cash in Hand account when an organisation is created, RLS policies, private storage policies and transaction-posting functions.

## 3. Create the first Owner account

1. Open **Authentication → Users → Add user** and create the institute owner's email/password account.
2. Copy the new user's UUID from the Users table.
3. In the SQL Editor, run the first statement below and copy its returned organisation UUID:

```sql
insert into public.organizations (name, legal_name, currency_code, timezone)
values ('Secret Education', 'Secret Education', 'NPR', 'Asia/Kathmandu')
returning id;
```

4. Replace the sample UUIDs in the next statement with the real organisation UUID and Auth user UUID:

```sql
insert into public.memberships (org_id, user_id, role)
values ('YOUR_ORGANIZATION_UUID', 'YOUR_AUTH_USER_UUID', 'owner');
```

5. Sign in through the web app. The organisation and role membership connect your user to the finance workspace.

To add other users, create them in Supabase Auth and assign a membership row with one of the supported roles. Do not enable untrusted public registration.

## 4. Configure the frontend

Open `js/config.js` and replace the two values:

```js
export const APP_CONFIG = {
  supabaseUrl: 'https://YOUR_PROJECT_REF.supabase.co',
  supabaseAnonKey: 'YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY',
  appName: 'Secret Education Finance & Management',
  pageSize: 25,
  defaultCurrency: 'NPR'
};
```

Use your actual Supabase Project URL and publishable/anon key. Do not paste any secret/service-role key.

## 5. Run locally

This is a static project and does not need a build step. From the repository root, run:

```bash
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). The app must be served over HTTP rather than opened as a `file://` page because it uses JavaScript modules.

## 6. Publish on GitHub Pages

1. Create a GitHub repository, for example `secret-education-finance`.
2. Upload the complete folder contents, keeping `index.html` at the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
5. Save and wait for GitHub's deployment to finish.
6. Add the deployed URL to Supabase Auth's allowed redirect URLs.

GitHub Pages hosts only the public frontend. Supabase remains responsible for storing and securing the institute's data.

## 7. Test the included financial calculation utilities

Install Node.js 20+ and run:

```bash
node --test tests/financeMath.test.mjs
```

The tests cover invoice balances, payroll outstanding, journal balancing and account cash balances. They do not test Supabase networking, SQL migrations or RLS policies.

## File structure

```text
secret-education-system/
├── index.html
├── .nojekyll
├── README.md
├── ARCHITECTURE.md
├── SECURITY.md
├── assets/
│   └── secret-education-logo.webp
├── css/
│   └── styles.css
├── js/
│   ├── app.js
│   ├── auth.js
│   ├── charts.js
│   ├── config.js
│   ├── db.js
│   ├── financeMath.js
│   ├── supabase.js
│   └── utils.js
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql
└── tests/
    └── financeMath.test.mjs
```

## Design note

The official Secret Education site did not expose readable CSS/design tokens to the research browser during this build. The current interface therefore uses a restrained navy, off-white, royal-blue and red-accent palette derived from the supplied logo and the previous approved dashboard direction. It is **not claimed to be a pixel-exact extraction** of the main website's original CSS. Provide a screenshot or CSS token values for exact matching.
