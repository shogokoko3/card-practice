(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var COLORS='青緑白赤黄黒',CBG={青:'#7db4ff',緑:'#7fd79a',白:'#f2f2f2',赤:'#ff9a9a',黄:'#ffdc73',黒:'#a9a9b8'};
var TYPE={C:'キャラ',E:'イベント',P:'パートナー',K:'事件'};
var E=null,G=null,cpu=null,mode='cpu',pend=null,sel=[],mark=null,picked=null,zoomK=null,openHand=false,speed=650,gameNo=0,listing=null;
var byId={};CARDS.forEach(function(c,i){byId[c.id]=i;});

// ---- 部品 ----
function el(tag,attr){ // el('div',{class:..,onclick:..},子...)
  var e=document.createElement(tag);attr=attr||{};
  Object.keys(attr).forEach(function(k){
    if(k==='class')e.className=attr[k];else if(k.slice(0,2)==='on')e[k]=attr[k];
    else if(attr[k]===true)e.setAttribute(k,'');else if(attr[k]!==false&&attr[k]!=null)e.setAttribute(k,attr[k]);});
  for(var i=2;i<arguments.length;i++)[].concat(arguments[i]).forEach(function(c){if(c!=null&&c!==false)e.append(c);});
  return e;
}
function btn(t,f,cls,dis){return el('button',{type:'button',class:cls||'',onclick:f,disabled:!!dis},t);}
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem('conan_'+k));if(v===null)localStorage.removeItem('conan_'+k);else localStorage.setItem('conan_'+k,JSON.stringify(v));}catch(e){return null;}}
function toast(s){var t=$('toast');t.textContent=s;t.className='on';clearTimeout(toast.t);toast.t=setTimeout(function(){t.className='';},2400);}
function show(id){['home','game','build'].forEach(function(x){$(x).hidden=x!==id;});closeMenu();closeModal();window.scrollTo(0,0);}
var PK=window.CONAN_PACK||null,pkLoad={},pkUrl={};
// 画像の置き場所：ふつうは img フォルダ。まとめファイル（pack.js がある場合）はそこから切り出す
var ENC=window.CONAN_KEY||null,encUrl={}; // 暗号化して置いた画像（鍵を持つ端末だけが元に戻せる）
function encImg(e,d){
  (encUrl[d.im]||(encUrl[d.im]=fetch('img/'+d.im+'.bin').then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();})
    .then(function(b){return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},ENC,b.slice(12));})
    .then(function(b){return URL.createObjectURL(new Blob([b],{type:'image/jpeg'}));})))
    .then(function(s){e.src=s;}).catch(function(){delete encUrl[d.im];});
  return e;
}
function setImg(e,d){
  if(ENC)return encImg(e,d);
  if(!PK||!PK[d.im]){e.src='img/'+d.im;return e;}
  if(pkUrl[d.im]){e.src=pkUrl[d.im];return e;}
  pkNeed(PK[d.im][0]).then(function(){e.src=pkUrl[d.im];}).catch(function(){});
  return e;
}
// まとめファイルは一度読んだら端末の中（IndexedDB）にしまい、次からは通信せずに出す
var pkDb=null,pkOf=null,PKV=window.CONAN_PACK_V||'1';
function pkOpen(){return pkDb||(pkDb=new Promise(function(res){try{var r=indexedDB.open('conan_pk_'+PKV,1);r.onupgradeneeded=function(){r.result.createObjectStore('pk');};r.onsuccess=function(){res(r.result);};r.onerror=r.onblocked=function(){res(null);};}catch(x){res(null);}}));}
function pkRead(f){return pkOpen().then(function(db){if(!db)return null;return new Promise(function(res){try{var q=db.transaction('pk').objectStore('pk').get(f);q.onsuccess=function(){res(q.result||null);};q.onerror=function(){res(null);};}catch(x){res(null);}});});}
function pkWrite(f,b){return pkOpen().then(function(db){if(!db)return false;return new Promise(function(res){try{var t=db.transaction('pk','readwrite');t.objectStore('pk').put(b,f);t.oncomplete=function(){res(true);};t.onerror=t.onabort=function(){res(false);};}catch(x){res(false);}});});}
function pkKeys(){return pkOpen().then(function(db){if(!db)return [];return new Promise(function(res){try{var q=db.transaction('pk').objectStore('pk').getAllKeys();q.onsuccess=function(){res(q.result||[]);};q.onerror=function(){res([]);};}catch(x){res([]);}});});}
function pkFiles(){if(!pkOf){pkOf={};Object.keys(PK).forEach(function(k){(pkOf[PK[k][0]]=pkOf[PK[k][0]]||[]).push(k);});}return pkOf;}
function pkNeed(f,keep){ // keep：画面には出さず、端末にしまうだけ
  if(pkLoad[f]&&!keep)return pkLoad[f];
  var p=pkRead(f).then(function(b){
    if(b)return keep?null:b;
    return fetch('pk/'+f).then(function(r){if(!r.ok)throw 0;return r.arrayBuffer();}).then(function(b){return pkWrite(f,b).then(function(){return b;});});
  }).then(function(b){
    if(b&&!keep||b&&pkLoad[f]===p)pkFiles()[f].forEach(function(k){if(!pkUrl[k]){var q=PK[k];pkUrl[k]=URL.createObjectURL(new Blob([b.slice(q[1],q[2])],{type:'image/jpeg'}));}});
  });
  if(!keep){pkLoad[f]=p;p.catch(function(){delete pkLoad[f];});}
  return p;
}
function pkWarm(ids){if(!PK)return;var s={};var by=pkWarm.by||(pkWarm.by=CARDS.reduce(function(m,c){m[c.id]=c;return m;},{}));ids.forEach(function(id){var d=by[id];if(d&&PK[d.im])s[PK[d.im][0]]=1;});Object.keys(s).forEach(function(f){pkNeed(f).catch(function(){});});}
function pkAll(b){ // 全カードの画像を端末にしまう
  var all=Object.keys(pkFiles()).sort(),stop=false;
  pkKeys().then(function(have){
    var todo=all.filter(function(f){return have.indexOf(f)<0;}),done=all.length-todo.length,bad=0,run=0;
    if(!todo.length){b.textContent='全カードの画像は保存済みです';b.disabled=true;return;}
    b.onclick=function(){stop=true;};
    function show(){b.textContent='画像を保存中 '+done+' / '+all.length+'（押すと中断）';}
    function next(){
      if(stop||!todo.length){if(!run){b.onclick=function(){pkAll(b);};b.textContent=todo.length||bad?'画像の保存を再開（'+done+' / '+all.length+'）':'全カードの画像は保存済みです';if(!todo.length&&!bad)b.disabled=true;}return;}
      var f=todo.shift();run++;
      pkNeed(f,true).then(function(){done++;},function(){bad++;}).then(function(){run--;show();next();});
    }
    show();for(var i=0;i<4;i++)next();
  });
}
function img(d){return setImg(el('img',{alt:'',loading:PK||ENC?null:'lazy',draggable:'false',onerror:function(){if(PK||ENC||this.dataset.net)this.remove();else{this.dataset.net='1';this.src=IMG_BASE+d.im;}}}),d);}
function face(d,o){ // カードの表
  o=o||{};
  var c=el('div',{class:'card '+(d.y==='K'?'wide ':'')+(o.cls||''),tabindex:o.onclick?0:null,role:o.onclick?'button':null,'aria-label':d.t+' '+TYPE[d.y]},
    el('div',{class:'txt'},el('b',{},d.t),TYPE[d.y]+' '+d.c,d.l!=null?el('div',{},'レベル'+d.l):null,d.ap!=null?el('div',{},'AP'+d.ap+' LP'+d.lp):null,d.y==='K'?el('div',{},'先'+d.f+' 後'+d.s):null),img(d));
  c._d=d;c.onmouseenter=function(){zoom(d);};
  if(o.onclick){c.onclick=function(ev){zoom(d);o.onclick(ev,c);};c.onkeydown=function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();c.onclick(ev);}};c.onfocus=function(){zoom(d);};}
  return c;
}
function back(o){o=o||{};return el('div',{class:'card back '+(o.cls||''),onclick:o.onclick||null});}
function abText(d){return d.y!=='P'&&d.ab&&d.ab.length?'能力は自動で処理します':'';}
function zoom(d){
  var z=$('zoom');if(!z||zoomK===d.id)return;zoomK=d.id;
  z.replaceChildren.apply(z,zoomKids(d));
}
function zoomKids(d){
  return [setImg(el('img',{alt:d.t,onerror:function(){if(!PK&&!ENC&&!this.dataset.net){this.dataset.net='1';this.src=IMG_BASE+d.im;}}}),d),el('div',{class:'cap'},el('b',{},d.t),'　'+d.n+(d.l!=null?'　レベル'+d.l:'')+(d.ap!=null?'　AP'+d.ap+' / LP'+d.lp:''),
    el('div',{class:'sub'},d.tr.join('・')),el('div',{class:'sub'},abText(d)),
    el('a',{href:'https://www.takaratomy.co.jp/products/conan-cardgame/cardlist?freeword='+d.n,target:'_blank',rel:'noopener noreferrer',style:'color:#8fc1ff'},'公式のカード検索で見る'))];
}
// パソコン：カードにマウスをのせると、文字が読める大きさでそばに表示する
(function(){
  if(!window.matchMedia||!matchMedia('(hover:hover)').matches)return;
  var t=null,cur=null,supp=null;
  function box(){var b=$('peek');if(!b){b=el('div',{id:'peek',hidden:true});document.body.append(b);}return b;}
  function hide(){clearTimeout(t);t=null;cur=null;var b=$('peek');if(b)b.hidden=true;}
  function show(c){
    if(!c.isConnected)return;
    var d=c._d,r=c.getBoundingClientRect(),W=innerWidth,H=innerHeight,wide=d.y==='K',h,w;
    if(wide){w=Math.min(W*.5,860);h=w*.7;if(h>H*.8){h=H*.8;w=h/.7;}}else{h=Math.min(H*.9,920);w=h*.716;}
    if(r.height>=h*.6)return;
    var x=W-w-8;if(r.right+14>x){x=r.left-14-w;if(x<8)x=r.left+r.width/2<W/2?W-w-8:8;}
    var y=Math.max(8,Math.min(r.top+r.height/2-h/2,H-h-8));
    var b=box();b.style.cssText='left:'+Math.round(x)+'px;top:'+Math.round(y)+'px;width:'+Math.round(w)+'px;height:'+Math.round(h)+'px';
    b.replaceChildren(setImg(el('img',{alt:''}),d));b.hidden=false;
  }
  document.addEventListener('mouseover',function(e){
    var c=e.target.closest&&e.target.closest('.card');
    if(!c||!c._d||c.closest('#peek')){supp=null;hide();return;}
    if(supp===c._d.id||cur===c)return;
    supp=null;clearTimeout(t);cur=c;var b=$('peek');
    t=setTimeout(function(){t=null;show(c);},b&&!b.hidden?40:170);
  });
  document.addEventListener('mousedown',function(e){var c=e.target.closest&&e.target.closest('.card');supp=c&&c._d?c._d.id:null;hide();},true);
  document.addEventListener('keydown',hide,true);
  document.addEventListener('wheel',hide,{passive:true,capture:true});
  document.addEventListener('mouseleave',hide);
  window.addEventListener('blur',hide);
})();
// スマホ：カードを長押しすると画面いっぱいに大きく表示する
function bigTouch(d){
  var b=$('big');if(!b){b=el('div',{id:'big'});document.body.append(b);b.onclick=function(ev){if(ev.target.tagName!=='A')b.hidden=true;};}
  b.replaceChildren(el('div',{class:'in'},zoomKids(d),el('div',{class:'sub',style:'text-align:center;margin-top:6px'},'画面を押すと閉じます')));b.hidden=false;
}
(function(){
  var t=null,sx=0,sy=0,fired=false;
  function stop(){clearTimeout(t);t=null;}
  document.addEventListener('touchstart',function(e){
    stop();fired=false;var c=e.target.closest&&e.target.closest('.card');if(!c||!c._d||e.touches.length!==1)return;
    sx=e.touches[0].clientX;sy=e.touches[0].clientY;var d=c._d;
    t=setTimeout(function(){t=null;fired=true;bigTouch(d);},320);
  },{passive:true});
  document.addEventListener('touchmove',function(e){if(t&&(Math.abs(e.touches[0].clientX-sx)>10||Math.abs(e.touches[0].clientY-sy)>10))stop();},{passive:true});
  document.addEventListener('touchend',function(e){stop();if(fired){fired=false;if(e.cancelable)e.preventDefault();}},{passive:false});
  document.addEventListener('touchcancel',stop,{passive:true});
  document.addEventListener('contextmenu',function(e){if(e.target.closest&&e.target.closest('.card,#big'))e.preventDefault();});
})();
function closeMenu(){$('menu').hidden=true;}
function SP(){return window.matchMedia('(max-width:600px)').matches;}
function closeSheet(){var b=$('sheet');if(b)b.hidden=true;}
function sheet(d,btns,note){
  var b=$('sheet');if(!b){b=el('div',{id:'sheet'});document.body.append(b);b.onclick=function(ev){if(ev.target===b)closeSheet();};}
  var im=el('div',{class:'simg',onclick:function(){bigTouch(d);}},setImg(el('img',{alt:d.t,draggable:'false'}),d));
  b.replaceChildren(el('div',{class:'in',role:'dialog','aria-modal':'true'},im,
    el('div',{class:'cap'},el('b',{},d.t),'　'+TYPE[d.y]+(d.l!=null?'　レベル'+d.l:'')+(d.ap!=null?'　AP'+d.ap+' / LP'+d.lp:''),d.tr&&d.tr.length?el('div',{class:'sub'},d.tr.join('・')):null,note?el('div',{class:'warn'},note):null),
    el('div',{class:'acts'},(btns||[]).filter(Boolean),btn('閉じる',closeSheet))));
  b.hidden=false;b.firstChild.scrollTop=0;
}
function closeModal(){listing=null;$('modal').hidden=true;$('modal').replaceChildren();}
function modal(kids,onClose){
  var w=el('div',{class:'win',role:'dialog','aria-modal':'true'},kids),m=$('modal');
  m.replaceChildren(w);m.hidden=false;m.onclick=function(e){if(e.target===m&&onClose)onClose();};
  return w;
}
function peekBtn(){ // 押している間だけ盤面を見る
  var b=btn('押している間、盤面を見る',null,'plain'),t=function(on){return function(){var w=document.querySelector('#modal .win');if(w)w.classList.toggle('peek',on);};};
  b.onpointerdown=t(true);b.onpointerup=b.onpointerleave=t(false);return b;
}
document.addEventListener('pointerdown',function(e){if(!$('menu').hidden&&!$('menu').contains(e.target))closeMenu();});
document.addEventListener('keydown',function(e){if(e.key==='Escape')closeMenu();});

