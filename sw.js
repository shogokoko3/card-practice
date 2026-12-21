// iPhone などに練習場をまるごと保存して、通信なしで開けるようにする（https か localhost のときだけ動く）
var C='conan-v1';
var SWV=2; // この数字を変えると、端末側の仕組みが入れ替わる（しまった画像は残る）
var CORE=['./','style.css','boot.js','cards.enc','engine.js','cpu.js','ui.js','icon.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(CORE);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});
self.addEventListener('fetch',function(e){
  var r=e.request;if(r.method!=='GET')return;
  var u=new URL(r.url);if(u.origin!==location.origin||u.pathname.indexOf('/__')===0||u.pathname==='/ca.crt')return;
  var isImg=u.pathname.indexOf('/img/')>=0;
  e.respondWith(caches.open(C).then(function(c){return c.match(r,{ignoreSearch:true}).then(function(hit){
    if(hit&&isImg)return hit;                       // 画像は変わらないので、しまってある物をそのまま出す
    var net=fetch(r).then(function(res){if(!res.ok)return res;var p=c.put(r,res.clone());return isImg?p.then(function(){return res;},function(){return res;}):res;});
    if(hit){e.waitUntil(net.catch(function(){}));return hit;} // 本体はすぐ出して、裏で新しい物に差し替える
    return net;
  });}));
});
