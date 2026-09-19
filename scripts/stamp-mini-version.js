const fs=require('node:fs'),path=require('node:path')
function stamp(version){
  if(!version)return require('../miniprogram/version.json').version
  if(!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(version))throw new Error('INVALID_MINI_VERSION')
  fs.writeFileSync(path.join(__dirname,'../miniprogram/version.json'),JSON.stringify({version},null,2)+'\n')
  return version
}
module.exports=stamp
