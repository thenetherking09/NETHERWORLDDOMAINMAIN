# Netherworld Domain — Architecture and Delivery Roadmap

## Product boundary

Netherworld Domain is the single product and system of record. Oracle is a first-party feature inside the main website, not a separate AI product, application, or database authority. The main repository, main Supabase project, main Vercel project, and existing Telegram bot integration are authoritative.

The separate Oracle repository, Vercel project, and Supabase project are preservation-only until their contents and dependencies have been reviewed and any required data has been exported and reconciled. Do not delete, pause, overwrite, or repoint them as part of this roadmap.

## Runtime architecture

- **Web application:** Next.js App Router, React, TypeScript, deployed through the existing Vercel project from GitHub `main`.
- **Identity and database:** the main Supabase project provides Auth and PostgreSQL. Browser clients use publishable credentials only; service credentials remain server-side.
- **Authorization:** active-member checks and database RLS are both required. Administrative access is permission-based and audited; user-editable profile metadata is not an authorization source.
- **Media:** repository-owned original media remains in GitHub/LFS where practical. Member submissions use the existing managed Supabase media pipeline and moderation controls. Large media should not be proxied through application functions unnecessarily.
- **Messaging and operations:** the existing NetherSpirit Telegram webhook is part of the main application. One production webhook per bot token; owner-only operations require server-side authorization and an audit record.
- **AI boundary:** AI generation is disabled. No provider key or remote model dependency is required for the manual writing experience. A future self-hosted inference adapter must be introduced behind a server-only interface and feature flag after infrastructure, resource, privacy, and licensing review.

## Domain modules

1. **Foundation:** shared identity, member state, permissions, audit events, feature flags, database access conventions, observability, backup/restore procedures.
2. **Oracle Writer:** one open writing conversation with private saved history, autosave-safe draft handling, and optional story workspace. The normal path must not require a novel bible, character form, or chapter planning.
3. **Story Studio:** optional tools for story structure, characters, settings, scene planning, and beat ideas. These augment rather than gate the open writing flow.
4. **Continuity and revisions:** story-scoped canon notes, timeline, relationships, chapter revision snapshots, restore operations, and export.
5. **Story Library and Visual Studio:** moderated public story submissions and publication; visual references link to existing Gallery assets and folders with ownership and visibility enforced.
6. **Video Showcase:** curated video and preview presentation, entitlement checks where purchases apply, and controlled links to original media.
7. **Admin and operations:** granular roles, moderation, landing featured selection, Hall of Fame selection, announcement scheduling, security controls, and audited Telegram operations.
8. **Shared AI integration:** future provider-neutral/self-hosted adapter; disabled by default and inaccessible to clients until explicitly enabled after readiness checks.
9. **Verification and release:** typecheck, lint, build, security smoke tests, desktop/mobile browser tests, database/RLS assertions, migration reconciliation, deployment checks, and post-deploy monitoring.

## Data and migration rules

- The live database migration history is authoritative for what has actually been applied. Repository SQL files are not proof that a migration ran.
- Before any schema change, compare the live migration history with repository migration files and inspect the current schema, constraints, triggers, functions, grants, and RLS policies.
- Do not re-run root SQL completion/update scripts against production as migrations.
- New schema changes must be additive where possible, reviewed against existing data, tested in isolation, and represented by a tracked migration before production deployment.
- Never remove or rename existing columns, tables, buckets, or projects as a cleanup shortcut.
- RLS must be enabled for every exposed table. Policies must express ownership and publication rules, not merely check that a user is authenticated.
- Keep storage object lifecycle and database backup coverage distinct. PostgreSQL exports do not back up Storage object bytes, Auth users, Edge Function source, or project settings.

## Delivery order and acceptance criteria

### Phase 2 — Foundation and architecture
- Map all current routes, domain tables, server actions, storage buckets, RLS policies, and permission codes.
- Reconcile repository and live migration history.
- Establish shared server-side authorization, validation, error handling, and audit conventions.
- Verify feature flags and AI-off defaults.
- Document operational ownership, restore boundaries, and dependency/licensing policy.

### Phase 3 — Oracle Writer
- Keep a single chat-like writing surface as the default.
- Save and reload private drafts and conversations with clear ownership.
- Keep manual writing fully usable while AI is disabled.
- Offer Story Studio as an optional secondary workspace.

### Phase 4 — Story Studio
- Add optional story/scene/beat/character/place helpers without mandatory setup.
- Preserve freeform premise-to-prose workflows.
- Validate all mutations server-side and scope them to the story owner.

### Phase 5 — Continuity and revisions
- Support story canon, timeline, relationship notes, chapter revisions, restoration, and export.
- Preserve prior revision content before updates and verify restore behavior.

### Phase 6 — Story Library and Visual Studio
- Support private drafts, member submissions, moderation, publication, and withdrawal.
- Reuse Gallery media by stable IDs and visibility checks; do not duplicate media bytes unnecessarily.
- Keep story text and media publication states independent and explicit.

### Phase 7 — Video Showcase
- Curate and present approved video previews.
- Enforce purchase/entitlement checks server-side for protected media.
- Keep original repository media and managed uploads distinct.

### Phase 8 — Admin and operations
- Audit every privileged action.
- Enforce granular permission codes on server actions and data access.
- Provide moderation queues and landing/Hall of Fame selection.
- Restrict Telegram operational commands to explicitly authorized owners/operators.

### Phase 9 — Shared AI integration
- Keep disabled until the self-hosted runtime is selected, provisioned, secured, and tested.
- Use a provider-neutral server-only interface, explicit model/resource limits, abuse controls, privacy boundaries, and auditable usage.
- Do not silently route prompts or user content to third-party providers.

### Phase 10 — Testing and deployment
- Run all repository CI checks and targeted browser tests.
- Verify database migration state and RLS tests.
- Deploy from the existing `main` pipeline and verify production health.
- Maintain a rollback path and verify backup restore procedures before any risky schema or media change.

## Current verified starting point

- Main application repository: `thenetherking09/NETHERWORLDDOMAINMAIN`, default branch `main`.
- Main application stack: Next.js 16, React 19, TypeScript, Supabase Auth/PostgreSQL, Vercel, and Telegram webhook.
- Existing route modules include Oracle, Gallery, Archive, Contacts, Admin, and workspace security.
- The Oracle page currently renders the manual chat panel; story-writing actions and a separate story workspace component also exist and need an integration review.
- The main Supabase project currently reports 32 applied migrations. Reconcile those against the repository before changing schema.
- The encrypted PostgreSQL export workflow has completed successfully and produced a GPG-encrypted artifact. This is not a full Supabase project backup; Auth, Storage object bytes, Edge Functions, and project settings need separate recovery coverage.
- A current Supabase advisor query still reported leaked-password protection as disabled. Verify the live Auth setting in the dashboard before closing that item; do not infer it from a user checklist alone.

## Definition of done

A phase is complete only when its user-facing behavior is implemented, authorization and RLS are reviewed, relevant tests pass, production deployment is verified where applicable, and operational limitations are documented. A plan, migration file, or successful build alone is not completion.
