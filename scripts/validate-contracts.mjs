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

const entityRefs = contract.properties?.entities?.items?.oneOf ?? []
if (entityRefs.length !== requiredDefinitions.length) {
  fail('root entity union does not cover every required entity')
}

if (!process.exitCode) {
  console.log(`CONTRACT_VALID version=${contract.properties.contractVersion.const} entities=${requiredDefinitions.length}`)
}
