// iPhone などに練習場をまるごと保存して、通信なしで開けるようにする（https か localhost のときだけ動く）
var C='conan-v1';
var SWV=4; // この数字を変えると、端末側の仕組みが入れ替わる（しまった画像は残る）
var CORE=['./','style.css','boot.js','cards.enc','engine.js','cpu.js','ui.js','icon.png','ver.txt'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(CORE);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});
self.addEventListener('fetch',function(e){
  var r=e.request;if(r.method!=='GET')return;
  var u=new URL(r.url);if(u.origin!==location.origin||u.pathname.indexOf('/__')===0||u.pathname==='/ca.crt')return;
  var isImg=u.pathname.indexOf('/img/')>=0;
  var key=u.origin+u.pathname; // 版の番号（?v=…）が違っても、しまう場所は1つにする
  e.respondWith(caches.open(C).then(function(c){return c.match(key).then(function(hit){
    if(hit&&isImg)return hit;                       // 画像は変わらないので、しまってある物をそのまま出す
    var net=fetch(isImg?r:new Request(r.url,{cache:'no-cache'})).then(function(res){if(!res.ok)return res;var p=c.put(key,res.clone());return isImg?p.then(function(){return res;},function(){return res;}):res;});
    if(!hit)return net;
    // 本体は新しい物を先に取りに行き、通信できないとき（または3秒待っても来ないとき）だけ、しまってある物を出す
    return Promise.race([net.then(function(res){return res.ok?res:hit;},function(){return hit;}),new Promise(function(ok){setTimeout(function(){ok(hit);},3000);})]);
  });}));
});