// ---- デッキ ----
// ---- チャレンジ戦の優勝デッキ（公式のデッキコードから読み取ったもの）----
var WINNERS=[{"name":"青単探偵団・青の古城（12/7 優勝）","src":"12/7 コレクターズショップニカ熊本 優勝","code":"Bf43cjbC5","cards":{"1060":1,"1171":3,"1175":3,"1176":3,"1177":3,"1185":3,"0511":3,"0264":3,"0489":2,"0012":3,"0410":1,"0956":1,"0100":2,"0491":2,"0496":2,"0957":1,"0018":3,"0186":1},"partner":"P008","case":"0499"},{"name":"青白コナンVS怪盗キッド（12/13 優勝）","src":"12/13 トレカっち名古屋店 優勝","code":"W4WHPhHR7","cards":{"1057":3,"1101":2,"1166":3,"1197":2,"1200":2,"1215":3,"1258":3,"0873":3,"0205":2,"0981":3,"0554":3,"0980":3,"0691":2,"0411":3,"0555":3},"partner":"P033","case":"1261"},{"name":"青白4軸探偵団（12/5 優勝）","src":"12/5 チャレンジ戦 優勝","code":"BFbpkwemg","cards":{"1060":2,"1171":3,"1175":3,"1176":3,"1177":3,"1185":3,"0511":3,"0264":3,"0984":2,"0012":3,"0100":2,"0491":3,"0957":2,"0018":3,"0417":1,"0186":1},"partner":"P001","case":"1261"},{"name":"黄白ポアロ・王妃の前髪（12/9 優勝）","src":"12/9 わいずまん 優勝","code":"YNycvC7VF","cards":{"1017":3,"1018":3,"1236":3,"1237":3,"0584":2,"0703":2,"0484":3,"0809":3,"0238":2,"0454":1,"0709":3,"0588":3,"0626":2,"0708":3,"0158":2,"0600":2},"partner":"P006","case":"1051"},{"name":"赤単FBI・さざ波の魔法使い（12/12 優勝）","src":"12/12 TSUTAYA BOOKSTORE宮交シティ 優勝","code":"RQVsPjy6Y","cards":{"1001":2,"1222":2,"0220":3,"0320":3,"0134":3,"0321":3,"0138":3,"0696":1,"0143":3,"0328":2,"0481":2,"0802":2,"0445":3,"0570":3,"0334":2,"0144":3},"partner":"P005","case":"0232"},{"name":"青 探偵団A（12/7）","code":"BpbCYclq8","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P001","case":"0020","cards":{"0002":1,"0102":2,"0264":3,"0274":1,"0410":3,"0489":3,"0491":3,"0492":2,"0496":3,"0511":3,"0514":3,"0516":2,"0620":3,"0624":1,"0630":2,"0631":2,"0632":1,"0740":2}},{"name":"青 探偵団B（12/7）","code":"BQauvlsQf","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P007","case":"0187","cards":{"0002":1,"0094":2,"0102":2,"0264":2,"0410":3,"0417":1,"0489":3,"0491":3,"0492":2,"0496":2,"0511":3,"0513":2,"0514":2,"0516":3,"0630":2,"0631":2,"0632":2,"0740":3}},{"name":"青 探偵団C（12/7）","code":"BjjlwloyH","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P059","case":"0187","cards":{"0002":1,"0091":1,"0102":3,"0264":2,"0274":2,"0275":1,"0409":1,"0489":3,"0491":3,"0492":3,"0496":3,"0511":3,"0514":2,"0516":1,"0620":2,"0624":1,"0630":2,"0631":2,"0632":2,"0740":2}},{"name":"青 小五郎（12/4）","code":"BRMPgMbMJ","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P009","case":"0258","cards":{"0012":2,"0015":1,"0091":2,"0094":3,"0102":3,"0177":3,"0409":2,"0410":1,"0511":3,"0512":3,"0513":3,"0516":3,"0618":1,"0631":1,"0632":2,"0735":2,"0737":1,"0738":3,"0739":1}},{"name":"青 新一蘭（11/23）","code":"Bp9swCN2Z","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P001","case":"0638","cards":{"0002":1,"0003":3,"0005":1,"0015":3,"0094":3,"0102":2,"0262":3,"0408":3,"0409":3,"0411":2,"0511":2,"0513":3,"0516":2,"0631":2,"0632":2,"0727":2,"0733":1,"0735":2}},{"name":"青 探偵団D（11/23）","code":"Bvkz6hhEv","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P008","case":"0187","cards":{"0003":3,"0102":2,"0186":2,"0262":2,"0264":3,"0410":3,"0489":3,"0491":3,"0492":3,"0496":3,"0498":1,"0511":3,"0514":3,"0516":2,"0632":2,"0735":2}},{"name":"赤緑 赤井家（12/14）","code":"R4CnMVZYn","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P005","case":"0251","cards":{"0063":3,"0134":1,"0144":3,"0220":3,"0227":2,"0439":3,"0440":2,"0453":2,"0481":1,"0537":3,"0568":2,"0570":3,"0578":3,"0694":3,"0700":3,"0795":3}},{"name":"赤 赤井家（12/13）","code":"R8vhnsWYN","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P005","case":"0232","cards":{"0063":3,"0134":1,"0138":1,"0143":3,"0144":3,"0220":3,"0321":1,"0439":3,"0440":3,"0445":1,"0481":1,"0567":3,"0570":3,"0578":3,"0694":3,"0700":2,"0795":3}},{"name":"赤 FBI（12/7）","code":"Rl7DQI906","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P018","case":"0806","cards":{"0134":1,"0143":3,"0144":2,"0220":3,"0320":2,"0321":2,"0326":2,"0438":3,"0442":1,"0444":2,"0445":3,"0448":2,"0566":3,"0570":3,"0695":3,"0696":3,"0802":2}},{"name":"黄 警視庁A（12/13）","code":"Yq1k1naAp","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P043","case":"0617","cards":{"0158":3,"0342":2,"0343":3,"0455":3,"0456":3,"0463":1,"0590":1,"0593":3,"0598":1,"0600":2,"0619":3,"0703":3,"0706":3,"0707":3,"0732":3,"0808":3}},{"name":"黄 警視庁B（11/25）","code":"Y6BnENjyp","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P043","case":"0084","cards":{"0158":3,"0342":3,"0343":3,"0463":2,"0482":3,"0593":3,"0599":3,"0619":3,"0703":3,"0704":3,"0706":3,"0707":3,"0732":2,"0808":3}},{"name":"黄 警視庁C（11/24）","code":"Y4ft9hqJ0","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P021","case":"0084","cards":{"0078":1,"0154":2,"0155":3,"0158":3,"0342":3,"0343":1,"0455":3,"0456":3,"0460":3,"0593":3,"0703":1,"0706":3,"0707":3,"0732":3,"0807":2,"0808":3}},{"name":"黒 ブラックインパクトA（12/3）","code":"Kfsjp8nUz","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P040","case":"0722","cards":{"0371":3,"0381":2,"0390":1,"0393":3,"0472":3,"0602":3,"0603":3,"0627":7,"0716":3,"0721":3,"0821":1,"0822":3,"0825":3,"0831":2}},{"name":"黒 ブラックインパクトB バーボン＆ライ（11/30）","code":"KLIgDQZP9","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P069","case":"0722","cards":{"0368":2,"0371":1,"0381":2,"0391":3,"0393":3,"0603":3,"0604":3,"0627":5,"0716":3,"0721":3,"0820":2,"0821":3,"0822":3,"0824":3,"0831":1}},{"name":"黒 ブラックインパクトC（11/29）","code":"KhSJeqc3s","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P028","case":"0722","cards":{"0365":2,"0381":1,"0391":3,"0393":3,"0602":2,"0603":3,"0604":1,"0627":6,"0716":3,"0717":3,"0720":1,"0721":3,"0821":3,"0822":3,"0828":3}},{"name":"黒 ブラックインパクトD（11/26）","code":"Kaa9GIiBK","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P028","case":"0722","cards":{"0365":2,"0368":1,"0381":1,"0382":1,"0391":3,"0393":3,"0602":3,"0603":3,"0609":2,"0627":5,"0716":3,"0717":3,"0720":2,"0721":3,"0821":3,"0822":2}},{"name":"黒 ブラックインパクトE（11/25）","code":"K2IAjO7qv","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P028","case":"0722","cards":{"0360":3,"0368":3,"0381":3,"0388":3,"0390":3,"0393":3,"0602":3,"0603":3,"0604":3,"0609":2,"0716":2,"0717":3,"0721":3,"0821":3}},{"name":"白 怪盗キッドA（11/22）","code":"W5H6IPGsJ","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P004","case":"0051","cards":{"0036":2,"0119":3,"0120":3,"0122":2,"0123":3,"0130":2,"0205":3,"0301":3,"0310":3,"0431":3,"0437":2,"0547":2,"0622":3,"0676":3,"0692":3}},{"name":"白 怪盗キッドB（11/22）","code":"W2rUDJtZZ","kind":"7弾期の優勝デッキ（2025年11〜12月）","partner":"P004","case":"0051","cards":{"0036":2,"0119":3,"0120":3,"0123":3,"0130":1,"0205":3,"0214":2,"0218":1,"0301":3,"0310":3,"0431":3,"0437":2,"0547":2,"0622":3,"0676":3,"0692":3}},{"name":"青 ピアノソナタ「月光」殺人事件","code":"BubAYIULt","kind":"6弾期の優勝デッキ（2025年）","partner":"P008","case":"0104","cards":{"0002":1,"0100":1,"0102":2,"0264":3,"0410":2,"0489":3,"0491":3,"0492":3,"0493":1,"0494":1,"0496":3,"0511":3,"0514":3,"0516":1,"0620":2,"0624":1,"0630":3,"0631":2,"0632":2}},{"name":"白 伝説の玉探し","code":"WTmnCCeAn","kind":"6弾期の優勝デッキ（2025年）","partner":"P062","case":"0686","cards":{"0119":3,"0120":1,"0123":3,"0130":2,"0205":3,"0310":3,"0622":3,"0668":3,"0669":3,"0671":3,"0672":3,"0675":1,"0676":3,"0679":2,"0682":1,"0683":3}},{"name":"白 怪盗キッドの瞬間移動魔術","code":"WKquoWlw9","kind":"6弾期の優勝デッキ（2025年）","partner":"P011","case":"0051","cards":{"0036":3,"0119":3,"0120":3,"0122":3,"0123":3,"0130":2,"0205":3,"0214":3,"0301":3,"0310":2,"0437":1,"0547":2,"0622":3,"0676":3,"0692":3}},{"name":"赤 緋色の帰還 A","code":"RG1tk5mts","kind":"5弾期の優勝デッキ（2025年）","partner":"P005","case":"0146","cards":{"0053":3,"0062":3,"0133":2,"0143":3,"0144":2,"0220":3,"0320":1,"0321":3,"0326":1,"0335":2,"0438":3,"0440":2,"0442":3,"0445":3,"0566":3,"0570":3}},{"name":"赤 緋色の帰還 B","code":"R1LJ2BDYT","kind":"5弾期の優勝デッキ（2025年）","partner":"P005","case":"0146","cards":{"0053":3,"0062":3,"0138":1,"0143":3,"0144":2,"0145":1,"0220":3,"0320":3,"0321":3,"0326":2,"0438":3,"0440":2,"0442":3,"0445":3,"0566":2,"0570":3}},{"name":"赤 17年前と同じ現場","code":"R0TDH8UWE","kind":"5弾期の優勝デッキ（2025年）","partner":"P005","case":"0068","cards":{"0053":3,"0062":3,"0133":3,"0143":3,"0144":2,"0220":3,"0321":3,"0326":1,"0335":2,"0438":3,"0440":2,"0442":3,"0445":3,"0566":3,"0570":3}},{"name":"黄 隻眼の残像","code":"YxKxESwS3","kind":"5弾期の優勝デッキ（2025年）","partner":"P042","case":"0617","cards":{"0078":2,"0158":3,"0342":3,"0402":3,"0455":3,"0456":3,"0482":2,"0500":2,"0502":1,"0505":1,"0506":1,"0507":3,"0584":2,"0585":2,"0586":3,"0593":2,"0599":3,"0601":1}},{"name":"黄 死亡の館、赤い壁 A","code":"YpNEzATdv","kind":"5弾期の優勝デッキ（2025年）","partner":"P046","case":"0510","cards":{"0158":2,"0233":3,"0234":2,"0342":3,"0343":2,"0402":3,"0500":3,"0501":3,"0502":2,"0505":2,"0506":3,"0507":3,"0509":2,"0585":3,"0586":3,"0601":1}},{"name":"黄 死亡の館、赤い壁 B","code":"YpJPXewBE","kind":"5弾期の優勝デッキ（2025年）","partner":"P043","case":"0510","cards":{"0584":2,"0147":1,"0342":3,"0500":3,"0585":3,"0148":1,"0501":2,"0586":3,"0235":1,"0154":3,"0502":1,"0505":1,"0078":1,"0506":2,"0242":2,"0402":3,"0507":3,"0509":1,"0159":2,"0158":2}},{"name":"白 園子のアブない夏物語","code":"WZDGdgBeh","kind":"5弾期の優勝デッキ（2025年）","partner":"P024","case":"0565","cards":{"0040":3,"0047":3,"0119":2,"0120":3,"0123":3,"0130":3,"0211":2,"0214":3,"0302":2,"0310":3,"0437":3,"0556":3,"0557":3,"0558":3,"0563":1}},{"name":"白 怪盗キッドvs.最強金庫","code":"WT8YYtV9q","kind":"5弾期の優勝デッキ（2025年）","partner":"P004","case":"0219","cards":{"0036":3,"0047":3,"0119":2,"0120":3,"0122":3,"0123":3,"0130":2,"0131":3,"0205":3,"0206":2,"0207":2,"0214":3,"0301":3,"0304":2,"0431":2,"0486":1}},{"name":"白黄 怪盗キッドと四名画","code":"WBHGAWc5O","kind":"5弾期の優勝デッキ（2025年）","partner":"P004","case":"0386","cards":{"0036":1,"0123":2,"0205":2,"0206":3,"0234":2,"0310":2,"0319":1,"0342":3,"0402":3,"0486":3,"0500":3,"0501":3,"0502":3,"0506":2,"0507":3,"0509":2,"0547":2}},{"name":"緑 コナンと平次 恋の暗号 A","code":"GpMe4gon8","kind":"5弾期の優勝デッキ（2025年）","partner":"P003","case":"0035","cards":{"0021":3,"0022":3,"0027":3,"0109":1,"0116":3,"0188":3,"0193":2,"0404":3,"0418":1,"0419":3,"0485":3,"0531":3,"0532":3,"0533":3,"0540":3}},{"name":"緑 コナンと平次 恋の暗号 B","code":"GrAKXumsp","kind":"5弾期の優勝デッキ（2025年）","partner":"P003","case":"0035","cards":{"0021":3,"0022":3,"0027":3,"0114":2,"0116":3,"0188":3,"0193":2,"0404":3,"0418":2,"0419":3,"0485":3,"0531":3,"0532":2,"0533":2,"0540":3}},{"name":"緑 浪花の連続殺人事件","code":"GrRQtQAHt","kind":"5弾期の優勝デッキ（2025年）","partner":"P003","case":"0204","cards":{"0021":3,"0022":2,"0027":3,"0028":3,"0107":1,"0114":2,"0116":3,"0188":3,"0193":3,"0404":3,"0418":3,"0419":3,"0427":2,"0531":3,"0540":3}},{"name":"黒 あばよ…名探偵!!","code":"KP9mF8ReE","kind":"5弾期の優勝デッキ（2025年）","partner":"P040","case":"0384","cards":{"0360":2,"0364":2,"0371":2,"0381":2,"0388":2,"0389":2,"0393":2,"0397":2,"0470":3,"0471":2,"0473":2,"0477":3,"0602":3,"0603":3,"0604":2,"0605":3,"0609":3}},{"name":"緑1位 剣道大会（探偵マスターズ2026）","code":"GIqEJ02Am","kind":"探偵マスターズ 色別1位","partner":"P003","case":"0666","cards":{"0027":3,"0028":1,"0106":3,"0110":3,"0116":3,"0117":1,"0163":1,"0273":1,"0286":1,"0404":3,"0419":3,"0427":3,"0540":3,"0652":3,"0664":1,"0729":3,"0748":2,"0754":2}},{"name":"青1位（探偵マスターズ 2025年1月）","code":"BhJ4ZdDHc","kind":"探偵マスターズ 色別1位","partner":"P001","case":"0258","cards":{"0001":3,"0093":3,"0175":1,"0261":3,"0003":3,"0002":3,"0004":3,"0094":1,"0262":3,"0012":3,"0015":2,"0100":3,"0183":3,"0103":3,"0102":3}},{"name":"緑1位（探偵マスターズ 2025年1月）","code":"GYGJBrKXe","kind":"探偵マスターズ 色別1位","partner":"P003","case":"0035","cards":{"0105":3,"0188":3,"0285":3,"0106":3,"0293":3,"0108":2,"0193":3,"0110":2,"0028":3,"0027":3,"0114":2,"0197":3,"0117":3,"0298":2,"0116":2}},{"name":"白1位（探偵マスターズ 2025年1月）","code":"WnDZsQceJ","kind":"探偵マスターズ 色別1位","partner":"P016","case":"0051","cards":{"0036":3,"0119":2,"0207":2,"0301":3,"0120":3,"0205":3,"0216":1,"0123":3,"0047":3,"0048":2,"0122":3,"0214":3,"0131":3,"0050":3,"0130":3}},{"name":"白青ビッグジュエル","code":"WQimSerRN","kind":"参考デッキ（11弾・優勝デッキではない）","partner":"P033","case":"1261","cards":{"1054":3,"1062":2,"1170":3,"1197":3,"1199":2,"1200":3,"1209":3,"1215":2,"1258":3,"0048":3,"0768":1,"0788":2,"0789":3,"0957":3,"0982":3,"0411":1}},{"name":"黒単ドライマティーニ（12/19 優勝・写真から）","src":"12/19 チャレンジ戦 4勝 優勝（Xの写真から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P028","case":"1257","cards":{"1245":3,"1249":3,"1256":2,"0604":1,"0821":3,"0721":2,"0382":1,"0623":1,"0720":2,"0603":3,"0391":2,"0393":3,"0365":3,"0925":3,"0627":6,"0381":2}},{"name":"黄単 帰らざる刑事・安室（12/17 優勝・写真から）","src":"12/17 TSUTAYA土佐道路 3勝 優勝（Xの写真から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P006","case":"1139","cards":{"1011":1,"1015":3,"1123":3,"1134":3,"0808":3,"0704":3,"0706":3,"0938":3,"0154":1,"0732":3,"0619":3,"0707":3,"0593":2,"0940":3,"0158":3}},{"name":"黄単 帰らざる刑事・降谷（12/15 優勝・写真から）","src":"12/15 チャレンジ戦 3勝 優勝（Xの写真から読み取り。レベル2の2枚は推定）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P020","case":"1139","cards":{"1011":1,"1015":3,"1123":1,"1134":3,"0703":3,"0704":3,"0808":3,"0158":2,"0706":3,"0148":1,"0938":3,"0732":2,"0619":3,"0154":1,"0707":3,"0940":3,"0593":2}},{"name":"赤単 沖矢・17年前と同じ現場（12/20 優勝・画像から）","src":"12/20 チャレンジ戦 優勝（Xのデッキ画像から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P018","case":"0068","cards":{"1000":3,"1001":2,"1222":3,"0884":1,"0996":3,"0438":3,"0698":1,"0795":3,"0997":3,"0700":2,"0696":1,"0886":2,"0440":1,"0568":3,"0933":2,"0570":3,"0445":2,"0144":2}},{"name":"赤緑 AP4000の壁（12/17 優勝・画像から）","src":"12/17 チャレンジ戦 優勝（Xのデッキ画像から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P005","case":"0251","cards":{"1188":3,"1189":3,"1192":3,"1218":3,"1219":3,"1221":3,"1223":1,"1224":2,"1226":3,"1259":3,"0320":1,"0438":2,"0321":1,"0134":1,"0143":3,"0802":1,"0326":2,"0445":2}},{"name":"5色 高校生（財閥）・紅の修学旅行（12/10 優勝・画像から）","src":"12/10 チャレンジ戦 3勝 優勝（Xのデッキ画像から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P033","case":"0726","cards":{"1057":3,"1096":3,"1097":3,"1098":3,"1153":3,"1188":3,"1199":3,"1200":3,"1209":3,"0965":1,"0564":3,"0048":2,"0214":3,"0876":3,"0130":1}},{"name":"青単 探偵団・青の古城（夕陽に染まった探偵団）（12/19 優勝・画像から）","src":"12/19 シーガル嶋北店 3勝 優勝（Xのデッキ画像から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P001","case":"0499","cards":{"1060":1,"1171":3,"1175":3,"1176":3,"1177":3,"1185":3,"0511":3,"0264":3,"0740":1,"0018":3,"0417":1,"0012":3,"0186":1,"0410":2,"0100":1,"0491":2,"0496":1,"0516":3}},{"name":"緑単 剣道大会・イベント軸（12/6 優勝・画像から）","src":"12/6 チャレンジ戦 優勝（Xの写真から読み取り）","kind":"11弾期の優勝デッキ（2026年12月）","partner":"P002","case":"0666","cards":{"1186":3,"1194":3,"1265":3,"0860":2,"0639":1,"0289":3,"0729":2,"0419":3,"0404":3,"0110":3,"0427":1,"0399":1,"0028":2,"0540":3,"0114":1,"0027":3,"0116":3}},{"name":"黒単ドライマティーニ・キャンティ入り（11/23 優勝・写真から）","src":"11/23 チャレンジ戦 優勝（Xの写真から読み取り。バーボンの種類は推定）","kind":"11弾期の優勝デッキ（2026年11月）","partner":"P028","case":"1257","cards":{"1245":3,"1249":3,"1256":2,"0821":3,"0360":1,"0721":3,"0603":3,"0720":2,"0623":1,"0391":2,"0365":3,"0393":3,"0368":1,"0925":3,"0627":5,"0381":2}},{"name":"青単 4軸探偵団・歩美（11/28 優勝・写真から）","src":"11/28 チャレンジ戦 4勝 優勝（Xの写真から読み取り。パックの下の2枚は推定）","kind":"11弾期の優勝デッキ（2026年11月）","partner":"P050","case":"0499","cards":{"1171":3,"1175":3,"1176":3,"1177":3,"1185":3,"0511":3,"0264":3,"0740":2,"0018":3,"0012":3,"0417":1,"0410":2,"0516":3,"0496":2,"0491":3}}];
function decks(){
  return PRESETS.map(function(d,i){return Object.assign({key:'p'+i,kind:i<5?'スタートデッキ':'テーマデッキ'},d);})
    .concat(WINNERS.map(function(d,i){return Object.assign({key:'w'+i},d,{kind:d.kind||'11弾期の優勝デッキ（2026年12月）'});}))
    .concat((store('decks')||[]).map(function(d,i){return Object.assign({key:'m'+i,kind:'自分で作ったデッキ',mi:i},d);}));
}
function total(d){return Object.keys(d.cards).reduce(function(s,k){return s+d.cards[k];},0);}
function problems(d,ban){
  var r=[],n=total(d);
  if(!d.case)r.push('事件を1枚選ぶ');if(!d.partner)r.push('パートナーを1枚選ぶ');
  if(n!==40)r.push('デッキを40枚にする（今'+n+'枚）');
  if(ban)Object.keys(d.cards).forEach(function(id){var c=CARDS[byId[id]];if(c.lim!=null&&d.cards[id]>c.lim)r.push('大会では'+c.t+'（'+c.n+'）は'+c.lim+'枚まで');});
  return r;
}
function deckSelect(v,on){
  var s=el('select',{onchange:function(){on(s.value);}}),g={};
  decks().forEach(function(d){if(problems(d).length)return;if(!g[d.kind]){g[d.kind]=el('optgroup',{label:d.kind});s.append(g[d.kind]);}
    g[d.kind].append(el('option',{value:d.key},d.name));});
  s.value=v;if(!s.value)s.selectedIndex=0;return s;
}

