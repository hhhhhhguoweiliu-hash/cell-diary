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
            return cb.init(config);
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
            return app.auth.signInAnonymously();
          }
        },
        callFunction:async function(opts){
          var app=await appPromise;
          return app.callFunction(opts);
        }
      };
    }
  };
  try{
    var v=document.querySelector('.web-ver');
    if(v)v.textContent='WEB 0.4.6';
  }catch(e){}
})();
