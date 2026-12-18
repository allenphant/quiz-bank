/**
 * 代幣獎品：商店貨架和個人資料頁上的位置（Dec 18，Allen：先把準備放置這些商品的商店和個人檔案位置做好）
 *
 * - 目前只有管理員帳號看得到（app.js 的 prizesVisible：老師帳號、沒有在看學員）。學生的商店還是「獎品準備中」。
 * - 還不能兌換：沒有資料表，不扣代幣。「試戴」只記在這台裝置（localStorage），用來看東西放上去的樣子。
 * - 規則照第三版草案（quiz-bank/rewards-design）：頭像框、橫幅 80／200／450；單元徽章寫完拿或 80 代幣、
 *   單元小卡全對拿或 200 代幣；用買的沒有金色「寫完」小章；全章制霸只算寫題拿到的小卡。只給自己看。
 * - 畫面都是示意圖（SVG）。Allen 生好的圖放進 assets/prizes/，在 IMAGES 填檔名就會換掉示意圖；
 *   每一種的尺寸寫在 assets/prizes/README.md 和下面的 SIZES。
 */
(function () {
  "use strict";
let uid=0;
const T={te:'#0f9d8f',bl:'#2f5bd3',ma:'#d6336c',or:'#f06a1f',ink:'#1d1d1b'};
const ticks=(r1,r2,n,c,w)=>Array.from({length:n},(_,i)=>{const a=i/n*2*Math.PI,l=i%5?r2:r2+4;return `<line x1="${(70+r1*Math.cos(a)).toFixed(1)}" y1="${(70+r1*Math.sin(a)).toFixed(1)}" x2="${(70+l*Math.cos(a)).toFixed(1)}" y2="${(70+l*Math.sin(a)).toFixed(1)}" stroke="${c}" stroke-width="${w}"/>`}).join('');
/* v3 helpers: seeded random, hand-drawn wobble, torn paper, washi tape */
const rng=(seed)=>()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
const wob=(id,sc=3,f=.03,seed=2)=>`<filter id="${id}" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="${seed}"/><feDisplacementMap in="SourceGraphic" scale="${sc}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
const HW='LXGW WenKai TC,Kaiti TC,BiauKai,cursive';
const torn=(x,y,w,h,r,j=3)=>{const pts=[],n=Math.max(6,Math.round(w/12)),m=Math.max(4,Math.round(h/12));
 for(let i=0;i<=n;i++)pts.push([x+w*i/n,y+(r()-.5)*j*2]);
 for(let i=1;i<=m;i++)pts.push([x+w+(r()-.5)*j*2,y+h*i/m]);
 for(let i=n-1;i>=0;i--)pts.push([x+w*i/n,y+h+(r()-.5)*j*2]);
 for(let i=m-1;i>0;i--)pts.push([x+(r()-.5)*j*2,y+h*i/m]);
 return pts.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')};
const tape=(x,y,w,h,rot,col)=>{const L=Array.from({length:7},(_,i)=>`${i%2?3:0},${(h*i/6).toFixed(1)}`).join(' '),R=Array.from({length:7},(_,i)=>`${w-(i%2?0:3)},${(h*(6-i)/6).toFixed(1)}`).join(' ');
 return `<g transform="translate(${x} ${y}) rotate(${rot})"><polygon points="${L} ${R}" fill="${col}" opacity=".62"/><g opacity=".22" stroke="#fff" stroke-width="3">${Array.from({length:Math.floor(w/10)},(_,i)=>`<line x1="${6+i*10}" y1="1" x2="${i*10+2}" y2="${h-1}"/>`).join('')}</g></g>`};
const pt=(r,deg)=>{const a=deg*Math.PI/180;return [70+r*Math.cos(a),70+r*Math.sin(a)]};
const F={
 hair:()=>`<circle cx="70" cy="70" r="52" fill="none" stroke="rgba(29,29,27,.28)" stroke-width="1.5"/><line x1="70" y1="120" x2="70" y2="127" stroke="${T.ink}" stroke-width="1.5"/>`,
 dial:()=>`<circle cx="70" cy="70" r="51" fill="none" stroke="${T.te}" stroke-width="2"/>${ticks(54,58,60,T.te,1.4)}`,
 label:()=>`<circle cx="70" cy="70" r="51" fill="none" stroke="${T.te}" stroke-width="2.5"/><rect x="40" y="112" width="60" height="18" rx="2" fill="#f4f1ea" stroke="${T.te}" stroke-width="1.5"/><text x="70" y="125" text-anchor="middle" font-family="Courier Prime,monospace" font-size="11" font-weight="700" fill="${T.ink}">No.0007</text>`,
 misreg:()=>`<g style="mix-blend-mode:multiply"><circle cx="70" cy="70" r="53" fill="none" stroke="${T.te}" stroke-width="4"/><circle cx="72" cy="68.5" r="53" fill="none" stroke="${T.bl}" stroke-width="4" opacity=".8"/></g>`,
 orbit:()=>`<circle cx="70" cy="70" r="51" fill="none" stroke="${T.bl}" stroke-width="2"/><circle cx="70" cy="70" r="59" fill="none" stroke="rgba(47,91,211,.3)" stroke-width="1"/><g class="rot" style="--s:6s"><circle cx="70" cy="11" r="4.5" fill="${T.bl}"/></g>`,
 symbol:()=>{const s=(x,y,c,sh)=>sh==='sq'?`<rect x="${x-6}" y="${y-6}" width="12" height="12" fill="${c}"/>`:sh==='tr'?`<polygon points="${x},${y-7} ${x+7},${y+6} ${x-7},${y+6}" fill="${c}"/>`:sh==='hc'?`<path d="M${x-7} ${y+3}a7 7 0 0 1 14 0z" fill="${c}"/>`:`<circle cx="${x}" cy="${y}" r="6" fill="${c}"/>`;const P=[[0,T.te,'sq'],[90,T.ma,'tr'],[180,T.or,'hc'],[270,T.bl,'ci']];return `<circle cx="70" cy="70" r="52" fill="none" stroke="${T.bl}" stroke-width="1.5"/><g style="mix-blend-mode:multiply">${P.map(([d,c,sh])=>{const [x,y]=pt(59,d);return s(x+1.5,y-1,T.bl,sh)+s(x,y,c,sh)}).join('')}</g>`},
 helix:()=>`<circle cx="70" cy="70" r="51" fill="none" stroke="${T.bl}" stroke-width="2"/>${Array.from({length:18},(_,i)=>{const [x,y]=pt(59,i*20-90);return `<circle class="wave" style="animation-delay:${(i*0.1).toFixed(1)}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${T.bl}"/>`}).join('')}`,
 orbs:()=>{const a=`g${uid++}`;return `<defs><radialGradient id="${a}"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${T.ma}"/><stop offset="1" stop-color="${T.ma}" stop-opacity="0"/></radialGradient></defs><circle cx="70" cy="70" r="51" fill="none" stroke="${T.ma}" stroke-width="2"/><circle cx="70" cy="70" r="60" fill="none" stroke="rgba(214,51,108,.25)" stroke-width="1"/><g class="rot" style="--s:9s"><circle cx="70" cy="9" r="11" fill="url(#${a})"/></g><g class="rot rev" style="--s:14s"><circle cx="70" cy="131" r="7" fill="url(#${a})"/></g>`},
 quantum:()=>`<circle cx="70" cy="70" r="50" fill="none" stroke="${T.ma}" stroke-width="2"/><g class="rot" style="--s:30s">${[0,60,120].map((d,i)=>`<g transform="rotate(${d} 70 70)"><ellipse cx="70" cy="70" rx="66" ry="20" fill="none" stroke="${i===1?T.bl:T.ma}" stroke-width="1.2" opacity=".55"/><circle cx="136" cy="70" r="3.5" fill="${i===1?T.bl:T.ma}"/></g>`).join('')}</g>`,
 fixstamp:()=>`<circle cx="70" cy="70" r="51" fill="none" stroke="${T.or}" stroke-width="2.5"/><g transform="rotate(-12 112 110)" style="mix-blend-mode:multiply"><rect x="88" y="96" width="50" height="30" rx="2" fill="#f4f1ea" stroke="${T.or}" stroke-width="2.5"/><text x="113" y="109" text-anchor="middle" font-size="10" font-weight="800" fill="${T.or}" font-family="Noto Sans TC,sans-serif">訂正</text><text x="113" y="122" text-anchor="middle" font-size="11" font-weight="700" fill="${T.or}" font-family="Courier Prime,monospace">No.100</text></g>`,
 steady:()=>{const a=`p${uid++}`;return `<defs><path id="${a}" d="M70 70m-61 0a61 61 0 1 1 122 0a61 61 0 1 1-122 0"/></defs><circle cx="70" cy="70" r="51" fill="none" stroke="${T.or}" stroke-width="2"/><circle cx="70" cy="70" r="54" fill="none" stroke="${T.or}" stroke-width="1"/><g class="rot" style="--s:40s"><text font-size="9.5" font-weight="700" fill="${T.or}" font-family="Courier Prime,monospace" letter-spacing="1.5"><textPath href="#${a}">STEADY · 12 WEEKS · 穩定練習 · STEADY · 12 WEEKS · 穩定練習 ·</textPath></text></g>`},
 pencil:()=>{const id='w'+uid++;return `<defs>${wob(id,2.5,.05,4)}</defs><g filter="url(#${id})" fill="none" stroke="#3a3a38" stroke-linecap="round"><circle cx="70" cy="70" r="52" stroke-width="2.2"/><circle cx="71.5" cy="68.5" r="54" stroke-width="1" opacity=".45"/><path d="M104 122l10 8" stroke-width="2"/></g>`},
 doodle:()=>{const id='w'+uid++;return `<defs>${wob(id,3,.04,7)}</defs><g filter="url(#${id})" fill="none" stroke="${T.bl}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.4"><circle cx="70" cy="70" r="52"/><path d="M114 10l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#f4d35e" stroke-width="1.8"/><path d="M20 108l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" stroke-width="1.6"/><path d="M6 40q5-7 10 0t10 0" stroke="${T.ma}" stroke-width="1.8"/></g><g class="rot" style="--s:30s"><circle cx="70" cy="8" r="2.5" fill="${T.bl}"/></g>`}
};
const frames=[
['hair','細線','free','開始就有，不動'],
['dial','刻度環','te','像量筒刻度，不動'],
['label','打字標籤','te','底下有一張編號小標籤'],
['misreg','套印錯位','te','兩色印歪一點點'],
['pencil','鉛筆線','te','手畫的圈，線條有點抖'],
['orbit','軌道點','bl','一顆小點慢慢繞圈'],
['symbol','幾何符號','bl','四個小形狀，靜態'],
['helix','波動點','bl','一圈小點依序亮起'],
['doodle','塗鴉星星','bl','藍筆圈加小星星，一顆小點慢慢繞'],
['orbs','光暈球','ma','兩顆光球反方向繞'],
['quantum','電子雲','ma','三條軌道很慢地轉'],
['fixstamp','訂正章','or','累計訂正 100 題'],
['steady','穩定之環','or','累計 12 個穩定練習週']];
const tw=(x,y,s,t,c='#1d1d1b',w=400)=>`<text x="${x}" y="${y}" font-family="Courier Prime,monospace" font-size="${s}" font-weight="${w}" fill="${c}">${t}</text>`;
const B={
 paper:()=>{const id=`gp${uid++}`;return `<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><defs><pattern id="${id}" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#c9d7e6" stroke-width="1"/></pattern></defs><rect width="600" height="200" fill="url(#${id})"/><line x1="64" y1="0" x2="64" y2="200" stroke="#e7a1b5" stroke-width="1.5"/>${tw(80,168,14,'No. 0001')}${tw(80,186,14,'小宇 · 選修化學 I · 2026')}</svg>`},
 swiss:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><g style="mix-blend-mode:multiply"><circle cx="455" cy="120" r="118" fill="${T.te}"/><circle cx="460" cy="116" r="118" fill="none" stroke="${T.bl}" stroke-width="2"/><rect x="250" y="38" width="150" height="20" fill="${T.bl}"/><path d="M300 200a60 60 0 0 1 120 0z" fill="${T.ma}"/><rect x="226" y="120" width="18" height="18" fill="${T.or}"/></g><line x1="24" y1="150" x2="560" y2="150" stroke="#1d1d1b" stroke-width="1"/><line x1="200" y1="20" x2="200" y2="180" stroke="#1d1d1b" stroke-width="1"/>${tw(24,40,13,'fig. 3.2')}${tw(24,58,13,'n = m / M')}${tw(24,176,12,'酸 · 鹼 · 當量點')}${tw(210,176,12,'No. 0218')}</svg>`,
 field:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="348" height="200" fill="${T.te}"/><g opacity=".9"><path d="M150 40h44v38l44 86H106l44-86z" fill="#f4f1ea"/><path d="M118 140h108l12 24H106z" fill="${T.or}"/><circle cx="160" cy="120" r="6" fill="#f4f1ea" opacity=".6"/><circle cx="178" cy="104" r="4" fill="#f4f1ea" opacity=".6"/></g><g transform="rotate(-4 470 80)" style="mix-blend-mode:multiply"><g transform="translate(2 -1)" opacity=".75"><rect x="400" y="30" width="140" height="92" fill="none" stroke="${T.bl}" stroke-width="3"/><path d="M455 48h28v18l26 42h-80l26-42z" fill="none" stroke="${T.bl}" stroke-width="3"/></g><rect x="400" y="30" width="140" height="92" fill="none" stroke="${T.ma}" stroke-width="3"/><path d="M455 48h28v18l26 42h-80l26-42z" fill="none" stroke="${T.ma}" stroke-width="3"/></g>${tw(372,148,11,'Location: 化學教室')}${tw(372,164,11,'No. 0042')}${tw(372,180,11,'滴定 · 指示劑 · 終點')}${tw(372,196,11,'2026')}</svg>`,
 ascii:()=>{const W=60,H=17,ch='CHONCHONNaClHe';let s='';for(let y=0;y<H;y++){for(let x=0;x<W;x++){const dx=(x-W/2)/2.1,dy=(y-H/2)*1.05,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx)+Math.PI,seg=Math.PI/3,hex=7.2/Math.cos((a%seg)-seg/2);const on=(r<hex&&r>hex-1.6)||Math.abs(r-4.2)<.7;s+=on?ch[(x*7+y*3)%ch.length]:`<b>${(x+y)%2?'.':'·'}</b>`}s+='\n'}return `<div class="asc">${s}</div>`},
 cutMtn:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#f6dcc4"/><g class="ly" style="--d:2"><circle cx="440" cy="78" r="38" fill="${T.ma}"/></g><g class="ly" style="--d:4"><path d="M0 120L90 70l80 40 110-62 130 70 90-40 100 50v72H0z" fill="#5c8f88" transform="translate(0 6)" opacity=".35"/><path d="M0 120L90 70l80 40 110-62 130 70 90-40 100 50v72H0z" fill="#8fc7bd"/></g><g class="ly" style="--d:8"><path d="M0 150q75-40 150 0t150 0 150 0 150 0v50H0z" fill="#1f3f8a" transform="translate(0 6)" opacity=".45"/><path d="M0 150q75-40 150 0t150 0 150 0 150 0v50H0z" fill="${T.bl}"/></g><g class="ly" style="--d:13"><path d="M0 176q60-24 120 0t120 0 120 0 120 0 120 0v24H0z" fill="#0b7a6f"/></g></svg>`,
 cutAtom:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#e8eef9"/>${[[3,170,'#c9d6f2'],[6,130,'#a3b8ea'],[10,92,'#6f8fe0'],[15,56,T.bl]].map(([d,r,c])=>`<g class="ly" style="--d:${d}"><circle cx="300" cy="100" r="${r}" fill="#1d1d1b" opacity=".12" transform="translate(0 6)"/><circle cx="300" cy="100" r="${r}" fill="${c}"/></g>`).join('')}<g class="ly" style="--d:20"><circle cx="300" cy="100" r="20" fill="${T.or}"/></g></svg>`,
 rub:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#ece5d6"/><polygon points="330,180 430,50 530,180" fill="#8aa6a1"/><polygon points="402,86 430,50 458,86 444,80 430,92 416,80" fill="#f4f1ea"/><path d="M150 180V100" stroke="#7d8f6f" stroke-width="6"/><path d="M150 146q-34-6-40-30 30 0 40 30" fill="#7d8f6f"/><path d="M118 66q0 38 32 38t32-38l-16 14-16-22-16 22z" fill="#c47b86"/><rect x="40" y="180" width="520" height="6" fill="#1d1d1b" opacity=".7"/>${tw(40,40,12,'Bauhaus No. 07')}</svg>`,
 star:()=>{const M=[[150,70],[205,50],[255,72],[255,124],[205,146],[150,124],[310,40],[355,60],[400,40],[452,64],[452,116],[400,140],[355,118]];const E=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0],[2,6],[6,7],[7,8],[8,9],[9,10],[10,11],[11,12],[12,7]];return `<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#1c2747"/><g class="ly" style="--d:3" stroke="#f4f1ea" stroke-opacity=".12">${[40,80,120,160].map(y=>`<line x1="0" y1="${y}" x2="600" y2="${y}"/>`).join('')}${[100,200,300,400,500].map(x=>`<line x1="${x}" y1="0" x2="${x}" y2="200"/>`).join('')}</g><g class="ly" style="--d:10">${E.map(([a,b])=>`<line x1="${M[a][0]}" y1="${M[a][1]}" x2="${M[b][0]}" y2="${M[b][1]}" stroke="#e2b85b" stroke-width="1.5"/>`).join('')}${M.map(([x,y],i)=>`<circle class="tw" style="animation-delay:${(i*.37).toFixed(2)}s" cx="${x}" cy="${y}" r="${i%4?2.5:4}" fill="#f4f1ea"/>`).join('')}</g>${tw(24,184,12,'Constellation C8H10N4O2 · No. 0450','#e2b85b')}</svg>`},
 cutLab:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#f3d6dd"/><g class="ly" style="--d:3"><rect x="0" y="40" width="600" height="10" fill="#c98b9b"/><rect x="60" y="14" width="20" height="26" fill="${T.bl}"/><rect x="90" y="22" width="14" height="18" fill="${T.te}"/><rect x="470" y="10" width="26" height="30" fill="${T.or}"/></g><g class="ly" style="--d:8"><path d="M180 60h30v40l40 70h-110l40-70z" fill="#1d1d1b" opacity=".15" transform="translate(4 6)"/><path d="M180 60h30v40l40 70h-110l40-70z" fill="#fbf9f4"/><path d="M152 140h86l12 30h-110z" fill="${T.ma}"/><circle class="bub" cx="190" cy="130" r="5" fill="#fbf9f4"/><circle class="bub" style="animation-delay:1.6s" cx="204" cy="140" r="3.5" fill="#fbf9f4"/><rect x="370" y="70" width="26" height="100" rx="13" fill="#1d1d1b" opacity=".15" transform="translate(4 6)"/><rect x="370" y="70" width="26" height="100" rx="13" fill="#fbf9f4"/><rect x="373" y="120" width="20" height="47" rx="10" fill="${T.te}"/></g><g class="ly" style="--d:14"><rect x="0" y="170" width="600" height="30" fill="#1d1d1b"/><rect x="0" y="170" width="600" height="4" fill="${T.or}"/></g></svg>`,
 chapter:()=>`<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#f4f1ea"/><g transform="rotate(-3 300 100)" style="mix-blend-mode:multiply"><rect x="150" y="34" width="300" height="122" fill="none" stroke="${T.or}" stroke-width="5"/><rect x="160" y="44" width="280" height="102" fill="none" stroke="${T.or}" stroke-width="1.5"/><text x="300" y="98" text-anchor="middle" font-family="Noto Sans TC,sans-serif" font-size="34" font-weight="800" fill="${T.or}">第 3 章 制霸</text><text x="300" y="128" text-anchor="middle" font-family="Courier Prime,monospace" font-size="15" font-weight="700" fill="${T.or}">化學計量 · No. 0003</text></g>${tw(24,186,12,'2026.12 · 小宇')}</svg>`,
 notebook:()=>{const id='w'+uid++;return `<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><defs>${wob(id,3,.035,3)}</defs><rect width="600" height="200" fill="#fbf7ec"/>${Array.from({length:8},(_,i)=>`<line x1="0" y1="${28+i*24}" x2="600" y2="${28+i*24}" stroke="#cfdcea" stroke-width="1"/>`).join('')}<line x1="48" y1="0" x2="48" y2="200" stroke="#e7a1b5" stroke-width="1.2"/><path d="M370 118h76l10 22h-96z" fill="${T.te}" opacity=".3"/><g filter="url(#${id})" fill="none" stroke="#2b2a28" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M392 38h32M400 38v34l-34 68h92l-34-68V38"/><circle cx="404" cy="106" r="4"/><circle cx="420" cy="94" r="3"/><circle cx="412" cy="80" r="2.5"/><circle cx="520" cy="66" r="14"/><circle cx="556" cy="104" r="10"/><circle cx="492" cy="108" r="10"/><path d="M530 76l18 20M510 76l-12 22"/><path d="M262 124c28-22 58-22 88-6"/><path d="M338 106l12 12-16 4"/></g><text x="70" y="94" font-family="${HW}" font-size="34" fill="#2b2a28">今天也寫完了！</text><text x="72" y="140" font-family="${HW}" font-size="20" fill="${T.te}">PV = nRT</text>${tape(-14,8,90,24,-24,'#f4d35e')}${tape(536,168,90,24,-18,T.ma)}</svg>`},
 collage:()=>{const id='w'+uid++,r=rng(5);return `<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><defs>${wob(id,3,.04,5)}</defs><rect width="600" height="200" fill="#e9e2d3"/><polygon points="${torn(-10,-10,250,118,r,4)}" fill="${T.bl}"/><polygon points="${torn(390,-10,230,104,r,4)}" fill="${T.or}"/><polygon points="${torn(440,96,180,118,r,4)}" fill="${T.te}"/><polygon points="${torn(180,52,250,130,r,4)}" fill="#fbf7ec"/><path d="M196 70h218M196 168h218" stroke="#2b2a28" stroke-width="1.2" stroke-dasharray="7 5"/><text x="206" y="112" font-family="${HW}" font-size="30" fill="#2b2a28">化學筆記</text><text x="208" y="148" font-family="${HW}" font-size="18" fill="${T.bl}">No.2 · 氣體</text><g filter="url(#${id})" fill="none" stroke="#2b2a28" stroke-width="2.2" stroke-linecap="round"><circle cx="372" cy="118" r="7" fill="${T.ma}" stroke="none"/><ellipse cx="372" cy="118" rx="30" ry="12"/><ellipse cx="372" cy="118" rx="30" ry="12" transform="rotate(60 372 118)"/><ellipse cx="372" cy="118" rx="30" ry="12" transform="rotate(-60 372 118)"/></g><text x="30" y="64" font-family="${HW}" font-size="22" fill="#fbf7ec">PV = k</text>${tape(150,40,70,22,-30,'#f4d35e')}${tape(400,156,74,22,12,'#f6a6b2')}</svg>`}
};
const banners=[
['paper','方格筆記','free','開始就有，左下角是自己的編號'],
['swiss','幾何構圖','te','暖白底，四色當記號，像海報'],
['field','橡皮章筆記','te','左邊色塊，右邊印章和打字標籤'],
['ascii','字元苯環','te','用元素符號排出的苯環'],
['notebook','筆記本塗鴉','te','橫線紙上的手繪燒瓶和分子，貼著紙膠帶'],
['rub','拓印包浩斯','bl','低飽和的山和鬱金香，像拓印'],
['cutMtn','剪紙・山海','bl','4 層紙，滑動時錯開'],
['cutAtom','剪紙・原子','bl','一層層的同心圓紙片'],
['collage','撕紙拼貼','bl','撕開的色紙、縫線和手寫標籤'],
['star','星圖・分子','ma','咖啡因分子畫成星座，會微微閃'],
['cutLab','剪紙・實驗室','ma','3 層紙，燒瓶會冒小泡泡'],
['chapter','章節印章','or','一章全部答對，蓋那一章的章']];
const shapeD=(sh,r)=>{const c=80;
 if(sh==='hex')return 'M'+Array.from({length:6},(_,i)=>{const a=(-90+60*i)*Math.PI/180;return `${(c+r*Math.cos(a)).toFixed(1)} ${(c+r*Math.sin(a)).toFixed(1)}`}).join('L')+'Z';
 if(sh==='shield')return `M80 ${c-r}L${c+r*.88} ${c-r*.66}V${c+r*.08}C${c+r*.88} ${c+r*.6} ${c+r*.42} ${c+r*.86} 80 ${c+r}C${c-r*.42} ${c+r*.86} ${c-r*.88} ${c+r*.6} ${c-r*.88} ${c+r*.08}V${c-r*.66}Z`;
 return `M80 ${c-r}a${r} ${r} 0 1 1 0 ${2*r}a${r} ${r} 0 1 1 0 ${-2*r}Z`};
