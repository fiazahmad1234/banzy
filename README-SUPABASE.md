# BENZY LOGISTICS – Supabase integration

## Frontend setup
1. Copy `.env.example` to `.env`.
2. Add your Supabase Project URL and publishable/anon key.
3. Run `npm install`, then `npm run dev`.

Never put a Supabase service-role key in `.env` or any `VITE_*` variable.

## Database
Run `supabase/benzy-schema.sql` in Supabase SQL Editor. It adds the columns used by the current Carrier and Load pages, creator/timestamp fields, JSONB payment/document storage, and role permissions. Existing records whose `created_by` is NULL remain unowned and will not be visible to non-admin users under the owner/admin policies.

The migration replaces policies on `profiles`, `carriers`, `loads`, and `role_permissions`. Review your existing database policies and back up data before running it.

## Admin account management
The Access page calls the `admin-users` Supabase Edge Function. Deploy it:
- `supabase functions deploy admin-users`
- Set `SUPABASE_SERVICE_ROLE_KEY` as a Supabase Function secret (not in the frontend).
The Supabase platform provides `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the function runtime. The function verifies the caller is an admin before creating/updating Auth accounts.

## Notes
- User login is Supabase Auth; rows in `app_users` alone are not login credentials.
- Uploaded carrier/load file names are saved as document metadata by the existing UI; actual binary file uploads are not implemented in this version.
- Dashboard admin message remains local to the browser as in the supplied source.
