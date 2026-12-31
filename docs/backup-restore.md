# Supabase PostgreSQL export and recovery

This runbook applies to the main Netherworld Domain Supabase project only.

- Project ref: `fjipcfsdbwxtkptxsvyy`
- Region: `us-east-1`
- Workflow: `.github/workflows/supabase-backup.yml`
- Schedule: daily at 02:17 UTC, plus manual dispatch
- CLI: pinned to `3.8.0`

## Required one-time GitHub setup

In **Repository Settings → Secrets and variables → Actions**, create:

1. `SUPABASE_DB_URL`: PostgreSQL connection string for the main project, copied from Supabase Dashboard → Connect. Prefer the session pooler string if the direct database host is not reachable from GitHub's IPv4-only runners. Never use the Supabase API URL, anon/publishable key, service-role key, or any browser key.
2. `BACKUP_ENCRYPTION_PASSPHRASE`: a randomly generated password of at least 32 characters. Store it in a password manager and keep it separately from the backup.

Do not paste these secrets into commits, issues, logs, or chat.

After both secrets are configured, open **Actions → Encrypted Supabase PostgreSQL export → Run workflow**. The workflow dumps the application PostgreSQL roles, schema and data, encrypts the archive with GPG AES-256, and uploads the encrypted artifact for 90 days. The plaintext dump is deleted from the runner after encryption. A successful workflow run is required before considering this export process active. This is not a complete Supabase project backup.

## Restore procedure

1. Download the encrypted artifact and checksum from a successful workflow run.
2. Verify the checksum:
   ```bash
   sha256sum -c supabase-main-<run-id>.sha256
   ```
3. Decrypt with the separately stored passphrase:
   ```bash
   gpg --output supabase-main-backup.tar.gz --decrypt supabase-main-<run-id>.tar.gz.gpg
   tar -xzf supabase-main-backup.tar.gz
   ```
4. Restore into a deliberately selected recovery project first, not production. Follow the current Supabase restore guide and verify schema, row counts, auth, RLS and application behavior before any cutover:
   https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore

## Important coverage limits

The CLI database dump excludes Supabase-managed `auth` and `storage` schemas. It therefore does not back up Auth user records/password hashes, Storage metadata or object bytes, Auth/Storage platform configuration, Edge Functions, Realtime configuration, project secrets, or other dashboard settings. Storage objects and Auth users need separate backup and recovery procedures. Do not assume this export alone can recover member accounts or uploaded media. The prior audit found no objects in the main project's private buckets, but recheck the live bucket inventory before relying on that observation.

GitHub Actions artifacts have finite retention and are not a substitute for an independent private off-site backup. For stronger disaster recovery, copy encrypted backups to a private storage destination with independent credentials and retention controls.

## Safety

- Never commit plaintext `roles.sql`, `schema.sql`, `data.sql`, connection strings, or the encryption passphrase.
- Never test restore by overwriting production.
- Keep the encryption passphrase separately from the encrypted artifact.
- Do not delete or pause either Supabase project as part of backup verification.
- A backup is not proven until a restore has succeeded in an isolated recovery environment.
