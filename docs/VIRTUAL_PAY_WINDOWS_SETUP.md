# PR #55: Windows virtual payment setup

The installed standalone CloudBase CLI is 3.8.1. Its `config update fn` help does not expose `--env` or `--env-mode`, despite the current online documentation. Its source selects overwrite when `--yes` is present. Do not pass a partial environment map with `--yes`.

`setup-virtual-pay.ps1` now uses the installed 3.8.1 CLI and `virtual-pay-config.js`:

1. Read the complete function environment through `fn detail --json`; keep output in memory and suppress it in logs.
2. Fail if the read or schema check fails. Merge only the requested fields into the snapshot.
3. Validate the local `CD_VPAY_PRODUCTS_JSON` catalog, encode its JSON as UTF-8 Base64 into cloud `VIRTUAL_PAY_PRODUCTS_B64`, and remove any legacy cloud `VIRTUAL_PAY_PRODUCTS_JSON` key during Checkout. Write a temporary UTF-8 **without BOM** JSON file in an owner-only directory, outside Git. Supply that complete map through `--config-file` and `--yes`.
4. Delete the temporary file in `finally`, then read back every key/value, including preserved fields. Avoid simultaneous cloud-console configuration changes while this snapshot update runs; this is not a server-side atomic merge.
5. Validate the live callback using a random echo and check that a deliberately invalid signature gets HTTP 401. No order or wallet records are written by these probes.

The old `cloudbaserc.virtual-pay.local.json` had a UTF-8 BOM; its decoded JSON parsed successfully. This identifies a concrete encoding defect, rather than proving an envVariables schema mismatch. The former PowerShell `$CallbackUrl?signature=...` interpolation is replaced by Node URL/URLSearchParams.

## Callback first

From the repository root, in the user's Windows PowerShell:

```powershell
.\scripts\setup-virtual-pay.ps1 -Stage Callback
```

First run ignores any old token in the shell and generates a fresh 32-character cryptographic token. It stores a Windows DPAPI-protected copy in ignored `.tools/virtual-pay/message-token.dpapi`. Only that Windows account can decrypt it. Subsequent runs reuse it; intentional rotation uses `-Stage Callback -RotateToken`. A failed first injection retains the new local token so the next run can retry. Existing deployments are reused; `-Login` and `-Deploy` are explicit optional switches.

After successful challenge verification, copy without printing:

```powershell
.\scripts\setup-virtual-pay.ps1 -Stage Verify -CopyToken
```

Paste the clipboard directly into WeChat. Never paste a token, AppKey, AppSecret or cloud credential into chat. Token rotation changes the cloud callback secret; update the WeChat page to match before testing payment. DPAPI recovery requires the same Windows account; a different account must rotate and update WeChat again.

## WeChat message push

| Field | Value |
|---|---|
| URL | https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/virtualPayNotify |
| Token | The new token copied by the verified local command above |
| Message format | JSON |
| Encryption mode | Plaintext / 明文 |
| Event | xpay_goods_deliver_notify |

## Checkout second

The helper reads only local process environment variables for new payment values:
`CD_VPAY_OFFER_ID`, `CD_VPAY_APP_KEY`, `CD_VPAY_PRODUCTS_JSON`, optional `CD_VPAY_ENV` (0 production, 1 sandbox), optional `CD_WECHAT_APP_SECRET`.
These variables must exist in the same PowerShell process that runs setup. Another already-open PowerShell window's variables are not inherited by Codex. Do not print them or put values in command-line arguments/files tracked by Git.

Use exactly these published product IDs (case-sensitive):

| ID | Grant |
|---|---|
| AI_200 | 200 AI credits |
| space_1gb_year | 1073741824 bytes, 365 days |
| starter_bundle | 500 AI credits plus 1073741824 bytes, 365 days |

The existing catalog JSON example is in `AI_CREDITS_PAYMENTS_CONTRIBUTIONS.md`. Example prices must be checked against the actual published WeChat prices; the setup script does not infer or silently change them. It rejects wrong-case IDs, missing/duplicate IDs and inconsistent grants.

```powershell
.\scripts\setup-virtual-pay.ps1 -Stage Checkout
```

This stage rechecks the live challenge before writing OfferID/AppKey/products and enabling checkout, then reads all environment variables back. Products are written only as `VIRTUAL_PAY_PRODUCTS_B64`; the local input remains `CD_VPAY_PRODUCTS_JSON`. Deploy the updated `aiAccount` before Checkout: it decodes B64 as UTF-8 and parses JSON. Only absent/empty B64 permits the old JSON fallback; malformed B64 or decoded JSON disables checkout rather than selecting a stale catalog. Base64 is a transport encoding, not encryption. Never print either product environment value. Missing inputs abort this stage without changing the existing checkout configuration. Callback-only work never silently disables or enables checkout.

## Acceptance before merging PR #55

Local automated checks:

```powershell
node scripts/test-virtual-pay.js
node scripts/test-virtual-pay-setup.js
```

The second test executes the real callback handler against an isolated in-memory transaction adapter. It checks a bundle grants 500 credits and 1 GB/365 days once under sequential replay. This is not evidence of a real paid order or live concurrent transaction correctness.

Keep PR #55 open and unmerged until a real WeChat payment shows `pending -> fulfilled`, the expected paid-credit/storage increase, one payment ledger entry, and unchanged entitlement after a retry/repeated notification. The account owner must authorize the actual payment in WeChat. Preserve order and ledger evidence without exporting identity/credentials. Configuration verification alone does not complete this acceptance.

Primary documentation (runtime help/source takes precedence for 3.8.1):
- https://docs.cloudbase.net/cli-v1/config/manage
- https://docs.cloudbase.net/cli-v1/functions/configs
