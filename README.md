# Netherworld Castle

An immersive, cinematic Gothic castle experience. The castle is the entire world: entrance, floors, corridors, chambers, galleries, community, Oracle, registry, and imperial administration all exist within one coherent architectural domain.

## Technology foundation

- Next.js 16.5.3
- React 19.3.1
- TypeScript
- Supabase (PostgreSQL 17, Auth, Storage and SSR authentication; canonical schema installed and reconciled)
- Vercel (deployment target; deployment intentionally remains operator-controlled)

## Requirements

- Node.js 22 or later
- npm

## Local setup

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Before deployment, configure environment variables using the names in `.env.example`. Set `NEXT_PUBLIC_SITE_URL` to the public application origin so Supabase confirmation emails return through `/auth/callback`. Prefer the Supabase publishable key and server-only secret key; legacy anon/service_role keys are listed only for compatibility with existing backups. Never commit real secrets.

## Current implementation status

- [x] Next.js / React / TypeScript foundation and Gothic visual system
- [x] Dark Castle Gate and Signet Portal authentication
- [x] Canonical world-location registry and protected castle directory
- [x] Cinematic 2D Gothic room artwork in the main website (the standalone 3D renderer and asset pipeline are maintained in `NETHERWORDDOMAIN3D`)
- [x] Keyboard, click-to-move, touch and adaptive navigation
- [x] Cinematic doorway transitions and instant directory travel
- [x] Personal navigation, accessibility, contrast and text-size preferences
- [x] Persistent opt-in atmosphere controls with synthesized wind, bells, torch, chamber and whisper ambience
- [x] Community Hall and Envoy discussions with membership, posts and replies
- [x] Private Oracle reflections and member-owned archive
- [x] Public Royal Registry and official announcements / decrees
- [x] Personal identity, collections, chronicle, connections and account security rooms
- [x] Context-aware household attendants, guides, gallery staff and guards
- [x] Gallery Office media upload, exhibit curation and private Storage access policies
- [x] Granular administration offices for users, chambers, gallery, Oracle, community, broadcasts, moderation, statistics and system atmosphere
- [x] Emperor-only title appointments, separate Empress appointment, rank capacities and administrative permission delegation
- [x] Sovereign-only rank challenge mode configuration, default OFF
- [x] Audited account status controls with permanent Emperor account protection
- [x] Retired public Emperor bootstrap endpoint; founder appointment remains operator-controlled
- [x] Build a resumable, dry-run-first importer for the legacy OTM image and Git LFS video archive (actual transfer remains an operator-run step)
- [x] Canonical 39-table PostgreSQL schema installed in the configured Supabase project
- [x] All 39 public tables protected by RLS; security and performance advisors clean at last check
- [x] Exactly ten gallery corridors, eight nobility ranks, 17 titles, nine granular admin permissions and 24 capacity configurations seeded
- [x] Private one-time sovereign bootstrap implementation; service-role-only public RPC wrapper
- [x] Automated PostgreSQL schema/RLS assertions
- [x] Production-server HTTP security smoke tests
- [x] Desktop and mobile Chromium browser acceptance tests for Signet entry, unauthenticated route protection and the Signet screen's narrow-viewport layout
- [ ] Operator configures Vercel environment variables and deploys

The Signet Portal uses direct Signet-name and password authentication through Supabase Auth. Members choose a unique Signet name and password (minimum 12 characters); the server generates a one-time recovery key at registration, stores only its SHA-256 hash, and rotates it after password recovery. The recovery key is displayed once and must be stored privately by the member. Telegram is optional: signed-in members may link their Telegram identity from the Signet member panel; it is never required to register or sign in. Set `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` and `TELEGRAM_TOKEN` only when enabling optional linking and NetherSpirit bot features. The identity-link table is inaccessible to browser roles. The fixed Emperor Signet is reserved and cannot be claimed through ordinary registration. The former public founder-registration endpoint has been retired and returns HTTP 410; do not configure or call `NETHER_EMPEROR_BOOTSTRAP_KEY`. The private database bootstrap procedure is restricted to `service_role` and is not an ordinary public registration flow. Founder appointment must be performed only through a separately reviewed, operator-controlled procedure. Protected room access and administrative actions are checked server-side and again by database row-level security or guarded database procedures.


## Database bootstrap

The canonical SQL installation is at `database/netherworld_castle_completion.sql`. It is installed in the connected Supabase project (`fjipcfsdbwxtkptxsvyy`) and defines the 39-table application schema, RLS policies, static castle registry, new-member provisioning trigger, and private `castle-media` Storage bucket. The previous incompatible schema was reconciled and retired after its non-empty settings and gallery records were migrated. There are currently no Auth users or member profiles, and no Emperor has been appointed. Do not rerun the initial-install SQL against the already initialized project. The CI-only PostgreSQL test harness is under `database/tests/`.

## Legacy media archive import

The repository contains 1,400 JPEG images under `gallery/Images/` and 350 MP4 files under `gallery/Clips/`. The MP4 files are tracked with Git LFS. These are repository-owned archive assets; do not treat the legacy importer as the source of truth for the repository gallery.

**Current integration gap:** the active Gallery UI still reads `gallery_items` and `media_assets` from Supabase and creates signed Storage URLs. The repository archive is present, but it is not yet rendered directly by the active Gallery UI. The importer below is an optional legacy archive migration utility only; do not run it as part of normal deployment or move the repository archive into Supabase Storage without an explicit decision.

The importer is resumable and dry-run-first. It uploads through the server-only Supabase secret key into the private `castle-media` bucket. Its use is separate from the repository-backed gallery integration work.

## Architecture rules

- Canonical world location IDs are permanent.
- The Gallery Wing contains exactly ten corridors.
- Rank, title, permission, authority, chamber appearance and chamber access are independent.
- The Emperor is never auto-appointed through registration or a public signet.
- All protected actions require server-side authorization.
- The castle has no active village, wilderness, combat, trading, quest, or RPG reward systems.


## NetherSpirit Telegram operations

The existing `@NetherSpirit_bot` is the Castle's single Telegram operator. Its webhook backend handles optional linked-account association, owner notifications, direct messages, media/purchase submissions, and relevant activity in explicitly allowlisted groups/channels. It runs on the existing Vercel application; Telegram Business is not required.

See [Telegram operations setup](docs/telegram-operations.md) for required environment variables, BotFather settings, group/channel permissions, webhook registration and privacy boundaries. The separate `thenetherking09/Netherspirit` GitHub repository is maintained as a source backup only and must not be deployed with the same bot token while the production Castle webhook is active.
