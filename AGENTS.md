# Project working agreement

## Database-first policy

Every feature that stores or changes shared/platform state must ship a SQL
migration in `supabase/migrations/` in the same change, and the migration must
be applied to the project's Supabase database when access is available.

- Do not rely on browser storage alone for anything that must survive a device
  change or be visible to other users/admins.
- Existing generic stores such as `public.app_content` (JSONB CMS content) are
  part of the schema; add/backfill their keys with a migration when extending
  `site_branding`, CMS pages, chrome/footer settings, etc.
- Apply migrations with the project's Supabase access token, then verify the
  object exists (`information_schema`, `pg_proc`, etc.).
- Keep migrations idempotent (`if not exists`, `drop ... if exists`,
  `jsonb_set`, guarded updates).

## Branding

Admin-managed branding lives in `public.app_content` under
`key = 'site_branding'` and is edited from
`src/components/admin/AdminCMSBrandingView.tsx`. When adding an image field:

1. Add it to `SiteBranding` in `src/types/index.ts`.
2. Add the default in `src/services/storage.ts` (`DEFAULT_SITE_BRANDING`).
3. Persist it in `AdminCMSBrandingView` and add an `ImageField`.
4. Consume it from the relevant UI (coin selectors, QR centre, auth/mining).
5. Add a migration that backfills/aligns the JSON key for existing sites.

## Deployment

Build with `npx tsc --noEmit` and `npm run build`, commit, push `HEAD:main`,
then create a Vercel production deployment pinned to the new SHA and verify the
live `dcoine.com` bundle.
