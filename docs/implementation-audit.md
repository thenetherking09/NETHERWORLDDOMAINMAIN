# Netherworld Castle implementation audit

Audit target: `main` at `913e65a70a468e1e704b7ef71d57eddad291e019` (27 December 2026).

This audit distinguishes code that exists from code that is actually reachable and integrated. A component or database table is not considered complete merely because it exists.

## Verified foundation

- Next.js 16 / React 19 / TypeScript application.
- Signet registration, login and recovery are implemented in `app/api/auth/signet/route.ts`; recovery-key digests are kept out of browser-readable profile columns.
- The former Emperor HTTP bootstrap endpoint returns 410. The README previously described the retired endpoint; that documentation has been corrected.
- Database schema includes separate rank, title, capacity, permission and sovereign-authority records.
- SQL procedures enforce sovereign-only title appointment and permission delegation; gallery mutation has a separate `ADMIN_GALLERY` guard.
- The world registry seeds ten gallery corridors and the expected rank/floor allocation.
- Gallery archive files are present in the repository: 1,400 JPG images and 350 MP4 LFS-tracked files.
- CI verification on the inspected main commit completed successfully.

## Integration gaps confirmed

### 1. Castle world and navigation

**Initial route reconnection now implemented on this branch:**
- `/` is a cinematic Dark Castle Gate leading to the Signet Portal.
- `/workspace` is now a four-level authenticated castle directory (Basement, First, Second, Third), filtered by active registered locations and the member's rank/permissions.
- `/castle/locations/[locationId]` now verifies active Signet membership and server-side location access before rendering a room.
- Existing panels are reconnected for the owner-checked personal chamber, Chamber of Souls, personal archive/collections/chronicle/preferences/security, Contacts, Oracle and its archive, Grand Hall, announcements, Registry, Community Hall, rank-tier noble chambers, Imperial rooms and the granular Third Floor offices.
- Resident guides and opt-in ambience are mounted in room visits.
- The navigation label now identifies the Castle rather than a generic landing page.

**Still to verify:** every canonical room and route, role/rank edge cases, active/inactive registry behavior, and direct-route denial with a real authenticated test matrix.

### 2. Gallery source of truth

- `app/gallery/[category]/page.tsx` delegates to `GalleryCorridorPanel`.
- `GalleryCorridorPanel` reads `gallery_corridors`, `gallery_items` and `media_assets` from Supabase and creates signed URLs from the `castle-media` bucket.
- The repository archive exists, but the active Gallery UI does not directly render those repository assets.
- Repository media is organized as 1,400 JPG files in `gallery/Images/` and 350 MP4 files in `gallery/Clips/`; MP4 files are Git LFS tracked.
- The legacy importer is an optional migration utility, not a substitute for repository-backed gallery rendering. It must not be run automatically or used to move the archive to Supabase without an explicit decision.

### 3. Documentation and setup

- The README previously documented a retired Emperor bootstrap endpoint and stale archive totals. Those passages have been corrected.
- The canonical SQL file is labelled as an initial installation script. The README says the connected project is already initialized and explicitly says not to rerun that script.
- The repository has separate incremental migrations; any new schema change must be delivered as a reviewed migration and tested against the existing schema, not by rerunning the initial-install SQL.

## Implementation order

1. Restore the castle as the active authenticated application shell: entrance, floor map, location route, access-aware doors, and member navigation.
2. Reconnect the existing room panels to canonical location IDs; preserve server-side access checks and make every protected route fail closed.
3. Make the repository archive the actual OTM media source in the Gallery UI. Keep the ten corridor registry and category styling; do not fabricate media for corridors with no repository assets. Verify Git LFS delivery in the deployment build before enabling video playback.
4. Reconnect Community Hall, Envoy Walkway, Royal Registry, announcements, Oracle, personal chambers and member settings to the active castle shell.
5. Reconnect Imperial administration panels with per-office permission visibility and server/database authorization.
6. Reconcile chamber visibility/access policies, rank/title placement and NPC destination guidance with the canonical world registry.
7. Add or update automated tests for route access, Signet recovery, gallery media, rank/title separation, permission isolation, and the complete navigation graph.
8. Run typecheck, lint, production build, HTTP smoke tests, Playwright desktop/mobile tests, and PostgreSQL schema/RLS assertions.
9. Prepare a final incremental SQL migration only if the implementation requires schema changes. Do not apply database changes or deploy without explicit operator action.

## Safety constraints

- Do not reset or delete existing Supabase accounts or member data.
- Do not rerun `database/netherworld_castle_completion.sql` on the initialized production project.
- Do not move the repository gallery archive into Supabase Storage as a default step.
- Keep the 3D renderer and its asset pipeline in the separate `NETHERWORDDOMAIN3D` repository.
- Keep deployment operator-controlled; report the exact deployment action when code is ready.
