const path = require('path')
const ci = require('miniprogram-ci')

async function main() {
  const appid = process.env.WECHAT_APPID || 'wx403faf12fbb1aeef'
  const privateKeyPath = process.env.WECHAT_PRIVATE_KEY_PATH
  if (!privateKeyPath) throw new Error('WECHAT_PRIVATE_KEY_PATH is missing')

  const sourceVersion = require('../../miniprogram/version.json').version
  require('../../scripts/stamp-mini-version')(process.env.MINIPROGRAM_VERSION || `${sourceVersion}.preview.${(process.env.GITHUB_SHA || 'local').slice(0, 7)}`)
  const project = new ci.Project({
    appid,
    type: 'miniProgram',
    projectPath: process.cwd(),
    privateKeyPath,
    ignores: ['node_modules/**/*', '.git/**/*', '.github/**/*', 'miniprogram/pages/ai-assistant/**/*', 'miniprogram/utils/ai.js']
  })

  const dest = path.resolve(process.cwd(), 'wechat-preview.png')
  const sha = (process.env.GITHUB_SHA || '').slice(0, 7)

  await ci.preview({
    project,
    desc: `cell-diary ${sha || 'preview'}`,
    setting: { useProjectConfig: true },
    qrcodeFormat: 'image',
    qrcodeOutputDest: dest,
    robot: 1,
    onProgressUpdate: console.log
  })

  console.log(`Preview QR generated: ${dest}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
