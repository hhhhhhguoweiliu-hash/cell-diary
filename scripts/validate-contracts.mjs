import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const contractPath = resolve('shared/contracts/v1/domain.schema.json')
const contract = JSON.parse(await readFile(contractPath, 'utf8'))
const requiredDefinitions = [
  'User',
  'AuthIdentity',
  'Lab',
  'LabMember',
  'Cell',
  'Record',
  'HelpCase',
  'HelpResponse',
  'HelpOutcome',
  'Protocol',
  'ProtocolVersion',
  'ProtocolExecution',
  'Outcome',
  'ShareGrant'
]

function fail(message) {
  console.error(`CONTRACT_INVALID: ${message}`)
  process.exitCode = 1
}

if (contract.$schema !== 'https://json-schema.org/draft/2020-12/schema') {
  fail('unexpected JSON Schema dialect')
}

for (const name of requiredDefinitions) {
  if (!contract.$defs?.[name]) fail(`missing $defs.${name}`)
}

const visibility = contract.$defs?.Visibility?.enum ?? []
const expectedVisibility = ['private', 'members', 'lab', 'public']
if (JSON.stringify(visibility) !== JSON.stringify(expectedVisibility)) {
  fail('visibility must exclude link access and match the shared privacy scopes')
}

const identityProviders = contract.$defs?.AuthIdentity?.allOf?.[1]?.properties?.provider?.enum ?? []
for (const provider of ['wechat-mini', 'wechat-web', 'apple', 'development']) {
  if (!identityProviders.includes(provider)) fail(`missing identity provider ${provider}`)
}

const helpOutcomeShape = contract.$defs?.HelpOutcome?.allOf?.[1]
for (const field of ['adoptedResponseIds', 'actionsActuallyTaken', 'followUpRecordIds']) {
  if (!helpOutcomeShape?.required?.includes(field)) fail(`HelpOutcome must require ${field}`)
}

const executionStatuses = contract.$defs?.ProtocolExecution?.allOf?.[1]?.properties?.status?.enum ?? []
if (JSON.stringify(executionStatuses) !== JSON.stringify(['planned', 'running', 'completed', 'abandoned'])) {
  fail('ProtocolExecution statuses drifted from the cross-client contract')
}

const outcomeResults = contract.$defs?.Outcome?.allOf?.[1]?.properties?.result?.enum ?? []
if (JSON.stringify(outcomeResults) !== JSON.stringify(['successful', 'partial', 'failed', 'unknown'])) {
  fail('Protocol Outcome results drifted from the cross-client contract')
}

const shareGrantShape = contract.$defs?.ShareGrant?.allOf?.[1]
if (!shareGrantShape?.required?.includes('permissions')) fail('ShareGrant permissions must be explicit')
const grantPermissions = shareGrantShape?.properties?.permissions?.items?.enum ?? []
if (JSON.stringify(grantPermissions) !== JSON.stringify(['read', 'respond'])) {
  fail('ShareGrant permissions must distinguish read from Help response authority')
}

const entityRefs = contract.properties?.entities?.items?.oneOf ?? []
if (entityRefs.length !== requiredDefinitions.length) {
  fail('root entity union does not cover every required entity')
}

if (!process.exitCode) {
  console.log(`CONTRACT_VALID version=${contract.properties.contractVersion.const} entities=${requiredDefinitions.length}`)
}