const badge=(o)=>{const n=uid++,g='bg'+n,h='bh'+n,cl='bc'+n;
 return `<svg viewBox="0 0 160 160" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1bf"/><stop offset=".28" stop-color="#e0b54c"/><stop offset=".55" stop-color="#9d6c1b"/><stop offset=".78" stop-color="#efcf74"/><stop offset="1" stop-color="#7d5413"/></linearGradient><radialGradient id="${h}" cx=".3" cy=".22" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><clipPath id="${cl}"><path d="${shapeD(o.sh,66)}"/></clipPath></defs><path d="${shapeD(o.sh,76)}" fill="url(#${g})" stroke="#6b4710" stroke-width="1"/><path d="${shapeD(o.sh,66)}" fill="${o.bg}" stroke="#5a3c0c" stroke-opacity=".5"/><g clip-path="url(#${cl})"><path d="${shapeD(o.sh,59)}" fill="none" stroke="url(#${g})" stroke-width="1.4" opacity=".8"/>${o.art(g,o.bg)}</g>${o.rib?`<path d="M26 112h108l-8 10 8 10H26l8-10z" fill="#f3ead6" stroke="url(#${g})" stroke-width="2.4" stroke-linejoin="round"/><text x="80" y="127" text-anchor="middle" font-family="Noto Sans TC,PingFang TC,sans-serif" font-size="12.5" font-weight="800" fill="#2a2418">${o.rib}</text>`:''}<path d="${shapeD(o.sh,76)}" fill="url(#${h})"/></svg>`};
