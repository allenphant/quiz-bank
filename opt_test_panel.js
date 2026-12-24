(function(){
  if(new URLSearchParams(location.search).get("panel")==="0") return;
  var C=window.QuestionInkController, S=C.stageRegistry, out=document.createElement("pre"); out.id="__out"; out.setAttribute("role","list");
  out.style.cssText="position:fixed;right:0;bottom:0;max-height:46vh;width:min(560px,100vw);overflow:auto;margin:0;padding:6px;font:11px monospace;background:#ffe;color:#000;z-index:2147483646;white-space:pre-wrap;border:1px solid #999;";
  var bar=document.createElement("div"); bar.style.cssText="position:fixed;right:0;top:40vh;z-index:2147483647;display:flex;flex-direction:column;gap:4px";
  document.body.append(out,bar); var L=[]; function log(t){L.push(t);out.innerHTML="";L.slice(-90).forEach(function(x){var d=document.createElement("div");d.setAttribute("role","listitem");d.textContent=x;out.append(d)});out.scrollTop=1e9;} window.__log=log;
  function btn(t,f){var b=document.createElement("button");b.textContent=t;b.style.cssText="font:12px sans-serif;padding:4px 8px;background:#ff8;border:1px solid #333;color:#000";b.onclick=function(){Promise.resolve().then(f).catch(function(e){log("ERR "+(e.stack||e))})};bar.append(b);}
  window.addEventListener("error",function(e){log("ERR "+e.message+" "+(e.filename||"").split("/").pop()+":"+e.lineno)}); window.addEventListener("unhandledrejection",function(e){log("REJ "+(e.reason&&e.reason.stack||e.reason))});
  var cw=console.warn; console.warn=function(){log("WARN "+[].map.call(arguments,function(a){return a&&a.stack||String(a)}).join(" "));return cw.apply(console,arguments)};
  var wait=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
  function pre(){ for(var k of S.keys()) if(/^e:/.test(k)) return k.split(":").slice(0,2).join(":")+":"; return "p:"; }
  function main(id){return S.get(pre()+id+"::below")||S.get(pre()+id)} function card(id){return main(id).stageEl.closest(".q-card")}
  function center(ctrl,s){ var x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; s.pts.forEach(function(p){var c=ctrl.localToClient(p);x0=Math.min(x0,c.x);x1=Math.max(x1,c.x);y0=Math.min(y0,c.y);y1=Math.max(y1,c.y)}); return [(x0+x1)/2,(y0+y1)/2]; }
  function ok(n,v,d){log((v?"OK   ":"FAIL ")+n+(d?"  "+d:""));}
  function scale(c){return c.stageEl.getBoundingClientRect().width/c.stageEl.offsetWidth}
  // Every old mark must sit on the thing it was drawn on.
  function places(tag){ ["t1","t3"].forEach(function(id){ var m=main(id); if(!m) return; var all=[]; [[m,m.strokes],[m,m.bgStrokes],[m.optPeer,m.optPeer&&m.optPeer.strokes],[m.optPeer,m.optPeer&&m.optPeer.bgStrokes],[m,m.overlayStrokes],[m.optPeer,m.optPeer&&m.optPeer.overlayStrokes]].forEach(function(x){(x[1]||[]).forEach(function(s){all.push([x[0],s])})});
      var k=scale(m),bt=[].slice.call(card(id).querySelectorAll(".opt-btn")),pad=m.padEl.getBoundingClientRect();
      var hit=function(col,n,ex,ey){ var c=all.filter(function(a){return a[1].color===col&&a[1].pts.length===n}); if(!c.length) return null; var best=Math.min.apply(0,c.map(function(a){var q=center(a[0],a[1]);return Math.hypot(q[0]-ex,q[1]-ey)/k})); return best; };
      var rc=function(i){var r=bt[i].getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]};
      var i=id==="t1"?2:1,c=rc(i),d=hit("#2563eb",33,c[0],c[1]); if(d!==null) ok(tag+" "+id+" ring on option "+"ABCDE"[i],d<1.5,"off "+d.toFixed(2)+"px");
      d=hit("#0d9488",5,pad.left+35*k,pad.top+55*k); if(d!==null) ok(tag+" "+id+" box in pad",d<1.5,"off "+d.toFixed(2)+"px");
      if(id==="t1"){ c=rc(3); d=hit("#dc2626",33,c[0],c[1]); if(d!==null) ok(tag+" t1 red ring on option D",d<1.5,"off "+d.toFixed(2)); d=hit("#dc2626",5,pad.left+340*k,pad.top+125*k); if(d!==null) ok(tag+" t1 red box in pad",d<1.5,"off "+d.toFixed(2)); }
    });
    var t2=main("t2"); if(t2&&t2.optPeer){ var y=1e9; t2.strokes.forEach(function(s){s.pts.forEach(function(p){y=Math.min(y,p.y)})}); if(t2.strokes.length) ok(tag+" t2 writing starts in pad",y>=t2.padEl.offsetTop&&!t2.optPeer.strokes.length,"y "+y+" pad "+t2.padEl.offsetTop+" lift "+t2.optLift); } }
  var pid=50; function ev(t,type,x,y,kind,el){ var e=new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:pid,pointerType:kind,clientX:x,clientY:y,button:type==="pointermove"?-1:0,buttons:type==="pointerup"?0:1,isPrimary:true,width:kind==="touch"?20:1,height:kind==="touch"?20:1}); el.dispatchEvent(e); }
  function owner(){ for(var c of S.values()) if(c.activePointerId===pid) return c; return null; }
  async function pen(pts,kind){ kind=kind||"pen"; pid++; var el=document.elementFromPoint(pts[0][0],pts[0][1]); ev(0,"pointerdown",pts[0][0],pts[0][1],kind,el); for(var i=1;i<pts.length;i++){ var o=owner(); ev(0,"pointermove",pts[i][0],pts[i][1],kind,o?o.stageEl:el); await wait(4);} var l=pts[pts.length-1],o2=owner(); ev(0,"pointerup",l[0],l[1],kind,o2?o2.stageEl:el); await wait(90); }
  function seg(a,b,n){var r=[];n=n||14;for(var i=0;i<=n;i++)r.push([a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]);return r}
  async function see(el){ el.scrollIntoView({block:"center",behavior:"instant"}); await wait(250); }
  function rect(el){return el.getBoundingClientRect()}
  function sel(id){return [].map.call(card(id).querySelectorAll(".opt-btn.selected"),function(b){return b.dataset.letter}).join("")}
  function saved(id){ return main(id).exportState().strokes; }
  (function poll(){ var m=null; try{m=main("t1")}catch(e){} if(m&&m.optGeo&&m.optGeo.key!==window.__K){ window.__K=m.optGeo.key; log("geo t1 @"+Math.round(performance.now())+" "+m.optGeo.key+" shift "+m.optGeo.padShift+" y0 "+((m.strokes[1]||{pts:[{}]}).pts[0].y)+" real "+m.optPeer.stageEl.querySelector(".q-options").offsetHeight+" fonts "+document.fonts.status); } requestAnimationFrame(poll); })();
  btn("geo",function(){ S.forEach(function(c,k){ if(!/::below$/.test(k)) return; var id=k.replace(/^p:|::below$/g,""); var g=c.optGeo,o=window.__OLDGEO__[id]; if(!g||!o){log(k+" none");return} log(id+" key "+g.key+" padTop "+g.padTop+"/"+o.pad[1]+" optTop "+g.optTop+"/"+o.opts[0][1]+" shift "+g.padShift); (window.__G=window.__G||{})[id]={padTop:o.pad[1],stem:o.stem,opts:o.opts,padShift:g.padShift}; }); for(var gi=0,gs=JSON.stringify(window.__G);gi<gs.length;gi+=300)log("~"+gs.slice(gi,gi+300)); });
  btn("places",function(){places("now")});
  btn("write",async function(){
    var m=main("t1"),b=card("t1").querySelectorAll(".opt-btn"); await see(b[0]);
    var before=sel("t1"),n0=m.optPeer.strokes.length,r=rect(b[3]);
    await pen([[r.left+30,r.top+12],[r.left+31,r.top+13]]); ok("pen tap picks D",sel("t1")==="D"&&m.optPeer.strokes.length===n0,before+"->"+sel("t1"));
    r=rect(b[0]); await pen([[r.left+30,r.top+12]],"touch"); ok("finger tap picks A",sel("t1")==="A"&&m.optPeer.strokes.length===n0,sel("t1"));
    r=rect(b[1]); var tail=[r.left+20,r.top+10]; await pen(seg(tail,[tail[0]+60,tail[1]+14])); ok("pen drag on option writes, picks nothing",sel("t1")==="A"&&m.optPeer.strokes.length===n0+1,sel("t1")+" "+m.optPeer.strokes.length);
    var s=m.optPeer.strokes[m.optPeer.strokes.length-1],c=m.optPeer.localToClient(s.pts[0]); ok("  it starts where the pen came down",Math.hypot(c.x-tail[0],c.y-tail[1])<1.5);
    var p=rect(m.padEl); await pen(seg([p.left+200,p.bottom-60],[p.left+200,rect(b[0]).top+25],24)); var a=m.strokes[m.strokes.length-1],o=m.optPeer.strokes[m.optPeer.strokes.length-1]; ok("stroke from pad into options is two joined pieces",a.gid&&a.gid===o.gid);
    p=rect(m.padEl); await pen(seg([p.left+400,p.bottom-60],[p.left+470,p.bottom-40])); 
    window.__LOC=m.strokes.concat(m.optPeer.strokes).map(function(x){return JSON.stringify(x.pts)}).sort();
    var sv=saved("t1"),old=window.__OLDINK__.t1.filter(function(x){return !sv.some(function(y){return y.pts.length===x.pts.length&&y.pts.every(function(q,i){return Math.abs(q.y-x.pts[i].y)<0.11&&q.nx===x.pts[i].nx})})}); ok("old strokes saved unchanged",!old.length,old.length+" differ of "+sv.length);
    var g=window.__OLDGEO__.t1,nw=sv[sv.length-1]; ok("new option ink is saved on the first layout's option",sv.filter(function(x){return x.z==="o"&&x.pts[0].y>=g.opts[0][1]-30&&x.pts[0].y<=g.opts[4][3]+10}).length===sv.filter(function(x){return x.z==="o"}).length);
    places("after writing");
  });
  btn("reload same?",function(){ var m=main("t1"),now=m.strokes.concat(m.optPeer.strokes).map(function(x){return JSON.stringify(x.pts)}).sort(); ok("ink after reopening is where it was",window.__LOC&&JSON.stringify(now)===JSON.stringify(window.__LOC),now.length+" strokes"); places("reopened"); });
  btn("undo/clear",async function(){ var ex=pre()==="p:"?"dock":"examDock",m=main("t1"),n=m.strokes.length,o=m.optPeer.strokes.length; var tap=function(id){var b=document.getElementById(ex+id);b.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true,pointerId:1,pointerType:"touch"}));b.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,cancelable:true,pointerId:1,pointerType:"touch"}));b.click()};
    var p=rect(m.padEl); await see(m.padEl); p=rect(m.padEl); await pen(seg([p.left+500,p.top+60],[p.left+540,p.top+60]));
    var had=[m.strokes.length,m.optPeer.strokes.length]; m.clearInk(); await wait(50); ok("clear empties pad and options",!m.strokes.length&&!m.optPeer.strokes.length); tap("Undo"); await wait(300); ok("one undo brings both back",m.strokes.length===had[0]&&m.optPeer.strokes.length===had[1],m.strokes.length+"+"+m.optPeer.strokes.length); places("after undo"); });
  btn("check answer",async function(){ var c=card("t1"),b=c.querySelectorAll(".opt-btn"); await see(b[2]); var r=rect(b[2]); await pen([[r.left+20,r.top+12]],"touch"); c.querySelector('.q-footer [data-action="reveal"]').click(); await wait(200); c.querySelector('[data-action="reveal-confirm"]').click(); await wait(600); ok("C marked right",b[2].classList.contains("correct"),[].map.call(b,function(x){return x.className}).join("|")); places("after check"); var n=main("t1").optPeer.strokes.length; await see(b[1]); r=rect(b[1]); await pen([[r.left+20,r.top+12],[r.left+21,r.top+12]]); ok("after checking, the pen writes on options",main("t1").optPeer.strokes.length===n+1&&!b[1].classList.contains("selected")); });
  btn("teacher ink live",function(){ var g=window.__OLDGEO__.t1; log("overlay main "+main("t1").overlayStrokes.length+" opt "+(main("t1").optPeer||{overlayStrokes:[]}).overlayStrokes.length+" bg "+main("t1").bgStrokes.length); });
  btn("late font",async function(){ var st=document.createElement("style"); st.textContent=".opt-btn .katex{font-size:1.6em!important}"; places("before"); document.head.append(st); await wait(600); var m=main("t1"),b=card("t1").querySelectorAll(".opt-btn"),g=m.optGeo; log("geo "+g.key+" real "+m.optPeer.stageEl.querySelector(".q-options").offsetHeight); var ring=m.optPeer.strokes.filter(function(s){return s.pts.length===33})[0]; var c=center(m.optPeer,ring),r=rect(b[2]); log("ring y - option y "+(c[1]-(r.top+r.bottom)/2).toFixed(1)); st.remove(); await wait(600); places("back"); });
  btn("hide",function(){out.style.display=out.style.display==="none"?"":"none"});
  var P=new URLSearchParams(location.search), B={}; [].forEach.call(bar.children,function(b){B[b.textContent]=b});
  if(P.get("small")){bar.style.display="none";out.style.maxHeight="24vh"} if(P.get("nolog")){out.style.display="none"}
  if(P.get("open")!==null) (async function(){ for(var i=0;i<60&&!document.getElementById("resumeProgressBtn");i++) await wait(200); var b=document.getElementById("resumeProgressBtn")||[].find.call(document.querySelectorAll("button"),function(x){return /進入章節|繼續/.test(x.textContent)}); if(b) b.click(); await wait(2500); if(P.get("run")) for(var n of P.get("run").split("|")){ log("--- "+n); B[n].onclick(); await wait(3500);} log("DONE"); })();
})();
