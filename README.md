# Netherworld Domain

A straightforward 2D web application inspired by the original OGCODE layout. The main page is a simple portal to Gallery, Oracle, Contacts and Telegram account linking.

## Projects

- **Main 2D application:** this repository.
- **Separate 3D renderer / backup:** [NETHERWORDDOMAIN3D](https://github.com/thenetherking09/NETHERWORDDOMAIN3D). It remains independent and is not bundled into the main application.

## Stack

- Next.js 16
- React 19
- TypeScript
- Supabase Auth and database
- Telegram bot webhook and account-linking integration
- Vercel deployment

## Local development

```bash
npm install
npm run dev
```

Set environment variables from `.env.example`. Never commit secrets.

## Telegram

The Telegram webhook, bot processing, account-linking endpoint, and Signet account notifications remain in the main application. Keep the existing Telegram environment variables and webhook configuration when deploying.

## Notes

The main application is intentionally a simple 2D portal. The separate 3D repository is retained as a backup/reference project; no 3D code is imported into this app.


## Admin panel

The separate admin console is available at `/admin`. Access is allowlisted on the server using the comma-separated Vercel environment variable `DOMAIN_ADMIN_USER_IDS` (Supabase Auth UUIDs only). Never expose this variable with a `NEXT_PUBLIC_` prefix.

Before using the panel, apply `database/migrations/20261227_admin_content_settings.sql` in the Supabase SQL editor. The panel can select an existing Hall of Fame image, choose the Gallery hover-preview video, inspect the member directory, update display names, and change account status. Member account changes do not delete Auth users or stored media.