const CR='#f3ead6';
const ART={
 boyle:(g,bg)=>`<rect x="56" y="50" width="42" height="56" rx="3" fill="${CR}" stroke="url(#${g})" stroke-width="3"/><rect x="53" y="66" width="48" height="8" rx="2" fill="url(#${g})"/><path d="M77 66V36M66 36h22" stroke="url(#${g})" stroke-width="4" stroke-linecap="round"/>${[[64,84],[74,94],[86,82],[91,97],[66,100],[80,101],[89,88]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="${bg}"/>`).join('')}<path d="M108 42v40h26" fill="none" stroke="${CR}" stroke-width="1.4" opacity=".7"/><path d="M112 46c2 20 6 28 20 30" fill="none" stroke="${CR}" stroke-width="2.4" stroke-linecap="round"/>`,
 charles:(g)=>`<path d="M80 30c-19 0-30 13-30 28 0 15 15 26 24 34h12c9-8 24-19 24-34 0-15-11-28-30-28z" fill="#e4572e" stroke="url(#${g})" stroke-width="3"/><path d="M80 30c-9 12-9 48-5 62M80 30c9 12 9 48 5 62" fill="none" stroke="url(#${g})" stroke-width="2"/><path d="M74 92l1 9M86 92l-1 9" stroke="url(#${g})" stroke-width="1.6"/><rect x="73" y="101" width="14" height="9" rx="1.5" fill="url(#${g})"/><path d="M38 50q6-5 12 0M110 42q6-5 12 0" stroke="${CR}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
 ideal:(g,bg)=>`<circle cx="80" cy="66" r="31" fill="${CR}" stroke="url(#${g})" stroke-width="4"/>${Array.from({length:9},(_,i)=>{const a=(150+i*30)*Math.PI/180;return `<line x1="${(80+22*Math.cos(a)).toFixed(1)}" y1="${(66+22*Math.sin(a)).toFixed(1)}" x2="${(80+27*Math.cos(a)).toFixed(1)}" y2="${(66+27*Math.sin(a)).toFixed(1)}" stroke="#2a2418" stroke-width="2"/>`}).join('')}<path d="M80 66L97 50" stroke="${bg}" stroke-width="3.5" stroke-linecap="round"/><circle cx="80" cy="66" r="4.5" fill="url(#${g})"/><rect x="73" y="97" width="14" height="12" fill="url(#${g})"/>`,
 dalton:(g)=>`<path d="M56 42h48v6l-4 4v46a6 6 0 0 1-6 6H66a6 6 0 0 1-6-6V52l-4-4z" fill="${CR}" stroke="url(#${g})" stroke-width="3" stroke-linejoin="round"/>${[[68,64,'#e4572e'],[88,60,'#2f5bd3'],[78,76,'#0f9d8f'],[92,82,'#e4572e'],[68,90,'#2f5bd3'],[84,94,'#0f9d8f'],[74,60,'#0f9d8f'],[94,70,'#2f5bd3']].map(([x,y,c])=>`<circle cx="${x}" cy="${y}" r="4" fill="${c}"/>`).join('')}`,
 raoult:(g)=>`<path d="M57 76h46v22a5 5 0 0 1-5 5H62a5 5 0 0 1-5-5z" fill="#8fd3e8"/><path d="M56 48v50a6 6 0 0 0 6 6h36a6 6 0 0 0 6-6V48" fill="none" stroke="url(#${g})" stroke-width="3"/>${[66,80,94].map((x,i)=>`<path d="M${x} 68c-6-6 6-10 0-16s6-10 0-16" fill="none" stroke="${CR}" stroke-width="2" stroke-linecap="round" opacity="${(.95-i*.15).toFixed(2)}"/>`).join('')}`,
 henry:(g)=>`<circle cx="74" cy="72" r="28" fill="url(#${g})"/><circle cx="74" cy="72" r="15" fill="#9fd6d0" stroke="#5a3c0c" stroke-width="1.5"/><path d="M67 64l6 6" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".85"/><circle cx="51" cy="72" r="5" fill="url(#${g})"/><circle cx="97" cy="72" r="5" fill="url(#${g})"/><rect x="58" y="97" width="32" height="11" rx="2" fill="url(#${g})"/>${[[108,54,5],[115,38,4],[108,26,3]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${CR}" stroke-width="2"/>`).join('')}`,
 newton:(g)=>`<rect x="62" y="58" width="32" height="30" rx="2" fill="${CR}" stroke="url(#${g})" stroke-width="3"/><path d="M32 73h24M48 66l8 7-8 7" fill="none" stroke="url(#${g})" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M100 73h24M116 66l8 7-8 7" fill="none" stroke="${CR}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="38" y="56" font-family="Courier Prime,monospace" font-weight="700" font-size="15" fill="${CR}">F</text><text x="108" y="56" font-family="Courier Prime,monospace" font-weight="700" font-size="15" fill="${CR}">a</text><path d="M36 96h88" stroke="url(#${g})" stroke-width="3"/>`,
 proj:(g)=>`<path d="M36 104Q80 8 124 104" fill="none" stroke="${CR}" stroke-width="2.4" stroke-dasharray="5 5"/><circle cx="80" cy="56" r="7" fill="url(#${g})"/><path d="M80 56h20M94 51l6 5-6 5" stroke="${CR}" stroke-width="2" fill="none"/><path d="M80 63v16M75 74l5 6 5-6" stroke="#e4572e" stroke-width="2" fill="none"/><path d="M30 106h100" stroke="url(#${g})" stroke-width="3"/>`
};
const BADGES=[
['boyle','波以耳定律','circle','#1f6f67','波以耳 PV=k','化學第 2 章 · 約 11 題'],
['charles','查理定律','shield','#24407e','查理 V∝T','化學第 2 章 · 約 9 題'],
['ideal','理想氣體方程式','circle','#7a2945','PV = nRT','化學第 2 章 · 約 15 題'],
['dalton','道耳頓分壓','hex','#4d2a6e','道耳頓 分壓','化學第 2 章 · 約 5 題'],
['raoult','拉午耳定律','circle','#1d5a7a','拉午耳','化學第 3 章 · 約 21 題'],
['henry','亨利定律','shield','#2f5f4a','亨利 · 潛水','化學第 3 章 · 約 7 題'],
['newton','牛頓三大定律','hex','#8a3b16','牛頓 F=ma','物理第 4 章 · 18 題'],
['proj','斜向拋射','circle','#3a3f72','斜向拋射','物理第 3 章 · 6 題']];
const mkBadge=k=>{const b=BADGES.find(x=>x[0]===k);return badge({sh:b[2],bg:b[3],rib:b[4],art:ART[k]})};
const mini=(o)=>{const id='w'+uid++;return `<svg viewBox="0 0 300 420" role="img" aria-label="${o.title}小卡示意"><defs>${wob(id,3.2,.03,o.seed)}</defs><rect x="6" y="6" width="288" height="408" rx="14" fill="#fbf7ec"/>${Array.from({length:10},(_,i)=>`<line x1="22" y1="${150+i*22}" x2="278" y2="${150+i*22}" stroke="#d9e3ee" stroke-width="1"/>`).join('')}<rect x="6" y="6" width="288" height="408" rx="14" fill="none" stroke="#2b2a28" stroke-width="2" filter="url(#${id})"/><rect x="22" y="44" width="${o.hl}" height="14" fill="${o.col}" opacity=".3"/><text x="24" y="58" font-family="${HW}" font-size="30" font-weight="700" fill="#2b2a28">${o.title}</text><text x="24" y="90" font-family="Courier Prime,monospace" font-size="14" fill="#62605a">${o.sub}</text><g filter="url(#${id})" fill="none" stroke="#2b2a28" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${o.sketch}</g>${o.lines.map((l,i)=>`<text x="24" y="${324+i*22}" font-family="${HW}" font-size="18" fill="#2b2a28">${l}</text>`).join('')}<line x1="22" y1="378" x2="278" y2="378" stroke="#2b2a28" stroke-width="1" stroke-dasharray="3 4"/><text x="24" y="400" font-family="Courier Prime,monospace" font-size="12" fill="#62605a">${o.foot}</text>${tape(108,-6,86,26,o.tr,o.tape)}</svg>`};
const dots=(pts)=>pts.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.6" fill="#2b2a28" stroke="none"/>`).join('');
const MINIS=[
{title:'波以耳定律',hl:150,col:T.te,sub:'1662 · Robert Boyle',seed:3,tr:3,tape:'#f4d35e',r:'-2deg',
 sketch:`<rect x="28" y="130" width="56" height="120"/><path d="M24 160h64M56 160v-36M44 124h24"/>${dots([[40,180],[60,200],[72,176],[48,224],[66,234],[38,240],[76,214]])}<path d="M96 196h28M116 188l8 8-8 8"/><rect x="136" y="130" width="56" height="120"/><path d="M132 206h64M164 206v-82M152 124h24"/>${dots([[146,218],[156,232],[170,220],[182,236],[150,242],[166,242],[180,216],[160,224]])}<path d="M214 130v120h66"/><path d="M222 140c6 60 20 92 54 100"/>`,
 lines:['溫度不變時，','壓力 × 體積 = 定值。'],foot:'選修化學 I · 第 2 章 · 11 題全對',note:'寫完波以耳定律的題目，最後全部答對就拿到。'},
{title:'亨利定律',hl:120,col:T.bl,sub:'1803 · William Henry',seed:8,tr:-4,tape:'#f6a6b2',r:'1.5deg',
 sketch:`<rect x="58" y="118" width="24" height="10"/><path d="M60 128h20v18c14 8 18 20 18 34v62a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8v-62c0-14 4-26 18-34z"/>${[[56,232,4],[72,214,3],[62,196,3.5],[78,182,2.5],[66,168,2]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}<path d="M118 150q14-8 28 0t28 0t28 0t28 0t28 0"/><circle cx="200" cy="210" r="30"/><circle cx="200" cy="210" r="14"/><path d="M176 240h48"/>${[[236,180,5],[246,160,4],[240,140,3]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}`,
 lines:['氣體溶進水裡的量，','跟它的分壓成正比。'],foot:'選修化學 I · 第 3 章 · 7 題全對',note:'汽水開瓶冒泡、潛水夫病，都是這個單元的題目。'},
{title:'牛頓第二定律',hl:180,col:T.or,sub:'1687 · Isaac Newton',seed:12,tr:2,tape:T.te,r:'-1deg',
 sketch:`<path d="M66 262v-56"/><circle cx="66" cy="168" r="40"/><circle cx="110" cy="220" r="7" fill="#e4572e" stroke="#2b2a28"/><path d="M110 213q2-6 7-6M110 192v10M102 196v8M118 196v8"/><path d="M22 262h258"/><rect x="190" y="214" width="56" height="48"/><path d="M146 238h36M174 230l8 8-8 8"/><path d="M200 198h40M232 191l8 7-8 7"/>`,
 lines:['合力 = 質量 × 加速度，','F = ma。'],foot:'選修物理 I · 第 4 章 · 18 題全對',note:'物理的小卡同樣用課綱單元，題目還在試寫區。'}];
