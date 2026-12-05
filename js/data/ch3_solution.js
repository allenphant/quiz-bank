window.CHEM_CHAPTERS = window.CHEM_CHAPTERS || [];
window.CHEM_CHAPTERS.push({
  "id": "ch3_solution",
  "code": "第 3 章",
  "title": "液態與溶液",
  "subtitle": "選修化學 I（物質與能量・3-1～3-3）",
  "description": "涵蓋加熱曲線、純物質蒸氣壓、完全汽化折點與相對濕度、非揮發／雙揮發拉午耳定律、密閉鐘罩水轉移、正負偏差與亨利定律。",
  "checks": [
    "座標／邊界",
    "液相 X／氣相 Y",
    "總量與單位",
    "問法與因果"
  ],
  "overview": [
    {
      "title": "分子間作用力與飽和蒸氣壓",
      "body": "液態分子間作用力愈強，分子愈難掙脫液面進入氣相，因此同溫下飽和蒸氣壓愈小、莫耳汽化熱愈大、正常沸點愈高。"
    },
    {
      "title": "為什麼正常沸點定義在 760 mmHg",
      "body": "沸騰是液體內部形成氣泡並往上冒的現象，氣泡內飽和蒸氣壓必須撐得住外界壓力（P飽和 = P外界）才不會被壓扁；「正常沸點」即外界為標準 1 atm (760 mmHg) 時的沸騰溫度。"
    },
    {
      "title": "拉午耳定律與液相 X／氣相 Y",
      "body": "非揮發溶質 P = P°X溶劑、ΔP = P°X溶質；鐘罩平衡時最終水量正比於溶質總莫耳數 n。雙揮發理想溶液須嚴格區分液相 X 與氣相 Y（Y = P/P總），氣相平均分子量必用 Y 加權。"
    },
    {
      "title": "非理想偏差因果鏈與亨利定律",
      "body": "異種引力變弱 ⇒ 易揮發（正偏差上凸、吸熱 ΔH > 0、膨脹 ΔV > 0）；異種引力變強 ⇒ 難揮發（負偏差下凹、放熱 ΔH < 0、縮小 ΔV < 0）。亨利定律 S = kH·P分壓 必代該氣體分壓。"
    }
  ],
  "rows": [
    {
      "rowId": "r1",
      "catId": 1,
      "catShort": "加熱曲線與蒸氣壓",
      "title": "加熱曲線：熔點、沸點、比熱與相變潛熱",
      "summary": "由 Q = msΔT 得比熱與斜率成反比（斜率愈陡、比熱愈小）；水平段長度正比於熔化熱或汽化熱。",
      "questions": [
        {
          "no": 1,
          "variantLabel": "經典母題",
          "label": "經典母題 1-1",
          "type": "非選計算題",
          "svg": "<svg width=\"208\" height=\"142\" viewBox=\"0 0 265 180\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"42\" y1=\"114\" x2=\"232\" y2=\"114\"/><line x1=\"42\" y1=\"84\" x2=\"232\" y2=\"84\"/>\n        <line x1=\"42\" y1=\"54\" x2=\"232\" y2=\"54\"/><line x1=\"42\" y1=\"24\" x2=\"232\" y2=\"24\"/>\n        <line x1=\"76\" y1=\"22\" x2=\"76\" y2=\"144\"/><line x1=\"110\" y1=\"22\" x2=\"110\" y2=\"144\"/>\n        <line x1=\"144\" y1=\"22\" x2=\"144\" y2=\"144\"/><line x1=\"178\" y1=\"22\" x2=\"178\" y2=\"144\"/>\n        <line x1=\"212\" y1=\"22\" x2=\"212\" y2=\"144\"/>\n      </g>\n      <line x1=\"42\" y1=\"144\" x2=\"246\" y2=\"144\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"42\" y1=\"144\" x2=\"42\" y2=\"12\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"246,144 239,140 239,148\" fill=\"#0f172a\"/>\n      <polygon points=\"42,12 38,19 46,19\" fill=\"#0f172a\"/>\n      <text x=\"196\" y=\"174\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\">時間 (秒)</text>\n      <text x=\"20\" y=\"16\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\">溫度</text>\n      <text x=\"18\" y=\"29\" font-size=\"10\" fill=\"#475569\">(°C)</text>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"42\" y=\"159\">0</text><text x=\"76\" y=\"159\">200</text><text x=\"110\" y=\"159\">400</text>\n        <text x=\"144\" y=\"159\">600</text><text x=\"178\" y=\"159\">800</text><text x=\"212\" y=\"159\">1000</text>\n      </g>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"36\" y=\"118\">20</text><text x=\"36\" y=\"88\">40</text><text x=\"36\" y=\"58\">60</text>\n      </g>\n      <!-- scale: x = 42 + t*0.17, y = 144 - T*1.5 -->\n      <!-- 甲: (0,0)->(200,60)->(500,60)->(640,72) -->\n      <polyline points=\"42,144 76,54 127,54 152,36\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.3\"/>\n      <line x1=\"127\" y1=\"54\" x2=\"127\" y2=\"144\" stroke=\"#2563eb\" stroke-dasharray=\"3,2\" stroke-width=\"1\"/>\n      <!-- 乙: (0,0)->(300,40)->(700,40)->(850,56) -->\n      <polyline points=\"42,144 93,84 161,84 186,60\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.3\"/>\n      <line x1=\"93\" y1=\"84\" x2=\"93\" y2=\"144\" stroke=\"#dc2626\" stroke-dasharray=\"3,2\" stroke-width=\"1\"/>\n      <line x1=\"161\" y1=\"84\" x2=\"161\" y2=\"144\" stroke=\"#dc2626\" stroke-dasharray=\"3,2\" stroke-width=\"1\"/>\n      <!-- 丙: (0,0)->(400,30)->(900,30)->(1040,44) -->\n      <polyline points=\"42,144 110,99 195,99 220,76\" fill=\"none\" stroke=\"#0d9488\" stroke-width=\"2.3\"/>\n      <line x1=\"195\" y1=\"99\" x2=\"195\" y2=\"144\" stroke=\"#0d9488\" stroke-dasharray=\"3,2\" stroke-width=\"1\"/>\n      <text x=\"156\" y=\"37\" font-size=\"12\" font-weight=\"700\" fill=\"#2563eb\">甲</text>\n      <text x=\"190\" y=\"61\" font-size=\"12\" font-weight=\"700\" fill=\"#dc2626\">乙</text>\n      <text x=\"224\" y=\"77\" font-size=\"12\" font-weight=\"700\" fill=\"#0d9488\">丙</text>\n      <text x=\"36\" y=\"103\" font-size=\"10\" font-weight=\"700\" fill=\"#0d9488\" text-anchor=\"end\">30</text>\n    </svg>",
          "stem": "1 大氣壓下，取均為 5.0 g 的甲、乙、丙三種固態純物質，以相同穩定熱源分別加熱，其溫度與加熱時間關係如右圖所示（甲在 60°C 熔化、200→500 s；乙在 40°C 熔化、300→700 s；丙在 30°C 熔化、400→900 s）。試回答：<br>(1) 將三物質的熔點由高而低排列。<br>(2) 求甲、乙、丙三種固體各熔化 1 g 時所需的熱量比為何？<br>(3) 甲、乙、丙三種固體的比熱比為何？<br>(4) 丙固體加熱至 600 秒時，固體與液體質量的比為何？",
          "given": "",
          "options": [],
          "ans": "(1) 甲 > 乙 > 丙　(2) 3 : 4 : 5　(3) 4 : 9 : 16　(4) 3 : 2",
          "answerKeys": [],
          "note": "穩定熱源代表吸熱量 Q 正比於加熱時間 t；算固體比熱時 s ∝ t/ΔT（斜率的倒數），第 (4) 題留意問的是「固體 : 液體」。",
          "sol": "(1) 由水平線高度讀出熔點：甲 (60°C) > 乙 (40°C) > 丙 (30°C) → <b>甲 > 乙 > 丙</b>。<br>(2) 同質量下，每克熔化熱正比於水平段時間：甲(500−200) : 乙(700−300) : 丙(900−400) = 300 : 400 : 500 = <b>3 : 4 : 5</b>。<br>(3) s ∝ <span class=\"frac\"><span class=\"num\">t</span><span class=\"den\">ΔT</span></span>：甲 : 乙 : 丙 = <span class=\"frac\"><span class=\"num\">200</span><span class=\"den\">60</span></span> : <span class=\"frac\"><span class=\"num\">300</span><span class=\"den\">40</span></span> : <span class=\"frac\"><span class=\"num\">400</span><span class=\"den\">30</span></span> = <span class=\"frac\"><span class=\"num\">10</span><span class=\"den\">3</span></span> : <span class=\"frac\"><span class=\"num\">15</span><span class=\"den\">2</span></span> : <span class=\"frac\"><span class=\"num\">40</span><span class=\"den\">3</span></span> = 20 : 45 : 80 = <b>4 : 9 : 16</b>。<br>(4) 丙於 400～900 s 熔化（共 500 s），600 s 時已熔 200 s（液）、未熔 300 s（固）→ 固 : 液 = 300 : 200 = <b>3 : 2</b>。"
        },
        {
          "no": 3,
          "variantLabel": "類題 1",
          "label": "延伸類題 1-A",
          "type": "非選計算題",
          "svg": "<svg width=\"204\" height=\"142\" viewBox=\"0 0 262 182\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"54\" y1=\"120\" x2=\"238\" y2=\"120\"/><line x1=\"54\" y1=\"92\" x2=\"238\" y2=\"92\"/>\n        <line x1=\"54\" y1=\"64\" x2=\"238\" y2=\"64\"/><line x1=\"54\" y1=\"36\" x2=\"238\" y2=\"36\"/>\n        <line x1=\"86\" y1=\"26\" x2=\"86\" y2=\"148\"/><line x1=\"118\" y1=\"26\" x2=\"118\" y2=\"148\"/>\n        <line x1=\"150\" y1=\"26\" x2=\"150\" y2=\"148\"/><line x1=\"182\" y1=\"26\" x2=\"182\" y2=\"148\"/>\n        <line x1=\"214\" y1=\"26\" x2=\"214\" y2=\"148\"/>\n      </g>\n      <line x1=\"54\" y1=\"148\" x2=\"250\" y2=\"148\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"54\" y1=\"148\" x2=\"54\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"250,148 243,144 243,152\" fill=\"#0f172a\"/>\n      <polygon points=\"54,18 50,25 58,25\" fill=\"#0f172a\"/>\n      <text x=\"194\" y=\"177\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\">時間 (分)</text>\n      <text x=\"54\" y=\"12\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">溫度 (°C)</text>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"54\" y=\"163\">0</text><text x=\"86\" y=\"163\">2</text><text x=\"118\" y=\"163\">4</text>\n        <text x=\"150\" y=\"163\">6</text><text x=\"182\" y=\"163\">8</text><text x=\"214\" y=\"163\">10</text>\n      </g>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"48\" y=\"124\">20</text><text x=\"48\" y=\"96\">40</text>\n        <text x=\"48\" y=\"68\">60</text><text x=\"48\" y=\"40\">80</text>\n      </g>\n      <!-- (0,0)->(2,20)->(4,20)->(6,60)->(10,60)->(11.5,82) -->\n      <polyline points=\"54,148 86,120 118,120 150,64 214,64 236,32\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.6\"/>\n      <circle cx=\"86\" cy=\"120\" r=\"3\" fill=\"#2563eb\"/><circle cx=\"118\" cy=\"120\" r=\"3\" fill=\"#2563eb\"/>\n      <circle cx=\"150\" cy=\"64\" r=\"3\" fill=\"#dc2626\"/><circle cx=\"214\" cy=\"64\" r=\"3\" fill=\"#dc2626\"/>\n    </svg>",
          "stem": "將 100 g 的某固體純物質 X 在定壓下由 0°C 起以均勻熱源加熱，每分鐘供熱 500 cal，其溫度與時間關係如右圖所示（0→2 分升至 20°C；2→4 分水平；4→6 分升至 60°C；6→10 分水平）。試求：<br>(1) 物質 X 在該壓力下的沸點為多少 °C？<br>(2) 該液體的比熱為多少 cal/(g·°C)？<br>(3) 在沸點時，100 g 液態 X 完全汽化至少需吸熱多少 cal？（每克汽化熱為多少 cal/g？）",
          "given": "",
          "options": [],
          "ans": "(1) 60°C　(2) 0.25 cal/(g·°C)　(3) 2000 cal（20 cal/g）",
          "answerKeys": [],
          "note": "區分兩段水平線：第一段（20°C）為熔點、第二段（60°C）為沸點；中間斜段（4→6 分）才是純液體升溫。",
          "sol": "(1) 第二段水平線對應汽化沸騰過程，故沸點為 <b>60°C</b>。<br>(2) 純液體升溫為 4→6 分（2 min），吸熱 Q = 2 × 500 = 1000 cal，ΔT = 60 − 20 = 40°C → s<sub>液</sub> = <span class=\"frac\"><span class=\"num\">1000</span><span class=\"den\">100 × 40</span></span> = <b>0.25 cal/(g·°C)</b>。<br>(3) 汽化段為 6→10 分（4 min），總吸熱 = 4 × 500 = <b>2000 cal</b>；每克汽化熱 = 2000 ÷ 100 = <b>20 cal/g</b>。"
        }
      ]
    },
    {
      "rowId": "r2",
      "catId": 1,
      "catShort": "加熱曲線與蒸氣壓",
      "title": "純物質蒸氣壓曲線、正常沸點與降壓先沸騰",
      "summary": "同溫蒸氣壓愈大 ⇔ 分子引力愈小 ⇔ 汽化熱愈小 ⇔ 正常沸點愈低；正常沸點時所有純物質蒸氣壓皆為 760 mmHg。",
      "questions": [
        {
          "no": 2,
          "variantLabel": "經典母題",
          "label": "經典母題 1-2",
          "type": "多選題",
          "svg": "<svg width=\"204\" height=\"148\" viewBox=\"0 0 255 185\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"56\" y1=\"122\" x2=\"232\" y2=\"122\"/><line x1=\"56\" y1=\"94\" x2=\"232\" y2=\"94\"/>\n        <line x1=\"56\" y1=\"66\" x2=\"232\" y2=\"66\"/>\n        <line x1=\"98\" y1=\"28\" x2=\"98\" y2=\"150\"/><line x1=\"140\" y1=\"28\" x2=\"140\" y2=\"150\"/>\n        <line x1=\"182\" y1=\"28\" x2=\"182\" y2=\"150\"/><line x1=\"224\" y1=\"28\" x2=\"224\" y2=\"150\"/>\n      </g>\n      <line x1=\"56\" y1=\"44\" x2=\"232\" y2=\"44\" stroke=\"#dc2626\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <line x1=\"56\" y1=\"150\" x2=\"244\" y2=\"150\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"56\" y1=\"150\" x2=\"56\" y2=\"14\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"244,150 237,146 237,154\" fill=\"#0f172a\"/>\n      <polygon points=\"56,14 52,21 60,21\" fill=\"#0f172a\"/>\n      <text x=\"190\" y=\"178\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\">溫度 (°C)</text>\n      <text x=\"12\" y=\"20\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\">蒸氣壓</text>\n      <text x=\"6\" y=\"34\" font-size=\"10\" fill=\"#475569\">(mmHg)</text>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"56\" y=\"165\">0</text><text x=\"98\" y=\"165\">30</text><text x=\"140\" y=\"165\">60</text>\n        <text x=\"182\" y=\"165\">90</text><text x=\"224\" y=\"165\">120</text>\n      </g>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"50\" y=\"126\">200</text><text x=\"50\" y=\"98\">400</text><text x=\"50\" y=\"70\">600</text>\n      </g>\n      <text x=\"50\" y=\"48\" font-size=\"10.5\" font-weight=\"700\" fill=\"#dc2626\" text-anchor=\"end\">760</text>\n      <!-- 甲: hits 760 at ~35°C (x=105) -->\n      <path d=\"M 56,118 Q 88,104 105,44\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n      <!-- 乙: hits 760 at ~78°C (x=165) -->\n      <path d=\"M 56,136 Q 124,126 165,44\" fill=\"none\" stroke=\"#0d9488\" stroke-width=\"2.4\"/>\n      <!-- 丙: hits 760 at 100°C (x=196) -->\n      <path d=\"M 56,144 Q 148,138 196,44\" fill=\"none\" stroke=\"#d97706\" stroke-width=\"2.4\"/>\n      <text x=\"102\" y=\"34\" font-size=\"12\" font-weight=\"700\" fill=\"#2563eb\">甲</text>\n      <text x=\"163\" y=\"34\" font-size=\"12\" font-weight=\"700\" fill=\"#0d9488\">乙</text>\n      <text x=\"197\" y=\"34\" font-size=\"12\" font-weight=\"700\" fill=\"#d97706\">丙</text>\n    </svg>",
          "stem": "甲、乙、丙均為純物質，其飽和蒸氣壓與溫度的關係如右圖所示。下列敘述哪些正確？【應選 2 項】",
          "given": "",
          "options": [
            "(A) 同溫時飽和蒸氣壓：甲 > 乙 > 丙",
            "(B) 正常沸點：甲 > 乙 > 丙",
            "(C) 液態粒子間作用力：甲 > 乙 > 丙",
            "(D) 莫耳汽化熱：甲 > 乙 > 丙",
            "(E) 在各自正常沸點時，飽和蒸氣壓：甲 = 乙 = 丙"
          ],
          "ans": "(A)(E)",
          "answerKeys": [
            "A",
            "E"
          ],
          "note": "同溫畫垂直線比較蒸氣壓大小；畫 760 mmHg 水平線即可讀出各物質正常沸點，正常沸點時蒸氣壓皆為 1 atm。",
          "sol": "• (A) 對：同溫垂直線由高到低為 <b>甲 > 乙 > 丙</b>。<br>• (B)(C)(D) 皆錯：蒸氣壓愈小代表分子引力愈強、愈難揮發，故正常沸點、粒子作用力與莫耳汽化熱均為 <b>丙 > 乙 > 甲</b>。<br>• (E) 對：正常沸點即飽和蒸氣壓達 <b>760 mmHg</b> 時的溫度，故三者相等。選 <b>(A)(E)</b>。"
        },
        {
          "no": 4,
          "variantLabel": "類題 1",
          "label": "延伸類題 1-B",
          "type": "單選題",
          "svg": "",
          "stem": "下表為甲、乙、丙、丁四種純液體在不同溫度下的飽和蒸氣壓（mmHg）。若在 75°C 下使外界壓力由 1 atm 緩慢下降，下列敘述何者正確？\n                <table class=\"mini-tbl\">\n                  <thead><tr><th>溫度＼物質</th><th>甲 (mmHg)</th><th>乙 (mmHg)</th><th>丙 (mmHg)</th><th>丁 (mmHg)</th></tr></thead>\n                  <tbody>\n                    <tr><td>25°C</td><td>59</td><td>114</td><td>12</td><td>24</td></tr>\n                    <tr><td>50°C</td><td>222</td><td>317</td><td>56</td><td>110</td></tr>\n                    <tr><td>75°C</td><td>666</td><td>720</td><td>190</td><td>310</td></tr>\n                    <tr><td>100°C</td><td>813</td><td>886</td><td>365</td><td>760</td></tr>\n                    <tr><td>125°C</td><td>1393</td><td>1450</td><td>758</td><td>1360</td></tr>\n                  </tbody>\n                </table>",
          "given": "參考數值：1 atm = 760 mmHg",
          "options": [
            "(A) 1 atm 下沸點最高者為乙",
            "(B) 液態粒子間作用力大小排序為：乙 > 甲 > 丁 > 丙",
            "(C) 丁的正常沸點為 100°C",
            "(D) 75°C 降壓過程中，丙會最先沸騰",
            "(E) 丙的正常沸點低於 125°C"
          ],
          "ans": "(C)",
          "answerKeys": [
            "C"
          ],
          "note": "同溫下蒸氣壓最高者（乙）在降壓時最先與外界壓力相等而沸騰；100°C 剛好達 760 mmHg 者即正常沸點 100°C。",
          "sol": "• 同溫蒸氣壓：乙 > 甲 > 丁 > 丙 ⇒ 作用力與沸點排序相反：<b>丙 > 丁 > 甲 > 乙</b>（(A)(B) 錯）。<br>• 丁在 100°C 時蒸氣壓恰為 <b>760 mmHg</b>，故正常沸點為 <b>100°C</b>（<b>(C) 正確</b>）。<br>• 75°C 降壓時，乙（720 mmHg）最高會最先沸騰（(D) 錯）；丙在 125°C 僅 758 mmHg < 760，沸點高於 125°C（(E) 錯）。"
        }
      ]
    },
    {
      "rowId": "r3",
      "catId": 2,
      "catShort": "飽和邊界與相對濕度",
      "title": "含水容器定溫壓縮與「完全汽化折點」判讀",
      "summary": "定溫有液態水共存時水蒸氣壓固定為飽和值 P°；體積膨脹超過「完全汽化折點」後，水蒸氣才遵守波以耳定律。",
      "questions": [
        {
          "no": 5,
          "variantLabel": "經典母題",
          "label": "經典母題 2-1",
          "type": "單選題",
          "svg": "",
          "stem": "定溫下，某容積可變的密閉容器內含有少量液態水及空氣，測得總壓力為 <b>760 mmHg</b>。若在同溫下壓縮活塞使氣體體積減半（仍有液態水共存，忽略液態水體積），測得新總壓為 <b>1500 mmHg</b>，則此溫度下水的飽和蒸氣壓為多少 mmHg？",
          "given": "",
          "options": [
            "(A) 76",
            "(B) 60",
            "(C) 40",
            "(D) 20",
            "(E) 10"
          ],
          "ans": "(D) 20",
          "answerKeys": [
            "D"
          ],
          "note": "定溫壓縮時，僅乾燥空氣壓力變為 2 倍，水蒸氣會凝結而維持定值 x；列式 2(760 − x) + x = 1500 即可反推。",
          "sol": "設此溫度水的飽和蒸氣壓為 x mmHg，則原乾燥空氣分壓 = (760 − x) mmHg。<br>體積減半後：2(760 − x) + x = 1500 ⇒ 1520 − x = 1500 ⇒ x = <b>20 mmHg</b>，選 <b>(D)</b>。"
        },
        {
          "no": 6,
          "variantLabel": "類題 1",
          "label": "經典母題 2-2",
          "type": "單選題",
          "svg": "<svg width=\"204\" height=\"128\" viewBox=\"0 0 255 160\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <line x1=\"48\" y1=\"126\" x2=\"236\" y2=\"126\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"48\" y1=\"126\" x2=\"48\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"236,126 229,122 229,130\" fill=\"#0f172a\"/>\n      <polygon points=\"48,18 44,25 52,25\" fill=\"#0f172a\"/>\n      <text x=\"196\" y=\"152\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">V (L)</text>\n      <text x=\"52\" y=\"14\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\">P (mmHg)</text>\n      <g stroke=\"#94a3b8\" stroke-dasharray=\"3,2\" stroke-width=\"1.1\">\n        <line x1=\"92\" y1=\"54\" x2=\"92\" y2=\"126\"/>\n        <line x1=\"136\" y1=\"54\" x2=\"136\" y2=\"126\"/>\n        <line x1=\"180\" y1=\"78\" x2=\"180\" y2=\"126\"/>\n      </g>\n      <!-- Flat at P=27 (y=54) from V=0 to 10 (x=136), then hyperbola P=270/V: at V=15 (x=180), P=18 (y=78); at V=20 (x=224), P=13.5 (y=90) -->\n      <path d=\"M 48,54 L 136,54 Q 158,69 180,78 Q 202,85 224,90\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.5\"/>\n      <circle cx=\"136\" cy=\"54\" r=\"3.8\" fill=\"#dc2626\"/>\n      <text x=\"42\" y=\"58\" font-size=\"11\" font-weight=\"700\" fill=\"#dc2626\" text-anchor=\"end\">27</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"92\" y=\"141\">5</text><text x=\"136\" y=\"141\" font-weight=\"700\" fill=\"#0f172a\">10</text><text x=\"180\" y=\"141\">15</text>\n      </g>\n      <text x=\"144\" y=\"46\" font-size=\"10\" font-weight=\"700\" fill=\"#dc2626\">完全汽化折點</text>\n    </svg>",
          "stem": "一容積可變的容器內含適量水，在 27°C 下量得水蒸氣壓隨體積的變化如右圖（V ≤ 10 L 時定值 27 mmHg，V = 10 L 為完全汽化折點）。若在 <b>V = 1.0 L</b> 時再充入氮氣（N<sub>2</sub>）使氮氣分壓為 <b>600 mmHg</b>，則下列敘述何者<b>錯誤</b>？",
          "given": "參考數值：H₂O 莫耳質量 18.0 g/mol；1 atm = 760 mmHg；R = 0.082 L·atm/(mol·K)",
          "options": [
            "(A) 容器中水總量約為 0.26 g",
            "(B) 體積膨脹至 15 L 時，容器內總壓力為 67 mmHg",
            "(C) 體積膨脹至 3 L 時，容器內總壓力為 227 mmHg",
            "(D) 體積為 3 L 時，容器內液態水約重 0.18 g",
            "(E) 容器體積大於 10 L 時，水全部以氣態存在"
          ],
          "ans": "(B)",
          "answerKeys": [
            "B"
          ],
          "note": "10 L 是「完全汽化折點」：V ≤ 10 L 時水蒸氣鎖定 27 mmHg；但 V = 15 L 已超過折點，水蒸氣必須按 10/15 降壓！",
          "sol": "• (A) 對：以折點 10 L（全汽化且 P = 27/760 atm）算總水重 w = <span class=\"frac\"><span class=\"num\">(27/760) × 10 × 18</span><span class=\"den\">0.082 × 300</span></span> ≈ <b>0.26 g</b>。<br>• (B) <b>錯</b>：15 L 超過折點，水蒸氣壓降為 27 × <span class=\"frac\"><span class=\"num\">10</span><span class=\"den\">15</span></span> = 18 mmHg，N<sub>2</sub> 為 600 × <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">15</span></span> = 40 mmHg → 總壓 = <b>58 mmHg</b>（非 67）。<br>• (C)(D)(E) 對：3 L 未達折點，總壓 = 27 + 600/3 = 227 mmHg；液態水佔 7/10 約 0.18 g；大於 10 L 全為氣態。選 <b>(B)</b>。"
        }
      ]
    },
    {
      "rowId": "r4",
      "catId": 2,
      "catShort": "飽和邊界與相對濕度",
      "title": "相對濕度與密閉容器加水「是否達飽和」邊界",
      "summary": "一律先假設全汽化算 P假想：若 P假想 ≥ P° 則達飽和取 P°（有液共存）；若 P假想 < P° 則全汽化取 P假想（無液殘留）。",
      "questions": [
        {
          "no": 7,
          "variantLabel": "經典母題",
          "label": "延伸類題 2-A",
          "type": "非選計算題",
          "svg": "<svg width=\"204\" height=\"145\" viewBox=\"0 0 255 182\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"52\" y1=\"126\" x2=\"230\" y2=\"126\"/><line x1=\"52\" y1=\"104\" x2=\"230\" y2=\"104\"/>\n        <line x1=\"52\" y1=\"82\" x2=\"230\" y2=\"82\"/><line x1=\"52\" y1=\"60\" x2=\"230\" y2=\"60\"/>\n        <line x1=\"52\" y1=\"38\" x2=\"230\" y2=\"38\"/>\n        <line x1=\"94\" y1=\"24\" x2=\"94\" y2=\"148\"/><line x1=\"136\" y1=\"24\" x2=\"136\" y2=\"148\"/>\n        <line x1=\"157\" y1=\"24\" x2=\"157\" y2=\"148\"/><line x1=\"178\" y1=\"24\" x2=\"178\" y2=\"148\"/>\n        <line x1=\"220\" y1=\"24\" x2=\"220\" y2=\"148\"/>\n      </g>\n      <line x1=\"52\" y1=\"148\" x2=\"242\" y2=\"148\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"52\" y1=\"148\" x2=\"52\" y2=\"16\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"242,148 235,144 235,152\" fill=\"#0f172a\"/>\n      <polygon points=\"52,16 48,23 56,23\" fill=\"#0f172a\"/>\n      <text x=\"188\" y=\"177\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\">溫度 (°C)</text>\n      <text x=\"14\" y=\"20\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\">蒸氣壓</text>\n      <text x=\"14\" y=\"33\" font-size=\"10\" fill=\"#475569\">(atm)</text>\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"52\" y=\"163\">0</text><text x=\"94\" y=\"163\">10</text><text x=\"136\" y=\"163\">20</text>\n        <text x=\"157\" y=\"163\" font-weight=\"700\" fill=\"#0d9488\">25</text>\n        <text x=\"178\" y=\"163\" font-weight=\"700\" fill=\"#dc2626\">30</text><text x=\"220\" y=\"163\">40</text>\n      </g>\n      <g font-size=\"10\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"47\" y=\"130\">0.01</text><text x=\"47\" y=\"108\">0.02</text>\n        <text x=\"47\" y=\"86\">0.03</text><text x=\"47\" y=\"64\">0.04</text><text x=\"47\" y=\"42\">0.05</text>\n      </g>\n      <!-- Water curve: (0,0.006)=(52,135), (20,0.023)=(136,97), (25,0.030)=(157,82), (30,0.040)=(178,60), (40,0.07)=(215,24) -->\n      <path d=\"M 52,136 Q 112,126 157,82 Q 178,60 214,24\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <line x1=\"52\" y1=\"82\" x2=\"157\" y2=\"82\" stroke=\"#0d9488\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <line x1=\"52\" y1=\"60\" x2=\"178\" y2=\"60\" stroke=\"#dc2626\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <circle cx=\"157\" cy=\"82\" r=\"3.4\" fill=\"#0d9488\"/>\n      <circle cx=\"178\" cy=\"60\" r=\"3.4\" fill=\"#2563eb\"/>\n      <circle cx=\"178\" cy=\"126\" r=\"4\" fill=\"#dc2626\"/>\n      <text x=\"186\" y=\"129\" font-size=\"12\" font-weight=\"700\" fill=\"#dc2626\">A</text>\n    </svg>",
          "stem": "水的飽和蒸氣壓曲線如右圖所示（25°C 飽和蒸氣壓 = 0.030 atm；30°C 飽和蒸氣壓 = 0.040 atm；A 點為 30°C、0.010 atm）。試回答：<br>(1) 溫度 30°C 時，A 點的相對濕度為多少 %？<br>(2) 溫度 25°C 時，在 10.0 L 抽真空密閉容器中注入 <b>1.0 g</b> 純水，達平衡後容器內的水蒸氣壓為多少 atm？（請寫出判斷過程）",
          "given": "參考數值：H₂O 莫耳質量 18.0 g/mol；25°C 下 RT = 24.4 L·atm/mol",
          "options": [],
          "ans": "(1) 25%　(2) 0.030 atm（達飽和，有液態水共存）",
          "answerKeys": [],
          "note": "第 (2) 題不可直接把 PV = nRT 算出來的數字當答案，務必與 25°C 飽和蒸氣壓上限 0.030 atm 比較大小！",
          "sol": "(1) 相對濕度 RH = <span class=\"frac\"><span class=\"num\">0.010</span><span class=\"den\">0.040</span></span> × 100% = <b>25%</b>。<br>(2) 先假設 1.0 g 水全汽化：P<sub>假想</sub> = <span class=\"frac\"><span class=\"num\">(1.0 / 18.0) × 24.4</span><span class=\"den\">10.0</span></span> ≈ <b>0.136 atm</b>。<br>因 0.136 atm > 25°C 飽和上限 0.030 atm，故部分水蒸氣凝結達飽和，實際水蒸氣壓為 <b>0.030 atm</b>。"
        },
        {
          "no": 8,
          "variantLabel": "類題 1",
          "label": "延伸類題 2-B",
          "type": "單選題",
          "svg": "",
          "stem": "在 27°C（此溫度水的飽和蒸氣壓為 <b>0.035 atm</b>）下，將 <b>0.180 g</b> 純水注入一個 <b>12.3 L</b> 抽真空的密閉剛性容器中，達平衡後容器內的水蒸氣壓與水的狀態為何？",
          "given": "參考數值：H₂O 莫耳質量 18.0 g/mol；R = 0.082 L·atm/(mol·K)",
          "options": [
            "(A) 0.020 atm，且容器內無液態水殘留",
            "(B) 0.020 atm，且容器內尚有液態水共存",
            "(C) 0.035 atm，且容器內無液態水殘留",
            "(D) 0.035 atm，且容器內尚有液態水共存",
            "(E) 0.040 atm，且容器內尚有液態水共存"
          ],
          "ans": "(A) 0.020 atm，無液態水殘留",
          "answerKeys": [
            "A"
          ],
          "note": "與第 7 題對照：本題假想全汽化壓力小於飽和上限，代表水已全數汽化完畢、不會達飽和。",
          "sol": "1. 水莫耳數 n = <span class=\"frac\"><span class=\"num\">0.180</span><span class=\"den\">18.0</span></span> = <b>0.010 mol</b>；27°C → RT = <b>24.6</b>。<br>2. 假想全汽化壓力 P<sub>假想</sub> = <span class=\"frac\"><span class=\"num\">0.010 × 24.6</span><span class=\"den\">12.3</span></span> = <b>0.020 atm</b> < 0.035 atm（未達飽和）。<br>3. 故純水全部汽化、<b>無液態水殘留</b>，容器內水蒸氣壓即為 <b>0.020 atm</b>，選 <b>(A)</b>。"
        }
      ]
    },
    {
      "rowId": "r5",
      "catId": 3,
      "catShort": "非揮發拉午耳與鐘罩",
      "title": "非揮發溶質拉午耳定律（托里切利水銀柱與 ΔP）",
      "summary": "P = P°·X溶劑、ΔP = P°·X溶質（兩者相加等於 P°）；水銀柱被蒸氣壓下之下降量即為溶液蒸氣壓。",
      "questions": [
        {
          "no": 9,
          "variantLabel": "經典母題",
          "label": "經典母題 3-1",
          "type": "非選計算題",
          "svg": "<svg width=\"218\" height=\"138\" viewBox=\"0 0 280 176\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <!-- Tube 甲 (vacuum, 760 mm) -->\n      <rect x=\"20\" y=\"132\" width=\"56\" height=\"22\" fill=\"#94a3b8\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <path d=\"M 41,142 L 41,24 A 7,7 0 0 1 55,24 L 55,142\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <rect x=\"42\" y=\"42\" width=\"12\" height=\"100\" fill=\"#64748b\"/>\n      <text x=\"26\" y=\"34\" font-size=\"10\" fill=\"#475569\" text-anchor=\"middle\">真空</text>\n      <text x=\"64\" y=\"92\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\">760</text>\n      <text x=\"64\" y=\"104\" font-size=\"9.5\" fill=\"#475569\">mm</text>\n      <text x=\"48\" y=\"170\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">甲（真空）</text>\n\n      <!-- Tube 乙 (pure water, 736 mm) -->\n      <rect x=\"110\" y=\"132\" width=\"56\" height=\"22\" fill=\"#94a3b8\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <path d=\"M 131,142 L 131,24 A 7,7 0 0 1 145,24 L 145,142\" fill=\"#e0f2fe\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <rect x=\"132\" y=\"64\" width=\"12\" height=\"78\" fill=\"#64748b\"/>\n      <text x=\"138\" y=\"13\" font-size=\"10\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">水蒸氣</text>\n      <text x=\"153\" y=\"96\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\">736</text>\n      <text x=\"153\" y=\"108\" font-size=\"9.5\" fill=\"#475569\">mm</text>\n      <text x=\"138\" y=\"170\" font-size=\"11.5\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">乙（純水）</text>\n\n      <!-- Tube 丙 (50% X solution, 744 mm) -->\n      <rect x=\"200\" y=\"132\" width=\"56\" height=\"22\" fill=\"#94a3b8\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <path d=\"M 221,142 L 221,24 A 7,7 0 0 1 235,24 L 235,142\" fill=\"#ccfbf1\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <rect x=\"222\" y=\"56\" width=\"12\" height=\"86\" fill=\"#64748b\"/>\n      <text x=\"228\" y=\"13\" font-size=\"10\" font-weight=\"700\" fill=\"#0d9488\" text-anchor=\"middle\">水蒸氣</text>\n      <text x=\"243\" y=\"94\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0d9488\">744</text>\n      <text x=\"243\" y=\"106\" font-size=\"9.5\" fill=\"#475569\">mm</text>\n      <text x=\"228\" y=\"170\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0d9488\" text-anchor=\"middle\">丙（50% X）</text>\n    </svg>",
          "stem": "25°C 時，如右圖所示，將純水注入乙汞槽玻璃管內，汞柱降至 736 mm；將含某非揮發性、非電解質溶質 X 且<b>重量百分率濃度為 50%</b> 的水溶液注入丙管，汞柱降至 744 mm（甲管真空對照為 760 mm）。試求：<br>(1) 25°C 時純水的飽和蒸氣壓為多少 mmHg？<br>(2) 50% 水溶液的蒸氣壓為多少 mmHg？<br>(3) 溶質 X 的分子量為何？",
          "given": "參考數值：H₂O 分子量 = 18.0",
          "options": [],
          "ans": "(1) 24 mmHg　(2) 16 mmHg　(3) 36",
          "answerKeys": [],
          "note": "水銀柱被上方蒸氣往下壓，故蒸氣壓 = 760 − 管內汞柱高；重量百分率 50% 可直接設取 100 g 溶液（水 50 g、X 50 g）。",
          "sol": "(1) 純水蒸氣壓 P° = 760 − 736 = <b>24 mmHg</b>。<br>(2) 溶液蒸氣壓 P = 760 − 744 = <b>16 mmHg</b>。<br>(3) X<sub>水</sub> = <span class=\"frac\"><span class=\"num\">16</span><span class=\"den\">24</span></span> = <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">3</span></span> ⇒ n<sub>水</sub> : n<sub>X</sub> = 2 : 1；取 50 g 水與 50 g X：<span class=\"frac\"><span class=\"num\">50</span><span class=\"den\">18</span></span> : <span class=\"frac\"><span class=\"num\">50</span><span class=\"den\">M</span></span> = 2 : 1 ⇒ M = <b>36</b>。"
        },
        {
          "no": 11,
          "variantLabel": "類題 1",
          "label": "延伸類題 3-A",
          "type": "單選題",
          "svg": "",
          "stem": "25°C 時，將 <b>90.0 g</b> 葡萄糖（C<sub>6</sub>H<sub>12</sub>O<sub>6</sub>）溶於 <b>99.0 g</b> 純水中形成稀薄水溶液。則此溶液的<b>蒸氣壓</b>與<b>蒸氣壓下降量（ΔP）</b>分別為多少 mmHg？",
          "given": "參考數值：分子量 C₆H₁₂O₆ = 180、H₂O = 18；25°C 純水飽和蒸氣壓 = 24.0 mmHg",
          "options": [
            "(A) 22.0 mmHg、2.0 mmHg",
            "(B) 20.0 mmHg、4.0 mmHg",
            "(C) 18.0 mmHg、6.0 mmHg",
            "(D) 2.0 mmHg、22.0 mmHg",
            "(E) 24.0 mmHg、0.0 mmHg"
          ],
          "ans": "(A) 22.0 mmHg、2.0 mmHg",
          "answerKeys": [
            "A"
          ],
          "note": "分清兩個公式：溶液蒸氣壓 P 乘「溶劑莫耳分率」、蒸氣壓下降量 ΔP 乘「溶質莫耳分率」，兩者相加必等於 P°。",
          "sol": "1. n<sub>葡萄糖</sub> = <span class=\"frac\"><span class=\"num\">90.0</span><span class=\"den\">180</span></span> = <b>0.50 mol</b>；n<sub>水</sub> = <span class=\"frac\"><span class=\"num\">99.0</span><span class=\"den\">18</span></span> = <b>5.50 mol</b>；總莫耳數 = <b>6.00 mol</b>。<br>2. P = 24.0 × <span class=\"frac\"><span class=\"num\">5.50</span><span class=\"den\">6.00</span></span> = <b>22.0 mmHg</b>；ΔP = 24.0 × <span class=\"frac\"><span class=\"num\">0.50</span><span class=\"den\">6.00</span></span> = <b>2.0 mmHg</b>，選 <b>(A)</b>。"
        }
      ]
    },
    {
      "rowId": "r6",
      "catId": 3,
      "catShort": "非揮發拉午耳與鐘罩",
      "title": "密閉鐘罩多杯蒸氣壓平衡水轉移實驗",
      "summary": "平衡時各杯蒸氣壓與濃度皆相等 ⇒ 最終水量／體積正比於「溶質總莫耳數 n = M×V」；純水杯最後必完全蒸乾。",
      "questions": [
        {
          "no": 10,
          "variantLabel": "經典母題",
          "label": "經典母題 3-2",
          "type": "非選計算題",
          "svg": "<svg width=\"210\" height=\"122\" viewBox=\"0 0 270 155\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <!-- Bell jar -->\n      <rect x=\"12\" y=\"130\" width=\"246\" height=\"12\" rx=\"4\" fill=\"#cbd5e1\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <path d=\"M 24,130 L 24,52 Q 24,22 135,22 Q 246,22 246,52 L 246,130\" fill=\"#f8fafc\" fill-opacity=\"0.5\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <circle cx=\"135\" cy=\"15\" r=\"7\" fill=\"#e2e8f0\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <!-- Beaker A -->\n      <rect x=\"38\" y=\"72\" width=\"54\" height=\"56\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <rect x=\"39\" y=\"88\" width=\"52\" height=\"39\" fill=\"#bae6fd\"/>\n      <text x=\"65\" y=\"65\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">A 純水</text>\n      <text x=\"65\" y=\"112\" font-size=\"10\" fill=\"#0369a1\" text-anchor=\"middle\">1000 g</text>\n      <!-- Beaker B -->\n      <rect x=\"108\" y=\"72\" width=\"54\" height=\"56\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <rect x=\"109\" y=\"98\" width=\"52\" height=\"29\" fill=\"#fde68a\"/>\n      <text x=\"135\" y=\"65\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">B 葡萄糖</text>\n      <text x=\"135\" y=\"116\" font-size=\"9.5\" fill=\"#92400e\" text-anchor=\"middle\">54g / 500g</text>\n      <!-- Beaker C -->\n      <rect x=\"178\" y=\"72\" width=\"54\" height=\"56\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.5\"/>\n      <rect x=\"179\" y=\"98\" width=\"52\" height=\"29\" fill=\"#a7f3d0\"/>\n      <text x=\"205\" y=\"65\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">C 尿素</text>\n      <text x=\"205\" y=\"116\" font-size=\"9.5\" fill=\"#065f46\" text-anchor=\"middle\">12g / 500g</text>\n      <text x=\"135\" y=\"152\" font-size=\"10\" fill=\"#475569\" text-anchor=\"middle\">密閉鐘罩（定溫達平衡）</text>\n    </svg>",
          "stem": "常溫下，密閉鐘罩內放置 A、B、C 三個相同燒杯，初始組成如右圖：A 杯為純水 1000 g；B 杯含 <b>54.0 g 葡萄糖</b>（C<sub>6</sub>H<sub>12</sub>O<sub>6</sub>）與 500 g 水；C 杯含 <b>12.0 g 尿素</b>（CO(NH<sub>2</sub>)<sub>2</sub>）與 500 g 水。經長時間達平衡後，試求：<br>(1) A、B、C 三個燒杯內的水量各為多少 g？<br>(2) 達平衡時，B 燒杯的重量莫耳濃度為多少 m？",
          "given": "參考數值：分子量 C₆H₁₂O₆ = 180、CO(NH₂)₂ = 60",
          "options": [],
          "ans": "(1) A：0 g、B：1200 g、C：800 g　(2) 0.25 m",
          "answerKeys": [],
          "note": "純水蒸氣壓永遠高於溶液，故 A 杯會完全蒸乾；把全部總水量 2000 g 按 B、C 溶質莫耳數比分配即可。",
          "sol": "1. 總水量 = 1000 + 500 + 500 = <b>2000 g</b>；A 杯純水最後全數蒸發為 <b>0 g</b>。<br>2. 溶質莫耳數：n<sub>B</sub> = <span class=\"frac\"><span class=\"num\">54.0</span><span class=\"den\">180</span></span> = <b>0.30 mol</b>、n<sub>C</sub> = <span class=\"frac\"><span class=\"num\">12.0</span><span class=\"den\">60</span></span> = <b>0.20 mol</b>（比為 3 : 2）。<br>(1) B 水量 = 2000 × <span class=\"frac\"><span class=\"num\">3</span><span class=\"den\">5</span></span> = <b>1200 g</b>；C 水量 = 2000 × <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">5</span></span> = <b>800 g</b>。　(2) m<sub>B</sub> = <span class=\"frac\"><span class=\"num\">0.30 mol</span><span class=\"den\">1.20 kg</span></span> = <b>0.25 m</b>。"
        },
        {
          "no": 12,
          "variantLabel": "類題 1",
          "label": "延伸類題 3-B",
          "type": "單選題",
          "svg": "",
          "stem": "一密閉鐘罩中，有三個相同的燒杯分別裝入三種非電解質水溶液：<br>甲：<b>0.10 M</b> 尿素水溶液 <b>60 mL</b>；乙：<b>0.20 M</b> 蔗糖水溶液 <b>20 mL</b>；丙：<b>0.30 M</b> 葡萄糖水溶液 <b>30 mL</b>。<br>系統達蒸氣壓平衡後，各杯溶液的體積大小關係為何？",
          "given": "",
          "options": [
            "(A) 甲 = 乙 = 丙",
            "(B) 甲 > 乙 > 丙",
            "(C) 丙 > 乙 > 甲",
            "(D) 乙 > 丙 > 甲",
            "(E) 丙 > 甲 > 乙"
          ],
          "ans": "(E) 丙 > 甲 > 乙",
          "answerKeys": [
            "E"
          ],
          "note": "不可只看原本的體積莫耳濃度 M 大小，必須先乘出各杯的「溶質總莫耳數 n = M × V」，溶質越多最後吸水體積越大。",
          "sol": "計算各杯溶質總莫耳數 n = M × V：<br>• 甲：0.10 × 60 = <b>6.0 mmol</b>；乙：0.20 × 20 = <b>4.0 mmol</b>；丙：0.30 × 30 = <b>9.0 mmol</b>。<br>平衡時各杯濃度相等，故溶液體積與溶質莫耳數成正比 → <b>丙 > 甲 > 乙</b>，選 <b>(E)</b>。"
        }
      ]
    },
    {
      "rowId": "r7",
      "catId": 4,
      "catShort": "雙揮發液相與氣相",
      "title": "雙揮發理想溶液：液相 X、氣相 Y 與分壓相等反推",
      "summary": "嚴格分開液相 X（套拉午耳 P = P°X）與氣相 Y（套道耳頓 Y = P/P總），善用兩式聯立反推純液 P° 或莫耳數。",
      "questions": [
        {
          "no": 13,
          "variantLabel": "經典母題",
          "label": "經典母題 4-1",
          "type": "非選計算題",
          "svg": "",
          "stem": "100°C 時，取 <b>4.0 mol</b> 甲苯與 <b>1.0 mol</b> 環己烷混合形成理想溶液。達平衡時測得溶液總蒸氣壓為 <b>700 mmHg</b>，並測得<b>蒸氣中甲苯的莫耳分率為 0.50</b>。試求：<br>(1) 蒸氣中，環己烷的分壓為多少 mmHg？<br>(2) 100°C 時，純甲苯的飽和蒸氣壓為多少 mmHg？<br>(3) 100°C 時，純環己烷的飽和蒸氣壓為多少 mmHg？",
          "given": "",
          "options": [],
          "ans": "(1) 350 mmHg　(2) 437.5 mmHg　(3) 1750 mmHg",
          "answerKeys": [],
          "note": "分清楚題目給的 4 mol : 1 mol 是「液相 X」（0.8 與 0.2），0.50 則是「氣相 Y」，透過分壓 P = P總·Y = P°·X 銜接。",
          "sol": "液相：X<sub>甲苯</sub> = 4/5 = <b>0.80</b>、X<sub>環己烷</sub> = <b>0.20</b>；氣相：Y<sub>甲苯</sub> = 0.50 ⇒ Y<sub>環己烷</sub> = <b>0.50</b>。<br>(1) P<sub>環己烷</sub> = 700 × 0.50 = <b>350 mmHg</b>（P<sub>甲苯</sub> 亦為 350 mmHg）。<br>(2) P°<sub>甲苯</sub> = <span class=\"frac\"><span class=\"num\">350</span><span class=\"den\">0.80</span></span> = <b>437.5 mmHg</b>。　(3) P°<sub>環己烷</sub> = <span class=\"frac\"><span class=\"num\">350</span><span class=\"den\">0.20</span></span> = <b>1750 mmHg</b>。"
        },
        {
          "no": 15,
          "variantLabel": "類題 1",
          "label": "延伸類題 4-A",
          "type": "單選題",
          "svg": "",
          "stem": "定溫下，甲、乙兩種純液體的飽和蒸氣壓分別為 <b>500 mmHg</b> 及 <b>300 mmHg</b>。取 <b>3.0 mol</b> 的甲與未知莫耳數的乙混合形成理想溶液，達平衡後測得<b>甲與乙的蒸氣壓相等</b>。則混合溶液中乙的莫耳數與溶液總蒸氣壓分別為何？",
          "given": "",
          "options": [
            "(A) 5.0 mol、375 mmHg",
            "(B) 5.0 mol、400 mmHg",
            "(C) 1.8 mol、375 mmHg",
            "(D) 3.0 mol、400 mmHg",
            "(E) 5.0 mol、187.5 mmHg"
          ],
          "ans": "(A) 5.0 mol、375 mmHg",
          "answerKeys": [
            "A"
          ],
          "note": "分壓相等即 P°甲·n甲 = P°乙·n乙（總莫耳數直接消去）；算出單一分壓 187.5 mmHg 後記得乘 2 才是溶液總蒸氣壓。",
          "sol": "1. 由 P<sub>甲</sub> = P<sub>乙</sub> 得 500 × n<sub>甲</sub> = 300 × n<sub>乙</sub> ⇒ 500 × 3.0 = 300 × n<sub>乙</sub> ⇒ n<sub>乙</sub> = <b>5.0 mol</b>。<br>2. P<sub>甲</sub> = 500 × <span class=\"frac\"><span class=\"num\">3.0</span><span class=\"den\">3.0 + 5.0</span></span> = 187.5 mmHg → P<sub>總</sub> = 187.5 × 2 = <b>375 mmHg</b>，選 <b>(A)</b>。"
        }
      ]
    },
    {
      "rowId": "r8",
      "catId": 4,
      "catShort": "雙揮發液相與氣相",
      "title": "理想溶液雙底軸圖形與氣相平均分子量計算",
      "summary": "認清左右雙底軸方向；易揮發成分在氣相必較富集（Y > X），計算氣相平均分子量時務必以氣相 Y 加權。",
      "questions": [
        {
          "no": 14,
          "variantLabel": "經典母題",
          "label": "經典母題 4-2",
          "type": "非選計算題",
          "svg": "<svg width=\"204\" height=\"150\" viewBox=\"0 0 262 192\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"60\" y1=\"114\" x2=\"220\" y2=\"114\"/><line x1=\"60\" y1=\"86\" x2=\"220\" y2=\"86\"/>\n        <line x1=\"60\" y1=\"58\" x2=\"220\" y2=\"58\"/><line x1=\"60\" y1=\"30\" x2=\"220\" y2=\"30\"/>\n        <line x1=\"124\" y1=\"26\" x2=\"124\" y2=\"142\"/>\n      </g>\n      <line x1=\"60\" y1=\"142\" x2=\"220\" y2=\"142\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"60\" y1=\"142\" x2=\"60\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"220\" y1=\"142\" x2=\"220\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <text x=\"60\" y=\"13\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">蒸氣壓 (mmHg)</text>\n      <!-- y = 142 - P*1.4: 20->114, 40->86, 60->58, 80->30 -->\n      <g font-size=\"10.5\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"53\" y=\"146\">0</text><text x=\"53\" y=\"118\">20</text>\n        <text x=\"53\" y=\"90\">40</text><text x=\"53\" y=\"62\">60</text><text x=\"53\" y=\"34\">80</text>\n      </g>\n      <!-- P_苯: (60,142) -> (220,58) -->\n      <line x1=\"60\" y1=\"142\" x2=\"220\" y2=\"58\" stroke=\"#2563eb\" stroke-width=\"2.1\"/>\n      <!-- P_甲苯: (60,114) -> (220,142) -->\n      <line x1=\"60\" y1=\"114\" x2=\"220\" y2=\"142\" stroke=\"#dc2626\" stroke-width=\"2.1\"/>\n      <!-- P_總: (60,114) -> (220,58) -->\n      <line x1=\"60\" y1=\"114\" x2=\"220\" y2=\"58\" stroke=\"#0f766e\" stroke-width=\"2.6\"/>\n      <text x=\"128\" y=\"68\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f766e\" text-anchor=\"middle\">溶液總壓</text>\n      <text x=\"180\" y=\"102\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\">苯</text>\n      <text x=\"108\" y=\"136\" font-size=\"10.5\" font-weight=\"700\" fill=\"#dc2626\">甲苯</text>\n      <!-- Dual x-axes -->\n      <text x=\"60\" y=\"158\" font-size=\"10.5\" fill=\"#0f172a\" text-anchor=\"middle\">0</text>\n      <text x=\"124\" y=\"158\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">0.4</text>\n      <text x=\"220\" y=\"158\" font-size=\"10.5\" fill=\"#0f172a\" text-anchor=\"middle\">1</text>\n      <text x=\"140\" y=\"172\" font-size=\"10\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">X苯 →</text>\n      <text x=\"60\" y=\"185\" font-size=\"10\" fill=\"#dc2626\" text-anchor=\"middle\">1</text>\n      <text x=\"140\" y=\"186\" font-size=\"10\" font-weight=\"700\" fill=\"#dc2626\" text-anchor=\"middle\">← X甲苯</text>\n      <text x=\"220\" y=\"185\" font-size=\"10\" fill=\"#dc2626\" text-anchor=\"middle\">0</text>\n    </svg>",
          "stem": "25°C 時，苯（C<sub>6</sub>H<sub>6</sub>）與甲苯（C<sub>7</sub>H<sub>8</sub>）形成理想溶液，蒸氣壓與莫耳分率關係如右圖（純苯 P° = 60 mmHg、純甲苯 P° = 20 mmHg）。若溶液中苯的莫耳分率 X<sub>苯</sub> = 0.40，試求：<br>(1) 苯與甲苯的正常沸點何者較高？<br>(2) 溶液總蒸氣壓為多少 mmHg？<br>(3) 氣相中，甲苯的莫耳分率為何？<br>(4) 氣相中，混合氣體的平均分子量約為何？",
          "given": "參考數值：分子量 苯 (C₆H₆) = 78、甲苯 (C₇H₈) = 92",
          "options": [],
          "ans": "(1) 甲苯　(2) 36 mmHg　(3) 1/3（約 0.33）　(4) 82.7",
          "answerKeys": [],
          "note": "第 (4) 題是高頻考點：算「氣相」混合氣體的平均分子量，必須使用第 (3) 題算出的氣相莫耳分率 Y，不可拿液相 0.4 與 0.6 去算。",
          "sol": "(1) 同溫 P°<sub>甲苯</sub> (20) < P°<sub>苯</sub> (60)，故<b>甲苯</b>正常沸點較高。<br>(2) P<sub>苯</sub> = 60 × 0.40 = 24 mmHg；P<sub>甲苯</sub> = 20 × 0.60 = 12 mmHg → P<sub>總</sub> = 24 + 12 = <b>36 mmHg</b>。<br>(3) Y<sub>甲苯</sub> = <span class=\"frac\"><span class=\"num\">12</span><span class=\"den\">36</span></span> = <b><span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">3</span></span></b>（Y<sub>苯</sub> = <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">3</span></span>）。　(4) 氣相平均分子量 = 78 × <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">3</span></span> + 92 × <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">3</span></span> = <b>82.7</b>。"
        },
        {
          "no": 16,
          "variantLabel": "類題 1",
          "label": "延伸類題 4-B",
          "type": "非選計算題",
          "svg": "<svg width=\"204\" height=\"150\" viewBox=\"0 0 255 188\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <line x1=\"56\" y1=\"140\" x2=\"216\" y2=\"140\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"56\" y1=\"140\" x2=\"56\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"216\" y1=\"140\" x2=\"216\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <text x=\"12\" y=\"24\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\">蒸氣壓</text>\n      <text x=\"6\" y=\"37\" font-size=\"10\" fill=\"#475569\">(mmHg)</text>\n      <!-- P°_A = 250 (y=40), P°_B = 200 (y=60); at X_A=0.8 (x=184): P_A=200 (y=60), P_B=40 (y=124) -->\n      <line x1=\"56\" y1=\"140\" x2=\"216\" y2=\"40\" stroke=\"#2563eb\" stroke-width=\"2.2\"/>\n      <line x1=\"56\" y1=\"60\" x2=\"216\" y2=\"140\" stroke=\"#dc2626\" stroke-width=\"2.2\"/>\n      <line x1=\"56\" y1=\"60\" x2=\"216\" y2=\"40\" stroke=\"#0f766e\" stroke-width=\"2.6\"/>\n      <line x1=\"184\" y1=\"60\" x2=\"184\" y2=\"140\" stroke=\"#64748b\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <line x1=\"184\" y1=\"60\" x2=\"216\" y2=\"60\" stroke=\"#2563eb\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <line x1=\"184\" y1=\"124\" x2=\"216\" y2=\"124\" stroke=\"#dc2626\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <circle cx=\"184\" cy=\"60\" r=\"3.4\" fill=\"#2563eb\"/>\n      <circle cx=\"184\" cy=\"124\" r=\"3.4\" fill=\"#dc2626\"/>\n      <text x=\"50\" y=\"64\" font-size=\"10.5\" font-weight=\"700\" fill=\"#dc2626\" text-anchor=\"end\">P°B</text>\n      <text x=\"222\" y=\"42\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\">P°A</text>\n      <text x=\"222\" y=\"64\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\">200</text>\n      <text x=\"222\" y=\"128\" font-size=\"10.5\" font-weight=\"700\" fill=\"#dc2626\">40</text>\n      <text x=\"56\" y=\"156\" font-size=\"10.5\" fill=\"#0f172a\" text-anchor=\"middle\">0</text>\n      <text x=\"184\" y=\"156\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">0.8</text>\n      <text x=\"216\" y=\"156\" font-size=\"10.5\" fill=\"#0f172a\" text-anchor=\"middle\">1</text>\n      <text x=\"130\" y=\"168\" font-size=\"10\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">XA →</text>\n      <text x=\"56\" y=\"182\" font-size=\"10\" fill=\"#dc2626\" text-anchor=\"middle\">1</text>\n      <text x=\"184\" y=\"182\" font-size=\"10\" font-weight=\"700\" fill=\"#dc2626\" text-anchor=\"middle\">0.2</text>\n      <text x=\"216\" y=\"182\" font-size=\"10\" fill=\"#dc2626\" text-anchor=\"middle\">0</text>\n      <text x=\"130\" y=\"184\" font-size=\"10\" font-weight=\"700\" fill=\"#dc2626\" text-anchor=\"middle\">← XB</text>\n    </svg>",
          "stem": "25°C 時，A 與 B 混合成理想溶液，右圖為蒸氣壓與莫耳分率關係圖（圖中標示 X<sub>A</sub> = 0.80、X<sub>B</sub> = 0.20 時，P<sub>A</sub> = 200 mmHg、P<sub>B</sub> = 40 mmHg）。試求：<br>(1) 純 A 與純 B 的飽和蒸氣壓各為多少 mmHg？<br>(2) A 與 B 何者的正常沸點較高？<br>(3) X<sub>A</sub> = 0.80 的溶液，其蒸氣中 A 蒸氣的莫耳分率為何？",
          "given": "",
          "options": [],
          "ans": "(1) P°A = 250 mmHg、P°B = 200 mmHg　(2) B　(3) 5/6（約 0.833）",
          "answerKeys": [],
          "note": "先認清雙底軸：藍線從 X<sub>A</sub> = 0 往右升為 P<sub>A</sub>、紅線從 X<sub>B</sub> = 0 往左升為 P<sub>B</sub>；由單點分壓除以莫耳分率即得純液 P°。",
          "sol": "(1) P°<sub>A</sub> = <span class=\"frac\"><span class=\"num\">200</span><span class=\"den\">0.80</span></span> = <b>250 mmHg</b>；P°<sub>B</sub> = <span class=\"frac\"><span class=\"num\">40</span><span class=\"den\">0.20</span></span> = <b>200 mmHg</b>。<br>(2) 同溫 P°<sub>B</sub> (200) < P°<sub>A</sub> (250) ⇒ <b>B</b> 正常沸點較高。<br>(3) Y<sub>A</sub> = <span class=\"frac\"><span class=\"num\">P<sub>A</sub></span><span class=\"den\">P<sub>A</sub> + P<sub>B</sub></span></span> = <span class=\"frac\"><span class=\"num\">200</span><span class=\"den\">200 + 40</span></span> = <b><span class=\"frac\"><span class=\"num\">5</span><span class=\"den\">6</span></span></b>（≈ 0.833，大於液相 X<sub>A</sub> = 0.80）。"
        }
      ]
    },
    {
      "rowId": "r9",
      "catId": 5,
      "catShort": "正偏差與負偏差",
      "title": "非理想溶液：正偏差與負偏差（數據與圖形雙向判讀）",
      "summary": "用分子引力因果鏈推全部：異種引力變弱 ⇒ 易揮發（正偏差、上凸）、吸熱、ΔV > 0；異種引力變強 ⇒ 難揮發（負偏差、下凹）、放熱、ΔV < 0。",
      "questions": [
        {
          "no": 17,
          "variantLabel": "經典母題",
          "label": "經典母題 5-1",
          "type": "多選題",
          "svg": "",
          "stem": "25°C 時，密閉真空容器中置入 <b>0.16 mol</b> 液態純物質甲及 <b>0.04 mol</b> 液態純物質乙，混合達平衡後測得溶液蒸氣壓為 <b>200 mmHg</b>。已知 25°C 時純甲、純乙的飽和蒸氣壓分別為 100 mmHg、300 mmHg，下列敘述哪些正確？【應選 3 項】",
          "given": "",
          "options": [
            "(A) 若二者混合為理想溶液，則溶液蒸氣壓為 140 mmHg",
            "(B) 甲與乙混合時為放熱過程（ΔH < 0）",
            "(C) 此混合溶液「甲–乙」分子間作用力小於「甲–甲」或「乙–乙」分子間作用力",
            "(D) 此混合溶液的體積小於混合前甲與乙的體積和",
            "(E) 此混合溶液對拉午耳定律呈現正偏差"
          ],
          "ans": "(A)(C)(E)",
          "answerKeys": [
            "A",
            "C",
            "E"
          ],
          "note": "先算理想蒸氣壓 140 mmHg，與實測 200 mmHg 比較判定為「正偏差」，再由異種引力變弱推出 ΔH > 0、ΔV > 0。",
          "sol": "1. X<sub>甲</sub> = 0.16/0.20 = 0.80、X<sub>乙</sub> = 0.20 → P<sub>理想</sub> = 100×0.80 + 300×0.20 = <b>140 mmHg</b>（<b>(A) 對</b>）。<br>2. 實測 200 > 140 ⇒ <b>正偏差</b>（<b>(E) 對</b>），表示異種引力甲–乙變弱（<b>(C) 對</b>）、吸熱 ΔH > 0（(B) 錯）、體積膨脹 ΔV > 0（(D) 錯）。選 <b>(A)(C)(E)</b>。"
        },
        {
          "no": 18,
          "variantLabel": "類題 1",
          "label": "經典母題 5-2",
          "type": "多選題",
          "svg": "<svg width=\"204\" height=\"148\" viewBox=\"0 0 255 186\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <line x1=\"56\" y1=\"138\" x2=\"216\" y2=\"138\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"56\" y1=\"138\" x2=\"56\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"216\" y1=\"138\" x2=\"216\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <text x=\"12\" y=\"24\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0f172a\">蒸氣壓</text>\n      <!-- Ideal dashed lines: P°_A at left (y=72), P°_B at right (y=36) -->\n      <line x1=\"56\" y1=\"72\" x2=\"216\" y2=\"36\" stroke=\"#64748b\" stroke-dasharray=\"4,3\" stroke-width=\"1.5\"/>\n      <line x1=\"56\" y1=\"72\" x2=\"216\" y2=\"138\" stroke=\"#94a3b8\" stroke-dasharray=\"3,3\" stroke-width=\"1.3\"/>\n      <line x1=\"56\" y1=\"138\" x2=\"216\" y2=\"36\" stroke=\"#94a3b8\" stroke-dasharray=\"3,3\" stroke-width=\"1.3\"/>\n      <!-- Negative deviation solid curves (bowing downward) -->\n      <path d=\"M 56,72 Q 136,104 216,36\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.6\"/>\n      <path d=\"M 56,72 Q 124,126 216,138\" fill=\"none\" stroke=\"#0d9488\" stroke-width=\"1.9\"/>\n      <path d=\"M 56,138 Q 146,120 216,36\" fill=\"none\" stroke=\"#0d9488\" stroke-width=\"1.9\"/>\n      <text x=\"50\" y=\"76\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"end\">P°A</text>\n      <text x=\"222\" y=\"40\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\">P°B</text>\n      <text x=\"132\" y=\"39\" font-size=\"9.5\" fill=\"#64748b\" text-anchor=\"middle\">虛線：理想</text>\n      <text x=\"136\" y=\"95\" font-size=\"9.5\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">實線：實測</text>\n      <!-- Dual x-axis: X_A 1->0, X_B 0->1 -->\n      <text x=\"56\" y=\"156\" font-size=\"10\" fill=\"#0f172a\" text-anchor=\"middle\">1.0</text>\n      <text x=\"136\" y=\"156\" font-size=\"10\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">← XA</text>\n      <text x=\"216\" y=\"156\" font-size=\"10\" fill=\"#0f172a\" text-anchor=\"middle\">0</text>\n      <text x=\"56\" y=\"174\" font-size=\"10\" fill=\"#475569\" text-anchor=\"middle\">0</text>\n      <text x=\"136\" y=\"174\" font-size=\"10\" font-weight=\"700\" fill=\"#475569\" text-anchor=\"middle\">XB →</text>\n      <text x=\"216\" y=\"174\" font-size=\"10\" fill=\"#475569\" text-anchor=\"middle\">1.0</text>\n    </svg>",
          "stem": "如右圖，純液體 A、B 以不同比例混合後測得的蒸氣壓為<b>實線</b>，虛線代表理想溶液的蒸氣壓。下列敘述哪些正確？【應選 2 項】",
          "given": "",
          "options": [
            "(A) 正常沸點：A < B",
            "(B) A、B 混合後，異種分子間作用力大於同種分子間作用力",
            "(C) 若各取 100 mL 的 A、B 混合，混合後溶液體積大於 200 mL",
            "(D) A、B 混合時為吸熱過程（ΔH > 0）",
            "(E) 此混合溶液對拉午耳定律呈現負偏差"
          ],
          "ans": "(B)(E)",
          "answerKeys": [
            "B",
            "E"
          ],
          "note": "雙重判讀：① 由兩端點高度比較 P°A < P°B 推出沸點 A > B；② 實線下凹低於虛線即負偏差（引力變大、放熱、體積縮小）。",
          "sol": "• (A) 錯：由左右端點知 P°<sub>A</sub> < P°<sub>B</sub>，故正常沸點 <b>A > B</b>。<br>• 實線低於理想虛線 ⇒ <b>負偏差（(E) 對）</b> ⇒ 異種分子引力變大（<b>(B) 對</b>）、放熱 ΔH < 0（(D) 錯）、體積縮小 < 200 mL（(C) 錯）。選 <b>(B)(E)</b>。"
        },
        {
          "no": 19,
          "variantLabel": "類題 2",
          "label": "延伸類題 5-A",
          "type": "單選題",
          "svg": "",
          "stem": "25°C 時，純丙酮與純氯仿的飽和蒸氣壓分別為 <b>220 mmHg</b> 與 <b>180 mmHg</b>。若將 1.5 mol 丙酮與 1.5 mol 氯仿混合，實測溶液總蒸氣壓為 <b>170 mmHg</b>。下列敘述何者<b>錯誤</b>？",
          "given": "",
          "options": [
            "(A) 若視為理想溶液，混合後總蒸氣壓應為 200 mmHg",
            "(B) 此混合溶液對拉午耳定律呈現負偏差",
            "(C) 丙酮與氯仿分子間的作用力大於純物質同種分子間的作用力",
            "(D) 兩者混合過程會放出熱量（溶液溫度略為上升）",
            "(E) 等體積混合後，溶液總體積會大於兩純液體體積之和"
          ],
          "ans": "(E)",
          "answerKeys": [
            "E"
          ],
          "note": "與第 17 題數據反轉對照：本題實測 170 < 理想 200 為負偏差（丙酮與氯仿間產生新氫鍵），體積應縮小而非變大。",
          "sol": "1. X<sub>丙酮</sub> = X<sub>氯仿</sub> = 0.50 → P<sub>理想</sub> = 220×0.50 + 180×0.50 = <b>200 mmHg</b>（(A) 對）。<br>2. 實測 170 < 200 ⇒ <b>負偏差</b>（(B) 對），異種引力變強（(C) 對）、放熱（(D) 對）、分子拉近使體積<b>小於</b>原體積和，故 <b>(E) 錯誤</b>。"
        },
        {
          "no": 20,
          "variantLabel": "類題 3",
          "label": "延伸類題 5-B",
          "type": "單選題",
          "svg": "",
          "stem": "已知乙醇與正己烷混合時會破壞乙醇原本的氫鍵，使混合後異種分子間作用力<b>小於</b>同種分子間作用力。關於此混合溶液之性質敘述，下列何者正確？",
          "given": "",
          "options": [
            "(A) 對拉午耳定律呈現負偏差，實測蒸氣壓曲線位於理想虛線下方",
            "(B) 混合過程為放熱反應（ΔH < 0），溶液溫度上升",
            "(C) 實測總蒸氣壓大於拉午耳定律預測值，且混合後體積大於原體積和",
            "(D) 混合時不吸熱也不放熱（ΔH = 0），體積具加成性（ΔV = 0）",
            "(E) 溶液蒸氣壓必等於純乙醇與純正己烷飽和蒸氣壓的算術平均值"
          ],
          "ans": "(C)",
          "answerKeys": [
            "C"
          ],
          "note": "從「破壞氫鍵 → 異種引力變弱」出發，立刻串出「易逃逸（正偏差、P實 > P理）、吸熱（ΔH > 0）、撐開（ΔV > 0）」。",
          "sol": "異種分子引力變弱 ⇒ 分子較易逸出成氣相，故<b>實測蒸氣壓大於理想預測值（正偏差，曲線在虛線上凸）</b>、混合吸熱（ΔH > 0）且<b>體積大於原體積和（ΔV > 0）</b>，選 <b>(C)</b>。"
        }
      ]
    },
    {
      "rowId": "r10",
      "catId": 6,
      "catShort": "亨利定律與溶解度",
      "title": "亨利定律：分壓、水量比例、單位換算與適用條件",
      "summary": "S = kH·P分壓（不可代系統總壓）；同步核對水量比例與 mol/L ↔ g/L 換算；僅適用定溫、低壓、稀薄且不與水反應氣體。",
      "questions": [
        {
          "no": 21,
          "variantLabel": "經典母題",
          "label": "經典母題 6-1",
          "type": "單選題",
          "svg": "",
          "stem": "25°C 時，1.0 atm 純氧氣對水的溶解度為 <b>4.80 × 10<sup>−3</sup> g / 100 mL 水</b>。若溫度不變，將 <b>1.0 atm 的空氣</b>（假設氧氣體積百分率為 20%）與 <b>200 mL 的水</b>達溶解平衡時，約可溶解氧氣多少 g？",
          "given": "",
          "options": [
            "(A) 9.60 × 10⁻³",
            "(B) 4.80 × 10⁻³",
            "(C) 9.60 × 10⁻⁴",
            "(D) 1.92 × 10⁻³",
            "(E) 2.40 × 10⁻³"
          ],
          "ans": "(D) 1.92 × 10⁻³",
          "answerKeys": [
            "D"
          ],
          "note": "雙變因同步核對：① 空氣中 O₂ 分壓降為 0.20 倍；② 水量由 100 mL 增為 200 mL（2.0 倍），兩者不可漏乘。",
          "sol": "1. 空氣中氧氣分壓 P<sub>O₂</sub> = 1.0 × 20% = <b>0.20 atm</b>。<br>2. 200 mL 水可溶氧氣 = (4.80 × 10<sup>−3</sup>) × 0.20 × (200/100) = <b>1.92 × 10<sup>−3</sup> g</b>，選 <b>(D)</b>。"
        },
        {
          "no": 22,
          "variantLabel": "類題 1",
          "label": "經典母題 6-2",
          "type": "非選計算題",
          "svg": "<svg width=\"212\" height=\"122\" viewBox=\"0 0 272 156\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <!-- Flask A -->\n      <circle cx=\"64\" cy=\"96\" r=\"34\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <path d=\"M 33,108 A 34,34 0 0 0 95,108 Z\" fill=\"#bae6fd\" stroke=\"#0f172a\" stroke-width=\"1.2\"/>\n      <rect x=\"54\" y=\"42\" width=\"20\" height=\"22\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <text x=\"64\" y=\"22\" font-size=\"10.5\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"middle\">760 mmHg 純氧</text>\n      <text x=\"64\" y=\"146\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">A 瓶</text>\n      <text x=\"64\" y=\"122\" font-size=\"9.5\" fill=\"#0369a1\" text-anchor=\"middle\">水</text>\n\n      <!-- U-tube connector -->\n      <path d=\"M 74,48 L 116,48 L 116,112 A 16,16 0 0 0 148,112 L 148,48 L 194,48\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <text x=\"132\" y=\"144\" font-size=\"10\" fill=\"#475569\" text-anchor=\"middle\">同壓對照</text>\n\n      <!-- Flask B -->\n      <circle cx=\"204\" cy=\"96\" r=\"34\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <path d=\"M 173,108 A 34,34 0 0 0 235,108 Z\" fill=\"#bae6fd\" stroke=\"#0f172a\" stroke-width=\"1.2\"/>\n      <rect x=\"194\" y=\"42\" width=\"20\" height=\"22\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <text x=\"204\" y=\"22\" font-size=\"10.5\" font-weight=\"700\" fill=\"#0d9488\" text-anchor=\"middle\">760 mmHg 空氣</text>\n      <text x=\"204\" y=\"35\" font-size=\"9.5\" fill=\"#475569\" text-anchor=\"middle\">(O₂ 佔 20%)</text>\n      <text x=\"204\" y=\"146\" font-size=\"11\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">B 瓶</text>\n      <text x=\"204\" y=\"122\" font-size=\"9.5\" fill=\"#0369a1\" text-anchor=\"middle\">水</text>\n    </svg>",
          "stem": "25°C 時，如右圖所示，A 瓶上方為 760 mmHg 純氧，測得氧氣在水中的溶解度為 <b>1.5 × 10<sup>−3</sup> mol/L</b>；B 瓶上方為 760 mmHg 空氣（假設氧氣體積百分率為 20%）。試求同溫時氧氣在 B 瓶水中的溶解度為多少 <b>g/L</b>？",
          "given": "參考數值：原子量 O = 16.0",
          "options": [],
          "ans": "9.6 × 10⁻³ g/L",
          "answerKeys": [],
          "note": "留意單位變化：題目給的是 mol/L，最後問的是 g/L，算完分壓比例後務必再乘 O₂ 莫耳質量 32.0 g/mol。",
          "sol": "1. B 瓶氧氣分壓為 A 瓶的 20%，故莫耳溶解度 = (1.5 × 10<sup>−3</sup>) × 0.20 = <b>3.0 × 10<sup>−4</sup> mol/L</b>。<br>2. 換算為 g/L（O<sub>2</sub> = 32.0 g/mol）：(3.0 × 10<sup>−4</sup>) × 32.0 = <b>9.6 × 10<sup>−3</sup> g/L</b>。"
        },
        {
          "no": 23,
          "variantLabel": "類題 2",
          "label": "延伸類題 6-A",
          "type": "多選題",
          "svg": "",
          "stem": "關於亨利定律（S = k<sub>H</sub>P）的適用條件與生活應用，下列敘述哪些正確？【應選 2 項】",
          "given": "",
          "options": [
            "(A) 亨利定律適用於所有溫度，且壓力愈高愈準確",
            "(B) 亨利定律中的 P 應代入混合氣體的系統總壓",
            "(C) 難溶且不與水反應的氣體（如 O₂、N₂、He），在低壓與稀薄溶液中適用亨利定律",
            "(D) HCl(g) 與 NH₃(g) 溶於水時因會與水反應或解離，故不適用亨利定律",
            "(E) 潛水夫病是因為上浮時水壓降低，血液中氣體溶解度變大所致"
          ],
          "ans": "(C)(D)",
          "answerKeys": [
            "C",
            "D"
          ],
          "note": "掌握亨利定律三大限制：定溫（高溫或換溫 kH 會變）、低壓稀薄、不與溶劑反應，且 P 必為分壓。",
          "sol": "• (A) 錯：須定溫且僅適用低壓稀薄溶液；(B) 錯：P 須代該氣體<b>分壓</b>。<br>• (C)(D) <b>正確</b>：難溶不反應氣體適用，會反應或解離者（HCl、NH<sub>3</sub>）不適用。<br>• (E) 錯：水壓降低使溶解度<b>變小</b>，氣體自血液釋出成氣泡。選 <b>(C)(D)</b>。"
        },
        {
          "no": 24,
          "variantLabel": "類題 3",
          "label": "延伸類題 6-B",
          "type": "單選題",
          "svg": "",
          "stem": "20°C 時，1.0 atm 純 CO<sub>2</sub> 對水的溶解度為 <b>1.70 g/L</b>。今在 20°C 下，欲使 <b>500 mL</b> 水中恰好溶解 <b>3.40 g</b> 的 CO<sub>2</sub>，若容器上方通入含 CO<sub>2</sub> 體積百分率為 <b>50%</b> 的混合氣體，則混合氣體的<b>總壓力</b>至少須達多少 atm？",
          "given": "",
          "options": [
            "(A) 2.0 atm",
            "(B) 4.0 atm",
            "(C) 6.0 atm",
            "(D) 8.0 atm",
            "(E) 10.0 atm"
          ],
          "ans": "(D) 8.0 atm",
          "answerKeys": [
            "D"
          ],
          "note": "反推兩關卡：① 先把「500 mL 溶 3.40 g」換算為「每公升 6.80 g/L」求所需 CO₂ 分壓；② 再除以體積百分率 50% 得總壓。",
          "sol": "1. 目標溶解度 = <span class=\"frac\"><span class=\"num\">3.40 g</span><span class=\"den\">0.500 L</span></span> = <b>6.80 g/L</b>（為 1.70 g/L 的 4.0 倍）→ 需 P<sub>CO₂</sub> = <b>4.0 atm</b>。<br>2. 因 CO<sub>2</sub> 佔混合氣體 50%：P<sub>總</sub> × 50% = 4.0 atm ⇒ P<sub>總</sub> = <b>8.0 atm</b>，選 <b>(D)</b>。"
        }
      ]
    }
  ]
});
