const path = require('path')
const ci = require('miniprogram-ci')

async function main() {
  const appid = process.env.WECHAT_APPID || 'wx403faf12fbb1aeef'
  const privateKeyPath = process.env.WECHAT_PRIVATE_KEY_PATH
  const version = process.env.MINIPROGRAM_VERSION || '0.2.0'
  const sha = (process.env.GITHUB_SHA || '').slice(0, 7)
  const desc = `cell-diary ${version}${sha ? ` (${sha})` : ''}`

  if (!privateKeyPath) {
    throw new Error('Missing WECHAT_PRIVATE_KEY_PATH')
  }

  const project = new ci.Project({
    appid,
    type: 'miniProgram',
    projectPath: path.resolve(__dirname, '..'),
    privateKeyPath,
    ignores: ['node_modules/**/*', '.git/**/*', '.github/**/*']
  })

  console.log(`Uploading ${appid} version ${version}...`)

  const result = await ci.upload({
    project,
    version,
    desc,
    robot: 1,
    setting: {
      useProjectConfig: true
    },
    onProgressUpdate: (progress) => console.log(progress)
  })

  console.log('WeChat Mini Program upload completed.')
  console.log(JSON.stringify(result, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