/* v3: public-domain art for the profile page (colour-block mock-ups, not the real images) */
const frameArt=(inner,bg)=>`<svg viewBox="0 0 240 180" aria-hidden="true"><rect width="240" height="180" rx="4" fill="#6b4a26"/><rect x="6" y="6" width="228" height="168" fill="#c9a55a"/><rect x="11" y="11" width="218" height="158" fill="${bg}"/>${inner}</svg>`;
const ARTS=[
['氣泵裡的鳥實驗','Joseph Wright of Derby，1768','倫敦國家美術館藏','連到：波以耳定律（真空幫浦）','畫裡的鳥快窒息，上架前你看一下會不會太沉重。',
 frameArt(`<defs><radialGradient id="ag1" cx=".5" cy=".7" r=".5"><stop offset="0" stop-color="#ffd98a"/><stop offset=".5" stop-color="#8a5a24" stop-opacity=".6"/><stop offset="1" stop-color="#1c1712" stop-opacity="0"/></radialGradient></defs><rect x="11" y="11" width="218" height="158" fill="url(#ag1)"/><circle cx="120" cy="58" r="22" fill="none" stroke="#e8dcc0" stroke-width="2" opacity=".75"/><path d="M114 58l6-4 6 4" stroke="#f4f1ea" stroke-width="2" fill="none"/><rect x="116" y="80" width="8" height="42" fill="#5a4630"/>${[[64,120,20,30],[90,136,16,22],[160,128,20,28],[186,118,16,24],[52,96,10,12],[176,96,10,12]].map(([x,y,a,b])=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#a2683a" opacity=".75"/>`).join('')}`,'#1c1712')],
['煉金術士發現磷','Joseph Wright of Derby，1771','英國德比博物館藏','連到：化學（元素的發現）','',
 frameArt(`<path d="M30 169V70q40-50 80 0v99M130 169V70q40-50 80 0v99" fill="none" stroke="#3a3326" stroke-width="5"/><defs><radialGradient id="ag2" cx=".42" cy=".62" r=".4"><stop offset="0" stop-color="#fff6d6"/><stop offset=".3" stop-color="#f2c96b"/><stop offset="1" stop-color="#14110c" stop-opacity="0"/></radialGradient></defs><rect x="11" y="11" width="218" height="158" fill="url(#ag2)"/><circle cx="100" cy="112" r="12" fill="#fff6d6"/><path d="M96 98h8v6" stroke="#fff6d6" stroke-width="3" fill="none"/><ellipse cx="150" cy="130" rx="16" ry="26" fill="#8a6038" opacity=".8"/>`,'#14110c')],
['講解太陽系儀的哲學家','Joseph Wright of Derby，約 1766','英國德比博物館藏','連到：萬有引力、圓周運動','',
 frameArt(`<defs><radialGradient id="ag3" cx=".5" cy=".5" r=".45"><stop offset="0" stop-color="#fff2c6"/><stop offset=".35" stop-color="#d9a24e" stop-opacity=".8"/><stop offset="1" stop-color="#16120d" stop-opacity="0"/></radialGradient></defs><rect x="11" y="11" width="218" height="158" fill="url(#ag3)"/>${[34,52,70].map((r,i)=>`<ellipse cx="120" cy="92" rx="${r}" ry="${r*.38}" fill="none" stroke="#e9d39a" stroke-width="1.6" opacity=".8" transform="rotate(${-10+i*6} 120 92)"/>`).join('')}<circle cx="120" cy="92" r="9" fill="#fff6d6"/><circle cx="168" cy="80" r="4" fill="#e9d39a"/><circle cx="76" cy="104" r="3" fill="#e9d39a"/>${[[44,130],[196,132],[60,60],[184,58]].map(([x,y])=>`<ellipse cx="${x}" cy="${y}" rx="14" ry="18" fill="#9a6a3c" opacity=".7"/>`).join('')}`,'#16120d')],
['神奈川沖浪裏','葛飾北齋，約 1831','木版畫，多家美術館藏','連到：波動','',
 frameArt(`<path d="M11 120q40-90 100-60q-30-10-34 20q20-26 40-8q-24 4-18 30q30 40 120 30v37H11z" fill="#1f3a6b"/><path d="M78 80q8-16 26-14M88 92q6-10 18-8M98 104q6-8 14-6" stroke="#f4efe2" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M150 130l22-30l22 30z" fill="#f4efe2" stroke="#1f3a6b" stroke-width="1.5"/><path d="M11 150q60-20 120 0t98-6v25H11z" fill="#2c5a8c"/>`,'#efe6d0')],
['萬神殿','Giovanni Battista Piranesi，1761 版畫','羅馬風景版畫集','連到：力的平衡（拱和圓頂）','建築用版畫，不用現代照片。',
 frameArt(`<g stroke="#4a3a28" fill="none" stroke-width="1.6"><path d="M60 92a60 50 0 0 1 120 0"/><path d="M54 92h132M54 98h132"/><path d="M48 98l72-30 72 30"/>${Array.from({length:8},(_,i)=>`<path d="M${62+i*16.5} 104v52"/>`).join('')}<path d="M50 104h140M44 158h152"/>${Array.from({length:14},(_,i)=>`<path d="M${70+i*7} 78l-4 12" stroke-width=".8"/>`).join('')}</g>`,'#ede4d0')]];
