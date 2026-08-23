(function(){
  var realAppPromise=null;
  function isNoCredentials(err){
    var msg=String((err&&err.message)||err||'').toLowerCase();
    return msg.includes('credentials not found')||msg.includes('credential')&&msg.includes('not found')||msg.includes('no credentials');
  }
  async function loadRealApp(config){
    if(realAppPromise)return realAppPromise;
    realAppPromise=(async function(){
      var sources=[
        'https://cdn.jsdelivr.net/npm/@cloudbase/js-sdk@3.4.8/dist/index.esm.js',
        'https://unpkg.com/@cloudbase/js-sdk@3.4.8/dist/index.esm.js',
        'https://esm.sh/@cloudbase/js-sdk@3.4.8'
      ];
      var errors=[];
      for(var i=0;i<sources.length;i++){
        try{
          var mod=await import(sources[i]);
          var cb=mod.default||mod;
          if(cb&&typeof cb.init==='function'){
            // Do not hard-code a region here. The mini-program itself only supplies env,
            // and CloudBase can resolve the environment region from the env id.
            return cb.init({env:config&&config.env});
          }
        }catch(e){errors.push(sources[i]+' -> '+String(e&&e.message||e));}
      }
      throw new Error('CloudBase SDK 加载失败：'+errors.join(' | '));
    })();
    return realAppPromise;
  }
  window.cloudbase={
    init:function(config){
      var appPromise=loadRealApp(config);
      return {
        auth:{
          getSession:async function(){
            var app=await appPromise;
            try{
              var res=await app.auth.getSession();
              if(res&&res.error&&isNoCredentials(res.error))return {data:{session:null},error:null};
              return res;
            }catch(e){
              if(isNoCredentials(e))return {data:{session:null},error:null};
              throw e;
            }
          },
          signInAnonymously:async function(){
            var app=await appPromise;
            try{return await app.auth.signInAnonymously();}
            catch(e){
              if(String(e&&e.message||e).toLowerCase().includes('failed to fetch')){
                throw new Error('WEB_ORIGIN_FETCH_BLOCKED: 请确认 Vercel 域名已加入 CloudBase Web 安全域名/安全来源');
              }
              throw e;
            }
          }
        },
        callFunction:async function(opts){
          var app=await appPromise;
          try{return await app.callFunction(opts);}
          catch(e){
            if(String(e&&e.message||e).toLowerCase().includes('failed to fetch')){
              throw new Error('WEB_ORIGIN_FETCH_BLOCKED: 请确认 Vercel 域名已加入 CloudBase Web 安全域名/安全来源');
            }
            throw e;
          }
        }
      };
    }
  };
  try{
    var v=document.querySelector('.web-ver');
    if(v)v.textContent='WEB 0.4.7';
  }catch(e){}
})();