// ---- 最初の画面 ----
function home(){
  gameNo++;pend=null;
  var o=Object.assign({a:'p0',b:'p1',mode:'cpu',first:'r'},store('opt')||{}),saved=store('save');
  function pv(key){var d=decks().find(function(x){return x.key===key;})||decks()[0];
    return [img(CARDS[byId[d.partner]]),img(CARDS[byId[d.case]]),el('div',{},el('b',{},CARDS[byId[d.partner]].t),el('div',{class:'sub'},'事件の色：'+CARDS[byId[d.case]].c))];}
  var pa=el('div',{class:'deckshow'}),pb=el('div',{class:'deckshow'});
  var sa=deckSelect(o.a,function(v){o.a=v;pa.replaceChildren.apply(pa,pv(v));store('opt',o);}),sb=deckSelect(o.b,function(v){o.b=v;pb.replaceChildren.apply(pb,pv(v));store('opt',o);});
  o.a=sa.value;o.b=sb.value;pa.replaceChildren.apply(pa,pv(o.a));pb.replaceChildren.apply(pb,pv(o.b));
  function pickSel(k,list){var s=el('select',{onchange:function(){o[k]=s.value;store('opt',o);}},list.map(function(x){return el('option',{value:x[0]},x[1]);}));s.value=o[k];return s;}
  $('home').replaceChildren(
    el('h1',{},'コナンカードゲーム 一人練習場'),el('p',{class:'lead'},'CPUと対戦するか、一人で両方を動かして練習できます。'),
    el('div',{class:'setup'},
      el('section',{class:'box'},el('h2',{},'自分のデッキ'),el('label',{},sa),pa),
      el('section',{class:'box'},el('h2',{},'相手のデッキ'),el('label',{},sb),pb),
      el('section',{class:'box'},el('h2',{},'遊び方'),el('label',{},el('span',{},'相手'),pickSel('mode',[['cpu','CPU（ふつう）'],['easy','CPU（やさしい）'],['both','一人で両方を動かす']])),el('label',{},el('span',{},'先攻'),pickSel('first',[['r','ランダム'],['0','自分'],['1','相手']]))),
      el('section',{class:'box'},el('h2',{},'はじめての方へ'),el('ul',{},el('li',{},'緑に光るカードが、今使えるカードです。押すと、できることが出ます。'),el('li',{},'間違えたら「1手戻す」でやり直せます。'),el('li',{},'スマホでは、カードを押すと大きく表示され、その場で操作を選べます。'),el('li',{},'カードの画像は img フォルダに保存してあるので、ネット接続なしで表示できます。'),el('li',{},'最初から入っているデッキは、収録カードから40枚に組んだものです。公式に枚数の内訳が出ていないため、枚数は推定です。')))),
    el('div',{class:'row start'},btn('対戦をはじめる',function(){start(o);},'main'),
      saved?btn('前回の続きから',function(){resume(saved);}):null,btn('デッキを作る',function(){build();}),btn('ルールの早見表',rules),PK?pkBtn():SWOK?swBtn():null));
  show('home');
}
// 端末にまるごと保存（https か localhost で開いたときだけ）
var SWOK=!PK&&'serviceWorker' in navigator&&(location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname));
if(SWOK){navigator.serviceWorker.register('sw.js').catch(function(){SWOK=false;});try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist();}catch(x){}}
function swBtn(){
  var all=[],s={};CARDS.forEach(function(c){if(c.im&&!s[c.im]){s[c.im]=1;all.push('img/'+c.im+(ENC?'.bin':''));}});
  var b=btn('全カードの画像をこの端末に保存（約230MB・家のWi-Fiで）',go),busy=false,stop=false;
  function have(){return caches.open('conan-v1').then(function(c){return c.keys();}).then(function(k){var h={};k.forEach(function(r){h[decodeURIComponent(new URL(r.url).pathname.split('/').slice(-2).join('/'))]=1;});return h;}).catch(function(){return {};});}
  function label(n){if(n>=all.length){b.textContent='保存済み：ネットなしでどこでも使えます';b.disabled=true;}else if(n)b.textContent='画像の保存を再開（'+n+' / '+all.length+'）';}
  function go(){
    if(busy){stop=true;return;}busy=true;stop=false;
    have().then(function(h){
      var todo=all.filter(function(f){return !h[f];}),done=all.length-todo.length,run=0;
      function show(){b.textContent='画像を保存中 '+done+' / '+all.length+'（押すと中断）';}
      function next(){
        if(stop||!todo.length){if(!run){busy=false;b.textContent='全カードの画像をこの端末に保存';setTimeout(function(){have().then(function(h2){label(all.filter(function(f){return h2[f];}).length);});},700);}return;}
        var f=todo.shift();run++;
        fetch(f).then(function(r){if(r.ok)done++;return r.blob();}).catch(function(){}).then(function(){run--;show();next();});
      }
      show();for(var i=0;i<4;i++)next();
    });
  }
  have().then(function(h){label(all.filter(function(f){return h[f];}).length);});
  return b;
}
function pkBtn(){var b=btn('全カードの画像をこの端末に保存（約220MB・Wi-Fi推奨）',function(){pkAll(b);});pkKeys().then(function(h){var n=Object.keys(pkFiles()).length;if(h.length>=n){b.textContent='全カードの画像は保存済みです';b.disabled=true;}else if(h.length)b.textContent='画像の保存を再開（'+h.length+' / '+n+'）';});return b;}
function rules(){
  modal([el('h2',{},'ルールの早見表'),el('ul',{},[
    '勝ち方：証拠を事件レベルの数だけ集め、事件を「解決編」にして、パートナーで「事件解決」。',
    '毎ターン：1枚引き、FILEが2枚増える（先攻の最初のターンだけ1枚）。',
    '手札の使用：1ターンに1回。レベルがFILEの枚数以下で、事件と同じ色のカード。',
    'ネクストヒント：FILEの一番上を手札に加え、減った後のFILEの枚数で1枚使える。使うと、そのターンは「手札の使用」ができなくなる。先に「手札の使用」をするのが基本。',
    'アシスト：パートナーをFILEに移す。合計7枚以上なら解決編になる。',
    '推理：LPの数だけ証拠を得る。キャラは出したターンにはできない。',
    'アクション：スリープかスタン状態の相手キャラを倒すか、相手の証拠を1つ減らして自分が1つ得る。相手はガードできる。',
    'コンタクト：アクションした側のAPが相手以上なら倒せる。負けても自分は残る。'].map(function(t){return el('li',{},t);})),
    el('p',{class:'sub'},'くわしくは、同じフォルダの上にある「ルールまとめ.md」を見てください。'),el('div',{class:'foot'},btn('閉じる',closeModal,'main'))],closeModal);
}

