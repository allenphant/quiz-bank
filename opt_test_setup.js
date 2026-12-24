(function(){
  var P0=new URLSearchParams(location.search), kk="opt_test_uid"; if(!P0.get("keep")) sessionStorage.setItem(kk,"00000000-0000-4000-8000-"+String(Date.now()).slice(-12)); var F=window.ChemFormat, uid=sessionStorage.getItem(kk), stu="00000000-0000-4000-8000-000000000002";
  try{localStorage.setItem("quiz_bank_device_settings_v1",JSON.stringify({themeMode:"light"}));localStorage.setItem("quiz_dock_tour_seen_v1","1")}catch(e){} document.documentElement.setAttribute("data-theme","light");
  var H=location.hash.slice(1), P=new URLSearchParams(location.search);
  window.__OLDGEO__={};
  function Q(id,type,stem,opts,keys,extra){ return Object.assign({id:id,subject_id:"sub",chapter_id:"ch",row_id:"r1",variant_label:"例",label:id,sort_order:1,question_type:type,tags:[],stem_html:stem,given_text:"",svg_markup:"",options:opts,answer_text:"",answer_keys:keys,solution:{final_answer:"(C)",steps:[{title:"Step 1",body:"$1+1=2$"}],prerequisite_concepts:["觀念"],thinking_strategy:["想一想"]},is_active:true,is_exam_only:false,review_status:"published",version:1},extra||{}); }
  var qs=[
    Q("t1","single_choice","測試題一：把 $18.0\\text{ g}$ 的某物質溶於 $180\\text{ g}$ 的水，測得溶液沸點為 $100.52^\\circ\\text{C}$。已知水的 $K_b=0.52$，則此物質的分子量約為多少？",["(A) 60","(B) 90","(C) $\\dfrac{200}{2}$","(D) 180","(E) 342"],["C"],{given_text:"已知：這一行是參考數值"}),
    Q("t2","single_choice","測試題二：要讓 5 公斤的水降到某溫度才結冰，需要加入多少防凍劑？此時沸點為何？",["(A) 0.31 kg；100.52°C，這個選項故意寫長","(B) 1.55 kg；102.6°C","(C) 1.55 kg；109.3°C","(D) 1.55 kg；97.4°C","(E) 7.75 kg；102.6°C"],["B"]),
    Q("t3","multi_choice","測試題三：關於溶液的下列敘述哪些正確？",["(A) 溶液的沸點一定比純溶劑高很多很多","(B) 濃度越高時凝固點下降得越多","(C) 溶質的種類不影響稀薄溶液的下降度數","(D) 蒸氣壓會隨溫度升高而變大"],["B","D"]),
    Q("t4","free_response","測試題四：請寫出計算過程。",[],[]),
    Q("t5","multi_choice","測試題五：下列哪些圖形正確？",["(A) 圖甲","(B) 圖乙","(C) 圖丙","(D) 圖丁"],["A","B"])
  ];
  function done(list){
    // First layout, measured in this page: stem, options, writing area on one 790px stage.
    var host=document.createElement("div"); host.className="q-doc-stack"; host.style.cssText="position:absolute;left:0;top:0;visibility:hidden;width:792px;z-index:-1"; document.body.appendChild(host);
    list.forEach(function(q){
      var m=q.options.reduce(function(a,o){return Math.max(a,F.visibleTextLength(o))},0);
      host.innerHTML='<article class="q-card" style="width:792px"><div class="q-stage"><div class="q-body"><div class="q-stem-grid"><div class="q-stem-text"><div>'+F.formatRichText(q.stem_html)+'</div>'+(q.given_text?'<div class="q-given">'+F.formatRichText(q.given_text)+'</div>':'')+'</div>'+(q.svg_markup?'<div class="q-svg-box">'+F.sanitizeSvg(q.svg_markup)+'</div>':'')+'</div>'+(q.options.length?'<div class="q-options '+(m<=16?"compact":"stacked")+'">'+q.options.map(function(o){return '<button class="opt-btn">'+F.formatRichText(o)+'</button>'}).join("")+'</div>':'')+'</div><div class="q-pad" style="height:260px"></div></div></article>';
      var st=host.querySelector(".q-stage"),r=st.getBoundingClientRect(),rel=function(e){var b=e.getBoundingClientRect();return [b.left-r.left,b.top-r.top,b.right-r.left,b.bottom-r.top].map(function(x){return Math.round(x*10)/10})};
      window.__OLDGEO__[q.id]={w:st.offsetWidth,stem:rel(st.querySelector(".q-stem-text")),opts:[].map.call(st.querySelectorAll(".opt-btn"),rel),pad:rel(st.querySelector(".q-pad"))};
    });
    host.remove();
  }
  function line(p,c,w){ return {tool:"pen",color:c||"#18181b",width:w||2.4,pts:p.map(function(a){return {nx:Math.round(a[0]/790*1e4)/1e4,y:Math.round(a[1]*10)/10}})}; }
  function ring(b,c,g){ g=g==null?4:g; var o=[],cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2,rx=(b[2]-b[0])/2+g,ry=(b[3]-b[1])/2+g; for(var i=0;i<=32;i++){var t=i/32*2*Math.PI;o.push([cx+rx*Math.cos(t),cy+ry*Math.sin(t)])} return line(o,c); }
  function box(b,c){ return line([[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]],[b[0],b[1]]],c); }
  function word(x,y,n,c){ var a=[]; for(var i=0;i<n;i++) a.push(line([[x+i*20,y],[x+6+i*20,y+16],[x+12+i*20,y],[x+16+i*20,y+16]],c)); return a; }
  if(H){
    var u=Uint8Array.from(atob(H.replace(/-/g,"+").replace(/_/g,"/")),function(c){return c.charCodeAt(0)});
    window.__READY__=new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("deflate"))).text().then(function(t){ return document.fonts.ready.then(function(){
      var L=JSON.parse(t).map(function(a){return Q(a[0],a[5],a[1],a[4],[],{given_text:a[2],svg_markup:a[3]})}); done(L); return document.fonts.ready.then(function(){ done(L); return L; }); }); });
    window.__GEOONLY__=true; return;
  }
  done(qs);
  var G=window.__OLDGEO__;
  function inkFor(id){ var g=G[id],p=g.pad; 
    if(id==="t1") return [line([[g.stem[0],g.stem[1]+26],[g.stem[0]+200,g.stem[1]+26]],"#2563eb"),ring(g.opts[2],"#2563eb"),line([[g.opts[4][0]+6,g.opts[4][1]+6],[g.opts[4][0]+30,g.opts[4][1]+30]],"#2563eb"),box([p[0]+10,p[1]+30,p[0]+60,p[1]+80],"#0d9488")].concat(word(p[0]+90,p[1]+40,8));
    if(id==="t2") return word(300,g.opts[3][1]+20,6).concat(word(300,g.opts[4][1]+8,6),word(420,g.opts[4][1]+36,6),word(300,p[1]+6,6),word(300,p[1]+50,6));
    if(id==="t3") return [ring(g.opts[1],"#2563eb"),box([p[0]+10,p[1]+30,p[0]+60,p[1]+80],"#0d9488")];
    if(id==="t5") return [line([[g.opts[0][0]+20,g.opts[0][1]+8],[g.opts[0][0]+30,g.opts[0][3]-6],[g.opts[0][0]+60,g.opts[0][1]+4]],"#2563eb")];
    return word(p[0]+30,p[1]+40,5); }
  function red(id){ var g=G[id],p=g.pad; return id==="t1"?[ring(g.opts[3],"#dc2626"),box([p[0]+300,p[1]+100,p[0]+380,p[1]+150],"#dc2626")]:[]; }
  var now="2026-12-20T01:00:00Z", n=1;
  function att(id,u){ var s=inkFor(id); return {id:n++,user_id:u,subject_id:"sub",chapter_id:"ch",question_id:id,strokes:s,teacher_strokes:red(id),pad_height:260,attempt_count:id==="t1"?2:1,is_revealed:false,is_correct:null,self_checks:[false,false,false,false],selected_options:id==="t1"?["B"]:[],bookmarked:false,review_status:"none",has_strokes:true,stroke_count:s.length,student_updated_at:now,updated_at:now,solve_seconds:5,review_seconds:0,opened_hint:false,opened_concept:false,teacher_note:""}; }
  window.__OLDINK__={}; qs.forEach(function(q){ window.__OLDINK__[q.id]=JSON.parse(JSON.stringify(inkFor(q.id))); });
  var g1=G.t1;
  var sess=function(u){return {id:7,client_session_id:"sess-"+u.slice(-1),user_id:u,exam_id:"ex1",attempt_no:1,status:"in_progress",started_at:now,submitted_at:null,duration_seconds:60,overtime_seconds:0,item_results:{},strokes_by_question:{t1:{strokes:inkFor("t1"),pad_height:260},t2:{strokes:inkFor("t2"),pad_height:260},t3:{strokes:inkFor("t3"),pad_height:260}},teacher_strokes_by_question:{},updated_at:now}};
  window.__QUIZ_MOCK__={user:{id:uid,email:"admin@example.com"},profile:{id:uid,email:"admin@example.com",display_name:"測試",role:P.get("role")||"teacher",allowed_subjects:null},remoteVersion:null,
    students:[{id:stu,email:"s@example.com",display_name:"學生",role:"student",allowed_subjects:null,is_active:true}],
    attempts:["t1","t2","t3","t4","t5"].map(function(i){return att(i,uid)}).concat(["t1","t2","t3"].map(function(i){return att(i,stu)})),
    revisions:[{id:1,user_id:uid,question_id:"t1",revision_no:1,selected_options:["C"],is_correct:true,strokes:[ring(g1.opts[0],"#2563eb"),box([g1.pad[0]+10,g1.pad[1]+30,g1.pad[0]+60,g1.pad[1]+80],"#0d9488")],teacher_strokes:[],pad_height:420,created_at:now}],ledger:[],tokenRules:[],examSessions:[sess(uid)],
    bundle:{subjects:[{id:"sub",title:"測試科目",subtitle:"",sort_order:1,is_active:true}],chapters:[{id:"ch",subject_id:"sub",code:"第 1 章",title:"測試章節",subtitle:"",checks:[],overview:[],sort_order:1,is_active:true}],
      concept_rows:[{id:"r1",subject_id:"sub",chapter_id:"ch",cat_id:1,cat_short:"x",title:"測試組",summary:"",sort_order:1,is_active:true}],questions:qs,
      mock_exams:[{id:"ex1",subject_id:"sub",chapter_id:"ch",title:"測試卷",subtitle:"",description:"",time_limit_minutes:50,total_points:30,difficulty:1,constants:"",sort_order:1,is_active:true,sections:[{title:"一",items:[{question_id:"t1",points:10},{question_id:"t2",points:10},{question_id:"t3",points:10}]}]}]}};
})();
