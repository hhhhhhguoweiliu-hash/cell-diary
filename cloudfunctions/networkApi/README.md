# Network API V1 foundation

This directory is an additive Node 20 CloudBase function. It is not wired into
the production gateway by this task and does not replace `syncDiary` or
`webDiary`.

## Authentication

- Runtime authentication accepts an existing `cell_diary_web_sessions` bearer
  token or `sessionToken` only.
- A legacy `ownerOpenId` is mapped idempotently to an internal `User` and
  `AuthIdentity`; domain services receive only `principal.userId`.
- Request-supplied `userId`, `ownerOpenId`, or dev identity values are rejected,
  including when they are placed inside a nested `input` object.
- The pair session is a compatibility adapter, not the final login design.

## Request envelope compatibility

The handler accepts both request shapes during the cross-client transition:

```json
{"action":"cells.get","input":{"cellId":"cell_123"}}
```

and the existing flat CloudBase/iOS shape:

```json
{"action":"cells.get","cellId":"cell_123"}
```

The nested form is used by the new Web action client. The flat form remains
supported for iOS and existing CloudBase callers. Both shapes are normalized
before the domain dispatcher, and neither shape may supply its own user
identity.

## Actions

```text
status, me, dashboard
cells.list, cells.get, diary.get
labs.list, labs.get
help.list, help.get, help.respond, help.outcome.submit
shareGrant.create, shareGrant.revoke
protocol.list, protocol.get, protocol.create, protocol.update, protocol.archive
protocol.version.list, protocol.version.get, protocol.version.create
execution.list, execution.get, execution.create, execution.update, execution.archive
outcome.list, outcome.get, outcome.create, outcome.update, outcome.archive
```

The response body always uses:

```json
{"success":true,"result":{}}
{"success":false,"error":"ERROR_CODE"}
```

Canonical enums currently used by the shared contract:

```text
visibility: private | members | lab | public
execution.status: planned | running | completed | abandoned
outcome.result: successful | partial | failed | unknown
```

`link` is never a visibility. Link access uses a separately stored, expiring,
revocable and field-scoped `ShareGrant`. Help response through a link also
requires an authenticated user and explicit `respond` permission.

Protocol versions are immutable. Archive actions are soft state changes; the
API does not hard-delete domain documents.

Canonical Protocol inputs use `cellLine`, version `changeNote` + `steps`,
execution `ownerUserId` + `modifications`, and Outcome
`protocolExecutionId`. During the compatibility window the adapter still
accepts the old aliases `cellType`, `changeSummary`, `content.steps`,
`executorUserId`, `parameterOverrides`, and `executionId`, but never returns
OPENID as a domain owner.

## Local verification

```powershell
npm.cmd test
npm.cmd run check
```