// ---- 対戦の開始 ----
function human(p){return p===0||mode==='both';}
function engine(){
  var no=++gameNo;
  E=new ConanEngine(CARDS,{onChange:function(){if(no===gameNo)render();},ask:function(p,r){return ask(p,r,no);}});
  E.snapshotFor=human;cpu=ConanCpu(E,mode==='easy'?'easy':'normal');pend=null;sel=[];mark=null;openHand=mode==='both';zoomK=null;
}
function frame(){
  $('game').replaceChildren(el('div',{id:'table'},el('div',{class:'side',id:'s1'}),el('div',{class:'field',id:'f1'}),el('div',{id:'bar'}),el('div',{class:'field',id:'f0'}),el('div',{},el('div',{class:'side',id:'s0'}),el('div',{id:'hand'}))),
    el('aside',{id:'side'},el('div',{id:'zoom'},el('p',{class:'sub'},'カードにマウスをのせる（スマホは長押しする）と、大きく表示します。')),el('div',{id:'log','aria-live':'off'}),
      el('div',{class:'row'},btn('ルール',rules),btn('相手の手札',function(){openHand=!openHand;render();}),btn('終了',function(){home();}),btn('対戦にもどる',function(){$('side').classList.remove('open');},'main sponly'))));
}
function start(o){
  var l=decks(),f=function(k){return l.find(function(d){return d.key===k;})||l[0];};
  mode=o.mode;engine();
  [f(o.a),f(o.b)].forEach(function(d){pkWarm(Object.keys(d.cards||{}).concat([d.case,d.partner]).filter(Boolean));});
  E.setup([f(o.a),f(o.b)],o.first==='r'?(Math.random()<.5?0:1):+o.first,mode==='both'?['手前','向かい']:['自分','CPU']);
  G=E.G;frame();show('game');go();
}
function resume(s){
  mode=s.mode;engine();E.G=G=null;
  E.restore(s.G);G=E.G;frame();show('game');go();
}
function go(){
  var no=gameNo;
  E.run().then(function(){if(no===gameNo&&G.over){store('save',null);result();}}).catch(function(e){console.error(e);if(no===gameNo)toast('処理が止まりました。「1手戻す」で戻れます');});
}
function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
async function ask(p,r,no){
  if(no!==gameNo)return new Promise(function(){});
  if(!human(p)){
    var a=await cpu(p,r);
    if(r.t==='main'||r.why==='guard'||r.t==='cutin'&&a||r.t==='pick'&&r.why==='use'){render();await wait(speed);}
    if(no!==gameNo)return new Promise(function(){});
    return a;
  }
  if(r.t==='main')store('save',{mode:mode,G:G});
  if(r.t==='pick'&&!r.cards.length&&!r.all)return [];
  if(r.t==='pick'&&!r.all&&r.min>=r.cards.length&&!r.cards.some(hidden))return r.cards.map(function(c){return c.u;}); // 選びようがないときは聞かずに進める
  return new Promise(function(res){
    sel=[];pend={p:p,r:r,done:function(v){pend=null;sel=[];mark=null;picked=null;closeMenu();closeModal();closeSheet();res(v);}};
    render();prompt();
    if(listing){var l=listing;listing=null;if(manualOk())relist(l);}
  });
}
function act(m){if(pend&&pend.r.t==='main')pend.done(m);}
function man(op){ // 手での操作
  closeMenu();
  if(!pend)return;
  var l=listing;if(l&&op.u!=null)l.us=l.us.filter(function(u){return u!==op.u;}); // 一覧から動かした1枚を除いて、続けて操作できるようにする
  if(pend.r.t==='main'){pend.done({t:'man',op:op});listing=l;}
  else if(pend.r.t==='manual'){E.manual(op);if(G.over)pend.done();else{render();relist(l);}}
}
function relist(l){
  closeModal();if(!l)return;
  var cs=l.us.map(function(u){return E.find(u);}).filter(function(f){return f&&f.p===l.p&&f.z===l.z;}).map(function(f){return f.c;});
  if(cs.length)zone(l.p,l.z,0,cs);
}
var MANUAL=false; // true にすると、ルールを無視してカードを手で動かすメニューが出る（検証用）
function manualOk(){return pend&&(pend.r.t==='main'||pend.r.t==='manual');}

