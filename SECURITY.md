# Security checklist

- Never commit the Supabase `service_role` key, database password, private API tokens or production backups.
- Keep public sign-up disabled for this internal system.
- Use a separate Supabase Auth user for each employee; do not share logins.
- Assign the least powerful role that lets each person do their job.
- Review Row Level Security policies before adding any new public-schema table.
- Preserve posted transaction rows. Implement void/reversal journal entries rather than hard deletion.
- Configure MFA for owners and administrators where supported by the Supabase Auth plan and institute policy.
- Restrict storage objects to the private bucket and organisation UUID folder prefix.
- Configure provider-level database backups and verify a restore to a separate project.
- Review Auth logs, database logs, audit logs and unusual sign-in activity.
- Do not put actual student or staff personal data into development/testing environments.
- Obtain accountant review of opening balances, chart of accounts, payroll tax handling, PAN/VAT treatment and statutory statements before real use.
