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

## 2026-09-15: CODE2SESSION_40125

A live, independent call to the official WeChat `cgi-bin/stable_token` endpoint with the current cloud AppID/AppSecret returned 40125, without using a wx.login code. The configured AppID matched project.config.json; the cloud namespace matched the mini-program's cloud.init environment. The secret had no outer whitespace and was not equal to the virtual-payment AppKey. Thus the observed failure is invalid AppSecret credentials for this app, not evidence of an empty/reused login code. Cloud context APPID/OPENID will also be checked on every new real order; no cross-app binding is silently accepted.

Changes:
- Each purchase acquires a fresh wx.login code and sends loginAppId from wx.getAccountInfoSync together with the code. The paying guard rejects concurrent taps; no cached code or automatic replay.
- aiAccount uses one REST jscode2session exchange. It never attempts cloud.openapi.auth.code2Session and then reuses the same code through REST.
- Trusted cloud APPID is required and compared with configured AppID and any client app ID. A session response must include both session_key and the same OPENID as the cloud caller.
- 40125, invalid/used code, identity mismatch and network errors become fixed error codes. Raw errors/URLs/response bodies are not logged. Diagnostic logs contain code length/hash, AppID hash, secret length and numeric WeChat error only; never secret/session_key/plain login code.
- Order writes remain wx-server-sdk `{data: order}` with status pending. virtualPayNotify and its transaction/ledger logic are unchanged; only the callback can fulfill an order.

### Update the actual credential locally

The value needed is the current AppSecret for this mini-program's AppID, not VIRTUAL_PAY_APP_KEY, OfferID, a public-account secret or a CloudBase API key. Code changes cannot repair an invalid/revoked secret. Do not send it to chat.

```powershell
C:\00000\mnt\data\CELL-DIARY-V02\scripts\setup-virtual-pay.ps1 -Stage Session -ReadAppSecret
```

This asks for hidden local input and passes it only through the local process environment. It verifies the AppID/secret through the official stable-token API with force_refresh=false, discards the returned token, and only then merges AppID/AppSecret into aiAccount and reads the entire map back. It does not change callback token or product values. Required success: `WeChat AppSecret validity + session configuration readback: PASS`. Existing CD_WECHAT_APP_SECRET can instead be consumed without -ReadAppSecret.

### Real-device test

1. Confirm the Session command above passes. No callback URL/Token or product setup needs to be changed.
2. Recompile the current branch in WeChat developer tools, then open a fresh device preview so the quota page changes are included. aiAccount must be deployed separately (done by Codex for this repair).
3. Open the quota page and select a published product. The first successful server milestone is a signed pending order and the WeChat payment panel. If login fails, check only the fixed error code and hashed diagnostics; do not export raw logs/credentials.
4. Complete one payment yourself, refresh the quota page, and verify pending -> fulfilled, the correct grant and exactly one paid ledger entry. Refreshing/repeated callback must not increase the grant twice. Do not repay an already charged order to test retries.
5. Keep PR #55 unmerged until this real-payment acceptance passes. Mock session and sequential callback replay tests do not substitute for it.

Regression commands: `node scripts/test-payment-session.js`, `node scripts/test-virtual-pay.js`, `node scripts/test-virtual-pay-setup.js`, `node scripts/test-sync-entitlement-policy.js`.
