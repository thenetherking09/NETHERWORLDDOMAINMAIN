# Netherworld Domain

Netherworld Domain is a 2D member workspace for Gallery, Oracle, Contacts, and account management.

## Projects

- **Main application:** this repository.
- **Separate 3D renderer / backup:** [NETHERWORDDOMAIN3D](https://github.com/thenetherking09/NETHERWORDDOMAIN3D). It remains independent and is not bundled into this application.

## Stack

- Next.js 16, React 19, TypeScript
- Supabase Auth and PostgreSQL with row-level security
- Telegram bot webhook and optional account linking
- Vercel deployment

## Local development

```bash
npm install
npm run dev
```

Set environment variables from `.env.example`. Never commit secrets.

## Member workspace

- **Landing:** admin-managed editorial copy, featured Gallery media, and member-visible announcements with scheduled publication and automatic expiry.
- **Gallery:** separate visual collections, member media submissions, admin publication review, favorites, viewing history, and slideshow/fullscreen viewing.
- **Oracle:** a manual writing and story workspace with worldbuilding, timeline, calendar, revisions, and export. Provider-based AI is intentionally deferred; no AI API key is required for the current experience.
- **Contacts:** member messaging, attachments, voice messages, editing, pins, and expiry controls.
- **Security:** authenticator MFA, device/session visibility, and session revocation at `/workspace/security`.

## Media storage and delivery

Original repository media stays in GitHub where practical. OTM repository media is delivered directly from GitHub's raw/LFS media endpoints through a narrowly allowlisted redirect route; large media bodies are not proxied through application functions. Public repository media responses use browser/CDN caching to reduce repeat transfer costs. Member-submitted managed media continues to use the configured Supabase media pipeline and publication controls.

## Telegram

The Telegram webhook and optional account-linking endpoint are part of the main application. Keep the existing Telegram environment variables and webhook configuration when deploying. See [Telegram operations](docs/telegram-operations.md) for setup and privacy details.

## Administration

The admin console is available at `/admin`. Landing editorial and featured media are managed with `ADMIN_GALLERY`; scheduled announcements use `ADMIN_BROADCAST`; archive review uses `ADMIN_MODERATION`. Access is controlled by active granular permissions in the database. `DOMAIN_ADMIN_USER_IDS` remains a server-only emergency allowlist for explicitly configured administrator UUIDs; never expose it with a `NEXT_PUBLIC_` prefix. Role delegation requires system-administrator permission and verified sovereign authority.

Apply the SQL migrations in `database/migrations` in filename order before deploying a database-dependent feature. Never expose service-role credentials to the browser.

## Verification

```bash
npm run typecheck
npm run lint
npm run build
npm run test:smoke
npm run test:e2e
```

GitHub Actions runs the type, lint, build, security smoke, browser acceptance, and database/RLS validation checks.