// ---- 選ぶ場面 ----
function onBoard(c){var f=E.find(c.u);return f&&(f.z==='field'||f.z==='hand'&&f.p===bottomHand());}
function bottomHand(){return mode==='both'?(pend?pend.p:G.turn):0;}
function boardPick(){return pend&&pend.r.t==='pick'&&!pend.r.all&&pend.r.cards.every(onBoard);}
function toggle(c){
  var r=pend.r,i=sel.indexOf(c.u);
  if(i>=0)sel.splice(i,1);else if(sel.length<r.max)sel.push(c.u);else if(r.max===1)sel=[c.u];else return toast(r.max+'枚まで選べます');
  if(boardPick())render();else prompt();
}
function hidden(c){var f=E.find(c.u);return !!c.dn||!!f&&(f.z==='ev'||f.z==='file')&&!c.up;} // 裏向きで中身が分からないカード
function whoIs(){return mode==='both'?'【'+E.nm(pend.p)+'】':'';}
function okLabel(r){if(sel.length<(r.min||0))return 'あと'+(r.min-sel.length)+'枚選ぶ';return sel.length?sel.length+'枚で決定':({guard:'ガードしない',mis:'ミスリードしない',mulligan:'引き直さない',use:'使わない'}[r.why]||'選ばない');}
function prompt(){
  var r=pend&&pend.r;if(!r)return;
  var no=function(){},done=pend.done;
  if(r.t==='pick'&&!boardPick()){
    var all=r.all||r.cards;
    modal([el('h2',{},whoIs()+r.title),!r.cards.length?el('p',{class:'warn'},'条件に合うカードがありません。'):null,
      el('div',{class:'cards'},all.map(function(c){var ok=r.cards.indexOf(c)>=0,o={cls:(ok?'pick':'dim')+(sel.indexOf(c.u)>=0?' sel':''),onclick:ok?function(){toggle(c);}:null};return hidden(c)?back(o):face(E.D(c),o);})),
      el('div',{class:'foot'},btn(r.cards.length?okLabel(r):'次へ',function(){done(sel.slice());},'main',sel.length<(r.min||0)),peekBtn())],no);
  }else if(r.t==='yes'){
    modal([el('h2',{},whoIs()+r.title),el('div',{class:'cards'},face(E.D(r.c),{}),r.target?face(E.D(r.target),{}):null),
      el('div',{class:'foot'},btn('はい',function(){done(true);},'main'),btn('いいえ',function(){done(false);}),peekBtn())],no);
  }else if(r.t==='choose'){
    var one=r.max===1&&r.min>=1,many=r.opts.length>8;
    modal([el('h2',{},whoIs()+r.title),r.c&&E.D(r.c)?el('div',{class:'cards',style:'--ch:150px'},face(E.D(r.c),{})):null,
      !one?el('p',{class:'sub'},(r.min===r.max?r.max+'つ選びます。':r.max+'つまで選べます。')):null,
      el('div',{class:many?'g':'',style:many?'max-height:46vh;overflow:auto':'display:grid;gap:8px'},r.opts.map(function(t,i){
        var on=sel.indexOf(i)>=0;
        return btn((on?'✓ ':'')+t,function(){if(one)return done([i]);var k=sel.indexOf(i);if(k>=0)sel.splice(k,1);else if(sel.length<r.max)sel.push(i);else return toast(r.max+'つまで選べます');prompt();},on?'main':'');})),
      el('div',{class:'foot'},one?null:btn(sel.length<r.min?'あと'+(r.min-sel.length)+'つ選ぶ':sel.length?sel.length+'つで決定':'選ばない',function(){done(sel.slice());},'main',sel.length<r.min),peekBtn())],no);
  }else if(r.t==='cutin'){
    var a=E.ap(r.me),b=E.ap(r.foe),lose=r.atk?a<b:a<=b;
    modal([el('h2',{},whoIs()+'カットイン・変装を使いますか？'),
      el('div',{class:'vs'},el('div',{class:'opt'},face(E.D(r.me),{}),'こちら AP'+a),'対',el('div',{class:'opt'},face(E.D(r.foe),{}),'相手 AP'+b)),
      el('p',{style:'text-align:center',class:lose?'warn':''},r.atk?(lose?'このままだと相手を倒せません。':'このままなら相手を倒せます。'):(lose?'このままだとリムーブされます。':'このままならリムーブされません。')),
      el('div',{class:'cards',style:'--ch:150px'},r.opts.map(function(o){return el('div',{class:'opt'},face(E.D(o.c),{cls:'pick',onclick:function(){done({u:o.u,i:o.i});}}),cutText(o));})),
      el('div',{class:'foot'},btn('使わない',function(){done(null);},'main'),peekBtn())],no);
  }else if(r.t==='order'){
    modal([el('h2',{},whoIs()+'先に処理する能力を選ぶ'),el('div',{class:'cards'},r.items.map(function(x,i){return el('div',{class:'opt'},face(E.D(x.c),{cls:'pick',onclick:function(){done(i);}}),'【'+E.abName(x.a)+'】');}))],no);
  }else if(r.t==='sort'){
    modal([el('h2',{},whoIs()+r.title),el('div',{class:'cards'},r.cards.map(function(c){var i=sel.indexOf(c.u),f=face(E.D(c),{cls:i>=0?'sel':'pick',onclick:function(){if(i>=0)sel.splice(i,1);else sel.push(c.u);prompt();}});if(i>=0)f.append(el('span',{class:'num'},i+1));return f;})),
      el('div',{class:'foot'},btn('この順番で決定',function(){done(sel.slice());},'main',sel.length!==r.cards.length),btn('順番はおまかせ',function(){done(null);}))],no);
  }else if(r.t==='show'){
    modal([el('h2',{},r.title),el('div',{class:'cards'},r.cards.map(function(c){return face(E.D(c),{});})),el('div',{class:'foot'},btn('閉じる',function(){done();},'main'))],no);
  }
}
function cutText(o){
  if(o.a.on==='hensou')return '変装 AP'+E.D(o.c).ap;
  return 'カットイン：'+E.text(o.a.ops);
}
function result(){
  var w=G.over;
  modal([el('h2',{style:'font-size:24px;text-align:center'},mode==='both'?E.nm(w.w)+'の勝ち':w.w===0?'勝ち！ 事件解決':'負け…'),el('p',{style:'text-align:center'},w.why+'（'+G.n+'ターン）'),
    el('div',{class:'foot'},btn('もう一度',function(){start(store('opt')||{a:'p0',b:'p1',mode:mode,first:'r'});},'main'),E.history.length?btn('1手戻して続ける',back1):null,btn('盤面を見る',closeModal),btn('最初の画面へ',home))]);
}
function back1(){
  if(G.over){closeModal();E.undo();go();}
  else if(pend&&pend.r.t==='main')pend.done({t:'undo'});
}

