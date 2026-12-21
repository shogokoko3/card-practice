// CPUの考え方。E.ask と同じ形で呼ばれる
(function(root){
'use strict';
function Cpu(E,level){
  var weak=level==='easy',declared={n:-1,c:0};
  function D(c){return E.D(c);}
  function val(c){var d=D(c);return d.y==='C'?(d.l||0)+(d.lp||0)*1.5+(d.ap||0)/2500:(d.l||0)*0.8+2;}
  function hi(a,b){return val(b)-val(a);}
  function lo(a,b){return val(a)-val(b);}
  function u(c){return c.u;}
  function num(n,p,src){return typeof n==='object'?E.val(n,p,src,{}):n||0;}
  function onField(c){return E.G.p[0].field.indexOf(c)>=0||E.G.p[1].field.indexOf(c)>=0;}
  var BADF={mustGuard:1,mustGuardK:1,noUntap:1,noAct:1,noGuard:1,noReason:1};
  // 受けた側にとって悪い動詞か
  function bad(v){
    switch(v.v){
      case 'rem':case 'sleep':case 'stun':case 'hand':case 'bottom':case 'top':case 'topbottom':case 'toev':case 'neg':case 'tilt':case 'set0':return true;
      case 'mod':return typeof v.n==='object'?v.n.x<0:v.n<0;
      case 'flag':return !!BADF[v.f];
      case 'ab':return [].concat(v.a).some(function(a){return BADF[a.flag]||a.on==='end'||a.on==='oend';})&&![].concat(v.a).some(function(a){return a.flag==='hitActive';});
      case 'setd':return !!v.own;
    }
    return false;
  }
  var HARM={rem:3.2,bottom:3.2,top:2.6,topbottom:2.6,toev:3,hand:2.4,stun:2,tilt:1.6,sleep:1.2,neg:1,set0:1,mod:0.8,flag:1,ab:1,setd:0.3};
  var HELP={act:1.6,mod:0.8,kw:1,ab:0.8,flag:0.8,setd:0.4,setev:1.5,nokw:0,rename:0.2};
  // 現場のキャラを選ぶ効果で、選ぶ意味のある相手
  function fieldTargets(p,cards,v,max){
    var harm=v.some(bad),l=cards.filter(function(c){return (c.o!==p)===harm;});
    if(!v.length)return cards.filter(function(c){return c.o!==p;}).sort(hi).slice(0,max);
    if(v[0].v==='sleep')l=l.filter(function(c){return c.st===0;});
    if(v[0].v==='stun'||v[0].v==='tilt')l=l.filter(function(c){return c.st!==2;});
    if(v[0].v==='act')l=l.filter(function(c){return c.st>0;});
    if(!harm&&v.every(function(x){return x.v==='kw'||x.v==='mod'||x.v==='ab'||x.v==='flag';}))l=l.filter(function(c){return c.st===0||E.G.contact;});
    if(v[0].v==='mod'&&v[0].k==='lv'&&!harm)return [];
    return l.sort(hi).slice(0,max);
  }
  function verbScore(v,harm){var s=0;v.forEach(function(x){s+=(harm?HARM[x.v]:HELP[x.v])||0;});return s||0.5;}
  function zoneCards(z,p){
    var P=E.G.p[p],O=E.G.p[1-p],r=[];
    (z||'field').split('+').forEach(function(x){
      if(x==='field')r=r.concat(P.field,O.field);
      else if(P[x])r=r.concat(P[x]);
      else if(x[0]==='o'&&O[x.slice(1)])r=r.concat(O[x.slice(1)]);});
    return r;
  }
  // 効果を今使う値打ち（大まかな点数）
  function score(p,ops,src,deep){
    var G=E.G,s=0;deep=deep||0;
    if(deep>4)return 0;
    (ops||[]).forEach(function(o){
      var me=!(o.who==='opp'||o.who==='相手'),n=o.n!=null?num(o.n,p,src):1,l,t,harm;
      switch(o.op){
        case 'draw':s+=(me?1:-1)*n;break;
        case 'drawTo':s+=Math.max(0,o.n-G.p[p].hand.length);break;
        case 'dis':s+=(me?-0.9:1)*Math.min(n,3);break;
        case 'ev':s+=(me?2.5:-2.5)*n;break;
        case 'mill':s+=me?-0.1:0.3;break;
        case 'sel':
          if(!o.v||!o.v.length){s+=0.3;break;}
          l=zoneCards(o.z,p).filter(function(c){return c!==src&&E.match(c,o.F||{},p,src,{});});
          if(o.g)l=zoneCards(o.z,p).filter(function(c){return o.g.some(function(g){return E.match(c,g.F||{},p,src,{});});});
          if(!o.z||o.z==='field'){harm=o.v.some(bad);t=fieldTargets(p,l,o.v,Math.min(n,5));s+=t.length?verbScore(o.v,harm)*Math.min(t.length,2)*(harm?0.5+val(t[0])/10:1):0;}
          else if(l.length){t=o.v[0].v;s+=t==='field'?2.6:t==='hand'?(o.z.indexOf('hand')>=0?0:1.4):t==='use'?2:t==='rem'?(o.z[0]==='o'?1.2:-0.5):t==='up'||t==='down'?0.4:0.6;}
          break;
        case 'all':
          l=G.p[0].field.concat(G.p[1].field).filter(function(c){return E.match(c,o.F||{},p,src,{});});harm=o.v.some(bad);
          l.forEach(function(c){s+=((c.o!==p)===harm?1:-1)*verbScore(o.v,harm)*0.8;});break;
        case 'do':
          if(o.t==='self'&&src&&onField(src)){t=o.v[0].v;s+=t==='rem'||t==='bottom'?-val(src)*0.5:t==='act'?(src.st>0?1.6:0):t==='hand'?-1:verbScore(o.v,false)*(src.st===0||G.contact?1:0.3);}
          else s+=0.5;
          break;
        case 'if':s+=E.cond([o.c],p,src,{})?score(p,o.then,src,deep+1):score(p,o.els,src,deep+1)+(o.c.k==='ctx'?score(p,o.then,src,deep+1)*0.5:0);break;
        case 'may':t=score(p,o.then,src,deep+1)+(o.act?score(p,o.act,src,deep+1):-costWeight(o.cost,p,src));s+=me?Math.max(0,t):Math.max(0,score(p,o.els,src,deep+1))*0.5;break;
        case 'choose':l=o.opts.filter(function(x){return !x.c||E.cond([x.c],p,src,{});}).map(function(x){return score(p,x.ops,src,deep+1);});s+=l.length?Math.max.apply(null,l):0;break;
        case 'top':s+=0.15;break;
        case 'from':s+=o.to==='field'?1.6:1.1;break;
        case 'dig':s+=o.to==='field'?2.2:1.4;break;
        case 'inv':s+=0.4;break;
        case 'toHand':s+=1;break;
        case 'toEv':s+=2.5;break;
        case 'toMr':s+=0.5;break;
        case 'nogain':s+=2.5;break;
        case 'selfIn':s+=2.5;break;
        case 'win':s+=99;break;
        case 'fileHand':s+=G.p[p].solved?1:-0.5;break;
        case 'evTop':s+=o.do==='rem'?(me?-2.5:2.5):0.2;break;
        case 'ban':s+=me?-0.3:0.6;break;
        case 'fight':s+=1;break;
        case 'hira':case 'delay':case 'remDeck':case 'nocut':case 'nohira':case 'mustguard':case 'pflag':case 'sp':case 'under':case 'moveSet':case 'ofile':case 'ofileUp':s+=0.4;break;
      }});
    return s;
  }
  function costWeight(cs,p,src){
    var s=0,P=E.G.p[p];
    (cs||[]).forEach(function(k){
      var n=typeof k.n==='object'?1:k.n||1;
      switch(k.c){
        case 'sleep':s+=src&&onField(src)&&(E.sick(src)||(D(src).lp||0)<1)?0.3:1.3;break;
        case 'stun':s+=1.2;break;
        case 'remSelf':case 'bottomSelf':case 'mrSelf':s+=src&&onField(src)?val(src)*0.45:1;break;
        case 'discard':case 'discardTo':s+=P.hand.length<=n+1?4:1.1*n;break;
        case 'mill':s+=n>=999?50:0.15*n;break;
        case 'flip':s+=0.3*n;break;
        case 'fileRem':s+=(P.solved?0.8:2.5)*n;break;
        case 'fileHand':s+=P.solved?0:1.5;break;
        case 'sleepF':s+=1.2*n;break;
        case 'stunF':s+=1.5*n;break;
        case 'remF':case 'bottomF':case 'handF':case 'undF':s+=3*n;break;
        case 'giveEv':s+=2.6*n;break;
        case 'evHand':s+=2*n;break;
        case 'unset':s+=0.5;break;
        case 'sleepP':s+=1;break;
        case 'or':s+=Math.min.apply(null,k.alts.map(function(a){return costWeight(a,p,src);}));break;
        default:s+=0.4;
      }});
    return s;
  }
  function playScore(p,c){
    var d=D(c),P=E.G.p[p],s,ab=d.ab||[];
    if(d.y==='E'){
      s=-1;
      ab.forEach(function(a){if(a.on==='event'&&E.cond(a.cs,p,c,{})){var x=score(p,a.ops,c);if(x>0.4)s=Math.max(s,0)+2+x+d.l*0.2;}});
      return s;}
    s=val(c);
    if(P.field.length>=E.fieldMax(p)){var w=Math.min.apply(null,P.field.map(val));s=s>w+2?s-w:-1;}
    ab.forEach(function(a){if((a.on==='enter'||a.on==='gale'&&P.ent===0)&&E.cond(a.cs,p,c,{}))s+=Math.max(-1,Math.min(4,score(p,a.ops,c)));});
    return s;
  }
  function bestPlay(p,cards){
    var r=null,b=0;cards.forEach(function(c){var s=playScore(p,c);if(s>b){b=s;r=c;}});return r;
  }
  function declare(p){
    var G=E.G;
    if(declared.n!==G.n)declared={n:G.n,c:0};
    if(declared.c>=6)return null;
    var best=null,b=0.6;
    E.declares(p).forEach(function(d){
      var a=d.a,limited=(a.cs||[]).some(function(x){return x.k==='lim';}),paid=(a.cost||[]).length>0;
      if(d.alt||!limited&&!paid)return; // 何度でもただで使えるものは終わらなくなるので使わない
      var s=score(p,a.ops,d.c)-costWeight(a.cost,p,d.c);
      if(s>b){b=s;best=d;}});
    if(best)declared.c++;
    return best;
  }
  function main(p){
    var G=E.G,o=1-p,P=G.p[p],O=G.p[o],fc=E.fileCount(p),c,d;
    if(E.canSolve(p))return {t:'solve'};
    var partner=P.partner.st===0&&!P.partner.inFile;
    if(!weak&&(d=declare(p)))return {t:'declare',u:d.c.u,i:d.i};
    if(!P.used&&!P.hinted&&(c=bestPlay(p,P.hand.filter(function(x){return E.canUse(p,x);}))))return {t:'use',u:c.u};
    if(partner&&!P.solved&&P.file.length>=6)return {t:'assist'};
    // ネクストヒントは、解決編の後か、場が足りないときに使う
    if(!weak&&!P.fl.ban.hint&&P.field.length<E.fieldMax(p)&&(P.solved?P.file.length>=4:P.file.length>=8||P.file.length>=5&&P.field.length<2)&&
      P.hand.some(function(x){return D(x).y==='C'&&E.handLv(p,x)<=fc-1&&E.canUse(p,x,true)===true&&playScore(p,x)>3;}))return {t:'hint'};
    var need=E.caseLevel(p)-P.ev.length,guards=O.field.filter(function(x){return x.st===0;}),danger=O.ev.length>=E.caseLevel(o)-2,best=null,b=0;
    var act=P.field.filter(function(x){return x.st===0;}).length;
    function cand(s,m){if(s>b){b=s;best=m;}}
    P.field.forEach(function(x){
      var ap=E.ap(x),lp=E.lp(x);
      if(E.canAct(p,x,'char'))E.targets(p,x).forEach(function(t){
        if(E.ap(t)<=ap)cand(1+val(t)*0.28-(guards.some(function(g){return E.ap(g)>ap;})?0.8:0),{t:'act',u:x.u,target:t.u});});
      if(E.canAct(p,x,'case')){
        var gs=E.kws(x).indexOf('ブレット')>=0?[]:guards;
        cand((!gs.length?2.3:gs.every(function(g){return E.ap(g)<=ap;})?1.6:0.5)+(danger?1:0)-(lp>1?0.5:0),{t:'act',u:x.u});}
      if(lp>0&&E.canReason(p,x))
        cand(1.2*lp+(need<=3?1:0)-Math.min(O.field.filter(function(y){return E.ap(y)>=ap;}).length,2)*0.15-(danger&&act<=1&&need>lp?2:0),{t:'reason',u:x.u});
    });
    if(best&&!(weak&&Math.random()<0.2))return best;
    if(partner&&need>0)return {t:'reason',partner:true};
    return {t:'end'};
  }
  // カットインで増えるAP（おおよそ）
  function apGain(ops,p,c,me){
    var s=0;
    (ops||[]).forEach(function(o){
      if(o.op==='do'&&o.t==='me')o.v.forEach(function(v){if(v.v==='mod'&&v.k==='ap')s+=typeof v.n==='object'?E.val(v.n,p,c,{me:me}):v.n;});
      else if(o.op==='if')s+=apGain(E.cond([o.c],p,c,{me:me})?o.then:o.els,p,c,me);
      else if(o.op==='may')s+=apGain(o.els,p,c,me);});
    return s;
  }
  function cutin(p,r){
    if(weak&&Math.random()<0.5)return null;
    var my=E.ap(r.me),foe=E.ap(r.foe);
    if(r.atk?my>=foe:my>foe)return null;
    if(val(r.atk?r.foe:r.me)<3)return null;
    var os=r.opts.map(function(o){
      var a=o.a.on==='hensou'?(D(o.c).ap||0)-(D(r.me).ap||0):apGain(o.a.ops,p,o.c,r.me);
      return {o:o,a:a,v:val(o.c)};
    }).filter(function(x){return x.a>0&&(r.atk?my+x.a>=foe:my+x.a>foe);}).sort(function(a,b){return a.v-b.v;});
    return os.length?{u:os[0].o.u,i:os[0].o.i}:null;
  }
  function fill(out,cs,min){cs.forEach(function(c){if(out.length<min&&out.indexOf(c.u)<0)out.push(c.u);});return out;}
  function pick(p,r){
    var cs=r.cards.slice().sort(lo),G=E.G,out=[],left,keep=0,best,v,harm,t,mine;
    switch(r.why){
      case 'mulligan':return cs.filter(function(c){return D(c).l>=7&&++keep>1;}).map(u);
      case 'discard':case 'switch':case 'flip':return cs.slice(0,r.min||0).map(u);
      case 'cost':
        if(r.kind==='sleepF')cs.sort(function(a,b){return (E.sick(b)?1:0)-(E.sick(a)?1:0)||val(a)-val(b);});
        return cs.slice(0,r.max).map(u);
      case 'show':return cs.slice(0,r.max).map(u);
      case 'take':case 'summon':case 'host':case 'fighter':return cs.reverse().slice(0,r.max).map(u);
      case 'use':best=bestPlay(p,cs);return best?[best.u]:[];
      case 'sel':
        v=r.v||[];mine=r.by==null||r.by===p;
        if(!mine)return fill([],cs,r.min||0); // 相手の効果で選ばされる：安いものから
        if(r.z==='field'||!r.z)out=fieldTargets(p,cs,v,r.max).map(u);
        else{
          t=v.length?v[0].v:'';harm=cs.length>0&&cs[0].o!==p;
          if(harm)out=cs.slice().reverse().slice(0,r.max).map(u);                      // 相手のカード：高いものから
          else if(t==='rem'||t==='filebottom'||t==='toev'||t==='bottom'&&r.z.indexOf('rem')<0)out=cs.slice(0,r.min||0).map(u); // 手放す：安いものを必要なだけ
          else out=cs.slice().reverse().slice(0,r.max).map(u);                         // 得る：高いものから
        }
        return fill(out,cs,r.min||0);
      case 'mis':left=r.lp;cs.forEach(function(c){if(left>0){out.push(c.u);left-=E.mis(c);}});return out;
      case 'guard':
        var ap=E.ap(r.by),q=1-p,near=G.p[q].solved&&G.p[q].ev.length>=E.caseLevel(q)-2;
        best=cs.filter(function(c){return E.ap(c)>ap;});
        if(best.length&&(!weak||Math.random()<0.6))return [best[0].u];
        if(r.min||(r.target?val(r.target)>val(cs[0])+3:near))return [cs[0].u];
        return [];
    }
    return cs.slice(0,r.min||0).map(u);
  }
  function yes(p,r){
    var o=r.op,G=E.G,mine=r.by==null||r.by===p;
    switch(r.why){
      case 'hirameki':return score(p,r.a.ops,r.c)>0;
      case 'may':
        if(!mine)return G.p[p].hand.length>=3; // 相手の効果を止めるために払うか
        if(o.cost)return score(p,o.then,r.c)-costWeight(o.cost,p,r.c)>0.3;
        return score(p,o.act,r.c)+score(p,o.then,r.c)>0.2;
      case 'allcost':return costWeight(o.allcost,p,r.c)<2.5;
      case 'guardian':return val(r.target)>val(r.c)+1;
      case 'unsetrep':case 'take':case 'swapout':return true;
    }
    return false;
  }
  function choose(p,r){
    var G=E.G,l,i,out=[];
    switch(r.why){
      case 'opt':
        l=r.ops.map(function(ops,k){return {k:k,s:score(p,ops,r.c)};}).sort(function(a,b){return b.s-a.s;});
        for(i=0;i<l.length&&out.length<r.max;i++)if(l[i].s>0.2||out.length<r.min)out.push(l[i].k);
        return out;
      case 'topbottom':i=val(r.c)>=6?0:1;return [r.mine?i:1-i];
      case 'name':
        l=G.p[p].field.map(function(c){return E.names(c);}).reduce(function(a,b){return a.concat(b);},[]);
        i=r.opts.findIndex(function(n){return l.indexOf(n)>=0;});
        return [r.chars||i<0?0:i];
      case 'num':return [0];
    }
    return [0];
  }
  return async function(p,r){
    switch(r.t){
      case 'main':return main(p);
      case 'order':return 0;
      case 'sort':return r.cards.slice().sort(hi).map(u);
      case 'yes':return yes(p,r);
      case 'choose':return choose(p,r);
      case 'cutin':return cutin(p,r);
      case 'pick':return pick(p,r);
    }
  };
}
root.ConanCpu=Cpu;
if(typeof module!=='undefined')module.exports=Cpu;
})(typeof window!=='undefined'?window:globalThis);
