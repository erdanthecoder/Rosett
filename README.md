# Rosett

Two websites, one Supabase backend.

| Site | Folder | What it is |
|---|---|---|
| **Rosett Resources** | `web/` | Study resources, flashcard sets, practice and the help desk (the original app, moved to Supabase) |
| **Rosett Quizzing** | `quiz/` | Live quiz games, like a game show: one big screen, everyone plays on their phones |

Both sites share the same accounts, so signing in on one works on the other.

**Live now (GitHub Pages):** Rosett Resources at https://erdanthecoder.github.io/Rosett/ and Rosett Quizzing at https://erdanthecoder.github.io/Rosett/quiz/

To redeploy, build both apps and push `web/dist` to the root of the `gh-pages` branch and `quiz/dist` to its `quiz/` folder.

## Rosett Quizzing

Anyone with an account can make quizzes using three question types: **multiple choice** (2–4 answers, one or more correct), **true / false** and **type the answer** (up to 6 accepted spellings; capitals and stray punctuation are ignored). Each question has its own timer (5–120 s) and can be worth standard, double or no points.

Hosting a quiz opens a game with a 6-digit PIN and a QR code. Players join from any phone with just a nickname; they don't need an account. There are five game modes:

| Mode | How you win |
|---|---|
| ⚡ **Blitz** | Classic speed quiz. Faster correct answers score more, and streaks add a bonus. |
| 💰 **Gold Rush** | Every correct answer opens a treasure chest: gold, ×2, ×3, steal from a rival, swap scores, give some away, or nothing. |
| 🚀 **Rocket Race** | Correct answers boost your rocket, and fast answers boost it twice. First to the finish line wins. |
| ❤️ **Survival** | Everyone starts with lives. A wrong answer costs a heart, and the last player standing wins. |
| 🛡️ **Team Clash** | Players are split into 2–4 balanced teams. The team with the best average wins. |

## Setup

### 1. Database

The project is already set up on Supabase (`ofggquqmhaztwjicuhoy`). To rebuild it in a fresh project, run the files in `supabase/migrations/` in order, either with `supabase db push` or by pasting each one into the SQL editor.

### 2. Run locally

```bash
cd web && npm install && npm run dev     # Rosett Resources → http://localhost:5173
```

```bash
cd quiz && npm install && npm run dev    # Rosett Quizzing  → http://localhost:5174
```

Each app has a `.env.example` file. The Supabase URL and publishable key are already built in as defaults, so you only need to set:

- `web/.env`: `VITE_QUIZ_URL=https://<your quizzing domain>`
- `quiz/.env`: `VITE_RESOURCES_URL=https://<your resources domain>`

### 3. Deploy

Deploy `web/` and `quiz/` as two separate static sites (Vercel, Netlify or Cloudflare Pages all work). For each one, set the root directory to that folder, the build command to `npm run build` and the output directory to `dist`. Security headers are included for every host: `vercel.json` for Vercel, and `public/_headers` for Netlify and Cloudflare.

### 4. Sign-in redirects (required)

In the Supabase Dashboard, go to **Authentication → URL Configuration**:

- **Site URL**: your Rosett Resources address, for example `https://erdanthecoder.github.io/Rosett/`
- **Redirect URLs**: add both sites (plus localhost if you want local testing):
  `https://erdanthecoder.github.io/Rosett/**` (this covers both sites), `http://localhost:5173/**`, `http://localhost:5174/**`

### 5. Google sign-in (required for the Google button)

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type *Web application*.
2. Under **Authorized JavaScript origins**, add `https://erdanthecoder.github.io`.
3. Under **Authorized redirect URIs**, add `https://ofggquqmhaztwjicuhoy.supabase.co/auth/v1/callback`.
4. Set up the OAuth consent screen (app name "Rosett", plus your logo and support email) and publish it.
5. In Supabase, go to **Authentication → Sign In / Providers → Google**, turn it on, and paste in the Client ID and Client Secret.

### 6. Emails (strongly recommended)

Supabase's built-in email sender is only meant for testing: it sends just a few emails per hour. For real verification and password-reset emails:

1. Create an account with an email provider such as [Resend](https://resend.com), Postmark or SendGrid, and verify your domain.
2. In Supabase, go to **Authentication → Emails → SMTP Settings** and turn on custom SMTP. Enter the provider's host, port, username and password, and set the sender to something like `Rosett <no-reply@your-domain>`.
3. Optionally, edit the email wording under **Authentication → Emails → Templates**.

Both apps already handle the links in those emails: the verification link (`?mode=verify`) and the password-reset link (`?mode=reset`).

## The owner account

The **first account to sign in with a verified email becomes the owner**, and that can never be transferred or claimed again. This is enforced inside the database (a single `config.owner` row plus a unique index), not in the browser. To be completely safe, you can lock ownership to your own email before anyone else signs up:

```sql
insert into public.config (key, value) values ('owner_email', 'you@example.com');
```

The owner can verify users, award badges, suspend accounts (which also signs them out everywhere), delete any content and answer support tickets.

## Security model

- **Row-level security is on for every table.** All grants are revoked by default, and each permission is then granted explicitly. Users can only read and write their own rows.
- **Anything that matters goes through server functions** (`SECURITY DEFINER` with a fixed `search_path`). These include the owner checks, suspensions, ratings, assessments and ticket limits. The browser cannot bypass them.
- **Live games are scored on the server**, using the server's clock. Correct answers never reach players' phones before the reveal. Only the host account can see a game's questions or control it.
- **Players don't need an account.** When a player joins, they get a random secret token, and only its SHA-256 hash is stored. Every player action checks that token, so nobody can answer or open chests as someone else.
- Nickname filtering, player caps, active-game limits per host, quiz size limits and input clipping are all enforced in the database.
- **Uploads** go to a storage bucket that only accepts certain file types and sizes, and each user can only write to their own folder.
- **Strict security headers** are sent on both sites: CSP, no framing, HSTS and nosniff.
- MFA (authenticator app), password changes that require your current password, and "sign out everywhere" are available in Rosett Resources → Settings.
