# Production migration audit — 2026-12-31

## Scope

Compared the main repository's `database/migrations/*.sql` files with the live Supabase migration ledger and inspected the live public schema, RLS state, selected policies, foreign keys, indexes, and relevant cross-record references.

Project: main Netherworld Domain Supabase project (`fjipcfsdbwxtkptxsvyy`).

## Summary

- Public base tables: **68**.
- Public tables with RLS disabled: **0**.
- RLS-enabled public tables without policies: **3**, all intentionally private/service-managed (details below).
- Migration ledger before this audit: **32** entries.
- Migration ledger after this audit: **38** entries; the policy-scope correction is `20261231054740_integrity_policy_scope_fixes`, moderated Story Library is `20261231055246_story_library_publication`, moderation audit is `20261231055649_story_library_moderation_audit`, private Visual Studio references are `20261231060016_oracle_story_visual_references`, visual publication snapshots are `20261231060334_story_library_visual_snapshot`, and archive state-column compatibility is `20261231060629_archive_link_policy_schema_compat`.
- Repository migration directory before this audit: **26** SQL files. It now includes both new applied migrations (**28** files total); both filenames match their live migration versions.
- No existing rows were found with cross-owner archive parent links, cross-owner archive asset references, cross-story Oracle relationships, or cross-story Oracle revision references.

## Migration-history reconciliation

The repository directory and live migration ledger are not a one-to-one match.

### Applied in Supabase but source file not present in the current repository migration directory

- `telegram_capture_all_monitored_messages` (version `20261220121305`)
- `signet_recovery_serialization_and_rate_limits` (version `20261227085945`)

These are already applied in production. Do not recreate, reapply, or mark them as new migrations. Their original source SQL should be recovered from the historical commit/artifact if possible and restored to version control for reproducibility.

### Repository SQL file not present as a Supabase migration-ledger entry

- `20261221_reseed_world_foundation.sql`

This is an idempotent static data seed/upsert script, not a schema migration. Its presence in the migrations directory is misleading. It should be treated as a controlled seed/reconciliation script, not run blindly against production; it updates canonical descriptive seed values on conflict.

### Initial baseline

The first five live migration entries are the original core schema bootstrap:
- `netherworld_castle_core_identity_and_rank`
- `netherworld_castle_features_and_rls`
- `netherworld_castle_rls_hardening_and_signup_provisioning`
- `netherworld_castle_private_schema_and_policy_cleanup`
- `netherworld_castle_final_security_and_index_pass`

Their source is not represented as individual files in the current `database/migrations` directory. Preserve the live ledger as authoritative and recover the baseline SQL from repository history/backups before attempting any clean-room rebuild.

The remaining tracked migrations were matched by their migration names/versions to the live ledger, including Telegram Signet, recovery keys, unique Signet names, admin settings, founder bootstrap, Contacts, MFA/session controls, Oracle story library/worldbuilding, domain core, archive publication, announcements, and policy cleanup.

## RLS findings

All 68 public base tables currently have RLS enabled.

Three tables have no RLS policies:
- `founder_admin_claims`: intentionally has no client access; privileges were revoked from client roles and service role. A narrowly scoped SECURITY DEFINER bootstrap RPC owns the operation.
- `telegram_identity_links`: intended to be server-managed; table privileges are granted to service_role and no client policy exists.
- `telegram_operations_events`: intended to be server-managed; table privileges are granted to service_role and no client policy exists.

These are not accidental policy omissions. Keep them private. The application should continue using server-only credentials for these operations.

## Defects found and corrected

Four policy areas had unsafe or incomplete cross-record checks:

1. `archive_folders_owner_insert` used an unqualified `parent_id` inside a subquery, which resolved to the inner alias and compared `p.id = p.parent_id` rather than comparing the child folder's parent reference. Nested folder creation could be incorrectly rejected.
2. `archive_folders_owner_update` did not revalidate that a changed parent belonged to the same owner.
3. `archive_asset_links_owner_update` checked owner and private publication state but did not revalidate every associated media/folder/story/chapter/element reference.
4. `oracle_story_relationships_owner_all` had unqualified story references inside element subqueries, allowing the comparison to collapse into a tautology. `oracle_story_revisions_owner_all` did not verify that the referenced chapter belonged to the same story.

The additive migration `20261231054740_integrity_policy_scope_fixes.sql` was applied successfully to production and recorded in Supabase. It qualifies outer references, checks same-owner and same-story relationships, and preserves existing data. Pre-apply queries returned zero invalid cross-owner/story rows.

