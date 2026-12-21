// 鍵つきのURL（#k=…）で開いた端末だけが、カードのデータと画像を元に戻せる
(function(){
  var box=document.getElementById('lock'),msg=document.getElementById('lockmsg'),inp=document.getElementById('lockkey');
  function b64(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
  function saved(){try{return localStorage.getItem('conan_key')||'';}catch(e){return '';}}
  function keep(k){try{localStorage.setItem('conan_key',k);}catch(e){}}
  function load(src){return new Promise(function(ok,ng){var s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=ng;document.body.appendChild(s);});}
  function ask(text){box.hidden=false;msg.textContent=text;}
  var V='';
  async function start(k){
    var raw;
    try{var vr=await fetch('ver.txt',{cache:'no-store'});if(vr.ok){V='?v='+(await vr.text()).trim();var ln=document.querySelector('link[rel=stylesheet]');if(ln)ln.href='style.css'+V;}}catch(e){}
    try{raw=b64(k);if(raw.length!==32)throw 0;}catch(e){return ask('合言葉の形が正しくありません。もう一度入れてください。');}
    try{
      var key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
      var buf=await (await fetch('cards.enc'+V)).arrayBuffer();
      var plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12));
      (0,eval)(new TextDecoder().decode(plain));
      keep(k);window.CONAN_KEY=key;box.hidden=true;
      await load('engine.js'+V);await load('cpu.js'+V);await load('ui.js'+V);
    }catch(e){ask(window.CONAN_KEY?'読み込みに失敗しました。通信できる場所で開き直してください。':'合言葉が違うか、読み込みに失敗しました。');}
  }
  document.getElementById('lockgo').onclick=function(){var v=inp.value.trim().replace(/^.*#k=/,'');if(v)start(v);};
  var k=(location.hash.match(/k=([\w-]+)/)||[])[1]||saved();
  if(k)start(k);else ask('合言葉（鍵つきのURL、または鍵の文字）を入れてください。最初の1回だけです。');
})();
