(function(){
  var SESSION_KEY='microdiary_web_session_v1';
  var DEVICE_KEY='microdiary_web_device_v1';
  function randomId(){
    try{
      var arr=new Uint8Array(16);crypto.getRandomValues(arr);return Array.from(arr).map(function(x){return x.toString(16).padStart(2,'0')}).join('');
    }catch(e){return 'web-'+Date.now()+'-'+Math.random().toString(36).slice(2)}
  }
  function deviceId(){
    var id='';try{id=localStorage.getItem(DEVICE_KEY)||''}catch(e){}
    if(!id){id=randomId();try{localStorage.setItem(DEVICE_KEY,id)}catch(e){}}
    return id;
  }
  function token(){try{return localStorage.getItem(SESSION_KEY)||''}catch(e){return ''}}
  function saveToken(value){try{if(value)localStorage.setItem(SESSION_KEY,value);else localStorage.removeItem(SESSION_KEY)}catch(e){}}
  async function request(action,data){
    var payload=Object.assign({},data||{}, {action:action,sessionToken:token(),deviceId:deviceId(),deviceLabel:'Web Desktop'});
    var res;
    try{
      res=await fetch('/api/diary',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',credentials:'same-origin'});
    }catch(e){throw new Error('WEB_GATEWAY_UNREACHABLE')}
    var text=await res.text(),out;
    try{out=JSON.parse(text)}catch(e){throw new Error('WEB_GATEWAY_INVALID_RESPONSE_'+res.status)}
    if(!res.ok||!out||!out.success)throw new Error(out&&out.error?out.error:'WEB_GATEWAY_HTTP_'+res.status)
    if(action==='redeemPairCode'&&out.result&&out.result.sessionToken)saveToken(out.result.sessionToken)
    if(action==='unlink')saveToken('')
    return {result:out}
  }
  window.cloudbase={
    init:function(){
      return {
        auth:{
          getSession:async function(){return {data:{session:{type:'microdiary-session',present:!!token()}},error:null}},
          signInAnonymously:async function(){return {data:{session:{type:'microdiary-session',present:!!token()}},error:null}}
        },
        callFunction:async function(opts){
          var data=opts&&opts.data||{};
          return request(data.action,data);
        }
      };
    }
  };
  function patchUi(){
    try{
      var v=document.querySelector('.web-ver');if(v)v.textContent='WEB 0.5.0';
      var note=document.querySelector('.connect-card .small');if(note)note.textContent='连接电脑不会自动上传任何显微图片。电脑端使用显微日记专属 Web Session，不需要 CloudBase 匿名登录。';
    }catch(e){}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',patchUi);else patchUi();
})();