## Operational cautions

- Do not run old root SQL scripts `database/netherworld_castle_completion.sql` or `database/netherworld_domain_update.sql` as migrations without reviewing them against the live schema and ledger.
- Do not use `migration repair` to force ledger alignment. It changes history metadata, not database objects.
- Do not reapply already-recorded migrations.
- The successful encrypted PostgreSQL export is useful recovery coverage, but it is not a full Supabase project backup: Auth, Storage object bytes, Edge Function source, and project settings require separate export/recovery paths.
- The three policy-less tables above must remain inaccessible to anon/authenticated roles.
- Existing Supabase advisor findings about foreign-key indexing should be evaluated against query plans and workload before adding indexes wholesale.

## Next audit items

1. Recover the two applied-but-untracked migration sources from history.
2. Review every SECURITY DEFINER function and trigger body, especially privileged bootstrap, archive moderation, Signet recovery, and session revocation functions.
3. Run authenticated/anon integration tests for owner isolation, archive publication, nested folders, story relationships, revision ownership, Contact edits/pins, and session revocation.
4. Reconcile root SQL scripts and seed data with the live schema without replaying them.
5. Run CI and production deployment checks after the application changes.

## Completion boundary

This audit verifies the current live schema and records the policy corrections. It does not claim a clean-room rebuild has been proven, and it does not claim all application feature phases are complete. A successful migration application is not a substitute for end-to-end authorization and UI tests.


## Story Library addition — 2026-12-31

A further additive migration, `20261231055246_story_library_publication`, creates:
- `story_library_submissions`: member-owned pending submissions, with member withdrawal and moderator-only review visibility.
- `story_library_publications`: read-only published snapshots visible to active members, with ownership/admin visibility for moderation.
- `admin_review_story_library_submission`: a SECURITY DEFINER moderation RPC executable only by `service_role`. The application calls it only after `ADMIN_MODERATION` permission is checked server-side.

The migration was applied successfully and verified in the live database. Both tables have RLS enabled. The moderation RPC has no anon or authenticated execute grant. Every moderation decision is written to the shared admin action audit log. Approval snapshots story chapters, characters/places, lore, timeline and relationships; private drafts remain private and later edits do not silently alter the published snapshot.

Application routes now provide member submission controls in Oracle Story Studio, a published library at `/archive/stories`, and a moderator queue at `/admin/story-library`. End-to-end approval and publication still require a real moderator/member test account and are included in the pending browser acceptance checks.


## Privileged function review

Reviewed all current SECURITY DEFINER functions in the `public` and `private` schemas:
- Private helper functions pin `search_path` to `pg_catalog`; privileged table references are schema-qualified.
- Public SECURITY DEFINER RPCs are not executable by `anon` or `authenticated`; the reviewed administrative and recovery RPCs are restricted to `service_role`.
- The story moderation RPC was tested for both its service-role gate and missing-submission guard without modifying data.
- Member-facing private SECURITY DEFINER helpers require the caller's own authenticated identity and, where applicable, active-member or permission checks.

The SQL review does not replace full multi-account authorization tests. Those remain part of CI and production acceptance.


## Visual Studio references — 2026-12-31

The additive migration `20261231060016_oracle_story_visual_references` creates an owner-scoped table linking a private Oracle story to either an approved Gallery item or a validated OTM repository media path. RLS is enabled; authenticated members can select, insert and delete only their own story references, and cannot update rows or access another member's references. The server action validates repository paths against the OTM media allowlist and checks Gallery items are public and ready before saving. CI assertions cover RLS and table grants.


The follow-up migration `20261231060334_story_library_visual_snapshot` adds saved Visual Studio references to approved Story Library publication snapshots. The public reader can now display repository-backed images and films alongside the approved story text.


## Schema compatibility correction

The isolated CI database is assembled from the repository's consolidated baseline and uses `archive_asset_links.visibility_state`, while the live Supabase project currently has `archive_asset_links.publication_state`. The first CI run exposed this drift. The policy migration is now dynamic: it detects and uses the existing state column instead of assuming one name. The follow-up migration `20261231060629_archive_link_policy_schema_compat` was applied to production, and CI now applies both migrations and asserts that the policy checks the correct state column. No production data or columns were changed for this compatibility fix.


The CI database setup previously omitted the four Phase 2 Archive migrations, even though the production schema includes their publication-state column and moderation functions. The workflow now applies the full ordered Archive migration chain before the new policy and Story Library migrations, so the isolated schema test follows the actual dependency order instead of relying only on the consolidated baseline.
