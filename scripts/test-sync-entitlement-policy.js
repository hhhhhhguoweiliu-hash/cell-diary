const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
function read(file) { return fs.readFileSync(path.join(root, file), 'utf8') }
function expectText(source, text, label) {
  if (!source.includes(text)) throw new Error(`Missing policy guard: ${label}`)
}
function expectOrder(source, first, second, label) {
  const a = source.indexOf(first), b = source.indexOf(second)
  if (a < 0 || b < 0 || a >= b) throw new Error(`Invalid policy order: ${label}`)
}

const syncDiary = read('cloudfunctions/syncDiary/index.js')
const webDiary = read('cloudfunctions/webDiary/index.js')
const miniSync = read('miniprogram/utils/cloud-sync.js')
const aiRoute = read('web/src/app/api/ai/route.ts')
const syncRoute = read('web/src/app/api/sync/route.ts')
const crossClient = read('web/src/lib/cross-client-sync.ts')

expectText(syncDiary, "requireTextConsent(await usageStatus(owner))", 'Mini cloud writes/reads require server-side text consent')
expectText(syncDiary, "function imageBlockReason(usage,extraBytes)", 'Server image entitlement policy exists')
expectText(syncDiary, "const old=meta[index]", 'Image replacement calculates previous usage')
expectText(syncDiary, "reason=imageBlockReason(usage,delta)", 'registerImage re-checks quota after upload')
expectText(syncDiary, "if(reason)throw new Error(reason)", 'registerImage rejects bypass attempts')
expectText(syncDiary, 'delete next._id;delete next._openid', 'Mini usage writes strip immutable CloudBase metadata')
if (/quotaCheck\([^)]*\)[^{]*\{[^}]*allowed\s*:\s*true/s.test(syncDiary)) throw new Error('quotaCheck must not be unconditional allowed:true')

const requestConsentBlock = miniSync.slice(miniSync.indexOf('async function requestConsent(){'), miniSync.indexOf('async function requestImageConsent(){'))
expectText(requestConsentBlock, "title:'启用文字云同步？'", 'Mini text sync has its own explicit product consent dialog')
expectText(requestConsentBlock, "confirmText:'同意同步'", 'Mini text sync confirm label stays within WeChat modal limit')
expectText(requestConsentBlock, "cancelText:'仅本地'", 'Mini text sync cancel label stays within WeChat modal limit')
expectText(requestConsentBlock, 'if(usage&&usage.textSyncConsent){applyServerConsent(usage);return true}', 'Server consent restores Mini local consent cache')
if (requestConsentBlock.includes('requirePrivacyAuthorization()')) throw new Error('Text sync consent must not be blocked by wx.requirePrivacyAuthorize before its own explicit dialog')
const requestImageConsentBlock = miniSync.slice(miniSync.indexOf('async function requestImageConsent(){'), miniSync.indexOf('async function revokeTextSync(){'))
expectText(requestImageConsentBlock, "confirmText:'同意上传'", 'Mini image sync confirm label stays within WeChat modal limit')
expectText(requestImageConsentBlock, "cancelText:'不上传'", 'Mini image sync cancel label stays within WeChat modal limit')
expectText(requestImageConsentBlock, 'if(usage&&usage.imageSyncConsent){applyServerConsent(usage);return true}', 'Server image consent restores Mini local image cache')
expectText(miniSync, 'try{return applyServerConsent(await serverUsage())}', 'Settings usage refresh reconciles server consent into local cache')
expectText(miniSync, "await requestImageConsent()", 'Mini image upload requires distinct image consent')
expectOrder(miniSync, 'await requestImageConsent()', "const quota=await call('quotaCheck'", 'Consent happens before quota/upload')
expectOrder(miniSync, "const quota=await call('quotaCheck'", 'wx.cloud.uploadFile', 'Quota check happens before binary upload')
expectOrder(miniSync, 'wx.cloud.uploadFile', "call('registerImage'", 'Server register re-check happens after upload')
expectText(miniSync, "syncServerPreferences({textSync:true})", 'Text opt-in preserves other-device image consent')
expectText(miniSync, "syncServerPreferences({imageSync:false})", 'Image revocation is explicit')

expectText(webDiary, 'requireImageAccess(usage,image.size)', 'Web local AI upload requires paid space and image consent')
expectText(webDiary, 'requireAiAccess(usage)', 'Web AI requires AI-specific consent and active plan')
expectText(webDiary, 'fileOwnedByUser(owner,fileID)', 'Cloud AI image must belong to linked user')
expectText(webDiary, "planActive=quotaBytes>0", 'Zero image quota cannot be treated as active plan')
expectText(webDiary, 'delete base._id;delete base._openid', 'Web usage writes strip immutable CloudBase metadata')
expectText(webDiary, 'delete cleanExisting._id;delete cleanExisting._openid', 'Web text push strips immutable record metadata before set')

expectText(aiRoute, 'requireVisionConsent(body.imageConsent)', 'Every AI image request requires explicit per-image consent')
expectText(aiRoute, 'await cleanupVisionAsset(cleanupAssetId, sessionToken)', 'Temporary browser AI cloud copy is cleaned after analysis')
expectText(aiRoute, 'contextPolicy: "explicit-text-and-explicit-image-only"', 'AI context policy stays explicit')
expectText(syncRoute, 'const current = await callWebDiary<UsageConsent>("spaceStatus"', 'Linking a new browser preserves existing non-text consent')
expectText(syncRoute, 'imageSync: Boolean(current.imageSyncConsent)', 'Linking does not silently enable/revoke image sync')
expectText(syncRoute, 'aiVision: Boolean(current.aiVisionConsent)', 'Linking does not silently enable/revoke AI consent')

expectText(crossClient, 'imageMeta: []', 'Web-to-Mini text push excludes media metadata')
expectText(crossClient, 'Browser image URLs,', 'Text serializer documents that browser image URLs stay local')

for (const [name, source] of Object.entries({ syncDiary, webDiary, miniSync, aiRoute, syncRoute, crossClient })) {
  if (/NEXT_PUBLIC_[A-Z0-9_]*(?:API_KEY|TOKEN|SECRET)/.test(source)) throw new Error(`${name} exposes a server secret through NEXT_PUBLIC_*`)
}

console.log('Sync entitlement and AI vision policy guards: PASS')