// ---- 盤面 ----
function cls(c){
  var r=[];
  if(pend){
    var f=pend.r;
    if(boardPick()&&f.cards.indexOf(c)>=0)r.push('pick');
    if(sel.indexOf(c.u)>=0)r.push('sel');
    if(mark&&mark.list.indexOf(c)>=0)r.push('pick');
    if(picked===c)r.push('sel');
    if(f.t==='main'&&!mark&&moves(c).length)r.push('can');
  }
  if(G.contact&&G.contact.indexOf(c.u)>=0)r.push('fight');
  return r.join(' ');
}
function moves(c){ // 今このカードでできること
  var p=G.turn,P=G.p[p],r=[];
  if(!pend||pend.r.t!=='main')return r;
  if(P.hand.indexOf(c)>=0&&!P.used&&!P.hinted&&E.canUse(p,c))r.push([E.D(c).y==='C'?'登場させる（手札の使用）':'イベントを使う（手札の使用）',{t:'use',u:c.u}]);
  if(P.field.indexOf(c)>=0){
    if(E.canReason(p,c))r.push(['推理する（証拠+'+Math.max(0,E.lp(c))+'）',{t:'reason',u:c.u}]);
    if(E.canAct(p,c,'case'))r.push(['アクション：相手の事件',{t:'act',u:c.u}]);
    if(E.canAct(p,c,'char'))r.push(['アクション：相手のキャラ…',{target:c}]);
  }
  E.declares(p).forEach(function(d){if(d.c===c)r.push(['【宣言】'+(d.alt?'（代わりに「'+E.D(d.alt).t+'」をリムーブ）':(d.a.cost||[]).length?'（'+E.costText(d.a.cost)+'）':'')+'：'+E.text(d.a.ops),{t:'declare',u:c.u,i:d.i,alt:d.alt?d.alt.u:null}]);});
  return r;
}
function whyNot(c){ // 使えない理由
  var p=G.turn,P=G.p[p];
  if(!pend||pend.r.t!=='main')return '';
  if(P.hand.indexOf(c)>=0){
    if(!E.colorOk(p,c)&&!E.canUse(p,c))return '事件と同じ色ではないので使えません';
    if(E.handLv(p,c)>E.fileCount(p))return 'レベル'+E.handLv(p,c)+'に対してFILEが'+E.fileCount(p)+'枚です';
    if(P.hinted)return 'ネクストヒントの後は「手札の使用」ができません';
    if(P.used)return '「手札の使用」は1ターンに1回です';
    if(!E.canUse(p,c))return '使用条件を満たしていません';
  }
  if(P.field.indexOf(c)>=0&&E.sick(c)&&c.st===0)return '登場したターンは推理もアクションもできません（名乗り状態）';
  return '';
}
function big(d){
  var f=function(){closeModal();prompt();};
  modal([el('div',{class:'cards',style:'--ch:min(72vh,680px)'},face(d,{})),el('div',{class:'foot'},btn('閉じる',f,'main'))],f);
}
function placeMenu(x,y,kids){
  var m=$('menu');m.replaceChildren.apply(m,kids.filter(Boolean));m.hidden=false;
  var b=m.getBoundingClientRect();m.style.left=Math.max(6,Math.min(x,innerWidth-b.width-8))+'px';m.style.top=Math.max(6,Math.min(y,innerHeight-b.height-8))+'px';
}
function clickCard(c,ev){
  ev.stopPropagation();closeMenu();
  if(mark&&mark.list.indexOf(c)>=0)return act({t:'act',u:mark.by.u,target:c.u});
  if(picked||mark){var same=picked===c;picked=null;mark=null;if(same){render();return;}}
  if(boardPick()){if(pend.r.cards.indexOf(c)>=0)toggle(c);return;}
  if(SP()){ // スマホ：まず大きく見せて、できることを大きなボタンで出す
    var ok=manualOk()&&pend.r.t==='main',sm=ok?moves(c):[],sw=ok&&!sm.length?whyNot(c):'';
    sheet(E.D(c),sm.map(function(m){
      if(m[1].target)return btn('アクション：相手のキャラを選ぶ',function(){closeSheet();mark={by:c,list:E.targets(G.turn,c)};render();},'go');
      return btn(m[0],function(){closeSheet();act(m[1]);},'go');}),sw);
    render();return;
  }
  if(!manualOk()){render();return;}
  var ms=moves(c),d=E.D(c);
  if(!ms.length){var w=whyNot(c);render();if(w)toast(w);return;}
  // 手札で「出す・使う」しかできないカードは、押したらすぐ実行する
  if(ms.length===1&&ms[0][1].t==='use'){toast('「'+d.t+'」を'+(d.y==='C'?'登場させます':'使います')+'（間違えたら「1手戻す」）');return act(ms[0][1]);}
  // それ以外は選んだ状態にして、中央の帯にできることを並べる。アクションできる相手は光らせる
  picked=c;if(ms.some(function(m){return m[1].target;}))mark={by:c,list:E.targets(G.turn,c)};
  render();
}
function manMenu(c,f){ // 手での操作
  var u=c.u,z=f?f.z:'using',o=f?f.p:pend.p,g=function(list){return el('div',{class:'g'},list.filter(Boolean).map(function(x){return btn(x[0],function(){man(x[1]);});}));};
  var mv=function(to,t,x){return to===z?null:[t,Object.assign({o:'move',u:u,p:o,to:to},x)];},isC=E.D(c).y==='C',r=[];
  var full=G.p[o].field.length>=E.fieldMax(o);
  if(z==='field'){
    r.push(el('h3',{},'手で操作：状態'),g([c.st!==0&&['アクティブ',{o:'st',u:u,v:0}],c.st!==1&&['スリープ',{o:'st',u:u,v:1}],c.st!==2&&['スタン',{o:'st',u:u,v:2}],
      ['AP+1000',{o:'mod',u:u,k:'ap',n:1000}],['AP-1000',{o:'mod',u:u,k:'ap',n:-1000}],['LP+1',{o:'mod',u:u,k:'lp',n:1}],['LP-1',{o:'mod',u:u,k:'lp',n:-1}],['レベル+1',{o:'mod',u:u,k:'lv',n:1}],['レベル-1',{o:'mod',u:u,k:'lv',n:-1}],
      ['迅速を与える',{o:'kw',u:u,kw:'迅速'}],['突撃を与える',{o:'kw',u:u,kw:'突撃'}],['突撃［キャラ］',{o:'kw',u:u,kw:'突撃［キャラ］'}],['突撃［事件］',{o:'kw',u:u,kw:'突撃［事件］'}],['ブレット',{o:'kw',u:u,kw:'ブレット'}]]),
      el('h3',{},'セット'),g([[E.nm(0)+'の山札から',{o:'set',u:u,from:0}],[E.nm(1)+'の山札から',{o:'set',u:u,from:1}],c.set.length&&['1枚外す（'+c.set.length+'）',{o:'unset',u:u}]]));
  }
  if(z==='ev')r.push(el('h3',{},'手で操作'),g([['表裏を変える',{o:'flip',u:u}]]));
  r.push(el('h3',{},'手で操作：移動'),g([isC&&!full&&mv('field','現場へ'),isC&&!full&&mv('field','現場へ（スリープ）',{st:1}),mv('hand','手札へ'),mv('rem','リムーブへ'),mv('bottom','デッキの下へ'),mv('top','デッキの上へ'),mv('ev','証拠へ'),mv('file','FILEへ'),mv('mr','パートナーエリアへ')]));
  return r;
}
function sideMenu(p,ev){
  if(!MANUAL||!manualOk())return;ev.stopPropagation();
  var g=function(list){return el('div',{class:'g'},list.map(function(x){return btn(x[0],function(){man(x[1]);});}));};
  placeMenu(ev.clientX,ev.clientY,[el('h3',{},E.nm(p)+'を手で操作'),g([['1枚引く',{o:'draw',p:p}],['証拠を1つ得る',{o:'ev',p:p}],['上から1枚リムーブ',{o:'mill',p:p}],['FILEに1枚置く',{o:'file',p:p}],['デッキを切る',{o:'shuffle',p:p}],['事件編／解決編',{o:'solved',p:p}],['パートナーの向き',{o:'pst',p:p}]]),
    el('h3',{},'デッキの上を見る'),el('div',{class:'g'},[1,2,3,4,5,7,10,99].map(function(n){return btn(n===99?'全部':n+'枚',function(){closeMenu();zone(p,'deck',n);});})),
    el('h3',{},'決着'),g([[E.nm(p)+'の勝ちにする',{o:'win',p:p}]])]);
}
var ZT={rem:'リムーブエリア',ev:'証拠',file:'FILEエリア',deck:'デッキの上',hand:'手札'};
function zone(p,z,n,cs){
  var P=G.p[p],l=cs||P[z].slice();if(!cs){if(z==='deck')l=l.slice(0,n);else l.reverse();}
  var hide=z==='file'||z==='ev';
  modal([el('h2',{},E.nm(p)+'の'+ZT[z]+'（'+l.length+'枚）'),el('p',{class:'sub'},(z==='deck'?'左が一番上です。':z==='hand'?'':'左が一番新しいカードです。')+((MANUAL&&manualOk())?'カードを押すと手で操作できます。':'')),
    el('div',{class:'cards',style:'--ch:150px'},l.map(function(c){var f=function(ev){if((MANUAL&&manualOk())){ev.stopPropagation();placeMenu(ev.clientX,ev.clientY,manMenu(c,E.find(c.u)));}};
      return hide&&!c.up?back({onclick:f}):face(E.D(c),{onclick:f});})),
    el('div',{class:'foot'},btn('閉じる',function(){closeModal();prompt();},'main'))],function(){closeModal();prompt();});
  listing={p:p,z:z,us:l.map(function(c){return c.u;})};
}
function slot(c){
  var d=E.D(c),ap=E.ap(c),lp=E.lp(c),diff=function(v,b){return v>b?'up':v<b?'down':'';},k=E.kws(c),t=[];
  k.filter(function(x,i){return k.indexOf(x)===i;}).forEach(function(x){t.push(el('span',{class:'tag k'},x));});
  if(E.mis(c))t.push(el('span',{class:'tag k'},'ミスリード'+E.mis(c)));
  if(c.st===2)t.push(el('span',{class:'tag st'},'スタン'));
  if(E.sick(c))t.push(el('span',{class:'tag n'},'名乗り'));
  if(c.set.length)t.push(el('span',{class:'tag n',title:c.set.map(function(s){return s.dn?'裏向きのカード':E.D(s).t;}).join('、'),onclick:function(ev){ev.stopPropagation();attached(c);}},'セット'+c.set.length));
  if(c.und.length)t.push(el('span',{class:'tag n',onclick:function(ev){ev.stopPropagation();attached(c);}},'重ね'+c.und.length));
  return el('div',{class:'slot'},face(d,{cls:'s'+c.st+' '+cls(c),onclick:function(ev){clickCard(c,ev);}}),el('div',{class:'tags'},t),
    el('div',{class:'stats'},el('span',{class:diff(ap,d.ap)},ap),el('span',{class:diff(lp,d.lp)},'LP'+lp),E.lv(c)!==d.l?el('span',{},'Lv'+E.lv(c)):null));
}
function attached(c){ // セットされている・下に重なっているカードを見る
  var f=function(){closeModal();prompt();};
  modal([el('h2',{},'「'+E.D(c).t+'」についているカード'),
    c.set.length?el('p',{class:'sub'},'セットされているカード'):null,el('div',{class:'cards',style:'--ch:150px'},c.set.map(function(s){return s.dn?back():face(E.D(s),{});})),
    c.und.length?el('p',{class:'sub'},'下に重なっているカード'):null,el('div',{class:'cards',style:'--ch:150px'},c.und.map(function(s){return face(E.D(s),{});})),
    el('div',{class:'foot'},btn('閉じる',f,'main'))],f);
}
function sideRow(p){
  var P=G.p[p],lv=E.caseLevel(p),pips=[],i,top=P.rem[P.rem.length-1];
  for(i=0;i<Math.max(lv,P.ev.length);i++)pips.push(el('i',{class:i<P.ev.length?(P.ev[i].up?'u':'f'):''}));
  var z=function(t,n,body,f){return el('div',{class:'zone',onclick:f||null},body,el('span',{},t+' ',el('b',{},n)));};
  var pc=E.D(P.partner),kc=E.D(P.kase),row=[
    el('div',{class:'who '+(G.turn===p&&!G.over?'on':'')},el('strong',{},E.nm(p)+(G.turn===p?' ▶':'')),el('span',{class:'sub'},(p===G.first?'先攻':'後攻'))),
    z(P.solved?'解決編':'事件編','',face(kc,{cls:cls(P.kase),onclick:function(ev){clickKase(P.kase,ev);}})),
    z('証拠',P.ev.length+'/'+lv,el('div',{class:'pips'},pips),function(){zone(p,'ev');}),
    z('パートナー',P.partner.inFile?'アシスト中':'',el('div',{class:'slot',style:'--ch:inherit'},face(pc,{cls:(P.partner.inFile?'dim ':'')+'s'+(P.partner.inFile?0:P.partner.st),onclick:function(ev){clickPartner(p,ev);}})))];
  P.mr.forEach(function(c){row.push(z(E.D(c).y==='C'?'MR':'エリア','',face(E.D(c),{cls:cls(c),onclick:function(ev){clickCard(c,ev);}})));});
  var fn=E.fileCount(p),seg=[];for(i=0;i<7;i++)seg.push(el('i',{class:i<fn?'f':''}));
  row.push(z('FILE',fn+'枚',el('div',{class:'filebox'+(fn>=7?' full':'')+(G.turn===p&&(P.used||P.hinted)?' spent':''),title:'レベル'+fn+'までのカードを使えます（手札の使用は1ターンに1回）'},el('b',{},fn),el('small',{},G.turn!==p?'Lv'+fn+'まで':P.hinted?'おわり':P.used?'使用済み':'Lv'+fn+'まで'),el('div',{class:'seg'},seg)),function(){zone(p,'file');}),z('デッキ',P.deck.length,back(),function(ev){if(MANUAL&&manualOk())sideMenu(p,ev);}),
    z('リムーブ',P.rem.length,top?face(E.D(top),{}):el('div',{class:'card',style:'opacity:.35'}),function(){zone(p,'rem');}));
  if(MANUAL&&manualOk())row.push(btn('手で操作',function(ev){sideMenu(p,ev);},'plain'));
  if(p!==bottomHand())row.push(el('div',{class:'ohand',title:'手札'+P.hand.length+'枚'},P.hand.map(function(c){return openHand?face(E.D(c),{onclick:function(ev){clickCard(c,ev);}}):back();}),el('span',{class:'sub',style:'align-self:center;margin-left:6px'},'手札'+P.hand.length)));
  return row;
}
function clickKase(c,ev){
  if(SP()){ev.stopPropagation();var km=pend&&pend.r.t==='main'?moves(c):[];return sheet(E.D(c),km.map(function(m){return btn(m[0],function(){closeSheet();act(m[1]);},'go');}));}
  if(!pend||pend.r.t!=='main')return;var ms=moves(c);if(!ms.length)return;ev.stopPropagation();
  placeMenu(ev.clientX,ev.clientY,ms.map(function(m){return btn(m[0],function(){closeMenu();act(m[1]);},'go');}));
}
function partnerMoves(p){
  var P=G.p[p],r=[],ready=P.partner.st===0&&!P.partner.inFile;
  if(!pend||pend.r.t!=='main'||G.turn!==p)return r;
  if(E.canSolve(p))r.push(['事件解決！',{t:'solve'},'main']);
  r.push(['アシスト',{t:'assist'},!P.solved&&P.file.length>=6?'go':'',!ready],['パートナーで推理',{t:'reason',partner:true},'',!ready]);
  return r;
}
function clickPartner(p,ev){
  var ms=partnerMoves(p).filter(function(m){return !m[3];});
  if(SP()){ev.stopPropagation();return sheet(E.D(G.p[p].partner),ms.map(function(m){return btn(m[0],function(){closeSheet();act(m[1]);},m[2]||'go');}));}
  if(!ms.length)return;ev.stopPropagation();
  placeMenu(ev.clientX,ev.clientY,ms.map(function(m){return btn(m[0],function(){closeMenu();act(m[1]);},'go');}));
}
function bar(){
  var b=$('bar'),k=[],p=G.turn,P=G.p[p],r=pend&&pend.r,msg=function(a,s){return el('div',{class:'msg'},a,s?el('small',{},s):null);};
  if(G.over)k=[msg(E.nm(G.over.w)+'の勝ち：'+G.over.why),btn('結果を見る',result,'main'),btn('最初の画面へ',home)];
  else if(!r){var last=G.log[G.log.length-1];k=[msg(last?last.s:'')];}
  else if(picked&&r.t==='main'){
    var tg=mark&&mark.list.length;
    k=[msg('「'+E.D(picked).t+'」をどうしますか',tg?'光っている相手のキャラを押すと、そのキャラにアクションします':null)]
      .concat(moves(picked).filter(function(m){return !m[1].target;}).map(function(m){return btn(m[0],function(){act(m[1]);},'go');}))
      .concat([btn('やめる',function(){picked=null;mark=null;render();})]);
  }
  else if(mark)k=[msg('アクションの対象を選んでください','光っている相手のキャラを押します'),btn('やめる',function(){mark=null;render();})];
  else if(r.t==='main'){
    var todo=P.hand.concat(P.field).some(function(c){return moves(c).length;})||partnerMoves(p).some(function(m){return !m[3];});
    var left=E.caseLevel(p)-P.ev.length,fN=E.fileCount(p),fT=P.hinted?'このターンは、もう手札を使えません。':P.used?'手札の使用は済みです（1ターンに1回）。もう1枚使うなら「ネクストヒント」。':'FILE '+fN+'枚＝レベル'+fN+'まで使えます。',hint=!todo?'できることはもうありません。「ターン終了」を押してください':E.canSolve(p)?'事件解決で勝てます！':!P.solved?fT+(P.file.length>=6?'アシストすると解決編になります':'アシストで解決編にできるまで あと'+(6-P.file.length)+'枚'):left>0?fT+'解決編です。証拠があと'+left+'つ必要です':'証拠は足りています。パートナーがアクティブのターンに事件解決できます';
    k=[msg((mode==='both'?E.nm(p):'あなた')+'の番です（手札の使用 '+(P.hinted?'不可':P.used?'済み':'あと1回')+'）',hint)]
      .concat(partnerMoves(p).map(function(m){return btn(m[0],function(){act(m[1]);},m[2],m[3]);}))
      .concat(E.declares(p).filter(function(d){var f=E.find(d.c.u);return f&&(f.z==='ev'||f.z==='file');}).map(function(d){return btn('【宣言】'+E.D(d.c).t,function(){act({t:'declare',u:d.c.u,i:d.i});},'go');}))
      .concat([btn(P.file.length&&!SP()?'ネクストヒント（FILE '+fN+'→'+(fN-1)+'枚）':'ネクストヒント',function(){act({t:'hint'});},'',!P.file.length||!!P.fl.ban.hint),btn('1手戻す',back1,'plain',!E.history.length),btn('ターン終了',function(){act({t:'end'});},todo?'':'main')]);
  }else if(r.t==='manual')k=[msg(whoIs()+'「'+E.D(r.c).t+'」の【'+E.abName(r.a)+'】を手で処理してください','カードや「手で操作」を押して、文章のとおりに動かします。条件を満たさないときや使わないときは、そのまま完了'),
      G.using?btn('使用中のカード',function(ev){ev.stopPropagation();placeMenu(ev.clientX,ev.clientY,manMenu(G.using,null));}):null,btn('完了',function(){pend.done();},'main')];
  else if(boardPick())k=[msg(whoIs()+r.title,r.min?null:'選ばなくてもかまいません'),btn(okLabel(r),function(){pend.done(sel.slice());},'main',sel.length<(r.min||0))];
  else k=[msg(whoIs()+(r.title||'選んでください'))];
  k=k.filter(Boolean);if(SP())k.splice(1,0,btn('≡',function(){$('side').classList.add('open');var l=$('log');l.scrollTop=l.scrollHeight;},'plain more'));
  b.replaceChildren.apply(b,k);
}
function render(){
  if(!G||$('game').hidden&&!$('table'))return;
  var sc=$('log');
  [0,1].forEach(function(p){
    $('s'+p).replaceChildren.apply($('s'+p),sideRow(p));
    var f=G.p[p].field;$('f'+p).replaceChildren.apply($('f'+p),f.length?f.map(slot):[el('span',{class:'ghost'},E.nm(p)+'の現場')]);});
  var h=G.p[bottomHand()].hand;
  $('hand').replaceChildren.apply($('hand'),h.length?h.map(function(c){var f=face(E.D(c),{cls:cls(c),onclick:function(ev){clickCard(c,ev);}}),hp=bottomHand(),HP=G.p[hp],mn=pend&&pend.r.t==='main'&&G.turn===hp,nd=E.handLv(hp,c)-E.fileCount(hp),why=!mn?'':(HP.used||HP.hinted)&&!moves(c).length?(SP()?'済':HP.hinted?'使用おわり':'使用済み'):nd>0?(SP()?'あと'+nd:'FILE あと'+nd):'';if(why){f.classList.add('short');f.append(el('span',{class:'need'+(nd>0&&!(HP.used||HP.hinted)?'':' done')},why));}return f;}):[el('span',{class:'ghost sub'},'手札はありません')]);
  var hd=$('hand');hd.style.removeProperty('--ov');
  if(SP()&&h.length>1){var cw=hd.firstChild.getBoundingClientRect().width,W=hd.clientWidth-8;if(cw&&h.length*cw+(h.length-1)*3>W)hd.style.setProperty('--ov',Math.floor((W-h.length*cw)/(h.length-1))+'px');}
  bar();
  sc.replaceChildren.apply(sc,G.log.map(function(l){return el('div',{class:(l.p!=null?'p'+l.p:'')+(l.s[0]==='―'?' turn':'')},l.s);}));sc.scrollTop=sc.scrollHeight;
  if(pend&&pend.r.t==='manual')zoom(E.D(pend.r.c));else if(G.using)zoom(E.D(G.using));
}

