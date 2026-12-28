# TaskFlow — Supabase To-Do Web App

A responsive multi-user To-Do app built with HTML, CSS, vanilla JavaScript and Supabase Auth/Postgres. Deployable on GitHub Pages.

## Features
- Email/password signup and login
- Per-user tasks stored in Supabase
- Add, edit, complete and delete tasks
- Task priority and due date
- All / Pending / Completed filters
- Admin-only user profile overview
- Row Level Security (RLS) protects records

## 1. Create a Supabase project
1. Create a project at https://supabase.com/.
2. Open **Project Settings → API** (or API Keys).
3. Copy the Project URL and the browser-safe `anon` / publishable key.
4. Never use or publish the `service_role` / secret key in frontend code.

## 2. Create database tables and security
1. In Supabase, open **SQL Editor → New query**.
2. Paste the contents of `supabase-schema.sql`.
3. Run it.
4. In **Authentication → Providers**, ensure Email is enabled.
5. For production, configure your SMTP provider and email confirmation settings.

## 3. Configure the frontend
Edit `config.js`:
- `SUPABASE_URL`: your Supabase Project URL
- `SUPABASE_ANON_KEY`: your browser-safe anon/publishable key

These public browser values are safe to expose only because RLS is enabled and correctly configured. Never paste the service role key here.

## 4. Test locally
Use VS Code Live Server or any static local web server. Opening `index.html` directly may work, but a local server is recommended.
1. Sign up with an email and password (minimum 8 characters).
2. Confirm your email if confirmation is enabled.
3. Log in and add tasks.
4. Create a second test account in a private/incognito window. Verify that it cannot see the first account's tasks.

## 5. Make your account an admin
1. Sign up normally using your intended admin email.
2. Confirm the email and log in once so the profile trigger creates your profile.
3. In Supabase SQL Editor, run this separately after replacing the email:

```sql
update public.profiles
set role = 'admin'
where id = (
  select id from auth.users
  where email = 'YOUR-ADMIN-EMAIL@example.com'
);
```

4. Log out and log back in. The Admin section will appear.

Only run this for an account you control. Never add an admin role field to public signup.

## 6. Deploy to GitHub Pages
1. Upload `index.html`, `style.css`, `app.js`, `config.js` to your repository root.
2. Keep filenames exactly lowercase as shown.
3. In GitHub: **Settings → Pages → Deploy from a branch → main → /(root) → Save**.
4. In Supabase: **Authentication → URL Configuration**:
   - Add your GitHub Pages URL to **Site URL** or **Redirect URLs**, for example `https://YOUR-USERNAME.github.io/To-Do-List/`.
5. Wait for GitHub Pages deployment and open the URL.

## Admin dashboard limitations
The dashboard lists profile names and signup dates and shows aggregate user/task counts. Supabase Auth email addresses are intentionally not exposed to browser code. For email/account administration, use the protected Supabase Dashboard or build a server-side Edge Function with admin authorization. Never use the service role key in GitHub Pages.

## Privacy and security
- RLS policies enforce per-user task access in the database, not just in the UI.
- Users cannot promote themselves to admin through signup or profile updates.
- Collect only data needed for the app and publish a privacy notice/contact.
- Do not collect passwords yourself; Supabase Auth handles credentials.
- Test RLS with two separate accounts before sharing publicly.
