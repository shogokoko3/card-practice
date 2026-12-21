// 対戦の進行（公式ルールマニュアル Ver.2.7 をもとに作成）
(function(root){
'use strict';
var MAXLOG=400;
// opts: {ask:async(p,req)=>答え, onChange:fn, random:fn}
function Engine(CARDS,opts){
  var E=this,G=null,byId={};
  CARDS.forEach(function(c,i){byId[c.id]=i;});
  E.byId=byId;E.ask=opts.ask;E.onChange=opts.onChange||function(){};
  var rnd=opts.random||Math.random,queue=[],NEG={neg:1};
  E.history=[];
  var D=E.D=function(c){return CARDS[c.k];};
  function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(rnd()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;}
  function log(s,p){G.log.push({s:s,p:p,n:G.n});if(G.log.length>MAXLOG)G.log.shift();}
  E.logMsg=log;
  E.setup=function(decks,first,names){
    G=E.G={p:[],turn:first,first:first,n:0,phase:'mulligan',over:null,log:[],uid:1,names:names,delayed:[],contact:null,act:null,using:null};E.history=[];
    decks.forEach(function(d,o){
      var list=[];Object.keys(d.cards).forEach(function(id){for(var i=0;i<d.cards[id];i++)list.push(inst(byId[id],o));});
      G.p.push({deck:shuffle(list),hand:[],field:[],file:[],ev:[],rem:[],mr:[],
        partner:{u:G.uid++,k:byId[d.partner],st:0,inFile:false,o:o},kase:{u:G.uid++,k:byId[d.case],used:{},o:o},
        solved:false,refreshed:0,used:false,hinted:false,ent:0,fl:{ban:{}}});
    });
    log('ゲーム開始。先攻は'+names[first]);
  };
  function inst(k,o){return {u:G.uid++,k:k,o:o,st:0,et:-1,mods:[],set:[],und:[],used:{},tf:{}};}
  function fresh(c){c.st=0;c.et=-1;c.mods=[];c.set=[];c.und=[];c.used={};c.tf={};delete c.up;delete c.dn;return c;}
  E.nm=function(p){return G.names[p];};
  E.caseLevel=function(p){var k=CARDS[G.p[p].kase.k];return p===G.first?k.f:k.s;};
  E.fileCount=function(p){return G.p[p].file.length+(G.p[p].partner.inFile?1:0);};
  E.fieldMax=function(p){return CARDS[G.p[p].kase.k].id==='0407'?4:5;};
  function pcol(p){var P=G.p[p];return CARDS[P.kase.k].id==='0407'?'青緑白赤黄黒':CARDS[P.partner.k].c;}
  var ZONES=['hand','field','file','ev','rem','mr','deck'];
  E.find=function(u){
    for(var p=0;p<2;p++){var P=G.p[p],i,j,k,h;
      for(i=0;i<ZONES.length;i++)for(j=0;j<P[ZONES[i]].length;j++)if(P[ZONES[i]][j].u===u)return {p:p,z:ZONES[i],i:j,c:P[ZONES[i]][j]};
      for(j=0;j<P.field.length;j++){h=P.field[j];
        for(k=0;k<h.set.length;k++)if(h.set[k].u===u)return {p:p,z:'set',i:k,c:h.set[k],host:h};
        for(k=0;k<h.und.length;k++)if(h.und[k].u===u)return {p:p,z:'und',i:k,c:h.und[k],host:h};}}
    return null;};
  function owner(c){return G.p[0].field.indexOf(c)>=0?0:G.p[1].field.indexOf(c)>=0?1:-1;}
  function onField(c){return !!c&&owner(c)>=0;}
  function has(s){return function(x){return s.indexOf(x)>=0;};}
  function label(c){return '「'+D(c).t+'」';}
  function both(){return G.p[0].field.concat(G.p[1].field);}
  function byU(u){var f=u!=null?E.find(u):null;return f&&f.c;}
  function live(m){return m.u!=='while'||onField(byU(m.by));}

  // ---- 能力・条件・数値 ----
  function abs(c){ // このカードが今持っている能力
    var d=D(c),r=[],neg=false,i,m;
    if(c.mods)for(i=0;i<c.mods.length;i++)if(c.mods[i].neg)neg=true;
    if(!neg&&d.ab)r=d.ab.slice();
    if(c.mods)for(i=0;i<c.mods.length;i++){m=c.mods[i];if(m.ab&&live(m))r=r.concat(m.ab);}
    if(c.set&&c.set.length)c.set.forEach(function(s){if(s.dn)return;(D(s).ab||[]).forEach(function(a){
      if(a.on==='setgrant'&&(!a.hF||E.match(c,a.hF,c.o,c)))r=r.concat(a.ab);});});
    return r;
  }
  E.abs=abs;
  // 能力の出どころ：現場・パートナーエリア（そこでも働くものだけ）・事件
  function sources(q){var P=G.p[q];return P.field.map(function(c){return {c:c};}).concat(P.mr.map(function(c){return {c:c,pa:1};}),[{c:P.kase}]);}
  var depth=0;
  function statics(c,pa){
    return abs(c).filter(function(a){return a.on==='static'&&(!pa||a.pa)&&E.cond(a.cs,c.o,c);});
  }
  // c に効いている常時能力を順に渡す（自分のもの・ほかのカードからのもの）
  function eachStatic(c,fn){
    if(depth>2)return;
    depth++;
    try{
      var f=onField(c);
      if(f)statics(c).forEach(function(a){if(!a.aura&&!a.handcut&&!a.handaura)fn(a,c);});
      if(f)for(var q=0;q<2;q++)sources(q).forEach(function(s){
        statics(s.c,s.pa).forEach(function(a){if(a.aura&&E.match(c,a.aura,q,s.c))fn(a,s.c);});});
    }finally{depth--;}
  }
  function stat(c,k,base){
    var v=base,i,m;
    if(c.mods){
      for(i=0;i<c.mods.length;i++){m=c.mods[i];if(m.set0===k&&live(m))v=m.n||0;}
      for(i=0;i<c.mods.length;i++){m=c.mods[i];if(m.k===k&&live(m))v+=m.n;}}
    eachStatic(c,function(a,s){if(a.k===k)v+=val(a.n,s.o,s,{});});
    return v;
  }
  E.ap=function(c){return Math.max(0,stat(c,'ap',D(c).ap||0));};
  E.lp=function(c){return Math.max(0,stat(c,'lp',D(c).lp||0));};
  E.lv=function(c){return Math.max(0,stat(c,'lv',D(c).l||0));};
  E.kws=function(c){
    var r=[],no=[];
    (c.mods||[]).forEach(function(m){if(m.kw)r.push(m.kw);if(m.nokw)no.push(m.nokw);});
    eachStatic(c,function(a){if(a.kw&&!a.kwF)r.push(a.kw);});
    return r.filter(function(k){return no.indexOf(k)<0;});};
  E.mis=function(c){var n=0;eachStatic(c,function(a){n+=a.mis||0;});return n;};
  E.flag=function(c,f){
    if((c.mods||[]).some(function(m){return m.flag===f&&live(m);}))return true;
    var r=false;eachStatic(c,function(a){if(a.flag===f)r=true;});return r;};
  // プレイヤーにかかる常時能力（「相手は〜できない」など）
  function pflag(p,f){return sources(p).some(function(s){return statics(s.c,s.pa).some(function(a){return !a.aura&&a.flag===f;});});}
  function pstat(p,key){var r=[];sources(p).forEach(function(s){statics(s.c,s.pa).forEach(function(a){if(a[key]!=null)r.push({a:a,c:s.c});});});return r;}
  E.traits=function(c){
    var r=D(c).tr.slice(),f=onField(c);
    (c.mods||[]).forEach(function(m){if(m.rmtr)r=r.filter(function(t){return m.rmtr.indexOf(t)<0;}).concat(m.addtr||[]);});
    if(f)eachStatic(c,function(a){if(a.tr&&typeof a.tr==='string')r.push(a.tr);});
    if(c.o!=null&&D(c).y==='C'&&G.p[c.o].fl.allTr)r.push(G.p[c.o].fl.allTr);
    return r;};
  E.names=function(c){
    var d=D(c),r=d.nm,f=null,ren=(c.mods||[]).filter(function(m){return m.name;});
    if(ren.length)r=ren[ren.length-1].name;
    (d.ab||[]).forEach(function(a){
      if(a.on!=='static'||!a.alias)return;
      var on=onField(c),ok=a.az==='all'||a.az==='field'&&on||a.az==='off'&&!on;
      if(a.az==='dr'){f=f||E.find(c.u);ok=!!f&&(f.z==='deck'||f.z==='rem');}
      if(ok&&E.cond(a.cs,c.o,c))r=r.concat([a.alias]);});
    return r;};
  E.sick=function(c){return c.et===G.n;};
  function lvOf(c){return D(c).y==='K'||D(c).y==='P'?0:onField(c)?E.lv(c):D(c).l||0;}
  function apOf(c){return onField(c)?E.ap(c):D(c).ap||0;}
  function lpOf(c){return onField(c)?E.lp(c):D(c).lp||0;}
  function refs(of,src,ctx){
    ctx=ctx||{};
    if(of==='self')return src?[src]:[];
    var v=ctx[of];
    return v==null?[]:Array.isArray(v)?v:[v];
  }
  function zone(z,p,ctx){
    var P=G.p[p],O=G.p[1-p],r=[];
    z.split('+').forEach(function(x){
      switch(x){
        case 'field':r=r.concat(both());break;
        case 'hand':case 'rem':case 'ev':case 'mr':case 'file':case 'deck':r=r.concat(P[x]);break;
        case 'ohand':case 'orem':case 'oev':case 'omr':r=r.concat(O[x.slice(1)]);break;
        case 'ofiletop':if(O.file.length)r.push(O.file[O.file.length-1]);break;
        case 'cost':r=r.concat((ctx&&ctx.cost)||[]);break;
        case 'set':both().forEach(function(h){r=r.concat(h.set);});break;
      }});
    return r;
  }
  function distinct(cards,d){
    var seen=[],n=0;
    cards.forEach(function(c){
      var k=d==='nm'?E.names(c):d==='l'?[lvOf(c)]:[D(c).c];
      if(k.some(has(seen)))return;seen=seen.concat(k);n++;});
    return n;
  }
  function val(x,p,src,ctx){
    if(x==null)return 0;
    if(typeof x!=='object')return +x;
    ctx=ctx||{};
    var P=G.p[p],n=0,m=x.x==null?1:x.x;
    switch(x.v){
      case 'cnt':n=zone(x.z||'field',p,ctx).filter(function(c){return E.match(c,x.F||{},p,src,ctx);}).length;break;
      case 'lv':refs(x.of,src,ctx).forEach(function(c){n+=lvOf(c);});break;
      case 'ap':refs(x.of,src,ctx).forEach(function(c){n+=apOf(c);});break;
      case 'that':n=(ctx.that||[]).length;break;
      case 'n':n=ctx.n||0;break;
      case 'set':n=src&&src.set?src.set.length:0;break;
      case 'und':n=src&&src.und?src.und.length:0;break;
      case 'ctx':n=refs(x.of,src,ctx).filter(function(c){return E.match(c,x.F||{},p,src,ctx);}).length;break;
      case 'handover':return Math.max(0,P.hand.length-(x.n||0));
      case 'flip':n=ctx.flip||0;break;
      case 'cost':n=(ctx.cost||[]).length;break;
      case 'maxlp':P.field.forEach(function(c){n=Math.max(n,E.lp(c));});break;
      case 'add':x.l.forEach(function(y){n+=val(y,p,src,ctx);});break;
      case 'colors':n=new Set(P.field.map(function(c){return D(c).c;}).join('').split('')).size;break;
      case 'upev':n=P.ev.filter(function(c){return c.up;}).length;break;
    }
    return n*m+(x.add&&typeof x.add==='number'?x.add:0);
  }
  E.val=val;
  function cov(t){var v=E.cov||(typeof process!=='undefined'&&process.__cov);if(v)v[t]=(v[t]||0)+1;}
  function cond1(x,p,c,ctx){
    var P=G.p[p],O=G.p[1-p],col,kc,n,l;
    ctx=ctx||{};cov('k:'+x.k);
    switch(x.k){
      case 'lim':return true;
      case 'turn':return (G.turn===p)===!!x.me;
      case 'ep':return P.solved===!!x.v;
      case 'file':return E.fileCount(p)>=x.n;
      case 'filen':n=E.fileCount(p);return x.ge?n>=x.n:n<=x.n;
      case 'partner':col=pcol(p);return x.m==='and'?x.col.every(has(col)):x.col.some(has(col));
      case 'case':kc=CARDS[P.kase.k].c;
        if(x.m==='only')return kc.length===x.col.length&&x.col.every(has(kc));
        return x.m==='or'?x.col.some(has(kc)):x.col.every(has(kc));
      case 'casetr':return CARDS[P.kase.k].tr.indexOf(x.tr)>=0;
      case 'casenm':return CARDS[P.kase.k].t.replace(/\s/g,'').indexOf(x.nm)>=0;
      case 'casencol':return (CARDS[P.kase.k].c.replace(x.col,'').length>0)===!!x.v;
      case 'bond':return P.field.some(function(d){return E.names(d).indexOf(x.nm)>=0;})||!!c&&onField(c)&&(c.mods||[]).some(function(m){return m.ab&&m.ab.some(function(a){return a.flag==='bondFree';});});
      case 'cnt':
        l=zone(x.z||'field',p,ctx).filter(function(d){return E.match(d,x.F||{},p,c,ctx);});
        n=x.d&&x.d!==1?distinct(l,x.d):l.length;
        return x.le?n<=x.n:n>=x.n;
      case 'not':return !cond1(x.c,p,c,ctx);
      case 'and':return x.l.every(function(y){return cond1(y,p,c,ctx);});
      case 'ctx':
        l=refs(x.of,c,ctx).filter(function(d){return E.match(d,x.F||{},p,c,ctx);});
        return (x.d?distinct(l,x.d==='c'?'col':x.d):l.length)>=(x.n||1);
      case 'how':
        var h=ctx.how||{};
        if(x.rm)return h.rm===x.rm;
        if(!h.by)return false;
        if(x.by&&h.by!==x.by)return false;
        if(x.me&&h.p!==p)return false;
        if(x.lvMin!=null&&!(h.lv>=x.lvMin))return false;
        if(x.col&&(h.col||'').indexOf(x.col)<0)return false;
        return true;
      case 'self':return !!c&&E.match(c,x.F,p,c,ctx);
      case 'hand':n=(x.who==='相手'?O:P).hand.length;return x.ge?n>=x.n:n<=x.n;
      case 'ev':n=(x.who==='相手'?O:P).ev.length;return x.ge?n>=x.n:n<=x.n;
      case 'evsum':n=P.ev.length+O.ev.length;return x.ge?n>=x.n:n<=x.n;
      case 'evdiff':return P.ev.length-O.ev.length<=x.n;
      case 'fieldcmp':return P.field.length<O.field.length;
      case 'handcmp':return O.hand.length>=P.hand.length;
      case 'room':return P.field.length<E.fieldMax(p);
      case 'galed':return !!P.fl.galed;
      case 'noent':return P.ent===0;
      case 'flipped':return (ctx.flipped||0)>=x.n;
      case 'drew0':return !ctx.drew;
      case 'jk':return ctx.jk===x.v;
      case 'allare':return P.field.length>0&&P.field.every(function(d){return E.match(d,x.F,p,c,ctx);});
      case 'trace':return (O.refreshed>0)===!!x.v;
      case 'und':return !!c&&!!c.und&&c.und.length>=x.n;
      case 'selfset':return !!c&&!!c.set&&c.set.filter(function(s){return E.match(s,x.F||{},p,c,ctx);}).length>=x.n;
      case 'sets':n=0;P.field.forEach(function(d){n+=d.set.filter(function(s){return s.dn;}).length;});return n>=x.n;
      case 'acttarget':l=G.act&&byU(G.act.t);return !!l&&(x.self?l===c:E.match(l,x.F,p,c,ctx));
      case 'tflag':return !!c&&!!c.tf&&c.tf[x.f]===G.n;
      case 'usedn':return ctx.usedn===x.n;
      case 'lpsum':n=0;P.field.forEach(function(d){n+=E.lp(d);});return n>=x.n;
      case 'usedby':return !!ctx.usedby;
      case 'nosettr':return !P.field.some(function(d){return d.set.some(function(s){return D(s).tr.indexOf(x.tr)>=0;});});
      case 'notmrsel':return !(c&&c.tf&&c.tf.mrsel===G.n);
      case 'selftr':return !!c&&E.traits(c).indexOf(x.tr)>=0;
      case 'nban':return !P.fl.ban['nm:'+x.nm];
    }
    return false;
  }
  E.cond=function(cs,p,c,ctx){
    for(var i=0;i<(cs||[]).length;i++)if(!cond1(cs[i],p,c,ctx))return false;
    return true;};
  // F=絞り込み, p=能力の持ち主, src=能力を持つカード
  E.match=function(c,F,p,src,ctx){
    var d=D(c),on,lv,ap,lp,k,t,a;
    ctx=ctx||{};
    if(F.ty&&d.y!==F.ty)return false;
    if(F.side&&c.o!==(F.side==='me'?p:1-p))return false;
    if(F.other&&src&&c.u===src.u)return false;
    if(F.self&&!(src&&c.u===src.u))return false;
    if(F.notthat&&(ctx.that||[]).indexOf(c)>=0)return false;
    if(F.or&&!F.or.some(function(f){return E.match(c,f,p,src,ctx);}))return false;
    if(F.lvMax!=null||F.lvMin!=null||F.lvFile||F.lvIn||F.lvMaxV||F.lvMinV||F.lvRev||F.lvthat){
      if(d.y==='K'||d.y==='P')return false;
      lv=lvOf(c);
      if(F.lvMax!=null&&lv>F.lvMax||F.lvMin!=null&&lv<F.lvMin||F.lvFile&&lv>E.fileCount(p)||F.lvIn&&F.lvIn.indexOf(lv)<0)return false;
      if(F.lvMaxV&&lv>val(F.lvMaxV,p,src,ctx)||F.lvMinV&&lv<val(F.lvMinV,p,src,ctx))return false;
      if(F.lvRev&&lv>val({v:'lv',of:'rev'},p,src,ctx))return false;
      if(F.lvthat&&!(ctx.that&&ctx.that[0]&&lv===lvOf(ctx.that[0])))return false;}
    if(F.apMax!=null||F.apMin!=null||F.apMaxV||F.apMinV){
      if(d.y!=='C')return false;
      ap=apOf(c);
      if(F.apMax!=null&&ap>F.apMax||F.apMin!=null&&ap<F.apMin)return false;
      if(F.apMaxV&&ap>val(F.apMaxV,p,src,ctx)||F.apMinV&&ap<val(F.apMinV,p,src,ctx))return false;}
    if(F.lpMax!=null||F.lpMin!=null||F.lpMaxV){
      lp=lpOf(c);if(F.lpMax!=null&&lp>F.lpMax||F.lpMin!=null&&lp<F.lpMin||F.lpMaxV&&lp>val(F.lpMaxV,p,src,ctx))return false;}
    if(F.olp!=null&&(d.lp||0)!==F.olp)return false;
    if(F.st&&F.st.indexOf(c.st)<0)return false;
    if(F.col&&!F.col.some(has(d.c)))return false;
    if(F.ncol&&!d.c.replace(F.ncol,'').length)return false;
    if(F.c2&&d.c.length<2)return false;
    if(F.mr!=null&&!!d.mr!==!!F.mr)return false;
    if(F.up!=null&&!!c.up!==!!F.up)return false;
    if(F.van&&(d.ab||[]).some(function(a){return a.on!=='cutin'&&a.on!=='hirameki';}))return false;
    if(F.has){
      a=d.ab||[];
      if(F.has==='cutap'){if(!a.some(function(x){return x.on==='cutin'&&JSON.stringify(x.ops||[]).indexOf('"k":"ap"')>=0;}))return false;}
      else if(!a.some(function(x){return x.on===F.has||F.has==='removed'&&x.on==='w'&&x.ev==='removed'&&x.F&&x.F.self;}))return false;}
    if(F.hkw&&!E.kws(c).some(function(x){return x.indexOf(F.hkw)===0;})&&!(F.hkw==='ミスリード'&&E.mis(c)>0))return false;
    if(F.nset&&c.set&&c.set.some(function(s){return s.dn;}))return false;
    if(F.setc&&!(c.set&&(F.setc==='d'?c.set.some(function(s){return s.dn;}):c.set.length>0)))return false;
    if(F.tf&&!(c.tf&&c.tf[F.tf]===G.n))return false;
    if(F.fight&&!(G.contact&&G.contact.indexOf(c.u)>=0))return false;
    if(F.acting&&!(G.act&&G.act.c===c.u))return false;
    if(F.tr||F.trv||F.trself){
      t=E.traits(c);
      if(F.tr&&!F.tr.some(has(t)))return false;
      if(F.trv&&t.indexOf(ctx.trait)<0)return false;
      if(F.trself&&!(src&&E.traits(src).some(has(t))))return false;}
    if(F.nm||F.nnm||F.nmv||F.nmself||F.nmthat){
      k=E.names(c);
      if(F.nm&&!F.nm.some(has(k)))return false;
      if(F.nnm&&F.nnm.some(has(k)))return false;
      if(F.nmv&&k.indexOf(ctx.name)<0)return false;
      if(F.nmself&&!(src&&E.names(src).some(has(k))))return false;
      if(F.nmthat&&!(ctx.that&&ctx.that[0]&&E.names(ctx.that[0]).some(has(k))))return false;}
    return true;
  };

  // ---- 勝敗とカードの移動 ----
  function Over(){}
  function win(p,why){if(!G.over){G.over={w:p,why:why};log(E.nm(p)+'の勝ち：'+why,p);}throw new Over();}
  function refresh(p){
    while(!G.p[p].deck.length){
      var P=G.p[p];
      if(!P.rem.length)win(1-p,E.nm(p)+'がリムーブエリア0枚でリフレッシュ');
      P.deck=shuffle(P.rem.map(fresh));P.rem=[];P.refreshed++;
      if(pflag(p,'oNoRefEv')){log(E.nm(p)+'がリフレッシュ（相手は証拠を得られない）',p);continue;}
      log(E.nm(p)+'がリフレッシュ。相手は証拠を1つ得る',p);
      gainEv(1-p,1);
    }
  }
  function takeTop(p){var c=G.p[p].deck.shift();refresh(p);return c;}
  function gainEv(p,n,up){
    for(var i=0;i<n;i++){var c=takeTop(p);if(up)c.up=true;G.p[p].ev.push(c);}
    if(n>0){log(E.nm(p)+'が証拠を'+n+'つ得た（計'+G.p[p].ev.length+'）',p);watch('gotev',null,p,{});}
  }
  function draw(p,n){for(var i=0;i<n;i++)G.p[p].hand.push(takeTop(p));}
  function mill(p,n,ctx){
    n=Math.min(n,G.p[p].deck.length);var r=[];
    for(var i=0;i<n;i++){var c=G.p[p].deck.shift();G.p[p].rem.push(fresh(c));r.push(c);}
    refresh(p);
    if(n)log(E.nm(p)+'のデッキの上から'+n+'枚リムーブ：'+r.map(label).join(''),p);
    return r;
  }
  function pull(c){
    var f=E.find(c.u);if(!f)return null;
    if(f.z==='set')f.host.set.splice(f.i,1);else if(f.z==='und')f.host.und.splice(f.i,1);else G.p[f.p][f.z].splice(f.i,1);
    if(f.z==='rem')watch('remleft',c,f.p,{});
    return f;
  }
  function place(c,to){
    var P=G.p[c.o];
    if(to==='bottom')P.deck.push(c);else if(to==='top')P.deck.unshift(c);
    else if(to==='mr')toMr(c);
    else P[to].push(c);
  }
  // どこにあるカードでも、持ち主の指定の場所へ移す（現場からは leaveField を使う）
  function move(c,to){
    var f=pull(c);
    if(f&&f.z==='field'){c.set.concat(c.und).forEach(function(s){G.p[s.o].rem.push(fresh(s));});}
    var up=c.up;fresh(c);if(to==='ev'&&up)c.up=true;
    place(c,to);
    if(f)refresh(f.p);
    return f;
  }
  function toMr(c){
    var P=G.p[c.o];
    if(D(c).mr)P.mr.filter(function(m){return D(m).mr;}).forEach(function(m){P.mr.splice(P.mr.indexOf(m),1);P.rem.push(fresh(m));});
    P.mr.push(c);
  }

  // ---- 能力の発動 ----
  var keys=typeof WeakMap!=='undefined'?new WeakMap():null;
  function limit(a){return (a.cs||[]).find(function(x){return x.k==='lim';});}
  // 回数制限の数え方。「推理かアクションしたとき」のように2つに分けた能力は、効果が同じなので合わせて数える
  function limKey(a){
    var k=keys&&keys.get(a);
    if(!k){k=JSON.stringify(a.ops||a.flag||a);if(k.length>60)k=k.length+':'+k.slice(0,24)+k.slice(-30);if(keys)keys.set(a,k);}
    return k;}
  function usable(a,c){var l=limit(a);if(!l)return true;var u=c.used[limKey(a)];return !(u&&u.n===G.n&&u.c>=l.n);}
  function markUse(a,c){if(!limit(a))return 0;var i=limKey(a),u=c.used[i];c.used[i]=u&&u.n===G.n?{n:G.n,c:u.c+1}:{n:G.n,c:1};return c.used[i].c;}
  function howOk(how,p,ctx){
    var h=ctx.how||{};
    if(how==='contact')return h.rm==='contact';
    if(how==='mine')return h.p===p&&h.rm==='eff';
    if(how==='eff')return !!h.by;
    return true;
  }
  function trig(c,p,a,ctx){
    if(!usable(a,c))return;
    cov('on:'+a.on+(a.ev?':'+a.ev:''));
    var n=markUse(a,c);queue.push({p:p,c:c,a:a,ctx:Object.assign({},ctx,{usedn:n})});
  }
  // そのカード自身の「〜したとき」
  function selfFire(on,c,p,ctx){
    ctx=ctx||{};
    abs(c).forEach(function(a){
      if(a.on!==on)return;
      if(a.how&&!howOk(a.how,p,ctx))return;
      if(a.tF&&!(ctx.target&&E.match(ctx.target,a.tF,p,c,ctx)))return;
      if(!E.cond(a.cs,p,c,ctx))return;
      trig(c,p,a,ctx.target&&!ctx.that?Object.assign({},ctx,{that:[ctx.target]}):ctx);});
  }
  var MINE={gotev:1,hintuse:1,filehand:1,shown:1,remleft:1,evuse:1};
  // ほかのカードが見ている出来事。subj=出来事の主役のカード、sp=起こした側
  function watch(ev,subj,sp,ctx){
    ctx=ctx||{};
    for(var q=0;q<2;q++)sources(q).forEach(function(s){
      abs(s.c).forEach(function(a){
        if(a.on!=='w'||a.ev!==ev||s.pa&&!a.pa)return;
        if(a.who?(a.who==='me')!==(sp===q):MINE[ev]&&sp!==q)return;
        if(a.side&&(a.side==='me')!==(sp===q))return;
        if(a.dn&&!ctx.dn||a.up&&ctx.dn)return;
        var cx=Object.assign({},ctx,{that:subj?[subj]:[],it:subj});
        if(a.F&&!(subj&&E.match(subj,a.F,q,s.c,cx)))return;
        if(a.tF&&!(ctx.target&&E.match(ctx.target,a.tF,q,s.c,cx)))return;
        if(a.how&&!howOk(a.how,q,ctx))return;
        if(!E.cond(a.cs,q,s.c,cx))return;
        trig(s.c,q,a,cx);});});
    G.delayed=G.delayed.filter(function(d){
      if(d.ev!==ev||d.n!==G.n)return d.n===G.n;
      if(d.who&&(d.who==='me')!==(sp===d.p))return true;
      if(d.F&&!(subj&&E.match(subj,d.F,d.p,null,{})))return true;
      queue.push({p:d.p,c:byU(d.src)||{k:d.k,o:d.p,used:{}},a:{on:'delay',ops:d.ops},ctx:Object.assign({},ctx,{that:subj?[subj]:[]})});
      return !d.once&&ev!=='end';});
  }
  function fireAll(on,p,ctx){sources(p).forEach(function(s){abs(s.c).forEach(function(a){
    if(a.on!==on||s.pa&&!a.pa||!E.cond(a.cs,p,s.c,ctx||{}))return;trig(s.c,p,a,ctx||{});});});}
  async function flush(){
    var guard=0;
    while(queue.length&&guard++<200){
      var t=queue.filter(function(q){return q.p===G.turn;}),o=t.length?t:queue.slice(),q=o[0];
      if(new Set(o.map(function(x){return x.c.k+':'+limKey(x.a);})).size>1){
        var r=await E.ask(q.p,{t:'order',items:o.map(function(x){return {c:x.c,a:x.a};})});q=o[r]||q;}
      queue.splice(queue.indexOf(q),1);
      await resolve(q);
    }
    queue.length=0;
  }
  var ONNAME={enter:'登場時',removed:'現場リムーブ時',henso:'変装時',gale:'疾風',declare:'宣言',hirameki:'ヒラメキ',cutin:'カットイン',hensou:'変装',event:'イベント',solved:'解決編になったとき',end:'ターン終了時',oend:'ターン終了時',
    reason:'推理したとき',act:'アクションしたとき',actcase:'アクションしたとき',actchar:'アクションしたとき',actend:'アクション終了時',contact:'コンタクトしたとき',guard:'ガードしたとき',guarded:'ガードされたとき',ckill:'コンタクトでリムーブしたとき',gain:'証拠を得たとき',main:'メインフェイズ開始時',omain:'メインフェイズ開始時',delay:'あとで起こる効果'};
  E.abName=function(a){return ONNAME[a.on]||'能力';};
  async function resolve(q){
    log(E.nm(q.p)+'の'+label(q.c)+'【'+E.abName(q.a)+'】',q.p);
    try{await run(q.a.ops||[],q.p,q.c,q.ctx||{});}
    catch(e){if(e!==NEG)throw e;log('効果は無効になった',q.p);}
  }
  function chosen(r,cards,max){
    var out=[];(Array.isArray(r)?r:[]).forEach(function(u){var c=cards.find(function(x){return x.u===u;});if(c&&out.indexOf(c)<0)out.push(c);});
    return out.slice(0,max);}
  async function pick(p,req){
    if(!req.cards.length)return [];
    if(req.min>=req.cards.length&&!req.all)return req.cards.slice();
    var r=chosen(await E.ask(p,Object.assign({t:'pick'},req)),req.cards,req.max);
    req.cards.forEach(function(c){if(r.length<(req.min||0)&&r.indexOf(c)<0)r.push(c);});
    return r;
  }
  async function yes(p,req){return !!(await E.ask(p,Object.assign({t:'yes'},req)));}
  async function choose(p,req){ // 選択肢から選ぶ。答えは番号の並び
    var n=req.opts.length,min=Math.min(req.min==null?1:req.min,n),max=Math.min(req.max||1,n),r,out=[];
    if(!n)return [];
    if(n===1&&min>=1)return [0];
    r=await E.ask(p,Object.assign({t:'choose'},req,{min:min,max:max}));
    (Array.isArray(r)?r:[r]).forEach(function(i){if(i>=0&&i<n&&out.indexOf(i)<0&&out.length<max)out.push(i);});
    for(var i=0;i<n&&out.length<min;i++)if(out.indexOf(i)<0)out.push(i);
    return out.sort(function(a,b){return a-b;});
  }
  // 手札からリムーブ
  async function discard(p,n,F,src,ctx,rand){
    var P=G.p[p],h=P.hand.filter(function(c){return c!==src&&(!F||E.match(c,F,p,src,ctx));}),r;
    n=Math.min(n,h.length);
    if(rand)r=shuffle(h.slice()).slice(0,n);
    else r=await pick(p,{cards:h,min:n,max:n,why:'discard',title:'リムーブする手札を'+n+'枚選ぶ'});
    r.forEach(function(c){pull(c);P.rem.push(fresh(c));});
    if(r.length)log(E.nm(p)+'が手札から'+r.map(label).join('')+'をリムーブ',p);
    r.forEach(function(c){selfFireOff('discarded',c,p);});
    return r;
  }
  // 現場にいないカード自身の能力（手札からリムーブされたとき、など）
  function selfFireOff(on,c,p,ctx){(D(c).ab||[]).forEach(function(a){if(a.on===on&&E.cond(a.cs,p,c,ctx||{}))trig(c,p,a,ctx||{});});}

  // ---- コスト ----
  function setPool(k,p,c){
    var r=[],hs=k.self?(onField(c)?[c]:[]):k.any?both():k.opp?G.p[1-p].field:G.p[p].field;
    hs.forEach(function(h){
      if(k.H&&!E.match(h,k.H,p,c))return;
      h.set.forEach(function(s){if(k.d&&!s.dn)return;if(k.F&&(s.dn||!E.match(s,k.F,p,c)))return;r.push(s);});});
    return r;
  }
  function fieldPool(k,p,c){return G.p[p].field.filter(function(f){return E.match(f,k.F||{},p,c)&&(k.c!=='sleepF'||f.st===0)&&(k.c!=='stunF'||f.st!==2);});}
  function handPool(k,p,c){return G.p[p].hand.filter(function(h){return h!==c&&E.match(h,k.F||{},p,c);});}
  function canPay(k,p,c){
    var P=G.p[p],n=typeof k.n==='object'?val(k.n,p,c,{}):k.n;
    switch(k.c){
      case 'sleep':return onField(c)&&c.st===0;
      case 'stun':return onField(c)&&c.st!==2;
      case 'remSelf':case 'bottomSelf':case 'mrSelf':return !!E.find(c.u);
      case 'discard':return handPool(k,p,c).length>=n;
      case 'discardTo':return P.hand.length>n;
      case 'showUnder':if(!P.field.some(function(f){return D(f).c.indexOf('青')>=0;}))return false;
      case 'show':case 'showTop':case 'showUnder':return handPool(k,p,c).length>=(k.min!=null?k.min:n);
      case 'mill':return n>=999||P.deck.length>=n;
      case 'fileRem':case 'fileHand':return P.file.length>=n;
      case 'sleepP':return P.partner.st===0&&!P.partner.inFile;
      case 'flip':return P.ev.filter(function(e){return !e.up;}).length>=n;
      case 'lpDown':return onField(c);
      case 'undRem':return !!c.und&&c.und.length>=n;
      case 'remBottom':return P.rem.filter(function(x){return E.match(x,k.F||{},p,c);}).length>=n;
      case 'mrRem':return P.mr.filter(function(x){return E.match(x,k.F||{},p,c);}).length>=n;
      case 'sleepF':case 'stunF':case 'bottomF':case 'remF':case 'handF':case 'undF':return fieldPool(k,p,c).length>=n;
      case 'evHand':return P.ev.length>=n;
      case 'giveEv':return true;
      case 'unset':return setPool(k,p,c).length>=n;
      case 'or':return k.alts.some(function(a){return canPayAll(a,p,c);});
    }
    return false;
  }
  function canPayAll(cs,p,c){return (cs||[]).every(function(k){return canPay(k,p,c);});}
  async function pay(k,p,c,ctx){
    var P=G.p[p],n=typeof k.n==='object'?val(k.n,p,c,ctx):k.n,r=[],i,t;
    cov('c:'+k.c);
    function paid(l){ctx.cost=(ctx.cost||[]).concat(l);ctx.gone=(ctx.gone||[]).concat(l);}
    switch(k.c){
      case 'sleep':sleepCard(c);break;
      case 'stun':c.st=2;break;
      case 'remSelf':if(onField(c))await leaveField(c,'rem',{p:p,rm:'cost'});else move(c,'rem');break;
      case 'bottomSelf':if(onField(c))await leaveField(c,'bottom',{p:p,rm:'cost'});else move(c,'bottom');break;
      case 'mrSelf':if(onField(c))await leaveField(c,'mr',{p:p,rm:'cost'});else move(c,'mr');break;
      case 'discard':paid(await discard(p,n,k.F,c,ctx));break;
      case 'discardTo':paid(await discard(p,P.hand.length-n,null,c,ctx));break;
      case 'show':case 'showTop':case 'showUnder':
        t=handPool(k,p,c);
        r=await pick(p,{cards:t,min:k.min!=null?k.min:n,max:Math.min(n,t.length),why:'show',title:'公開する手札を選ぶ'});
        if(r.length)log(E.nm(p)+'が手札の'+r.map(label).join('')+'を公開',p);
        ctx.cost=(ctx.cost||[]).concat(r);
        r.forEach(function(x){watch('shown',x,p,{});});
        if(k.c==='showTop')r.forEach(function(x){move(x,'top');});
        if(k.c==='showUnder'&&r.length){
          t=(await pick(p,{cards:P.field.filter(function(f){return D(f).c.indexOf('青')>=0;}),min:1,max:1,why:'host',title:'下に重ねる先のキャラを選ぶ'}))[0];
          if(t)r.forEach(function(x){pull(x);fresh(x);t.und.push(x);});}
        break;
      case 'mill':paid(mill(p,n>=999?P.deck.length:n));break;
      case 'fileRem':for(i=0;i<n;i++){t=P.file.pop();P.rem.push(fresh(t));r.push(t);}paid(r);log(E.nm(p)+'がFILEの上から'+n+'枚リムーブ',p);break;
      case 'fileHand':fileHand(p,n);break;
      case 'sleepP':P.partner.st=1;break;
      case 'flip':
        t=P.ev.filter(function(e){return !e.up;});
        r=await pick(p,{cards:t,min:n,max:k.more?t.length:n,why:'flip',title:'表向きにする証拠を選ぶ'});
        r.forEach(function(e){e.up=true;});ctx.flip=r.length;ctx.cost=(ctx.cost||[]).concat(r);
        log(E.nm(p)+'が証拠を'+r.length+'つ表向きにした：'+r.map(label).join(''),p);break;
      case 'lpDown':c.mods.push({k:'lp',n:-n,u:'turn',p:p});break;
      case 'undRem':
        r=await pick(p,{cards:c.und.slice(),min:n,max:n,why:'cost',title:'リムーブする重なっているカードを選ぶ'});
        r.forEach(function(x){move(x,'rem');});paid(r);break;
      case 'remBottom':
        r=await pick(p,{cards:P.rem.filter(function(x){return E.match(x,k.F||{},p,c);}),min:n,max:n,why:'cost',title:'デッキの下に移すカードを選ぶ'});
        r.forEach(function(x){move(x,'bottom');});break;
      case 'mrRem':
        r=await pick(p,{cards:P.mr.filter(function(x){return E.match(x,k.F||{},p,c);}),min:n,max:n,why:'cost',title:'リムーブするカードを選ぶ'});
        r.forEach(function(x){move(x,'rem');});paid(r);break;
      case 'sleepF':case 'stunF':case 'bottomF':case 'remF':case 'handF':case 'undF':
        r=await pick(p,{cards:fieldPool(k,p,c),min:n,max:n,why:'cost',kind:k.c,title:'コストにするキャラを選ぶ（'+E.costText([k])+'）'});
        for(i=0;i<r.length;i++){
          if(k.c==='sleepF')sleepCard(r[i]);
          else if(k.c==='stunF')r[i].st=2;
          else if(k.c==='undF')await goUnder(r[i],c);
          else await leaveField(r[i],{bottomF:'bottom',remF:'rem',handF:'hand'}[k.c],{p:p,rm:'cost'});}
        paid(r);break;
      case 'evHand':for(i=0;i<n;i++){t=P.ev.pop();delete t.up;P.hand.push(t);}break;
      case 'giveEv':gainEv(1-p,n);break;
      case 'unset':
        r=await pick(p,{cards:setPool(k,p,c),min:n,max:n,why:'cost',title:'リムーブするセットされているカードを選ぶ'});
        for(i=0;i<r.length;i++)await unsetCard(r[i],'rem');
        paid(r);break;
      case 'or':
        t=k.alts.filter(function(a){return canPayAll(a,p,c);});
        i=t.length>1?(await choose(p,{opts:t.map(function(a){return E.costText(a);}),title:'どちらで支払うか選ぶ',why:'altcost'}))[0]:0;
        await payAll(t[i]||t[0],p,c,ctx);break;
    }
  }
  async function payAll(cs,p,c,ctx){for(var i=0;i<(cs||[]).length;i++)await pay(cs[i],p,c,ctx);}
  function sleepCard(c){if(c.st===0){c.st=1;if(onField(c))watch('slept',c,c.o,{});}}
  function fileHand(p,n){
    var P=G.p[p];n=Math.min(n,P.file.length);
    for(var i=0;i<n;i++){var t=P.file.pop();delete t.up;P.hand.push(t);}
    if(n){log(E.nm(p)+'がFILEの上から'+n+'枚手札に加えた',p);watch('filehand',null,p,{});}
  }

  // ---- 現場の出入り ----
  // キャラにセットされているカードを外す
  async function unsetCard(s,to){
    var f=E.find(s.u);if(!f||f.z!=='set')return;
    var h=f.host,o=s.o,dn=!!s.dn,i,a,t;
    if(to==='rem'&&!dn){
      a=(D(s).ab||[]).find(function(x){return x.on==='unsetrep'&&E.cond(x.cs,o,s)&&usable(x,s);});
      t=a?G.p[o].field.filter(function(x){return x!==h&&E.match(x,a.F,o,s);}):[];
      if(t.length&&await yes(o,{c:s,why:'unsetrep',title:label(s)+'をリムーブする代わりに、ほかのキャラにセットしますか？'})){
        t=(await pick(o,{cards:t,min:1,max:1,why:'host',title:'セットする先のキャラを選ぶ'}))[0];
        if(t){markUse(a,s);h.set.splice(h.set.indexOf(s),1);t.set.push(s);log(label(s)+'を'+label(t)+'にセットし直した',o);return;}}}
    h.set.splice(h.set.indexOf(s),1);
    watch('setleft',s,h.o,{dn:dn});
    if(to==='rem'&&!dn)selfFireOff('unset',s,o);
    delete s.dn;fresh(s);place(s,to);
  }
  // 現場を離れる。how={p:起こした側, rm:'eff'|'contact'|'cost'|'rule', ev:イベントの効果か}
  async function leaveField(c,to,how){
    if(!onField(c))return false;
    how=how||{};
    var o=c.o,P=G.p[o],foe=how.p===1-o&&(how.rm==='eff'||how.rm==='contact'),s,g,keep,i,l;
    if(foe){
      s=c.set.find(function(x){return !x.dn&&(D(x).ab||[]).some(function(a){return a.on==='setgrant'&&a.ab.some(function(b){return b.flag==='repStay';});});});
      if(s){await unsetCard(s,'rem');log(label(c)+'は'+label(s)+'をリムーブして現場に残った',o);return false;}
      g=P.field.find(function(x){return x!==c&&statics(x).some(function(a){return a.rep==='guardian';});});
      if(g&&await yes(o,{c:g,why:'guardian',target:c,title:label(g)+'をリムーブして、'+label(c)+'を手札に戻しますか？'})){
        await leaveField(g,'rem',{p:o,rm:'cost'});to='hand';log(label(c)+'は離れる代わりに手札に移る',o);}
      keep=E.flag(c,'setToHand');
    }
    var ctx={how:how,gone:[c]};
    if(to==='rem'&&!(how.rm==='contact'&&pflag(1-o,'oNoRemTrig')))selfFire('removed',c,o,ctx);
    selfFire('left',c,o,ctx);
    if(to==='rem')watch('removed',c,o,ctx);
    l=c.set.slice();
    for(i=0;i<l.length;i++)await unsetCard(l[i],keep&&l[i].dn?'hand':'rem');
    if(!onField(c))return true;
    P.field.splice(P.field.indexOf(c),1);
    c.und.forEach(function(x){G.p[x.o].rem.push(fresh(x));});
    fresh(c);
    if(D(c).mr&&G.turn!==o&&to!=='mr'){toMr(c);log(label(c)+'はMRなのでパートナーエリアへ',o);}
    else place(c,to);
    return true;
  }
  // 現場のキャラを、ほかのキャラの下に重ねる
  async function goUnder(c,host){
    if(!onField(c)||!onField(host)||c===host)return false;
    var l=c.set.slice(),i;
    for(i=0;i<l.length;i++)await unsetCard(l[i],'rem');
    G.p[c.o].field.splice(G.p[c.o].field.indexOf(c),1);
    c.und.forEach(function(x){host.und.push(x);});
    c.und=[];fresh(c);host.und.push(c);
    return true;
  }
  // 登場。how={by:'C'|'E', p, lv, col}（能力や効果で登場した場合）
  var opSeq=0,runDepth=0; // 同時に登場したかどうかを見分けるための通し番号
  async function enter(p,c,st,how,note){
    var P=G.p[p],i,l;
    if(D(c).y!=='C')return false;
    if(D(c).mr){
      l=P.field.filter(function(f){return D(f).mr&&f!==c;});
      for(i=0;i<l.length;i++){log(label(l[i])+'は新しいMRの登場でリムーブ',p);await leaveField(l[i],'rem',{p:p,rm:'eff'});}
      P.mr.filter(function(m){return D(m).mr&&m!==c;}).forEach(function(m){P.mr.splice(P.mr.indexOf(m),1);P.rem.push(fresh(m));});}
    if(P.field.length>=E.fieldMax(p)){
      l=await pick(p,{cards:P.field.slice(),min:1,max:1,why:'switch',title:'現場がいっぱいです。リムーブするキャラを選ぶ（スイッチ）'});
      for(i=0;i<l.length;i++){log(label(l[i])+'をスイッチでリムーブ',p);await leaveField(l[i],'rem',{p:p,rm:'rule'});}}
    if(P.field.length>=E.fieldMax(p))return false;
    var tf=c.tf&&c.tf.keep;
    pull(c);fresh(c);c.st=st||0;c.et=G.n;P.field.push(c);
    if(tf)c.tf[tf]=G.n;
    if(E.flag(c,'enterSleep'))c.st=1;
    log(E.nm(p)+'が'+label(c)+'を登場させた'+(note||(how&&how.by?'（能力）':'')),p);
    if(!runDepth)opSeq++;
    var first=P.ent===0||P.fl.galeNext||P.entN===G.n&&P.entSeq===opSeq,ctx={how:how||{}};
    if(P.ent===0){P.entN=G.n;P.entSeq=opSeq;}
    P.ent++;
    selfFire('enter',c,p,ctx);
    if(first&&abs(c).some(function(a){return a.on==='gale';})){delete P.fl.galeNext;selfFire('gale',c,p,ctx);c.tf.gale=G.n;P.fl.galed=true;}
    else if(P.fl.galeNext)delete P.fl.galeNext;
    watch('enter',c,p,ctx);
    refresh(p);
    return true;
  }

  // ---- 効果 ----
  function shield(c,p,src,kind){ // 相手の能力や効果から守られているか
    if(!onField(c)||c.o===p)return false;
    if(E.flag(c,'effProof'))return true;
    if(kind==='rem'&&src&&D(src).y==='E'&&E.flag(c,'evproof'))return true;
    return false;
  }
  function howOf(p,src){var d=src?D(src):{};return {by:d.y==='E'?'E':'C',p:p,lv:src&&d.y!=='K'?lvOf(src):0,col:d.c||''};}
  function addMod(c,m,p,src){m.p=p;if(m.u==='while')m.by=src.u;c.mods.push(m);}
  // 1枚のカードに動詞を1つ行う。できなかったら false
  async function verb(v,c,p,src,ctx,idx){
    var on=onField(c),P=G.p[p],f,i,n,t,l;
    if(v.at!=null&&idx!==v.at||v.ge!=null&&idx<v.ge)return true;
    cov('v:'+v.v);
    switch(v.v){
      case 'rem':
        if(shield(c,p,src,'rem'))return false;
        if(on)return await leaveField(c,'rem',{p:p,rm:'eff'});
        f=E.find(c.u);
        if(f&&f.z==='set'){await unsetCard(c,'rem');return true;}
        move(c,'rem');
        if(f&&f.z==='hand')selfFireOff('discarded',c,c.o);
        if(f&&f.z==='ev')watch('evrem',c,c.o,{});
        return true;
      case 'hand':case 'bottom':case 'top':
        if(on)return await leaveField(c,v.v,{p:p,rm:'eff'});
        f=E.find(c.u);
        if(f&&f.z==='set')await unsetCard(c,v.v);else move(c,v.v);
        return true;
      case 'topbottom':
        t=(await choose(p,{opts:['デッキの上に移す','デッキの下に移す'],c:c,why:'topbottom',mine:c.o===p,title:label(c)+'をどちらに移しますか？'}))[0];
        return await verb({v:t?'bottom':'top'},c,p,src,ctx);
      case 'mr':if(on)return await leaveField(c,'mr',{p:p,rm:'eff'});move(c,'mr');return true;
      case 'toev':
        if(shield(c,p,src,'rem'))return false;
        f=E.find(c.u);
        if(f&&f.z==='set'){f.host.set.splice(f.i,1);watch('setleft',c,f.host.o,{dn:!!c.dn});delete c.dn;fresh(c);}
        else if(on){if(!await leaveField(c,'ev',{p:p,rm:'eff'}))return false;if(G.p[c.o].ev.indexOf(c)<0)return true;}
        else{move(c,'ev');}
        if(f&&f.z==='set')G.p[c.o].ev.push(c);
        if(v.dn)delete c.up;else c.up=true;
        return true;
      case 'field':return await enter(c.o,c,v.sl?1:0,howOf(p,src));
      case 'sleep':if(!on||shield(c,p,src)||c.st!==0)return false;sleepCard(c);return true;
      case 'stun':if(!on||shield(c,p,src)||c.st===2)return false;c.st=2;return true;
      case 'tilt':if(!on||shield(c,p,src)||c.st===2)return false;if(c.st===0)sleepCard(c);else c.st=2;return true;
      case 'act':if(!on||c.st===0)return false;c.st=c.st===2?1:0;return true;
      case 'mod':if(!on)return false;n=val(v.n,p,src,ctx);if(n)addMod(c,{k:v.k,n:n,u:v.u||'turn'},p,src);return true;
      case 'set0':if(!on)return false;addMod(c,{set0:v.k,n:v.n||0,u:v.u||'turn'},p,src);return true;
      case 'kw':if(!on)return false;addMod(c,{kw:v.kw,u:v.u||'turn'},p,src);return true;
      case 'nokw':if(!on)return false;addMod(c,{nokw:v.kw,u:v.u||'turn'},p,src);return true;
      case 'ab':if(!c.mods)return false;addMod(c,{ab:Array.isArray(v.a)?v.a:[v.a],u:v.u||'turn'},p,src);return true;
      case 'flag':if(!on)return false;addMod(c,{flag:v.f,u:v.u||'turn'},p,src);return true;
      case 'neg':if(!on)return false;addMod(c,{neg:1,u:v.u||'turn'},p,src);return true;
      case 'rename':
        t=v.of==='name'?(ctx.name?[ctx.name]:null):(refs(v.of,src,ctx)[0]?E.names(refs(v.of,src,ctx)[0]):null);
        if(!on||!t)return false;addMod(c,{name:t,u:'turn'},p,src);log(label(c)+'は名［'+t.join('・')+'］になった',p);return true;
      case 'retrait':if(!c.mods)return false;c.mods.push({rmtr:v.rm,addtr:v.add,u:'perm',p:p});return true;
      case 'setd':
        if(!on)return false;
        t=v.own?c.o:p;
        for(i=0;i<(v.n||1);i++){l=takeTop(t);l.dn=true;c.set.push(l);selfFire('gotset',c,c.o,{target:l,that:[l]});}
        log(label(c)+'にデッキの上から裏向きで'+(v.n||1)+'枚セット',p);return true;
      case 'setev': // このイベント自身をキャラにセット
        if(!on||!src)return false;
        pull(src);delete src.dn;c.set.push(src);ctx.placed=true;
        log(label(src)+'を'+label(c)+'にセット',p);
        selfFire('gotset',c,c.o,{target:src,that:[src]});
        (D(src).ab||[]).forEach(function(a){if(a.on==='attached'&&(!a.tF||E.match(c,a.tF,src.o,src))&&E.cond(a.cs,src.o,src))trig(src,src.o,a,{that:[c]});});
        return true;
      case 'setto': // 選んだイベントを自分のキャラにセット
        t=(await pick(p,{cards:P.field.filter(function(x){return E.match(x,v.F||{},p,src,ctx);}),min:1,max:1,why:'host',title:label(c)+'をセットするキャラを選ぶ'}))[0];
        if(!t)return false;
        pull(c);fresh(c);t.set.push(c);log(label(c)+'を'+label(t)+'にセット',p);selfFire('gotset',t,t.o,{target:c,that:[c]});return true;
      case 'setme':case 'setmeup':
        if(!onField(src))return false;
        pull(c);fresh(c);if(v.v==='setme')c.dn=true;src.set.push(c);selfFire('gotset',src,src.o,{target:c,that:[c]});return true;
      case 'und':if(!onField(src)||c===src)return false;if(onField(c))return await goUnder(c,src);pull(c);fresh(c);src.und.push(c);return true;
      case 'takeUnder':
        if(!on||!onField(src))return false;
        l=await pick(p,{cards:src.und.slice(),min:0,max:v.n,why:'cost',title:label(c)+'の下に重ねるカードを'+v.n+'枚まで選ぶ'});
        l.forEach(function(x){src.und.splice(src.und.indexOf(x),1);c.und.push(x);});return l.length>0;
      case 'hostme':return await goUnder(src,c);
      case 'use':return await useCard(p,c,{usedby:src});
      case 'up':if(c.up)return false;c.up=true;ctx.flipped=(ctx.flipped||0)+1;log(label(c)+'を表向きにした',p);return true;
      case 'down':if(!c.up)return false;delete c.up;return true;
      case 'filebottom':f=pull(c);fresh(c);G.p[c.o].file.unshift(c);return true;
    }
    return false;
  }
  function pool(o,p,src,ctx){
    var z=o.z||'field',F=o.F||{},l,side;
    if(z==='set'){
      l=[];side=F.side;
      both().forEach(function(h){if(side&&h.o!==(side==='me'?p:1-p))return;l=l.concat(h.set);});
      F=Object.assign({},F);delete F.side;
      return l.filter(function(c){return c.dn?!Object.keys(F).length:E.match(c,F,p,src,ctx);});}
    l=zone(z,p,ctx).filter(function(c){return c!==src||z==='field';});
    return l.filter(function(c){return E.match(c,F,p,src,ctx);});
  }
  // 相手の能力や効果で選べるか
  function hexed(c,p,src){
    if(!onField(c)||c.o===p)return false;
    return E.flag(c,'hex')||!!src&&D(src).y==='E'&&E.flag(c,'hexE');
  }
  async function select(o,p,src,ctx){
    var who=o.who==='opp'?1-p:p,n=val(o.n,p,src,ctx),cards,r=[],seq=o.g||o.d||o.sum!=null,i,c,t,sum;
    if(o.n&&typeof o.n==='object'&&n<=0)return [];
    var groups=o.g||[{F:o.F,n:n}];
    function ok(c,F){
      if(hexed(c,p,src)||r.indexOf(c)>=0)return false;
      if(o.d&&o.d!==1&&distinct(r.concat([c]),o.d)<r.length+1)return false;
      if(o.sum!=null){sum=val(o.sum,p,src,ctx);t=lvOf(c);r.forEach(function(x){t+=lvOf(x);});if(t>sum)return false;}
      return true;
    }
    for(var g=0;g<groups.length;g++){
      var gn=groups[g].n==null?1:val(groups[g].n,p,src,ctx),got=0;
      while(got<gn){
        cards=pool(Object.assign({},o,{F:groups[g].F}),p,src,ctx).filter(function(c){return ok(c);});
        // イベントの効果で選べるなら必ず選ばれるキャラ
        if(src&&D(src).y==='E'){t=cards.filter(function(c){return onField(c)&&c.o!==p&&E.flag(c,'evTaunt');});if(t.length)cards=t;}
        if(!cards.length)break;
        var max=seq?1:gn-got,min=o.must?Math.min(max,cards.length):0;
        t=await pick(who,{cards:cards,min:min,max:max,why:'sel',v:o.v||[],z:o.z||'field',src:src,by:p,
          title:(src?label(src)+'：':'')+selTitle(o,gn-got)});
        if(!t.length)break;
        r=r.concat(t);got+=t.length;
        if(!seq)break;
      }
    }
    // 相手の能力や効果で選ばれたとき
    for(i=0;i<r.length;i++){
      c=r[i];
      if(!onField(c))continue;
      if(c.o===p){if(src&&D(src).mr)c.tf.mrsel=G.n;continue;}
      var list=[];
      abs(c).forEach(function(a){if(a.on==='chosen'&&E.cond(a.cs,c.o,c)&&usable(a,c))list.push({c:c,a:a});});
      sources(c.o).forEach(function(s){abs(s.c).forEach(function(a){
        if(a.on==='w'&&a.ev==='chosen'&&(!s.pa||a.pa)&&E.match(c,a.F||{},c.o,s.c)&&E.cond(a.cs,c.o,s.c)&&usable(a,s.c))list.push({c:s.c,a:a});});});
      for(var j=0;j<list.length;j++){
        var cx={that:[c]};markUse(list[j].a,list[j].c);
        log(E.nm(c.o)+'の'+label(list[j].c)+'：選ばれたときの能力',c.o);
        await run(list[j].a.ops,c.o,list[j].c,cx);
        if(cx.negate)throw NEG;}
    }
    return r;
  }
  async function applyAll(cards,vs,p,src,ctx){
    var done=[],i,j,ok;
    for(i=0;i<cards.length;i++){
      ok=true;
      for(j=0;j<vs.length;j++){var r=await verb(vs[j],cards[i],p,src,ctx,i);if(j===0&&!r)ok=false;if(!r&&j===0)break;}
      if(ok)done.push(cards[i]);}
    if(vs.some(function(v){return v.v==='rem';}))ctx.gone=(ctx.gone||[]).concat(done);
    return done;
  }
  function allNames(p){
    var s={};G.p.forEach(function(P){ZONES.forEach(function(z){P[z].forEach(function(c){if(D(c).y==='C')D(c).nm.forEach(function(n){s[n]=(s[n]||0)+(c.o===p?0:1);});});});});
    return Object.keys(s).sort(function(a,b){return s[b]-s[a]||(a<b?-1:1);});
  }
  async function hirameki(p,e,ctx,F){ // 証拠のカードのヒラメキを発動させる
    var hs=abs(e).filter(function(a){return a.on==='hirameki'&&E.cond(a.cs,p,e);}),i,hx;
    if(F&&!E.match(e,F,p,e))return;
    for(i=0;i<hs.length;i++){
      if(!await yes(p,{c:e,why:'hirameki',a:hs[i],title:label(e)+'の【ヒラメキ】を発動しますか？（'+E.text(hs[i].ops)+'）'}))continue;
      hx={hira:true};
      await resolve({p:p,c:e,a:hs[i],ctx:hx});
      if(hx.dest&&G.p[p].ev.indexOf(e)>=0){move(e,hx.dest==='hand'?'hand':'ev');if(hx.dest==='ev')e.up=true;}
    }
  }
  async function run(ops,p,src,ctx){runDepth++;try{return await run0(ops,p,src,ctx);}finally{runDepth--;}}
  async function run0(ops,p,src,ctx){
    for(var i=0;i<(ops||[]).length;i++){
      opSeq++;
      var o=ops[i],P=G.p[p],O=G.p[1-p],q=o.who==='opp'||o.who==='相手'?1-p:p,Q=G.p[q],r,t,j,n,l;
      cov('op:'+o.op);
      switch(o.op){
        case 'draw':n=val(o.n,p,src,ctx);draw(q,n);ctx.drew=n;if(n)log(E.nm(q)+'がカードを'+n+'枚引いた',q);break;
        case 'drawTo':n=Math.max(0,o.n-P.hand.length);draw(p,n);ctx.n=n;if(n)log(E.nm(p)+'がカードを'+n+'枚引いた',p);break;
        case 'dis':n=val(o.n,p,src,ctx);ctx.gone=(ctx.gone||[]).concat(await discard(q,n,null,src,ctx,o.rand));break;
        case 'ev':gainEv(q,val(o.n,p,src,ctx),o.up);break;
        case 'mill':
          n=val(o.n,p,src,ctx);
          if(o.upto)n=+(await choose(p,{opts:Array.from({length:n+1},function(_,k){return k+'枚';}),why:'num',title:'デッキの上からリムーブする枚数を選ぶ'}))[0];
          ctx.gone=(ctx.gone||[]).concat(mill(q,n));break;
        case 'reveal':log(E.nm(1-p)+'が手札を公開：'+O.hand.map(label).join(''),1-p);await E.ask(p,{t:'show',cards:O.hand.slice(),title:'相手の手札'});break;
        case 'toHand':ctx.dest='hand';break;
        case 'toEv':ctx.dest='ev';break;
        case 'toMr':ctx.dest='mr';break;
        case 'nocut':if(G.act)G.act.nocut=1-p;else P.fl.onocut=true;break;
        case 'nohira':if(G.act)G.act.nohira=1-p;break;
        case 'nogain':if(G.act)G.act.nogain=true;break;
        case 'nogainR':if(G.reason)G.reason.nogain=true;break;
        case 'mustguard':if(G.act)G.act.mustguard=true;break;
        case 'nullcut':if(ctx.cut)ctx.cut.nulled=true;break;
        case 'negate':ctx.negate=true;break;
        case 'win':win(p,label(src)+'の効果');break;
        case 'ban':(o.k||[]).forEach(function(k){Q.fl.ban[k]=true;});break;
        case 'pflag':if(o.f==='allTr')P.fl.allTr=o.tr;else P.fl[o.f]=true;break;
        case 'if':if(cond1(o.c,p,src,ctx))await run(o.then,p,src,ctx);else if(o.els)await run(o.els,p,src,ctx);break;
        case 'may':
          if(o.cost){
            if(canPayAll(o.cost,q,src)&&await yes(q,{c:src,why:'may',op:o,by:p,title:label(src)+'：「'+E.costText(o.cost)+'」を行いますか？'+(o.then&&o.then.length?'（そうした場合：'+E.text(o.then)+'）':'')})){
              await payAll(o.cost,q,src,ctx);await run(o.then,p,src,ctx);}
            else if(o.els)await run(o.els,p,src,ctx);
          }else if(await yes(q,{c:src,why:'may',op:o,by:p,title:label(src)+'：'+E.text(o.act)+(o.then&&o.then.length?'（そうした場合：'+E.text(o.then)+'）':'')+' を行いますか？'})){
            await run(o.act,p,src,ctx);await run(o.then,p,src,ctx);}
          else if(o.els)await run(o.els,p,src,ctx);
          break;
        case 'choose':
          l=o.opts.filter(function(x){return !x.c||cond1(x.c,p,src,ctx);});
          t=o.all&&cond1(o.all,p,src,ctx);
          if(!t&&o.allcost&&canPayAll(o.allcost,p,src)&&await yes(p,{c:src,why:'allcost',op:o,title:label(src)+'：「'+E.costText(o.allcost)+'」を行って、すべての効果を行いますか？'})){await payAll(o.allcost,p,src,ctx);t=true;}
          if(t)r=l.map(function(_,k){return k;});
          else{n=val(o.n,p,src,ctx);r=n>0?await choose(p,{opts:l.map(function(x){return E.text(x.ops);}),ops:l.map(function(x){return x.ops;}),min:o.upto?0:n,max:n,c:src,why:'opt',title:label(src)+'：行う効果を選ぶ'}):[];}
          for(j=0;j<r.length;j++)await run(l[r[j]].ops,p,src,ctx);
          break;
        case 'sel':
          r=await select(o,p,src,ctx);
          if(r.length&&o.v&&o.v.length)log(r.map(function(c){return c.dn?'裏向きのカード':label(c);}).join('')+' → '+o.v.map(vn).join('・'),p);
          r=o.v&&o.v.length?await applyAll(r,o.v,p,src,ctx):r;
          if(o.as_)ctx[o.as_]=r;else ctx.that=o.add?(ctx.that||[]).concat(r):r;
          break;
        case 'all':
          r=both().filter(function(c){return E.match(c,o.F,p,src,ctx);});
          ctx.that=await applyAll(r,o.v,p,src,ctx);break;
        case 'do':
          r=(o.t==='me'&&o.v.some(function(v){return v.v==='field';})?[src]:refs(o.t,src,ctx)).slice();
          if(o.t==='self'&&!r.length)break;
          await applyAll(r,o.v,p,src,ctx);break;
        case 'top':
          n=val(o.n,p,src,ctx);ctx.lookP=q;
          ctx.look=o.btm?Q.deck.slice(-n):Q.deck.slice(0,n);ctx.that=ctx.look.slice();
          if(o.up){ctx.shown=ctx.look.slice();log(E.nm(q)+'がデッキの'+(o.btm?'下':'上')+'から公開：'+ctx.look.map(label).join(''),q);}
          t=ops[i+1];
          if(ctx.look.length&&!(t&&(t.op==='from'||t.op==='rest'&&t.to==='choose')))await E.ask(p,{t:'show',cards:ctx.look.slice(),title:'デッキの'+(o.btm?'下':'上')+'のカード'});
          break;
        case 'from':
          t=o.who==='opp'?1-p:p;l=o.g||[{F:o.F,n:o.n}];r=[];
          for(j=0;j<l.length;j++){
            var cs=(ctx.look||[]).filter(function(c){return r.indexOf(c)<0&&E.match(c,l[j].F||{},p,src,ctx)&&(o.to!=='field'||D(c).y==='C')&&(!o.d||!r.length||distinct(r.concat([c]),o.d)>r.length);});
            n=val(l[j].n,p,src,ctx);
            r=r.concat(chosen(await E.ask(t,{t:'pick',cards:cs,all:(ctx.look||[]).slice(),min:o.must?Math.min(n,cs.length):0,max:n,why:o.to==='rem'?'discard':o.to==='field'?'summon':'take',by:p,
              title:label(src)+'：'+{hand:'手札に加える',field:'登場させる',rem:'リムーブする',hold:'選ぶ'}[o.to]+'カードを'+n+'枚'+(o.must?'':'まで')+'選ぶ'}),cs,n));}
          ctx.look=(ctx.look||[]).filter(function(c){return r.indexOf(c)<0;});
          for(j=0;j<r.length;j++){
            if(o.to==='field')await enter(p,r[j],o.sl?1:0,howOf(p,src));
            else if(o.to!=='hold'){move(r[j],o.to);log(E.nm(r[j].o)+'が'+(o.up||o.to==='rem'?label(r[j]):'カード')+'を'+(o.to==='hand'?'手札に加えた':'リムーブした'),p);}}
          if(o.to==='rem')ctx.gone=(ctx.gone||[]).concat(r);
          ctx.that=r;break;
        case 'rest':
          l=(ctx.look||[]).filter(function(c){var f=E.find(c.u);return f&&f.z==='deck';});t=ctx.lookP==null?p:ctx.lookP;
          if(o.to==='choose'){
            for(j=0;j<l.length;j++){
              n=(await choose(p,{opts:['デッキの上に移す','デッキの下に移す'],c:l[j],why:'topbottom',mine:true,title:label(l[j])+'をどちらに移しますか？'}))[0];
              move(l[j],n?'bottom':'top');}
          }else if(o.to==='bottom'){
            if(o.sh)shuffle(l);
            else if(l.length>1){
              r=chosen(await E.ask(p,{t:'sort',cards:l,title:'デッキの下に移す順番を選ぶ（先に選んだものが上）'}),l,l.length);
              if(r.length===l.length)l=r;}
            l.forEach(function(c){move(c,'bottom');});
          }else{l.forEach(function(c){move(c,o.to);});if(l.length)log('残りの'+l.length+'枚をリムーブ：'+l.map(label).join(''),p);}
          ctx.rest=l;ctx.look=[];break;
        case 'dig':
          l=[];t=null;
          for(j=0;j<P.deck.length;j++){l.push(P.deck[j]);if(E.match(P.deck[j],o.F,p,src,ctx)){t=P.deck[j];break;}}
          log(E.nm(p)+'がデッキを'+l.length+'枚公開'+(t?'：'+label(t)+'を'+(o.to==='field'?'登場させる':'手札に加える'):'（見つからなかった）'),p);
          ctx.shown=l;ctx.that=t?[t]:[];
          if(t){if(o.to==='field')await enter(p,t,0,howOf(p,src));else move(t,'hand');}
          shuffle(P.deck);break;
        case 'digrem': // 相手は同じ名のキャラが出るか、指定の枚数まで公開してリムーブ
          l=[];t=ctx.that&&ctx.that[0];
          for(j=0;j<O.deck.length&&j<o.max;j++){l.push(O.deck[j]);if(t&&D(O.deck[j]).y==='C'&&E.names(O.deck[j]).some(has(E.names(t))))break;}
          l.forEach(function(c){O.deck.splice(O.deck.indexOf(c),1);O.rem.push(fresh(c));});
          log(E.nm(1-p)+'のデッキの上から'+l.length+'枚をリムーブ',1-p);refresh(1-p);break;
        case 'inv': // 捜査
          n=Math.min(val(o.n,p,src,ctx),O.deck.length);l=O.deck.slice(0,n);
          log(E.nm(p)+'が捜査'+n+'：'+l.map(label).join('')+' が発見された',p);
          if(l.length>1){r=chosen(await E.ask(1-p,{t:'sort',cards:l,title:'捜査で公開されたカードをデッキの下に移す順番を選ぶ'}),l,l.length);if(r.length===l.length)l=r;}
          else if(l.length)await E.ask(p,{t:'show',cards:l,title:'捜査で発見されたカード'});
          l.forEach(function(c){O.deck.splice(O.deck.indexOf(c),1);O.deck.push(c);});
          ctx.rev=l;break;
        case 'name':
          l=o.opts||allNames(p);
          if(o.may)l=['指定しない'].concat(l);
          t=l[(await choose(p,{opts:l,why:'name',c:src,chars:o.chars,title:label(src)+'：カード名を1つ指定する'}))[0]];
          ctx.name=o.may&&t==='指定しない'?null:t;if(ctx.name)log(E.nm(p)+'が名［'+ctx.name+'］を指定',p);break;
        case 'trait':
          l={};both().concat(P.deck,O.deck,P.rem,O.rem).forEach(function(c){D(c).tr.forEach(function(x){l[x]=(l[x]||0)+(c.o===p?0:1);});});
          l=Object.keys(l).sort(function(a,b){return l[b]-l[a];});
          ctx.trait=l[(await choose(p,{opts:l,why:'name',c:src,title:label(src)+'：特徴を1つ指定する'}))[0]];log(E.nm(p)+'が特［'+ctx.trait+'］を指定',p);break;
        case 'janken':ctx.jk=rnd()<0.5?1:0;log('じゃんけん：'+E.nm(ctx.jk?p:1-p)+'の勝ち',p);break;
        case 'btmHand':if(P.deck.length){t=P.deck.pop();P.hand.push(t);refresh(p);}break;
        case 'fileHand':fileHand(p,o.n);break;
        case 'fileRem':for(j=0;j<o.n&&P.file.length;j++)P.rem.push(fresh(P.file.pop()));break;
        case 'fileAdd':for(j=0;j<o.n;j++)P.file.push(takeTop(p));break;
        case 'ofile':if(O.file.length){t=O.file.pop();O.rem.push(fresh(t));ctx.gone=(ctx.gone||[]).concat([t]);log(E.nm(1-p)+'のFILEから'+label(t)+'をリムーブ',1-p);O.file.push(takeTop(1-p));}break;
        case 'ofileUp':if(O.file.length){t=O.file[O.file.length-1];t.up=true;log(E.nm(1-p)+'のFILEの上：'+label(t),1-p);}break;
        case 'evTop':
          t=Q.ev[Q.ev.length-1];if(!t)break;
          if(o.do==='up'){t.up=true;log(E.nm(q)+'の証拠の上を表向きにした：'+label(t),q);}
          else if(o.do==='see')await E.ask(p,{t:'show',cards:[t],title:'証拠の上のカード'});
          else{Q.ev.pop();Q.rem.push(fresh(t));log(E.nm(q)+'の証拠の上をリムーブ：'+label(t),q);watch('evrem',t,q,{});}
          break;
        case 'evAllUp':P.ev.forEach(function(e){e.up=true;});break;
        case 'remDeck':l=Q.rem.slice();l.forEach(function(c){pull(c);Q.deck.push(c);});shuffle(Q.deck);log(E.nm(q)+'がリムーブエリアのカードをすべてデッキに戻した',q);break;
        case 'shuffle':shuffle(P.deck);break;
        case 'selfIn':if(o.tf){src.tf=src.tf||{};src.tf.keep=o.tf;}await enter(p,src,o.sl?1:0,howOf(p,src));if(E.find(src.u))ctx.placed=true;break;
        case 'unsetSelf':await unsetCard(src,'rem');break;
        case 'fight':
          t=ctx.that&&ctx.that[0];r=src;
          if(o.F){r=(await pick(p,{cards:P.field.filter(function(c){return E.match(c,o.F,p,src,ctx);}),min:1,max:1,why:'fighter',title:'コンタクトさせる自分のキャラを選ぶ'}))[0];}
          if(t&&r&&onField(t)&&onField(r))await contact(p,r,t,{});
          break;
        case 'under':
          l=(ctx.that||[]).filter(function(c){return !onField(c);});if(!l.length)break;
          t=(await pick(p,{cards:P.field.filter(function(c){return E.match(c,o.F,p,src,ctx);}),min:1,max:1,why:'host',title:'下に重ねる先のキャラを選ぶ'}))[0];
          if(t)l.forEach(function(c){pull(c);fresh(c);t.und.push(c);});else ctx.that=[];
          break;
        case 'delay':G.delayed.push({ev:o.ev,p:p,src:src.u,k:src.k,F:o.F,ops:o.ops,n:G.n,once:o.once,who:o.who});break;
        case 'hira':
          l=refs(o.of,src,ctx).filter(function(e){return P.ev.indexOf(e)>=0&&e.up&&E.match(e,o.F||{},p,src,ctx)&&abs(e).some(function(a){return a.on==='hirameki';});});
          if(o.n&&l.length>o.n)l=await pick(p,{cards:l,min:0,max:o.n,why:'take',title:'【ヒラメキ】を発動させるカードを選ぶ'});
          for(j=0;j<l.length;j++)await hirameki(p,l[j],ctx);
          break;
        case 'trig':
          l=refs(o.of,src,ctx);
          for(j=0;j<l.length;j++){
            r=(D(l[j]).ab||[]).filter(function(a){return a.on===o.on;});
            for(n=0;n<r.length;n++)if(await yes(p,{c:l[j],why:'hirameki',a:r[n],title:label(l[j])+'の【'+E.abName(r[n])+'】の効果を発動しますか？（'+E.text(r[n].ops)+'）'}))await run(r[n].ops,p,l[j],{how:{}});}
          break;
        case 'moveSet':
          l=onField(src)?src.set.filter(function(s){return s.dn;}):[];
          r=P.field.filter(function(c){return c!==src&&E.match(c,o.F,p,src,ctx);});
          if(!l.length||!r.length)break;
          t=(await pick(p,{cards:r,min:0,max:1,why:'host',title:label(src)+'：裏向きのカードを移す先のキャラを選ぶ'}))[0];
          if(t){src.set.splice(src.set.indexOf(l[0]),1);t.set.push(l[0]);log(label(src)+'の裏向きのカードを'+label(t)+'に移した',p);selfFire('gotset',t,p,{target:l[0],that:[l[0]]});}
          break;
        case 'setHand':t=onField(src)&&src.set.find(function(s){return s.dn;});if(t)await unsetCard(t,'hand');break;
        case 'setToMr':t=onField(src)&&src.set.find(function(s){return D(s).id===o.id;});if(t){src.set.splice(src.set.indexOf(t),1);fresh(t);toMr(t);log(label(t)+'をパートナーエリアに移した',p);}else ctx.failed=true;break;
        case 'sp':await special(o,p,src,ctx);break;
      }
      refresh(0);refresh(1);
    }
  }
  async function special(o,p,src,ctx){
    var P=G.p[p],O=G.p[1-p],t,l;
    switch(o.f){
      case 'f0447': // 公開したカードがリムーブされたキャラと同じ特徴なら手札、ちがえばデッキの下
        t=P.deck[0];if(!t)break;
        l=(ctx.that||[]).some(function(c){return D(c).tr.some(has(D(t).tr));});
        log(E.nm(p)+'がデッキの上を公開：'+label(t)+(l?' → 手札':' → デッキの下'),p);
        move(t,l?'hand':'bottom');break;
      case 'f0539':
        t=P.deck[0];if(!t)break;
        log(E.nm(p)+'がデッキの上を公開：'+label(t),p);
        if(E.match(t,{nm:['服部平次','遠山和葉']},p,src)&&await yes(p,{c:t,why:'take',title:label(t)+'を手札に加えますか？（加えない場合は裏向きでセット）'})){move(t,'hand');break;}
        if(onField(src)){P.deck.shift();t.dn=true;src.set.push(t);selfFire('gotset',src,p,{target:t,that:[t]});}
        break;
      case 'oppPartner':O.partner.st=0;O.partner.inFile=false;log(E.nm(1-p)+'のパートナーがアクティブになった',1-p);break;
      case 'f1261': // 選んだキャラとIDのちがうカードを捨てたら、さらに1枚
        t=ctx.that&&ctx.that[0];if(!t)break;
        l=await discard(1-p,1,null,null,ctx);
        if(l.length&&D(l[0]).id!==D(t).id)await discard(1-p,1,null,null,ctx);
        break;
    }
  }

  // ---- 文章 ----
  var VN={rem:'リムーブ',hand:'手札に移す',bottom:'デッキの下に移す',top:'デッキの上に移す',topbottom:'デッキの上か下に移す',sleep:'スリープ',stun:'スタン',act:'アクティブ',field:'登場',
    toev:'証拠にする',mr:'パートナーエリアに移す',neg:'元の能力を無効',up:'表向きにする',down:'裏向きにする',und:'下に重ねる',setme:'裏向きでセット',setmeup:'セット',setev:'このカードをセット',use:'使用',
    tilt:'スリープ（スリープ状態ならスタン）',rename:'名を変える',setto:'キャラにセット',hostme:'その下に重なる',takeUnder:'重なっているカードを移す',filebottom:'FILEの下に置く',retrait:'特徴を変える',flag:'特別な状態にする'};
  var UN={turn:'',oturn:'（相手のターン終了時まで）',action:'（アクション中）',contact:'（コンタクト中）','while':''};
  function num(n){return typeof n==='object'?'X':n;}
  function vn(v){
    switch(v.v){
      case 'mod':return ({ap:'AP',lp:'LP',lv:'レベル'}[v.k])+(typeof v.n==='object'?(v.n.x<0?'－':'＋')+'（数に応じて）':(v.n>0?'＋':'－')+Math.abs(v.n))+(UN[v.u]||'');
      case 'kw':return v.kw+'を与える'+(UN[v.u]||'');
      case 'nokw':return v.kw+'を失わせる';
      case 'ab':return '能力を与える'+(UN[v.u]||'');
      case 'set0':return '元の'+({ap:'AP',lp:'LP',lv:'レベル'}[v.k])+'を'+(v.n||0)+'にする';
      case 'setd':return 'デッキの上から裏向きで'+(v.n||1)+'枚セット';
      case 'field':return v.sl?'スリープ状態で登場':'登場';
    }
    return VN[v.v]||v.v;
  }
  var ZN={hand:'手札',rem:'リムーブエリア',ev:'自分の証拠',oev:'相手の証拠',ohand:'相手の手札',orem:'相手のリムーブエリア',mr:'パートナーエリア',omr:'相手のパートナーエリア',set:'セットされているカード',cost:'コストにしたカード',field:''};
  function fn(F){
    if(!F)return 'カード';
    var s='';
    if(F.or)return F.or.map(fn).join('か');
    if(F.side)s+=F.side==='me'?'自分の':'相手の';
    if(F.other)s+='ほかの';
    if(F.st)s+=F.st.map(function(x){return ['アクティブ','スリープ','スタン'][x];}).join('か')+'状態の';
    if(F.lvMax!=null&&F.lvMin!=null&&F.lvMax===F.lvMin)s+='レベル'+F.lvMax+'の';
    else{if(F.lvMax!=null)s+='レベル'+F.lvMax+'以下の';if(F.lvMin!=null)s+='レベル'+F.lvMin+'以上の';}
    if(F.lvFile)s+='FILE枚数以下のレベルの';
    if(F.lvMaxV||F.lvRev)s+='レベルX以下の';
    if(F.apMax!=null)s+='AP'+F.apMax+'以下の';if(F.apMin!=null)s+='AP'+F.apMin+'以上の';if(F.apMaxV)s+='APX以下の';
    if(F.lpMax!=null)s+='LP'+F.lpMax+'以下の';if(F.lpMin!=null)s+='LP'+F.lpMin+'以上の';
    if(F.has)s+='【'+({cutin:'カットイン',hirameki:'ヒラメキ',hensou:'変装',removed:'現場リムーブ時',gale:'疾風',cutap:'カットイン'}[F.has])+'】を持つ';
    if(F.col)s+=F.col.map(function(c){return '【'+c+'】';}).join('か')+'の';
    if(F.tr)s+='特［'+F.tr.join('］か［')+'］の';
    if(F.nm)s+='名［'+F.nm.join('］か［')+'］';
    if(F.nmv)s+='指定した名の';
    if(F.up!=null)s+=F.up?'表向きの':'裏向きの';
    return s+(F.nm?'':F.ty==='C'?'キャラ':F.ty==='E'?'イベント':'カード');
  }
  function selTitle(o,n){
    var z=(o.z||'field').split('+').map(function(x){return ZN[x]||'';}).filter(Boolean).join('か'),v=(o.v||[]).map(vn).join('・');
    return (z?z+'の':'')+(o.g?o.g.map(function(g){return fn(g.F);}).join('と'):fn(o.F))+'を'+(n>=99?'好きな数':n+'枚'+(o.must?'':'まで'))+'選ぶ'+(v?'（'+v+'）':'');
  }
  function t1(o){
    var w=o.who==='opp'||o.who==='相手'?'相手は':'';
    switch(o.op){
      case 'draw':return w+'カードを'+num(o.n)+'枚引く';
      case 'drawTo':return '手札が'+o.n+'枚になるまで引く';
      case 'dis':return w+'手札を'+(o.n>=99?'すべて':num(o.n)+'枚')+'リムーブ';
      case 'ev':return w+'証拠を'+num(o.n)+'つ得る';
      case 'mill':return w+'デッキの上から'+num(o.n)+'枚リムーブ';
      case 'sel':return selTitle(o,typeof o.n==='object'?'X':o.n).replace('選ぶ（','選び、').replace(/）$/,'').replace('X枚','数に応じた枚数');
      case 'all':return 'すべての'+fn(o.F)+'を'+o.v.map(vn).join('・');
      case 'do':return ({self:'このキャラ',that:'そのカード',me:'コンタクト中の自分のキャラ',look:'公開したカード',target:'指定したキャラ',cost:'コストにしたカード'}[o.t]||'')+'を'+o.v.map(vn).join('・');
      case 'if':return '条件を満たせば、'+E.text(o.then)+(o.els?'／満たさなければ、'+E.text(o.els):'');
      case 'may':return (w||'')+(o.cost?E.costText(o.cost):E.text(o.act))+'してもよい'+(o.then&&o.then.length?'。そうした場合、'+E.text(o.then):'')+(o.els?'。そうしなかった場合、'+E.text(o.els):'');
      case 'choose':return '効果を選んで行う';
      case 'top':return w+'デッキの上から'+num(o.n)+'枚'+(o.up?'公開する':'見る');
      case 'from':return 'その中から'+(o.g?o.g.map(function(g){return fn(g.F);}).join('と'):fn(o.F))+'を'+{hand:'手札に加える',field:'登場させる',rem:'リムーブする',hold:'選ぶ'}[o.to];
      case 'rest':return '残りを'+{bottom:'デッキの下へ',rem:'リムーブ',choose:'デッキの上か下へ'}[o.to];
      case 'dig':return fn(o.F)+'が出るまでデッキを公開して'+(o.to==='field'?'登場させる':'手札に加える');
      case 'inv':return '捜査'+num(o.n);
      case 'name':return '名を1つ指定';
      case 'reveal':return '相手は手札を公開';
      case 'toHand':return 'このカードを手札に加える';
      case 'toEv':return 'このカードを表向きで証拠にする';
      case 'toMr':return 'このカードをパートナーエリアに移す';
      case 'nogain':return '相手はこのアクションで証拠を得られない';
      case 'nocut':return '相手はカットインを使えない';
      case 'selfIn':return 'このキャラを登場させる';
      case 'fileHand':return 'FILEの上から'+o.n+'枚手札に加える';
      case 'evTop':return w+'証拠の上を'+{up:'表向きにする',see:'見る',rem:'リムーブ'}[o.do];
      case 'ban':return (o.who==='opp'?'相手は':'自分は')+'このターン'+(o.k||[]).map(function(k){return {hint:'ネクストヒント',cutin:'カットイン',hensou:'変装',event:'イベントの使用'}[k]||k.replace('nm:','名［')+'］の使用';}).join('・')+'ができない';
      case 'negate':return 'それを無効にする';
      case 'nullcut':return 'そのカットインを無効にする';
      case 'fight':return 'コンタクトを発生させる';
      case 'win':return 'ゲームに勝利する';
      case 'remDeck':return w+'リムーブエリアのカードをすべてデッキに戻す';
      case 'delay':return 'あとで：'+E.text(o.ops);
      case 'hira':return 'その【ヒラメキ】を発動させる';
      case 'unsetSelf':return 'このイベントをリムーブ';
      case 'under':return 'キャラの下に重ねる';
    }
    return '特別な効果';
  }
  E.text=function(ops){return (ops||[]).map(t1).join('。')||'（効果なし）';};
  E.costText=function(cs){return (cs||[]).map(function(k){
    var n=typeof k.n==='object'?'X':k.n,f=k.F&&Object.keys(k.F).length?fn(k.F):null;
    switch(k.c){
      case 'sleep':return 'スリープ';case 'stun':return 'スタン';
      case 'remSelf':return 'このカードをリムーブ';case 'bottomSelf':return 'このカードをデッキの下へ';case 'mrSelf':return 'このカードをパートナーエリアへ';
      case 'discard':return '手札'+(f?'の'+f:'')+'を'+n+'枚リムーブ';
      case 'discardTo':return '手札が'+n+'枚になるまでリムーブ';
      case 'show':return '手札の'+(f||'カード')+'を'+(n>=99?'好きな数':n+'枚')+'公開';
      case 'showTop':return '手札の'+(f||'カード')+'を公開してデッキの上へ';
      case 'showUnder':return '手札の'+(f||'カード')+'を公開してキャラの下に重ねる';
      case 'mill':return 'デッキの上から'+(n>=999?'すべて':n+'枚')+'リムーブ';
      case 'fileRem':return 'FILEの上から'+n+'枚リムーブ';case 'fileHand':return 'FILEの上から'+n+'枚手札に加える';
      case 'sleepP':return 'パートナーをスリープ';
      case 'flip':return '裏向きの証拠を'+n+'つ'+(k.more?'以上':'')+'表向きにする';
      case 'lpDown':return 'LP－'+n;
      case 'undRem':return '下に重なっているカードを'+n+'枚リムーブ';
      case 'remBottom':return 'リムーブエリアの'+(f||'カード')+'を'+n+'枚デッキの下へ';
      case 'mrRem':return 'パートナーエリアの'+(f||'カード')+'を'+n+'枚リムーブ';
      case 'sleepF':return (f||'キャラ')+'を'+n+'枚スリープ';case 'stunF':return (f||'キャラ')+'を'+n+'枚スタン';
      case 'bottomF':return (f||'キャラ')+'を'+n+'枚デッキの下へ';case 'remF':return (f||'キャラ')+'を'+n+'枚リムーブ';
      case 'handF':return (f||'キャラ')+'を'+n+'枚手札に移す';case 'undF':return (f||'キャラ')+'を'+n+'枚このキャラの下に重ねる';
      case 'evHand':return '自分の証拠を上から'+n+'つ手札に加える';case 'giveEv':return '相手に証拠を'+n+'つ与える';
      case 'unset':return 'セットされているカードを'+n+'枚リムーブ';
      case 'or':return k.alts.map(function(a){return E.costText(a);}).join(' か ');
    }
    return 'コスト';}).join('、')||'なし';};

  // ---- できる行動 ----
  E.colorOk=function(p,c){return D(c).c.split('').every(has(CARDS[G.p[p].kase.k].c));};
  E.handLv=function(p,c){ // 手札にあるときのレベル
    var d=D(c),v=d.l||0,set=null;
    (d.ab||[]).forEach(function(a){
      if(a.on!=='static'||a.handlv==null&&a.handlvset==null||!E.cond(a.cs,p,c))return;
      if(a.handlvset!=null)set=a.handlvset;else v+=val(a.handlv,p,c,{});});
    if(set!=null)v=set;
    pstat(p,'handaura').forEach(function(x){if(E.match(c,x.a.handaura,p,x.c))v+=x.a.n;});
    return Math.max(0,v);};
  E.canUse=function(p,c,hint){ // レベル・色・使用条件
    var d=D(c),P=G.p[p],ab=d.ab||[];
    if(d.y!=='C'&&d.y!=='E')return false;
    if(d.y==='E'&&P.fl.ban.event)return false;
    if(d.nm.some(function(n){return P.fl.ban['nm:'+n];}))return false;
    if(E.handLv(p,c)>E.fileCount(p))return false;
    if(!E.colorOk(p,c)&&!ab.some(function(a){return a.on==='static'&&a.anycolor&&(!a.hint||hint)&&E.cond(a.cs,p,c);}))return false;
    if(ab.some(function(a){return a.on==='useif'&&!cond1(a.c,p,c,{});}))return false;
    if(d.y==='C'&&pstat(p,'onlyTr').some(function(x){return d.tr.indexOf(x.a.onlyTr)<0;}))return false;
    return true;
  };
  E.canReason=function(p,c){return c.st===0&&(!E.sick(c)||E.kws(c).indexOf('迅速')>=0)&&!E.flag(c,'noReason');};
  E.targets=function(p,c){
    var O=G.p[1-p],prot=pstat(1-p,'protect'),hit=[],fs=[],l,ta,k;
    eachStatic(c,function(a){if(a.hit)hit.push(a.hit);if(a.kw&&a.kwF)fs.push(a.kwF);});
    var any=E.flag(c,'hitActive'),h6=E.flag(c,'hitActive6'),h7=E.flag(c,'hitActive7');
    l=O.field.filter(function(t){
      if(!(t.st>0||any||h6&&E.lv(t)>=6||h7&&E.lv(t)>=7||hit.some(function(F){return E.match(t,F,p,c);})))return false;
      if(E.flag(t,'untarget'))return false;
      return !prot.some(function(x){return E.match(t,x.a.protect,1-p,x.c);});});
    ta=l.filter(function(t){return E.flag(t,'taunt');});if(ta.length)l=ta;
    if(E.sick(c)){ // 登場したターンは、相手を限った突撃ならその相手だけ
      k=E.kws(c);
      if(k.indexOf('迅速')<0&&k.indexOf('突撃')<0&&k.indexOf('突撃［キャラ］')<0)l=l.filter(function(t){return fs.some(function(F){return E.match(t,F,p,c);});});}
    return l;
  };
  E.canAct=function(p,c,kind){
    if(c.st!==0||E.flag(c,'noAct'))return false;
    var k=E.kws(c),t=E.targets(p,c);
    if(kind!=='case')return t.length>0;
    if(E.sick(c)&&k.indexOf('迅速')<0&&k.indexOf('突撃')<0&&k.indexOf('突撃［事件］')<0)return false;
    if(t.some(function(x){return E.flag(x,'taunt');}))return false;
    return G.p[1-p].ev.length>0&&!E.flag(c,'noCase');
  };
  E.declares=function(p){ // 使える宣言能力
    var P=G.p[p],r=[];
    function add(c,z){abs(c).forEach(function(a,i){
      if(a.on!=='declare')return;
      if(z==='mr'?!a.pa:z==='hand'||z==='evfile'?a.zone!==z:z==='field'&&a.zone)return;
      if(!E.cond(a.cs,p,c,{})||!usable(a,c))return;
      if(canPayAll(a.cost,p,c)){r.push({c:c,i:i,a:a});return;}
      if(z!=='field')return;
      pstat(p,'altcost').forEach(function(x){if(x.c!==c&&onField(x.c)&&E.match(c,x.a.altcost,p,x.c))r.push({c:c,i:i,a:a,alt:x.c});});});}
    P.field.forEach(function(c){add(c,'field');});
    P.mr.forEach(function(c){add(c,'mr');});
    add(P.kase,'kase');
    P.hand.forEach(function(c){add(c,'hand');});
    P.ev.concat(P.file).forEach(function(c){if(c.up)add(c,'evfile');});
    return r;
  };
  E.canSolve=function(p){var P=G.p[p],l=E.caseLevel(p);return P.solved&&P.partner.st===0&&!P.partner.inFile&&l>0&&P.ev.length>=l&&!pflag(p,'noSolve');};

  // ---- 行動 ----
  async function useCard(p,c,opt){
    opt=opt||{};
    var P=G.p[p],ctx={usedby:opt.usedby},ab,i,prev;
    if(D(c).y==='C'){
      if(!await enter(p,c,0,opt.usedby?howOf(p,opt.usedby):null,opt.hint?'（ネクストヒント）':''))return false;
      if(opt.hint)watch('hintuse',c,p,{});
      return true;}
    log(E.nm(p)+'がイベント'+label(c)+'を使用',p);pull(c);fresh(c);
    ab=(D(c).ab||[]).filter(function(a){return a.on==='event';});
    prev=G.using;G.using=c;E.onChange();
    for(i=0;i<ab.length;i++){
      if(!E.cond(ab[i].cs,p,c,ctx)){log('条件を満たさないため効果なし',p);continue;}
      await resolve({p:p,c:c,a:ab[i],ctx:ctx});}
    G.using=prev;
    if(!E.find(c.u)){
      if(ctx.dest==='ev'){c.up=true;P.ev.push(c);}
      else if(ctx.dest==='mr'){toMr(c);log(label(c)+'をパートナーエリアに置いた',p);}
      else (ctx.dest==='hand'?P.hand:P.rem).push(c);}
    watch('evuse',c,p,{});
    if(opt.hint)watch('hintuse',c,p,{});
    return true;
  }
  function clear(u){
    G.p.forEach(function(P){P.field.concat(P.mr).forEach(function(c){c.mods=c.mods.filter(function(m){return m.u!==u;});});});
  }
  async function reason(p,c){
    var o=1-p,isP=c===G.p[p].partner,minus=0,ms,i,l;
    var lpNow=function(){return isP?D(c).lp:E.lp(c);};
    G.reason={nogain:false};
    if(isP)c.st=1;else sleepCard(c);
    log(E.nm(p)+'の'+label(c)+'が推理',p);
    if(!isP){selfFire('reason',c,p,{});watch('reason',c,p,{});}
    await flush();
    ms=G.p[o].field.filter(function(x){return x.st===0&&E.mis(x)>0;});
    l=await pick(o,{cards:ms,min:0,max:ms.length,why:'mis',lp:lpNow(),title:label(c)+'（LP'+lpNow()+'）の推理にミスリードするキャラを選ぶ'});
    for(i=0;i<l.length;i++){
      minus+=E.mis(l[i]);sleepCard(l[i]);log(E.nm(o)+'の'+label(l[i])+'がミスリード',o);
      selfFire('mislead',l[i],o,{});watch('mislead',l[i],o,{});}
    await flush();
    var lp=lpNow()-minus;
    if(G.reason.nogain)log('この推理では証拠を得ない',p);
    else if(lp>0&&(isP||onField(c)||true))gainEv(p,lp);
    else log('証拠は得られなかった',p);
    G.reason=null;
    await flush();
  }
  async function action(p,c,target){
    var o=1-p,kase=!target,g=null,gs,must,l;
    var gone=function(){return !onField(c)||!kase&&!onField(target);};
    G.act={c:c.u,t:target?target.u:null,p:p};
    sleepCard(c);c.tf.acted=G.n;c.tf[kase?'actcase':'actchar']=G.n;
    log(E.nm(p)+'の'+label(c)+'がアクション → '+(kase?'相手の事件':label(target)),p);
    var ctx=target?{target:target}:{};
    selfFire('act',c,p,ctx);selfFire(kase?'actcase':'actchar',c,p,ctx);
    watch('act',c,p,ctx);watch(kase?'actcase':'actchar',c,p,ctx);
    if(target){selfFire('targeted',target,o,{target:c});watch('targeted',target,o,{target:c});}
    await flush();
    if(!gone()){
      gs=E.kws(c).indexOf('ブレット')>=0?[]:G.p[o].field.filter(function(x){return x!==target&&(x.st===0||x.st===1&&E.flag(x,'guardSleep'))&&!E.flag(x,'noGuard');});
      l=gs.filter(function(x){return E.flag(x,'mustGuard')||E.flag(x,'mustGuardK')&&E.names(c).indexOf('京極真')>=0;});
      must=l.length>0||G.act.mustguard&&gs.length>0;
      if(l.length)gs=l;
      g=(await pick(o,{cards:gs,min:must?1:0,max:1,why:'guard',by:c,target:target||null,title:label(c)+'（AP'+E.ap(c)+'）が'+(kase?'事件':label(target))+'にアクション。'+(must?'ガードするキャラを選ぶ（必ずガード）':'ガードしますか？')}))[0];
      if(g){
        sleepCard(g);c.tf.guarded=G.n;log(E.nm(o)+'の'+label(g)+'がガード',o);
        selfFire('guard',g,o,{target:c});watch('guard',g,o,{target:c});selfFire('guarded',c,p,{target:g});
        await flush();}
      if(!gone()&&!(g&&!onField(g))){
        if(g||!kase)await contact(p,c,g||target,{});else await steal(p,c);}
    }
    if(onField(c)){selfFire('actend',c,p,{});await flush();}
    clear('action');G.act=null;
  }
  async function steal(p,c){
    var o=1-p,O=G.p[o],e=O.ev.pop(),hx={hira:true},hs,i;
    if(e){
      delete e.up;
      log(E.nm(o)+'の証拠'+label(e)+'がリムーブされた',o);
      watch('evrem',e,o,{});
      G.using=e;E.onChange();
      if(!(G.act&&G.act.nohira===o)&&!pflag(p,'oNoHira')){
        hs=(D(e).ab||[]).filter(function(a){return a.on==='hirameki'&&E.cond(a.cs,o,e,{});});
        for(i=0;i<hs.length;i++)if(await yes(o,{c:e,why:'hirameki',a:hs[i],title:label(e)+'の【ヒラメキ】を発動しますか？（'+E.text(hs[i].ops)+'）'}))await resolve({p:o,c:e,a:hs[i],ctx:hx});
      }
      G.using=null;
      if(!E.find(e.u)){fresh(e);if(hx.dest==='ev')e.up=true;if(hx.dest==='mr')toMr(e);else (hx.dest==='hand'?O.hand:hx.dest==='ev'?O.ev:O.rem).push(e);}
      await flush();
    }
    if(G.act&&G.act.nogain)log(E.nm(p)+'はこのアクションで証拠を得られない',p);
    else{
      gainEv(p,1);
      if(onField(c))selfFire('gain',c,p,{});
      watch('gain',c,p,{});}
    await flush();
  }
  E.cutins=function(p,me){ // コンタクト中に手札から使えるもの
    var r=[],hc=pstat(p,'handcut');
    G.p[p].hand.forEach(function(h){
      var l=(D(h).ab||[]).slice();
      hc.forEach(function(x){if(E.match(h,x.a.handcut,p,x.c))l=l.concat(x.a.ab);});
      l.forEach(function(a,i){if((a.on==='cutin'||a.on==='hensou')&&E.cond(a.cs,p,h,{me:me}))r.push({u:h.u,i:i,c:h,a:a});});});
    return r;};
  async function contact(p,a,b,ctx){
    var sides=[],acted={},f,seq,i,prevC=G.contact;sides[p]=a;sides[1-p]=b;
    var alive=function(){return onField(sides[0])&&onField(sides[1]);};
    log('コンタクト：'+label(a)+' AP'+E.ap(a)+' 対 '+label(b)+' AP'+E.ap(b),p);
    G.contact=[a.u,b.u];
    selfFire('contact',a,p,{target:b});selfFire('contact',b,1-p,{target:a});
    watch('contact',a,p,{target:b});watch('contact',b,1-p,{target:a});
    await flush();
    f=alive()&&E.ap(sides[p])<E.ap(sides[1-p])?p:1-p;seq=[f,1-f];
    for(i=0;i<seq.length&&alive();i++){
      var q=seq[i],Q=G.p[q],me=sides[q];
      var os=E.cutins(q,me).filter(function(x){
        if(x.a.on==='hensou')return !Q.fl.ban.hensou;
        return !(G.act&&G.act.nocut===q)&&!G.p[1-q].fl.onocut&&!pflag(1-q,'oNoCut')&&!Q.fl.ban.cutin&&!E.flag(me,'noOwnCut');});
      if(!os.length)continue;
      var r=await E.ask(q,{t:'cutin',opts:os,me:me,foe:sides[1-q],atk:q===p}),x=r&&os.find(function(y){return y.u===r.u&&y.i===r.i;});
      if(!x)continue;
      acted[q]=1;
      if(x.a.on==='cutin'){
        var cut={nulled:false};
        pull(x.c);fresh(x.c);Q.rem.push(x.c);G.using=x.c;
        log(E.nm(q)+'が'+label(x.c)+'を【カットイン】',q);
        watch('cutin',x.c,q,{cut:cut,me:me});
        await flush();
        if(cut.nulled)log('【カットイン】は無効になった',q);
        else if(onField(me))await resolve({p:q,c:x.c,a:x.a,ctx:{me:me}});
        G.using=null;
        if(!E.find(x.c.u))Q.rem.push(fresh(x.c));
        if(!cut.nulled&&onField(me)){selfFire('cutused',me,q,{target:x.c,that:[x.c]});watch('cutused',me,q,{target:x.c});}
      }else{
        var old=me,nw=x.c,sw,st;
        pull(nw);
        ['st','et','mods','set','und','tf'].forEach(function(k){nw[k]=old[k];});
        Q.field[Q.field.indexOf(old)]=nw;
        old.mods=[];old.set=[];old.und=[];fresh(old);
        sides[q]=nw;G.contact=[sides[p].u,sides[1-p].u];
        if(G.act&&G.act.c===old.u)G.act.c=nw.u;if(G.act&&G.act.t===old.u)G.act.t=nw.u;
        log(E.nm(q)+'の'+label(old)+'が'+label(nw)+'に変装',q);
        sw=(D(old).ab||[]).find(function(y){return y.on==='swapout'&&E.match(nw,y.tF||{},q,old)&&E.cond(y.cs,q,old,{});});
        st=sw&&await yes(q,{c:old,why:'swapout',a:sw,title:label(old)+'をデッキの下に移す代わりにリムーブしますか？（そうした場合：'+E.text(sw.ops)+'）'});
        if(D(old).mr&&G.turn!==q)toMr(old);
        else if(st){Q.rem.push(old);queue.push({p:q,c:old,a:sw,ctx:{}});}
        else Q.deck.push(old);
        (D(old).ab||[]).forEach(function(y){if(y.on==='swapped'&&E.match(nw,y.tF||{},q,old)&&E.cond(y.cs,q,old,{}))queue.push({p:q,c:old,a:y,ctx:{that:[nw]}});});
        if(!pflag(1-q,'oNoHenso'))selfFire('henso',nw,q,{old:old});
        watch('henso',nw,q,{old:old});watch('hensou',nw,q,{});
      }
      await flush();
      if(i===1&&!acted[f])seq.push(f);
    }
    if(alive()){
      var w=sides[p],d=sides[1-p],x1=E.ap(w),x2=E.ap(d);
      if(x1>=x2){
        if(E.flag(d,'ckproof'))log('AP'+x1+' 対 '+x2+'：'+label(d)+'はこのコンタクトではリムーブされない',p);
        else{
          log('AP'+x1+' 対 '+x2+'：'+label(d)+'をリムーブ',p);
          if(await leaveField(d,'rem',{p:p,rm:'contact'})){w.tf.ckill=G.n;selfFire('ckill',w,p,{target:d});watch('ckill',w,p,{target:d});}}
      }else log('AP'+x1+' 対 '+x2+'：何も起きない',p);
    }
    G.contact=prevC;clear('contact');await flush();
  }
  async function perform(p,m){
    var P=G.p[p],f=m.u!=null?E.find(m.u):null,c=f&&f.c,mine=f&&f.p===p,t,r,us,n,ctx;
    switch(m.t){
      case 'use':if(!mine||f.z!=='hand'||P.used||P.hinted||!E.canUse(p,c))return;P.used=true;await useCard(p,c);break;
      case 'hint':
        if(!P.file.length||P.fl.ban.hint)return;
        P.hinted=true;t=P.file.pop();delete t.up;P.hand.push(t);log(E.nm(p)+'がネクストヒント',p);E.onChange();
        us=P.hand.filter(function(h){return E.canUse(p,h,true);});
        r=await E.ask(p,{t:'pick',cards:us,all:P.hand.slice(),min:0,max:1,why:'use',got:t.u,title:'ネクストヒント：'+label(t)+'を手札に加えた。使うカードを1枚選ぶ（使わなくてもよい）'});
        t=chosen(r,us,1)[0];if(t)await useCard(p,t,{hint:true});
        break;
      case 'assist':
        if(P.partner.st!==0||P.partner.inFile)return;
        P.partner.st=1;P.partner.inFile=true;log(E.nm(p)+'がアシスト（FILE '+E.fileCount(p)+'枚）',p);
        if(!P.solved&&E.fileCount(p)>=7){P.solved=true;log(E.nm(p)+'の事件が解決編になった',p);selfFire('solved',P.kase,p,{});}
        break;
      case 'solve':if(!E.canSolve(p))return;P.partner.st=1;win(p,'事件解決');break;
      case 'reason':
        if(m.partner){if(P.partner.st!==0||P.partner.inFile)return;await reason(p,P.partner);}
        else{if(!mine||f.z!=='field'||!E.canReason(p,c))return;await reason(p,c);}
        break;
      case 'act':
        t=m.target!=null?E.find(m.target):null;
        if(!mine||f.z!=='field'||!E.canAct(p,c,t?'char':'case')||t&&E.targets(p,c).indexOf(t.c)<0)return;
        await action(p,c,t?t.c:null);break;
      case 'declare':
        t=E.declares(p).find(function(x){return x.c.u===m.u&&x.i===m.i&&(x.alt?x.alt.u:null)===(m.alt==null?null:m.alt);});if(!t)return;
        n=markUse(t.a,t.c);ctx={cost:[],gone:[],usedn:n};
        log(E.nm(p)+'が'+label(t.c)+'の【宣言】を使用'+(t.a.cost&&t.a.cost.length&&!t.alt?'（'+E.costText(t.a.cost)+'）':''),p);
        if(t.alt){log(label(t.alt)+'をリムーブして代わりに支払った',p);await leaveField(t.alt,'rem',{p:p,rm:'cost'});}
        else await payAll(t.a.cost,p,t.c,ctx);
        if(D(t.c).y==='C')watch('declared',t.c,p,{});
        try{await run(t.a.ops||[],p,t.c,ctx);}catch(e){if(e!==NEG)throw e;log('効果は無効になった',p);}
        break;
      case 'man':E.manual(m.op);if(G.over)throw new Over();break;
    }
    await flush();
  }
  // 手での操作（うまく動かないカードがあったときの逃げ道）
  var ZNAME={hand:'手札',field:'現場',rem:'リムーブエリア',bottom:'デッキの下',top:'デッキの上',ev:'証拠',file:'FILE',mr:'パートナーエリア'};
  E.manual=function(o){
    try{
      var f=o.u!=null?E.find(o.u):null,c=f&&f.c,p=o.p!=null?o.p:f?f.p:0,P=G.p[p],n=o.n||1,i,t;
      switch(o.o){
        case 'st':c.st=o.v;break;
        case 'mod':c.mods.push({k:o.k,n:o.n,u:'turn'});break;
        case 'kw':c.mods.push({kw:o.kw,u:'turn'});break;
        case 'draw':draw(p,n);break;
        case 'mill':mill(p,n);break;
        case 'ev':gainEv(p,n);queue.length=0;break;
        case 'file':for(i=0;i<n;i++)P.file.push(takeTop(p));break;
        case 'shuffle':shuffle(P.deck);break;
        case 'solved':P.solved=!P.solved;break;
        case 'pst':P.partner.st=P.partner.st?0:1;break;
        case 'flip':c.up=!c.up;break;
        case 'set':t=takeTop(o.from);t.dn=true;c.set.push(t);break;
        case 'unset':if(c.set.length){t=c.set.pop();delete t.dn;G.p[t.o].rem.push(fresh(t));}break;
        case 'win':win(p,'手で決着');break;
        case 'move':
          if(!c||f.z==='field'&&o.to==='field')break;
          move(c,o.to==='field'?'rem':o.to);
          if(o.to==='field'){P=G.p[c.o];P.rem.splice(P.rem.indexOf(c),1);c.et=G.n;c.st=o.st||0;P.field.push(c);}
          queue.length=0;
          break;
      }
      log('手で操作：'+(c?label(c):E.nm(p))+(o.o==='move'?' → '+ZNAME[o.to]:''),p);
    }catch(e){if(!(e instanceof Over))throw e;}
  };
  // ---- 進行 ----
  async function auto(){
    var p=G.turn,P=G.p[p],k,i;
    G.n++;G.p.forEach(function(q){q.ent=0;});P.used=P.hinted=false;
    log('―― '+E.nm(p)+'のターン（'+G.n+'） ――',p);
    P.partner.inFile=false;P.partner.st=0;
    P.field.forEach(function(c){if(!E.flag(c,'noUntap'))c.st=c.st===2?1:0;});
    draw(p,1);
    k=G.n===1?1:2;for(i=0;i<k;i++)P.file.push(takeTop(p));
    G.phase='main';
    fireAll('main',p,{});fireAll('omain',1-p,{});
    await flush();
  }
  async function endTurn(t){
    fireAll('end',t,{});fireAll('oend',1-t,{});
    both().forEach(function(h){h.set.forEach(function(s){if(s.dn)return;(D(s).ab||[]).forEach(function(a){
      if(a.on==='setend'&&E.cond(a.cs,s.o,s,{}))queue.push({p:s.o,c:s,a:a,ctx:{that:[h]}});});});});
    watch('end',null,t,{});
    await flush();
    G.p.forEach(function(P){
      P.field.concat(P.mr).forEach(function(c){c.mods=c.mods.filter(function(m){return !(m.u==='turn'||m.u==='action'||m.u==='contact'||m.u==='oturn'&&m.p!==t);});});
      P.fl={ban:{}};});
    G.delayed=[];G.act=null;G.contact=null;G.reason=null;
    G.turn=1-t;G.phase='auto';
  }
  E.undo=function(){ // 直前の「行動を選ぶ場面」に戻す
    if(!E.history.length)return false;
    var s=JSON.parse(E.history.pop());
    Object.keys(G).forEach(function(k){delete G[k];});Object.assign(G,s);queue.length=0;return true;};
  E.restore=function(g){ // 保存した対戦を読み込む
    G=E.G=g;E.history=[];
    G.delayed=G.delayed||[];
    G.p.forEach(function(P,o){
      P.fl=P.fl||{ban:{}};P.partner.o=o;P.kase.o=o;
      ZONES.forEach(function(z){P[z].forEach(function(c){fix(c,o);});});});
    function fix(c,o){if(c.o==null)c.o=o;c.und=c.und||[];c.tf=c.tf||{};c.set=c.set||[];c.mods=c.mods||[];c.used=c.used||{};c.set.concat(c.und).forEach(function(s){fix(s,o);});}
  };
  E.snapshotFor=function(){return true;};
  async function mulligan(){
    var s,j,p,P,r;
    for(s=0;s<2;s++)draw(s,5);
    for(j=0;j<2;j++){
      p=j?1-G.first:G.first;P=G.p[p];
      r=chosen(await E.ask(p,{t:'pick',cards:P.hand.slice(),min:0,max:5,why:'mulligan',title:'引き直すカードを選ぶ（1回だけ。選ばなければそのまま）'}),P.hand,5);
      if(r.length){r.forEach(function(c){pull(c);P.deck.push(c);});shuffle(P.deck);draw(p,r.length);log(E.nm(p)+'が'+r.length+'枚引き直した',p);}}
    queue.length=0;
    G.phase='auto';
  }
  E.run=async function(){
    queue.length=0;
    try{
      if(G.phase==='mulligan')await mulligan();
      while(!G.over){
        if(G.phase==='auto')await auto();
        E.onChange();
        var t=G.turn,snap=E.snapshotFor(t)?JSON.stringify(G):null,m=await E.ask(t,{t:'main'});
        if(m.t==='undo'){E.undo();continue;}
        if(m.t==='stop')return;
        if(snap){E.history.push(snap);if(E.history.length>60)E.history.shift();}
        if(m.t==='end')await endTurn(t);
        else await perform(t,m);
      }
    }catch(e){if(!(e instanceof Over))throw e;queue.length=0;G.contact=null;G.using=null;G.act=null;}
    E.onChange();
  };
  E.debug={inst:function(k,o){return inst(k,o);},run:run,payAll:payAll,canPayAll:canPayAll,enter:enter,leaveField:leaveField,flush:flush,useCard:useCard,contact:contact,action:action,reason:reason,endTurn:endTurn,selfFire:selfFire,Over:Over,NEG:NEG,queue:queue};
}
root.ConanEngine=Engine;
if(typeof module!=='undefined')module.exports=Engine;
})(typeof window!=='undefined'?window:globalThis);
