# Network V1 migration

`backfill-network-v1.js` is additive only. It never deletes documents, changes
legacy IDs, or removes `ownerOpenId` / `memberOpenId` / `responderOpenId`.

The default mode is always dry-run:

```powershell
$env:CLOUDBASE_ENV_ID = 'your-non-production-env'
npm.cmd install
npm.cmd run dry-run
```

An apply run requires both `--apply` and an exact environment confirmation:

```powershell
node .\backfill-network-v1.js --apply --confirm-env=your-non-production-env
```

Before any future production apply, export a CloudBase backup, inspect dry-run
counts and conflicts, and verify the old Mini Program against the additive
function version. This repository task does not run the script or deploy it.