const TRACKS=[['蕭邦：第二號敘事曲，作品 38','Musopen 錄音'],['貝多芬：第一號鋼琴協奏曲 第一樂章','Musopen 錄音'],['德弗札克：狂歡節序曲，作品 92','Musopen 錄音'],['拉赫曼尼諾夫：第二號鋼琴協奏曲 第二樂章','Musopen 錄音']];
const lockBadge=(sh)=>`<svg viewBox="0 0 160 160" aria-hidden="true"><path d="${shapeD(sh,74)}" fill="rgba(90,70,40,.1)" stroke="rgba(90,70,40,.3)" stroke-width="2" stroke-dasharray="5 5"/><text x="80" y="94" text-anchor="middle" font-family="Courier Prime,monospace" font-size="40" font-weight="700" fill="rgba(90,70,40,.35)">?</text></svg>`;
  // ==========================================================================
  // 以上是草案頁的示意圖（照抄），以下是 App 用的部分
  // ==========================================================================
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // 每一種商品的圖片尺寸（Allen 生圖時照這個）
  const SIZES = {
    frame: "正方形 1024×1024 PNG，透明背景；中間直徑 700 px 的圓留空（頭貼在那裡），框畫在外圈",
    banner: "橫式，寬 1500 以上，大約 3:1；ChatGPT 的 3:2 圖也可以，我會把上下空白切掉。圖不會被裁到，寬螢幕兩側補紙色",
    badge: "正方形 1024×1024 PNG，透明背景，徽章撐滿畫面但四邊留一點空",
    card: "直式 5:7，1000×1400 以上",
    art: "照原畫比例，長邊 1600 px 以上",
    music: "音檔：Musopen 公有領域錄音（mp3），封面不用"
  };

  // 換成真的圖：key 是商品 id，值是 assets/prizes/ 裡的檔名。例："banner:cutMtn": "banner-fuji.png"
  const IMAGES = {};
  const imgOf = (id) => (IMAGES[id] ? `./assets/prizes/${IMAGES[id]}` : "");

  const TIER = {
    free: { label: "免費", price: 0, color: "" },
    te: { label: "80 代幣", price: 80, color: T.te },
    bl: { label: "200 代幣", price: 200, color: T.bl },
    ma: { label: "450 代幣", price: 450, color: T.ma },
    or: { label: "成就限定", price: null, color: T.or }
  };

  // 單元：徽章和小卡都跟課綱單元走。chapter 用來排成就頁的展示框。
  const UNITS = [
    { key: "boyle", chapter: "化學 第 2 章 氣體" },
    { key: "charles", chapter: "化學 第 2 章 氣體" },
    { key: "ideal", chapter: "化學 第 2 章 氣體" },
    { key: "dalton", chapter: "化學 第 2 章 氣體" },
    { key: "raoult", chapter: "化學 第 3 章 溶液" },
    { key: "henry", chapter: "化學 第 3 章 溶液" },
    { key: "heat", chapter: "化學 第 3 章 溶液", name: "加熱曲線與相變化", sh: "circle" },
    { key: "vec", chapter: "物理 第 3 章", name: "平面向量與運動學", sh: "hex" },
    { key: "hor", chapter: "物理 第 3 章", name: "水平拋射", sh: "circle" },
    { key: "proj", chapter: "物理 第 3 章" },
    { key: "force", chapter: "物理 第 4 章", name: "力的性質", sh: "shield" },
    { key: "newton", chapter: "物理 第 4 章" }
  ];
  const MINI_UNIT = { "波以耳定律": "boyle", "亨利定律": "henry", "牛頓第二定律": "newton" };

  const ITEMS = [];
  for (const [k, name, tier, note] of frames) ITEMS.push({ id: `frame:${k}`, kind: "frame", key: k, name, tier, note });
  // Dec 18：Allen 在 ChatGPT 生的第一批真圖（富士山），先排在最前面；其他還是示意圖
  for (const [k, name, tier, note] of [
    ["fujiCut", "富士山・立體剪紙", "bl", "你生的第一張真圖。剪紙疊層，粉紅雲、青綠湖。"],
    ["fujiGeo", "富士山・幾何平塗", "te", "你生的真圖。平塗色塊，太陽在山後面。"],
    ["fujiStamp", "富士山・橡皮章", "bl", "你生的真圖。只有青綠一個主色，留白最多。"],
  ]) ITEMS.push({ id: `banner:${k}`, kind: "banner", key: k, name, tier, note });
  Object.assign(IMAGES, {
    "banner:fujiCut": "banner-fuji-papercut.webp",
    "banner:fujiGeo": "banner-fuji-geometric.webp",
    "banner:fujiStamp": "banner-fuji-stamp.webp",
  });
  // 橫幅的紙色：寬螢幕上圖不會被裁，整張圖放中間，兩側補這個顏色（從原圖四角取的）
  const BANNER_BG = { "banner:fujiCut": "#f1e9e2", "banner:fujiGeo": "#f3ede4", "banner:fujiStamp": "#f5ebdf" };
  for (const [k, name, tier, note] of banners) ITEMS.push({ id: `banner:${k}`, kind: "banner", key: k, name, tier, note });
  for (const b of BADGES) ITEMS.push({ id: `badge:${b[0]}`, kind: "badge", key: b[0], name: b[1], tier: "te", note: `${b[5]}。寫完這個單元的題目就拿到，也可以用 80 代幣買。` });
  MINIS.forEach((m, i) => ITEMS.push({ id: `card:${MINI_UNIT[m.title] || i}`, kind: "card", key: i, name: m.title, tier: "bl", note: "寫完這個單元、最後全部答對就拿到，也可以用 200 代幣買。" }));
  ARTS.forEach((a, i) => ITEMS.push({ id: `art:${i}`, kind: "art", key: i, name: a[0], tier: "te", note: `${a[1]}・${a[3]}`, credit: "Wikimedia Commons，公有領域" }));
  TRACKS.forEach((t, i) => ITEMS.push({ id: `music:${i}`, kind: "music", key: i, name: t[0], tier: "bl", note: `${t[1]}・Wikimedia Commons 標為公有領域` }));
  const byId = new Map(ITEMS.map((x) => [x.id, x]));

  const KINDS = [
    ["frame", "頭像框", "戴在頭貼外圈，一次戴一個。"],
    ["banner", "橫幅", "個人資料頁最上面的那條，一次用一張。"],
    ["badge", "單元徽章", "放在個人資料頁的徽章展示框，可以放很多枚。"],
    ["card", "單元小卡", "個人資料頁「我的收藏」，最多擺 3 張。"],
    ["art", "名畫", "個人資料頁掛一幅，都是過了版權期的作品。"],
    ["music", "音樂", "個人資料頁的背景音樂，一次一首。"]
  ];

  // ---------------------------------------------------------------- 試戴（只存在這台裝置）
  const TRY_KEY = "quiz_prize_try_v1";
  const MULTI = { badge: 99, card: 3 };
  function readTry() {
    try {
      const v = JSON.parse(localStorage.getItem(TRY_KEY) || "{}");
      return { frame: v.frame || null, banner: v.banner || null, art: v.art || null, music: v.music || null,
        badge: Array.isArray(v.badge) ? v.badge.filter((id) => byId.has(id)) : [],
        card: Array.isArray(v.card) ? v.card.filter((id) => byId.has(id)) : [] };
    } catch (_) {
      return { frame: null, banner: null, art: null, music: null, badge: [], card: [] };
    }
  }
  function writeTry(v) {
    try { localStorage.setItem(TRY_KEY, JSON.stringify(v)); } catch (_) {}
  }
  const tryWord = (kind) => (kind === "frame" || kind === "badge" ? "試戴" : "試放");
  function isTrying(item, t = readTry()) {
    const cur = t[item.kind];
    return Array.isArray(cur) ? cur.includes(item.id) : cur === item.id;
  }
  // returns a short message for a toast
  function toggleTry(id) {
    const item = byId.get(id);
    if (!item) return "";
    const t = readTry();
    const cur = t[item.kind];
    let msg;
    if (Array.isArray(cur)) {
      if (cur.includes(id)) { t[item.kind] = cur.filter((x) => x !== id); msg = `拿下「${item.name}」`; }
      else {
        cur.push(id);
        while (cur.length > MULTI[item.kind]) cur.shift();
        msg = `${tryWord(item.kind)}「${item.name}」`;
      }
    } else if (cur === id) { t[item.kind] = null; msg = `拿下「${item.name}」`; }
    else { t[item.kind] = id; msg = `${tryWord(item.kind)}「${item.name}」`; }
    writeTry(t);
    listeners.forEach((fn) => { try { fn(); } catch (_) {} });
    return msg;
  }
  const listeners = [];

  // ---------------------------------------------------------------- 擁有（資料庫 prize_owned）
  // shop: null = 兌換還沒開放（還沒加表或離線），否則 { owned: Map(id -> "bought" | "earned"), balance }
  let shop = null;
  function setShopState(st) { shop = st; }
  const ownHow = (id) => {
    const item = byId.get(id);
    if (item && item.tier === "free") return "free";
    return shop?.owned?.get(id) || null;
  };
  // 已擁有的（給名片、展示框用）：徽章依兌換先後
  function ownedIds(kind) {
    if (!shop?.owned) return [];
    return [...shop.owned.keys()].filter((id) => byId.get(id)?.kind === kind);
  }

  // ---------------------------------------------------------------- 畫圖
  function frameSvg(key) {
    const fn = F[key];
    return fn ? `<svg class="pz-frame-svg" viewBox="0 0 140 140" aria-hidden="true">${fn()}</svg>` : "";
  }
  // 頭像框疊在頭貼上：avatarHtml 是原本的頭貼（字或照片）
  function framedAvatar(frameId, avatarHtml, cls = "") {
    const item = frameId && byId.get(frameId);
    const over = !item ? "" : (imgOf(item.id) ? `<img class="pz-frame-img" src="${imgOf(item.id)}" alt="">` : frameSvg(item.key));
    return `<div class="pz-avatar ${cls}${item ? " has-frame" : ""}"><div class="pz-face">${avatarHtml}</div>${over}</div>`;
  }
  function bannerHtml(bannerId) {
    const item = bannerId && byId.get(bannerId);
    if (!item) return "";
    if (imgOf(item.id)) {
      const bg = BANNER_BG[item.id] ? ` style="background:${BANNER_BG[item.id]}"` : "";
      return `<div class="pz-banner is-img"${bg}><img src="${imgOf(item.id)}" alt=""></div>`;
    }
    return `<div class="pz-banner">${B[item.key] ? B[item.key]() : ""}</div>`;
  }
  const unitInfo = (key) => {
    const b = BADGES.find((x) => x[0] === key);
    const u = UNITS.find((x) => x.key === key) || {};
    return { name: b ? b[1] : (u.name || key), sh: b ? b[2] : (u.sh || "circle"), has: Boolean(b) };
  };
  function badgeHtml(key) {
    const id = `badge:${key}`;
    if (imgOf(id)) return `<img class="pz-badge-img" src="${imgOf(id)}" alt="">`;
    return BADGES.some((x) => x[0] === key) ? mkBadge(key) : lockBadge(unitInfo(key).sh);
  }
  function previewHtml(item) {
    const img = imgOf(item.id);
    if (item.kind === "frame") return `<div class="pz-prev pz-prev-frame">${framedAvatar(item.id, "宇")}</div>`;
    if (item.kind === "banner") return `<div class="pz-prev pz-prev-banner">${bannerHtml(item.id)}</div>`;
    if (item.kind === "badge") return `<div class="pz-prev pz-prev-badge">${badgeHtml(item.key)}</div>`;
    if (item.kind === "card") return `<div class="pz-prev pz-prev-card">${img ? `<img src="${img}" alt="">` : mini(MINIS[item.key])}</div>`;
    if (item.kind === "art") return `<div class="pz-prev pz-prev-art">${img ? `<img src="${img}" alt="">` : ARTS[item.key][5]}</div>`;
    return `<div class="pz-prev pz-prev-music">${playerHtml(item)}</div>`;
  }
  function playerHtml(item) {
    return `<div class="pz-player"><span class="pz-play" aria-hidden="true">▶</span><span class="pz-track"><strong>${esc(item.name)}</strong><span>${esc(TRACKS[item.key][1])}・示意，還沒放音檔</span></span><span class="pz-eq" aria-hidden="true"><i></i><i></i><i></i></span></div>`;
  }

  // ---------------------------------------------------------------- 商店貨架
  function buyBtnHtml(item, tier) {
    if (item.tier === "or") return `<button type="button" class="btn sm" disabled>達成就拿到</button>`;
    if (item.tier === "free") return `<button type="button" class="btn sm" disabled>開始就有</button>`;
    const how = ownHow(item.id);
    if (how === "earned") return `<span class="pz-own is-earned">寫完拿到</span>`;
    if (how === "bought") return `<span class="pz-own">已兌換</span>`;
    if (!shop) return `<button type="button" class="btn sm" disabled>兌換還沒開放</button>`;
    const short = Number.isFinite(shop.balance) && shop.balance < tier.price;
    return `<button type="button" class="btn sm${short ? "" : " primary"}" data-pz-buy="${esc(item.id)}"${short ? ` data-pz-short="1"` : ""}>兌換 ${tier.price}</button>`;
  }
  function priceOf(id) {
    const item = byId.get(id);
    return item ? TIER[item.tier]?.price ?? null : null;
  }
  function nameOf(id) { return byId.get(id)?.name || id; }

  function shopHtml(tab) {
    const t = readTry();
    const kind = KINDS.some((k) => k[0] === tab) ? tab : "frame";
    const tabs = KINDS.map(([k, label]) => `<button type="button" class="pz-tab${k === kind ? " active" : ""}" data-pz-tab="${k}" role="tab" aria-selected="${k === kind}">${label}</button>`).join("");
    const desc = KINDS.find((k) => k[0] === kind)[2];
    const list = ITEMS.filter((x) => x.kind === kind).map((item) => {
      const tier = TIER[item.tier];
      const trying = isTrying(item, t);
      const price = item.kind === "badge" || item.kind === "card"
        ? `<span class="pz-price"><i style="background:${T.or}"></i>寫題拿</span><span class="pz-price"><i style="background:${tier.color}"></i>${tier.label}</span>`
        : `<span class="pz-price">${tier.color ? `<i style="background:${tier.color}"></i>` : ""}${tier.label}</span>`;
      return `
        <div class="pz-item${trying ? " is-trying" : ""}">
          ${previewHtml(item)}
          <div class="pz-item-text">
            <div class="pz-item-name">${esc(item.name)}</div>
            <div class="pz-prices">${price}</div>
            <div class="pz-item-note">${esc(item.note)}</div>
            ${item.credit ? `<div class="pz-item-credit">出處：${esc(item.credit)}</div>` : ""}
            <div class="pz-item-actions">
              <button type="button" class="btn sm${trying ? " primary" : ""}" data-pz-try="${esc(item.id)}">${trying ? "拿下" : tryWord(item.kind)}</button>
              ${buyBtnHtml(item, tier)}
            </div>
          </div>
        </div>`;
    }).join("");
    return `
      <div class="pz-admin-note">只有管理員看得到這個貨架，學生看到的還是「獎品準備中」。圖大多是示意。「試戴」「試放」不用代幣，只記在這台裝置；${shop ? "按「兌換」會真的扣代幣，兌換的東西會一直留著。" : "兌換要等資料庫加好兌換的表。"}</div>
      <div class="pz-tabs" role="tablist">${tabs}</div>
      <div class="pz-kind-desc">${esc(desc)}<span class="pz-size">換圖尺寸：${esc(SIZES[kind])}</span></div>
      <div class="pz-grid pz-grid-${kind}">${list}</div>`;
  }

  // ---------------------------------------------------------------- 個人資料頁
  // 徽章展示框：照章排；試戴中的顯示徽章，其餘是壓痕。
  function badgeCaseHtml() {
    const t = readTry();
    const chapters = [];
    for (const u of UNITS) {
      let ch = chapters.find((c) => c.name === u.chapter);
      if (!ch) { ch = { name: u.chapter, units: [] }; chapters.push(ch); }
      ch.units.push(u.key);
    }
    const rows = chapters.map((ch) => {
      const got = ch.units.filter((k) => ownHow(`badge:${k}`) || t.badge.includes(`badge:${k}`)).length;
      const slots = ch.units.map((k) => {
        const info = unitInfo(k);
        const how = ownHow(`badge:${k}`);
        const on = how || t.badge.includes(`badge:${k}`);
        const tag = how === "earned" ? `<span class="pz-done-stamp">寫完</span>` : how ? "" : `<span class="pz-slot-tag">試戴中</span>`;
        return on
          ? `<div class="pz-slot">${badgeHtml(k)}<span class="pz-slot-name">${esc(info.name)}</span>${tag}</div>`
          : `<div class="pz-slot is-locked">${lockBadge(info.sh)}<span class="pz-slot-name">${esc(info.name)}</span></div>`;
      }).join("");
      return `<div class="pz-case-row"><div class="pz-case-head"><strong>${esc(ch.name)}</strong><span>${got} / ${ch.units.length}</span></div><div class="pz-slots">${slots}</div></div>`;
    }).join("");
    return `
      <section class="pf-chart pz-case">
        <div class="pf-achieve-head"><div class="pf-chart-title">徽章展示</div><button type="button" class="btn sm" data-pz-shop="badge">去商店</button></div>
        <div class="pf-achieve-note">寫完一個單元的題目就拿到那個單元的徽章，也可以用 80 代幣兌換；兌換的沒有金色「寫完」小章。題目少於 5 題的單元先不給。</div>
        ${rows}
      </section>`;
  }

  // 我的收藏：小卡最多 3 張、名畫 1 幅、音樂 1 首；空位按了去商店
  function collectionHtml() {
    const t = readTry();
    const empty = (kind, label) => `<button type="button" class="pz-empty-slot" data-pz-shop="${kind}"><span>＋</span>${label}</button>`;
    const cards = [0, 1, 2].map((i) => {
      const item = t.card[i] && byId.get(t.card[i]);
      if (!item) return empty("card", "放一張小卡");
      const img = imgOf(item.id);
      return `<div class="pz-coll-card">${img ? `<img src="${img}" alt="">` : mini(MINIS[item.key])}</div>`;
    }).join("");
    const artItem = t.art && byId.get(t.art);
    const art = artItem
      ? `<figure class="pz-coll-art">${imgOf(artItem.id) ? `<img src="${imgOf(artItem.id)}" alt="">` : ARTS[artItem.key][5]}<figcaption><strong>${esc(artItem.name)}</strong><span>${esc(ARTS[artItem.key][1])}</span></figcaption></figure>`
      : empty("art", "掛一幅名畫");
    const musicItem = t.music && byId.get(t.music);
    const music = musicItem ? playerHtml(musicItem) : empty("music", "選一首背景音樂");
    return `
      <section class="pf-chart pz-coll">
        <div class="pf-achieve-head"><div class="pf-chart-title">我的收藏</div><button type="button" class="btn sm" data-pz-shop="card">去商店</button></div>
        <div class="pf-achieve-note">只有你自己看得到。</div>
        <div class="pz-coll-label">單元小卡</div>
        <div class="pz-coll-cards">${cards}</div>
        <div class="pz-coll-two">
          <div><div class="pz-coll-label">名畫</div>${art}</div>
          <div><div class="pz-coll-label">背景音樂</div>${music}</div>
        </div>
      </section>`;
  }

  // ---------------------------------------------------------------- 名片
  // 同學看到的只有這張名片：名字、頭貼＋頭像框、橫幅、最新 3 個徽章。
  // Email、答對率、作答紀錄不在名片上；管理員另外可以打開完整的個人頁。
  function cardOf(t = readTry()) {
    const badges = ownedIds("badge");
    for (const id of t.badge) if (!badges.includes(id)) badges.push(id);
    return { frame: t.frame, banner: t.banner, art: t.art, music: t.music,
      badges: badges.slice(-60), cards: t.card.slice() };
  }
  const safeImg = (src) => (typeof src === "string" && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src) ? src : "");
  function cardAvatarInner(row) {
    const src = safeImg(row.avatar_data);
    if (src) return `<img src="${esc(src)}" alt="">`;
    return esc(Array.from(String(row.name || "").trim())[0] || "同");
  }
  // row: { user_id, name, avatar_data, is_teacher, frame, banner, badges }
  function nameCardHtml(row, { size = "full", tag = "" } = {}) {
    const banner = row.banner && byId.has(row.banner)
      ? bannerHtml(row.banner)
      : `<div class="pz-banner pz-nc-plain" aria-hidden="true"></div>`;
    const frame = row.frame && byId.has(row.frame) ? row.frame : null;
    const ids = (Array.isArray(row.badges) ? row.badges : []).filter((id) => byId.has(id));
    const show = ids.slice(-3).reverse();
    const more = ids.length - show.length;
    const badges = show.map((id) => `<span class="pz-nc-badge" title="${esc(byId.get(id).name)}">${badgeHtml(byId.get(id).key)}</span>`).join("")
      + (more > 0 ? `<span class="pz-nc-more">+${more}</span>` : "");
    return `
      <div class="pz-nc is-${size}">
        ${banner}
        <div class="pz-nc-row">
          ${framedAvatar(frame, cardAvatarInner(row))}
          <div class="pz-nc-text">
            <div class="pz-nc-name">${esc(row.name || "同學")}${row.is_teacher ? `<span class="pz-nc-role">老師</span>` : ""}${tag ? `<span class="pz-nc-role is-me">${esc(tag)}</span>` : ""}</div>
            <div class="pz-nc-badges">${badges || `<span class="pz-nc-nobadge">還沒有徽章</span>`}</div>
          </div>
        </div>
      </div>`;
  }
  // state: { loading } | { missing } | { offline } | { error } | { rows, me }
  function classmatesHtml(state = {}) {
    let body;
    const meHtml = state.me ? `<div class="pz-coll-label">同學看到的你</div><div class="pz-mates-me">${nameCardHtml(state.me, { tag: "你" })}</div>` : "";
    if (state.loading) body = `<div class="pf-achieve-note">載入中…</div>`;
    else if (state.missing) body = `<div class="pz-mates-empty">資料庫還沒加名片的表。加好之後，這裡會列出每位同學的名片，你的試戴也會存到名片上。</div>`;
    else if (state.offline) body = `<div class="pz-mates-empty">目前離線，連上網路才看得到同學的名片。</div>`;
    else if (state.error) body = `<div class="pz-mates-empty">同學名片暫時讀不到，等一下再打開這頁試試。</div>`;
    else {
      const rows = (state.rows || []).filter((r) => r.user_id !== state.me?.user_id);
      const tiles = rows.map((r) => `<button type="button" class="pz-mate" data-pz-card="${esc(r.user_id)}" aria-label="看${esc(r.name || "同學")}的名片">${nameCardHtml(r, { size: "mini" })}</button>`).join("");
      body = `
        <div class="pz-coll-label">同學（${rows.length}）</div>
        ${rows.length ? `<div class="pz-mates">${tiles}</div>` : `<div class="pz-mates-empty">還沒有其他同學。</div>`}`;
    }
    return `
      <section class="pf-chart pz-mates-box" id="pzMatesBox">
        <div class="pf-achieve-head"><div class="pf-chart-title">同學名片</div></div>
        <div class="pf-achieve-note">同學點開你只會看到名片：名字、頭貼、頭像框、橫幅和最新 3 個徽章。Email、答對率和作答紀錄只有你自己和老師看得到。現在這一區只有管理員看得到。</div>
        ${meHtml}
        ${body}
      </section>`;
  }

  window.Prizes = {
    SIZES,
    IMAGES,
    ITEMS,
    readTry,
    toggleTry,
    onChange(fn) { listeners.push(fn); },
    shopHtml,
    framedAvatar,
    bannerHtml,
    badgeCaseHtml,
    collectionHtml,
    cardOf,
    setShopState,
    priceOf,
    nameOf,
    nameCardHtml,
    classmatesHtml
  };
})();