// ---- デッキ作成 ----
function build(init){
  var d=JSON.parse(JSON.stringify(init||{name:'新しいデッキ',partner:'',case:'',cards:{}})),F={y:'K',c:'',l:'',tr:'',pk:'',q:'',auto:false},ban=store('ban')!==false,limit=60;
  var fl=el('div',{id:'filters'}),list=el('div',{id:'list'}),dk=el('div',{id:'deck'}),db=el('div',{id:'dbar'});
  $('build').replaceChildren(fl,list,dk,db);show('build');
  function opt(k,first,vals){var s=el('select',{'aria-label':first,onchange:function(){F[k]=s.value;limit=60;draw();}},el('option',{value:''},first),vals.map(function(v){return Array.isArray(v)?el('option',{value:v[0]},v[1]):el('option',{value:v},v);}));s.value=F[k];return s;}
  var trs={},pks={};CARDS.forEach(function(c){c.tr.forEach(function(t){trs[t]=(trs[t]||0)+1;});c.pk.forEach(function(p){pks[p]=1;});});
  function filters(){
    var q=el('input',{type:'search',placeholder:'カード名・番号',value:F.q,oninput:function(){F.q=q.value.trim();limit=60;draw();}}),au=el('input',{type:'checkbox',onchange:function(){F.auto=au.checked;draw();}});au.checked=F.auto;
    fl.replaceChildren(btn(SP()?'←':'← 最初の画面',home,'plain backb'),
      ['K','P','C','E'].map(function(y){return btn(TYPE[y],function(){F.y=y;limit=60;filters();draw();},F.y===y?'main':'');}).reduce(function(a,b){a.append(b);return a;},el('span',{class:'row'})),
      el('div',{class:'frow'},opt('c','色（すべて）',COLORS.split('').concat([['case','選んだ事件の色']])),opt('l','レベル',[1,2,3,4,5,6,7,8,9]),opt('tr','特徴',Object.keys(trs).sort(function(a,b){return trs[b]-trs[a];})),opt('pk','収録',Object.keys(pks).sort().map(function(p){return [p,p.replace(/Case-\S+ \d+ /,'')];})),q));
  }
  function maxOf(c){return c.lim===99?40:ban&&c.lim!=null?c.lim:3;}
  function add(c,n){
    if(c.y==='K'){d.case=c.id;if(d.name==='新しいデッキ')d.name=c.t;F.y='P';F.c='case';filters();limit=60;}
    else if(c.y==='P'){d.partner=c.id;F.y='C';F.c='case';filters();limit=60;}
    else{var v=(d.cards[c.id]||0)+n;if(v>maxOf(c))return toast(c.t+'は'+maxOf(c)+'枚までです');if(n>0&&total(d)>=40)return toast('もう40枚あります');if(v>0)d.cards[c.id]=v;else delete d.cards[c.id];}
    draw();
  }
  function draw(){
    var kc=d.case?CARDS[byId[d.case]].c:'',inC=function(c,s){return c.c.split('').every(function(x){return s.indexOf(x)>=0;});};
    var r=CARDS.filter(function(c){return c.y===F.y&&(!F.c||(F.c==='case'?!kc||(F.y==='P'?c.c.split('').some(function(x){return kc.indexOf(x)>=0;}):inC(c,kc)):c.c.indexOf(F.c)>=0))&&(!F.l||c.l===+F.l)&&(!F.tr||c.tr.indexOf(F.tr)>=0)&&(!F.pk||c.pk.indexOf(F.pk)>=0)&&(!F.auto||!c.man)&&(!F.q||(c.t+c.n).toLowerCase().indexOf(F.q.toLowerCase())>=0);});
    if(F.y==='C'||F.y==='E')r.sort(function(a,b){return a.l-b.l;});
    var top=list.scrollTop,lastLv=null,byLv={};list.className='y'+F.y+(SP()?' c4':''); // スマホは4枚ずつ
    r.forEach(function(c){byLv[c.l]=(byLv[c.l]||0)+1;});
    list.onscroll=function(){if(r.length>limit&&list.scrollTop+list.clientHeight>list.scrollHeight-500){limit+=60;draw();}};
    list.replaceChildren.apply(list,[el('p',{class:'sub',style:'width:100%;margin:0'},({K:'①まず事件を選びます。事件の色のカードが使えます。',P:'②パートナーを選びます。',C:'③カードを押すとデッキに入ります。',E:'③カードを押すとデッキに入ります。'})[F.y]+(SP()?'長押しで拡大。':'')+'　'+r.length+'種類')].concat(r.slice(0,limit).reduce(function(out,c){
      if((F.y==='C'||F.y==='E')&&c.l!==lastLv){lastLv=c.l;out.push(el('h3',{class:'grp'},'レベル'+c.l,el('small',{},byLv[c.l]+'種類')));}
      var on=d.cards[c.id]||(d.case===c.id||d.partner===c.id?1:0),ce=c.y==='C'||c.y==='E',f=face(c,{cls:on?'sel':'',onclick:function(){add(c,1);}});f.onmouseenter=null;
      if(on)f.append(el('span',{class:'cnt'},ce?'×'+on:'選択中'));
      f.oncontextmenu=function(e){e.preventDefault();preview(c);};
      var stop=function(g){return function(e){e.stopPropagation();g();};};
      out.push(el('div',{class:'item'+(on?' on':'')},el('div',{class:'pic'},f),
        el('div',{class:'nm'},c.t),
        on&&ce?el('div',{class:'st'},el('button',{type:'button','aria-label':c.t+'を1枚減らす',onclick:stop(function(){add(c,-1);})},'−'),el('b',{},on+'枚'),el('button',{type:'button','aria-label':c.t+'を1枚増やす',onclick:stop(function(){add(c,1);})},'＋')):null,
        el('a',{href:'#',class:'pconly zl',onclick:function(e){e.preventDefault();preview(c);}},'拡大')));
      return out;},[])).concat(r.length>limit?[btn('もっと見る（あと'+(r.length-limit)+'種類）',function(){limit+=60;draw();})]:[]));
    list.scrollTop=top;side();
  }
  function btnLink(t,f){return el('a',{href:'#',style:'color:#8fc1ff',onclick:function(e){e.preventDefault();f();}},t);}
  function preview(c){modal([el('div',{class:'cards',style:'--ch:min(70vh,640px)'},face(c,{})),el('p',{class:'sub',style:'text-align:center'},c.n+'　'+abText(c)),el('div',{class:'foot'},btn('閉じる',closeModal,'main'))],closeModal);}
  function side(){
    var ids=Object.keys(d.cards).sort(function(a,b){return CARDS[byId[a]].l-CARDS[byId[b]].l;}),pr=problems(d,ban),man=ids.filter(function(i){return CARDS[byId[i]].man;}).length,off=d.case?ids.filter(function(i){return CARDS[byId[i]].c.split('').some(function(x){return CARDS[byId[d.case]].c.indexOf(x)<0;});}).length:0;
    var nm=el('input',{value:d.name,'aria-label':'デッキの名前',style:'width:100%',oninput:function(){d.name=nm.value;}}),bn=el('input',{type:'checkbox',onchange:function(){ban=bn.checked;store('ban',ban);draw();}});bn.checked=ban;
    var mine=store('decks')||[],ld=el('select',{'aria-label':'デッキを読み込む',style:'width:100%',onchange:function(){var x=decks().find(function(y){return y.key===ld.value;});if(x)build({name:x.mi!=null?x.name:x.name+' 改',partner:x.partner,case:x.case,cards:x.cards,mi:x.mi});}},el('option',{value:''},'デッキを読み込む…'),decks().map(function(x){return el('option',{value:x.key},(x.mi!=null?'自作：':'')+x.name);}));
    var save=function(){if(problems(d).length)return toast(problems(d)[0]);var s={name:d.name||'名前なし',partner:d.partner,case:d.case,cards:d.cards};if(d.mi!=null&&mine[d.mi])mine[d.mi]=s;else{mine.push(s);d.mi=mine.length-1;}store('decks',mine);toast('保存しました');side();};
    db.replaceChildren(el('div',{class:'info'},el('b',{},total(d)+' / 40枚'),el('span',{class:pr.length?'warn':'sub'},pr.length?'あと：'+pr[0]:'このデッキは使えます')),btn('中身',function(){dk.classList.add('open');}),btn('保存',save,'main'));
    var one=function(t,id){return el('div',{class:'ln'},el('b',{},t),el('span',{},id?CARDS[byId[id]].t:'（未選択）'));};
    dk.replaceChildren.apply(dk,[ld,el('div',{style:'height:6px'}),nm,one('事件',d.case),one('相棒',d.partner),
      el('div',{class:'names'},ids.map(function(i){var c=CARDS[byId[i]];return el('div',{class:'ln'},el('i',{class:'lv',style:'background:'+CBG[c.c[0]]},c.l),el('span',{title:c.t},c.t+(c.y==='E'?'（イベント）':'')),btn('−',function(){add(c,-1);}),el('b',{},d.cards[i]),btn('＋',function(){add(c,1);}));})),
      el('div',{},el('b',{},total(d)+' / 40枚')),
      off?el('div',{class:'warn'},'事件と色が合わないカードが'+off+'種類あります（カットインなどにしか使えません）'):null,
      el('div',{class:pr.length?'warn':'sub'},pr.length?'あと：'+pr.join('／'):'このデッキは使えます'),
      el('label',{class:'sub'},bn,' 大会の使用制限をあてはめる'),
      el('div',{class:'row'},btn('保存',save,'main'),
        btn('残りをおまかせ',fill),btn('文字で出し入れ',io),d.mi!=null?btn('削除',function(ev){var b=ev.currentTarget;if(b.dataset.ok){mine.splice(d.mi,1);store('decks',mine);build();}else{b.dataset.ok='1';b.textContent='もう一度押すと削除';b.className='main';setTimeout(function(){delete b.dataset.ok;b.textContent='削除';b.className='plain';},4000);}},'plain'):null,btn('カード選びにもどる',function(){dk.classList.remove('open');},'go sponly'))].filter(Boolean));
  }
  function fill(){
    if(!d.case)return toast('先に事件を選んでください');
    var kc=CARDS[byId[d.case]].c,want={1:3,2:5,3:5,4:8,5:6,6:5,7:4,8:4},pool=CARDS.filter(function(c){return (c.y==='C'||c.y==='E')&&c.c.split('').every(function(x){return kc.indexOf(x)>=0;})&&(c.y==='C'||!c.man);}).sort(function(a,b){return (a.man?1:0)-(b.man?1:0)+(Math.random()-.5)*1.2;});
    var have={};Object.keys(d.cards).forEach(function(i){var l=CARDS[byId[i]].l;have[l]=(have[l]||0)+d.cards[i];});
    [0,1].forEach(function(loose){pool.forEach(function(c){while(total(d)<40&&(d.cards[c.id]||0)<maxOf(c)&&c.lim!==99&&(loose||(have[c.l]||0)<(want[c.l]||0))){d.cards[c.id]=(d.cards[c.id]||0)+1;have[c.l]=(have[c.l]||0)+1;}});});
    if(!d.partner){var p=CARDS.find(function(c){return c.y==='P'&&kc.indexOf(c.c[0])>=0;});if(p)d.partner=p.id;}
    draw();
  }
  function io(){
    var ln=function(i,n){var c=CARDS[byId[i]];return i+' '+c.n+' '+c.t+' ×'+n;};
    var t=el('textarea',{},[d.name].concat(d.case?[ln(d.case,1)]:[],d.partner?[ln(d.partner,1)]:[],Object.keys(d.cards).map(function(i){return ln(i,d.cards[i]);})).join('\n'));
    modal([el('h2',{},'デッキを文字で出し入れ'),el('p',{class:'sub'},'1行目がデッキの名前です。コピーして保管したり、貼り付けて読み込んだりできます。'),t,
      el('div',{class:'foot'},btn('この内容を読み込む',function(){
        var n={name:'',partner:'',case:'',cards:{}},bad=0;
        t.value.split('\n').forEach(function(l,i){l=l.trim();if(!l)return;if(!i){n.name=l;return;}
          var m=l.match(/^(P\d{3}|\d{4})\b/),q=l.match(/[×xX]\s*(\d+)\s*$/),c=m&&CARDS[byId[m[1]]];if(!c){bad++;return;}
          if(c.y==='K')n.case=c.id;else if(c.y==='P')n.partner=c.id;else n.cards[c.id]=Math.min(maxOf(c),q?+q[1]:1);if(!n.cards[c.id])delete n.cards[c.id];});
        closeModal();d=n;draw();toast(bad?bad+'行は読み取れませんでした':'読み込みました');},'main'),btn('閉じる',closeModal))],closeModal);
  }
  filters();draw();
}
home();
})();
