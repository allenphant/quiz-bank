window.CHEM_CHAPTERS = window.CHEM_CHAPTERS || [];
window.CHEM_CHAPTERS.push({
  "id": "ch2_gas",
  "code": "第 2 章",
  "title": "氣體",
  "subtitle": "選修化學 I（物質與能量・2-1～2-4）",
  "checks": [
    "溫標／座標軸",
    "單位核對",
    "分數約分",
    "邊界與問法"
  ],
  "categories": [
    {
      "id": 1,
      "title": "題型 1｜氣體函數圖形判讀（V–P / P–V / V–T 圖）",
      "short": "函數圖形判讀",
      "summary": "① V–P / P–V 圖：對定量氣體 <b>T ∝ PV（長方形面積）</b>，直接乘出每點 P × V 比溫度，PV 相等的雙曲線為定溫（波以耳定律）。② 斜率線圖：將 PV = nRT 移項為「<b>縱軸 y = (斜率) × 橫軸 x</b>」，一眼看出正反比。",
      "questions": [
        {
          "no": 1,
          "label": "經典母題 1-1",
          "type": "單選題",
          "svg": "<svg width=\"198\" height=\"148\" viewBox=\"0 0 250 185\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"32\" y1=\"128\" x2=\"225\" y2=\"128\"/><line x1=\"32\" y1=\"104\" x2=\"225\" y2=\"104\"/>\n        <line x1=\"32\" y1=\"80\" x2=\"225\" y2=\"80\"/><line x1=\"32\" y1=\"56\" x2=\"225\" y2=\"56\"/>\n        <line x1=\"32\" y1=\"32\" x2=\"225\" y2=\"32\"/><line x1=\"180\" y1=\"24\" x2=\"180\" y2=\"152\"/>\n      </g>\n      <line x1=\"20\" y1=\"152\" x2=\"236\" y2=\"152\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"138\" y1=\"158\" x2=\"138\" y2=\"14\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"236,152 229,148 229,156\" fill=\"#0f172a\"/>\n      <polygon points=\"138,14 134,21 142,21\" fill=\"#0f172a\"/>\n      <text x=\"196\" y=\"178\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">T (°C)</text>\n      <text x=\"146\" y=\"22\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">V (L)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"32\" y=\"169\">-273</text><text x=\"138\" y=\"169\">0</text><text x=\"180\" y=\"169\">100</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"132\" y=\"132\">2</text><text x=\"132\" y=\"108\">4</text><text x=\"132\" y=\"84\">6</text>\n        <text x=\"132\" y=\"60\">8</text><text x=\"132\" y=\"36\">10</text>\n      </g>\n      <line x1=\"32\" y1=\"152\" x2=\"205\" y2=\"12\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n      <line x1=\"32\" y1=\"152\" x2=\"215\" y2=\"78\" stroke=\"#0d9488\" stroke-width=\"2.4\"/>\n      <line x1=\"180\" y1=\"32\" x2=\"138\" y2=\"32\" stroke=\"#2563eb\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <line x1=\"180\" y1=\"92\" x2=\"138\" y2=\"92\" stroke=\"#0d9488\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <circle cx=\"180\" cy=\"32\" r=\"3.6\" fill=\"#2563eb\"/>\n      <circle cx=\"180\" cy=\"92\" r=\"3.6\" fill=\"#0d9488\"/>\n      <text x=\"210\" y=\"24\" font-size=\"13\" font-weight=\"700\" fill=\"#2563eb\">B</text>\n      <text x=\"220\" y=\"82\" font-size=\"13\" font-weight=\"700\" fill=\"#0d9488\">A</text>\n      <text x=\"122\" y=\"96\" font-size=\"11\" font-weight=\"700\" fill=\"#0d9488\">5</text>\n    </svg>",
          "stem": "如右圖為 A、B 兩種不同理想氣體於<b>同壓、同重量</b>時，其體積隨攝氏溫度變化所得之關係直線，則兩氣體分子量之比 M<sub>A</sub> : M<sub>B</sub> 為何？",
          "given": "",
          "options": [
            "(A) 2 : 1",
            "(B) 1 : 2",
            "(C) 4 : 3",
            "(D) 3 : 4",
            "(E) 1 : 1"
          ],
          "ans": "(A) 2 : 1",
          "answerKeys": [
            "A"
          ],
          "note": "同壓、同重量時，氣體體積與分子量成反比（越輕的氣體莫耳數越多、體積越大），比值順序建議寫出再核對。",
          "sol": "1. 移項為「縱軸 = 斜率 × 橫軸」：由 PV = <span class=\"frac\"><span class=\"num\">w</span><span class=\"den\">M</span></span>RT 得 V = (<span class=\"frac\"><span class=\"num\">wR</span><span class=\"den\">MP</span></span>) · T<sub>(K)</sub>。<br>2. 因 P、w 相同，同溫下 <b>V ∝ <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">M</span></span></b>（分子量越大，體積越小）。<br>3. 取 100°C (373 K) 讀圖得 V<sub>B</sub> = 10 L、V<sub>A</sub> = 5 L，即 V<sub>A</sub> : V<sub>B</sub> = 1 : 2。<br>4. 取反比得 M<sub>A</sub> : M<sub>B</sub> = <b>2 : 1</b>，選 <b>(A)</b>。"
        },
        {
          "no": 2,
          "label": "經典母題 1-2",
          "type": "非選計算題",
          "svg": "<svg width=\"194\" height=\"170\" viewBox=\"0 0 245 215\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"72\" y1=\"30\" x2=\"72\" y2=\"180\"/><line x1=\"97\" y1=\"30\" x2=\"97\" y2=\"180\"/>\n        <line x1=\"122\" y1=\"30\" x2=\"122\" y2=\"180\"/><line x1=\"147\" y1=\"30\" x2=\"147\" y2=\"180\"/>\n        <line x1=\"172\" y1=\"30\" x2=\"172\" y2=\"180\"/><line x1=\"197\" y1=\"30\" x2=\"197\" y2=\"180\"/>\n        <line x1=\"47\" y1=\"155\" x2=\"210\" y2=\"155\"/><line x1=\"47\" y1=\"130\" x2=\"210\" y2=\"130\"/>\n        <line x1=\"47\" y1=\"105\" x2=\"210\" y2=\"105\"/><line x1=\"47\" y1=\"80\" x2=\"210\" y2=\"80\"/>\n        <line x1=\"47\" y1=\"55\" x2=\"210\" y2=\"55\"/><line x1=\"47\" y1=\"30\" x2=\"210\" y2=\"30\"/>\n      </g>\n      <line x1=\"47\" y1=\"180\" x2=\"222\" y2=\"180\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"47\" y1=\"180\" x2=\"47\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"222,180 215,176 215,184\" fill=\"#0f172a\"/>\n      <polygon points=\"47,20 43,27 51,27\" fill=\"#0f172a\"/>\n      <text x=\"172\" y=\"210\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">P (atm)</text>\n      <text x=\"47\" y=\"13\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">V (L)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"38\" y=\"194\">0</text><text x=\"72\" y=\"195\">1</text><text x=\"97\" y=\"195\">2</text>\n        <text x=\"122\" y=\"195\">3</text><text x=\"147\" y=\"195\">4</text><text x=\"172\" y=\"195\">5</text><text x=\"197\" y=\"195\">6</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"40\" y=\"159\">1</text><text x=\"40\" y=\"134\">2</text><text x=\"40\" y=\"109\">3</text>\n        <text x=\"40\" y=\"84\">4</text><text x=\"40\" y=\"59\">5</text><text x=\"40\" y=\"34\">6</text>\n      </g>\n      <line x1=\"72\" y1=\"155\" x2=\"72\" y2=\"30\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n      <line x1=\"72\" y1=\"155\" x2=\"197\" y2=\"155\" stroke=\"#0d9488\" stroke-width=\"2.2\"/>\n      <path d=\"M 72,30 Q 84,80 97,105 Q 122,135 147,143 Q 172,150 197,155\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.4\"/>\n      <circle cx=\"72\" cy=\"155\" r=\"3.8\" fill=\"#0f172a\"/>\n      <circle cx=\"72\" cy=\"105\" r=\"3.8\" fill=\"#2563eb\"/>\n      <circle cx=\"72\" cy=\"30\" r=\"3.8\" fill=\"#dc2626\"/>\n      <circle cx=\"97\" cy=\"105\" r=\"3.8\" fill=\"#dc2626\"/>\n      <circle cx=\"197\" cy=\"155\" r=\"3.8\" fill=\"#dc2626\"/>\n      <circle cx=\"122\" cy=\"155\" r=\"3.8\" fill=\"#0d9488\"/>\n      <text x=\"58\" y=\"170\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0f172a\">A</text>\n      <text x=\"56\" y=\"109\" font-size=\"12.5\" font-weight=\"700\" fill=\"#2563eb\">B</text>\n      <text x=\"80\" y=\"40\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">E</text>\n      <text x=\"105\" y=\"102\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">C</text>\n      <text x=\"196\" y=\"146\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">D</text>\n      <text x=\"119\" y=\"172\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0d9488\">F</text>\n    </svg>",
          "stem": "在 150 K、1 atm 下，取 1.0 L 的氧氣（A 點），其體積、壓力、溫度之變化如右圖。試回答下列問題：<br>(1) A–B–E 與 E–C–D 間之變化，分別可用何種氣體定律解釋？<br>(2) E 點與 F 點的絕對溫度各為多少 K？<br>(3) B 點與 F 點的溫度比 T<sub>B</sub> : T<sub>F</sub> 為何？",
          "given": "",
          "options": [],
          "ans": "(1) 查理、波以耳　(2) 900 K, 450 K　(3) 1 : 1",
          "answerKeys": [],
          "note": "先確認縱軸是 V、橫軸是 P；A→F 雖為水平線（定容），但壓力增為 3 倍，代表溫度同步升為 3 倍。",
          "sol": "先確認座標軸：縱軸為 <b>V (L)</b>、橫軸為 <b>P (atm)</b>。<br>(1) A–B–E 壓力固定 1 atm（定壓膨脹）→ <b>查理定律</b>；E(1×6)、C(2×3)、D(6×1) 的 PV 乘積皆為 6（定溫）→ <b>波以耳定律</b>。<br>(2) 以 T ∝ PV 求溫度：基準 A(1×1 = 1) 對應 <b>150 K</b>；E(1×6 = 6) → <b>900 K</b>；F(3×1 = 3) → <b>450 K</b>。<br>(3) B(1×3 = 3) → 450 K，故 T<sub>B</sub> : T<sub>F</sub> = 450 : 450 = <b>1 : 1</b>。"
        },
        {
          "no": 3,
          "label": "延伸類題 1-A",
          "type": "單選題",
          "svg": "<svg width=\"194\" height=\"170\" viewBox=\"0 0 245 215\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"72\" y1=\"30\" x2=\"72\" y2=\"180\"/><line x1=\"97\" y1=\"30\" x2=\"97\" y2=\"180\"/>\n        <line x1=\"122\" y1=\"30\" x2=\"122\" y2=\"180\"/><line x1=\"147\" y1=\"30\" x2=\"147\" y2=\"180\"/>\n        <line x1=\"172\" y1=\"30\" x2=\"172\" y2=\"180\"/><line x1=\"197\" y1=\"30\" x2=\"197\" y2=\"180\"/>\n        <line x1=\"47\" y1=\"155\" x2=\"210\" y2=\"155\"/><line x1=\"47\" y1=\"130\" x2=\"210\" y2=\"130\"/>\n        <line x1=\"47\" y1=\"105\" x2=\"210\" y2=\"105\"/><line x1=\"47\" y1=\"80\" x2=\"210\" y2=\"80\"/>\n        <line x1=\"47\" y1=\"55\" x2=\"210\" y2=\"55\"/><line x1=\"47\" y1=\"30\" x2=\"210\" y2=\"30\"/>\n      </g>\n      <line x1=\"47\" y1=\"180\" x2=\"222\" y2=\"180\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"47\" y1=\"180\" x2=\"47\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"222,180 215,176 215,184\" fill=\"#0f172a\"/>\n      <polygon points=\"47,20 43,27 51,27\" fill=\"#0f172a\"/>\n      <text x=\"176\" y=\"210\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">V (L)</text>\n      <text x=\"47\" y=\"13\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">P (atm)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"38\" y=\"194\">0</text><text x=\"72\" y=\"195\">1</text><text x=\"97\" y=\"195\">2</text>\n        <text x=\"122\" y=\"195\">3</text><text x=\"147\" y=\"195\">4</text><text x=\"172\" y=\"195\">5</text><text x=\"197\" y=\"195\">6</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"40\" y=\"159\">1</text><text x=\"40\" y=\"134\">2</text><text x=\"40\" y=\"109\">3</text>\n        <text x=\"40\" y=\"84\">4</text><text x=\"40\" y=\"59\">5</text><text x=\"40\" y=\"34\">6</text>\n      </g>\n      <line x1=\"72\" y1=\"155\" x2=\"72\" y2=\"105\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <line x1=\"72\" y1=\"105\" x2=\"97\" y2=\"105\" stroke=\"#0d9488\" stroke-width=\"2.5\"/>\n      <path d=\"M 97,105 Q 122,135 147,143 Q 172,150 197,155\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.5\"/>\n      <line x1=\"72\" y1=\"155\" x2=\"197\" y2=\"155\" stroke=\"#94a3b8\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <circle cx=\"72\" cy=\"155\" r=\"3.8\" fill=\"#0f172a\"/>\n      <circle cx=\"72\" cy=\"105\" r=\"3.8\" fill=\"#2563eb\"/>\n      <circle cx=\"97\" cy=\"105\" r=\"3.8\" fill=\"#0d9488\"/>\n      <circle cx=\"197\" cy=\"155\" r=\"3.8\" fill=\"#dc2626\"/>\n      <text x=\"58\" y=\"170\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0f172a\">A</text>\n      <text x=\"57\" y=\"102\" font-size=\"12.5\" font-weight=\"700\" fill=\"#2563eb\">B</text>\n      <text x=\"103\" y=\"99\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0d9488\">C</text>\n      <text x=\"195\" y=\"146\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">D</text>\n    </svg>",
          "stem": "在 200 K、1 atm 下，取 1.0 L 之某理想氣體（圖中 A 點），改變變因繪得右方關係圖。下列敘述何者<b>錯誤</b>？",
          "given": "",
          "options": [
            "(A) A→B 為定容升溫過程，B 點溫度為 600 K",
            "(B) B→C 可用查理定律解釋",
            "(C) C 點的絕對溫度為 1200 K",
            "(D) C→D 為定溫降壓過程，可用波以耳定律解釋",
            "(E) D 點的絕對溫度為 600 K"
          ],
          "ans": "(E)",
          "answerKeys": [
            "E"
          ],
          "note": "本題縱軸與橫軸對調為 P–V 圖，讀圖前先圈出兩軸名稱再判斷定容與定壓區段。",
          "sol": "本題縱軸為 <b>P (atm)</b>、橫軸為 <b>V (L)</b>。基準 A(1×1 = 1) → 200 K。<br>• B(V=1, P=3)：PV = 3 → T<sub>B</sub> = 600 K（定容升溫，(A) 對）。<br>• B→C：定壓 3 atm 膨脹，屬查理定律（(B) 對）；C(V=2, P=3)：PV = 6 → T<sub>C</sub> = 1200 K（(C) 對）。<br>• D(V=6, P=1)：PV = 6 → 與 C 同溫皆為 <b>1200 K</b>（C→D 屬波以耳定律，(D) 對，<b>(E) 錯誤</b>）。"
        },
        {
          "no": 4,
          "label": "延伸類題 1-B",
          "type": "單選題",
          "svg": "<svg width=\"185\" height=\"136\" viewBox=\"0 0 225 165\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <line x1=\"36\" y1=\"136\" x2=\"210\" y2=\"136\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"36\" y1=\"136\" x2=\"36\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"210,136 203,132 203,140\" fill=\"#0f172a\"/>\n      <polygon points=\"36,18 32,25 40,25\" fill=\"#0f172a\"/>\n      <text x=\"170\" y=\"157\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">T (K)</text>\n      <text x=\"36\" y=\"12\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">V (L)</text>\n      <text x=\"25\" y=\"149\" font-size=\"11\" fill=\"#475569\">0</text>\n      <line x1=\"36\" y1=\"136\" x2=\"128\" y2=\"28\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <line x1=\"36\" y1=\"136\" x2=\"188\" y2=\"85\" stroke=\"#0d9488\" stroke-width=\"2.5\"/>\n      <text x=\"134\" y=\"34\" font-size=\"12\" font-weight=\"700\" fill=\"#2563eb\">P₁ (斜率 3 倍)</text>\n      <text x=\"174\" y=\"76\" font-size=\"12\" font-weight=\"700\" fill=\"#0d9488\">P₂</text>\n    </svg>",
          "stem": "取<b>相同莫耳數</b>的同一理想氣體，分別在固定壓力 P<sub>1</sub> 與 P<sub>2</sub> 下測量體積 V 對絕對溫度 T (K) 的關係，得兩條過原點直線，且 P<sub>1</sub> 直線的斜率為 P<sub>2</sub> 直線的 3 倍（如右圖）。則壓力比 P<sub>1</sub> : P<sub>2</sub> 為何？",
          "given": "",
          "options": [
            "(A) 3 : 1",
            "(B) 1 : 3",
            "(C) 9 : 1",
            "(D) 1 : 9",
            "(E) 1 : 1"
          ],
          "ans": "(B) 1 : 3",
          "answerKeys": [
            "B"
          ],
          "note": "將方程式寫為 V = (nR/P)·T，可看出同莫耳數下斜率與壓力成反比。",
          "sol": "1. 移項：V = (<span class=\"frac\"><span class=\"num\">nR</span><span class=\"den\">P</span></span>) · T，莫耳數 n 相同，故斜率 ∝ <b><span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">P</span></span></b>。<br>2. 斜率比 P<sub>1</sub> : P<sub>2</sub> = 3 : 1 ⇒ 壓力比 P<sub>1</sub> : P<sub>2</sub> = <b>1 : 3</b>，選 <b>(B)</b>。"
        }
      ]
    },
    {
      "id": 2,
      "title": "題型 2｜壓力計、液柱力平衡與波以耳定律",
      "short": "壓力計與波以耳",
      "summary": "① U 型管沿較低液面畫「<b>同液體水平切線</b>」，左壓＝右壓。② 玻璃管看水銀重力方向：管口朝上往下壓（76+h）、管口朝下往下拉（76−h）。③ 算出 P<sub>1</sub>、P<sub>2</sub>（維持 cmHg 不必轉 atm）再代 P<sub>1</sub>L<sub>1</sub> = P<sub>2</sub>L<sub>2</sub>，善用 19、38 約分。",
      "questions": [
        {
          "no": 5,
          "label": "經典母題 2-1",
          "type": "多選題",
          "svg": "<svg width=\"232\" height=\"82\" viewBox=\"0 0 300 105\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <text x=\"112\" y=\"18\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">水平放置（初始狀態）</text>\n      <path d=\"M 18,30 L 204,30 M 18,58 L 204,58 M 18,30 A 14,14 0 0 0 18,58\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"2\"/>\n      <rect x=\"20\" y=\"32\" width=\"82\" height=\"24\" fill=\"#dbeafe\"/>\n      <text x=\"61\" y=\"48\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">空氣柱</text>\n      <rect x=\"102\" y=\"32\" width=\"80\" height=\"24\" fill=\"#64748b\"/>\n      <text x=\"142\" y=\"48\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#ffffff\">水銀柱</text>\n      <line x1=\"234\" y1=\"44\" x2=\"208\" y2=\"44\" stroke=\"#dc2626\" stroke-width=\"2\"/>\n      <polygon points=\"206,44 214,39 214,49\" fill=\"#dc2626\"/>\n      <text x=\"266\" y=\"41\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#dc2626\">1 atm</text>\n      <text x=\"266\" y=\"56\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">76 cmHg</text>\n      <line x1=\"20\" y1=\"74\" x2=\"102\" y2=\"74\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <line x1=\"20\" y1=\"69\" x2=\"20\" y2=\"79\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <line x1=\"102\" y1=\"69\" x2=\"102\" y2=\"79\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <text x=\"61\" y=\"95\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">38 cm</text>\n      <line x1=\"102\" y1=\"74\" x2=\"182\" y2=\"74\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <line x1=\"182\" y1=\"69\" x2=\"182\" y2=\"79\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <text x=\"142\" y=\"95\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">38 cm</text>\n    </svg>",
          "stem": "一端封閉的細長玻璃管，封入長為 38 cm 的水銀柱，保持水平時，被封入的空氣柱長為 38 cm（如右圖，定溫）。下列敘述哪些正確？【應選 3 項】",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 此時，被封入的空氣柱壓力為 76 cmHg",
            "(B) 當玻璃管管口垂直向下時，被封入的空氣柱壓力大於 76 cmHg",
            "(C) 當玻璃管管口垂直向下時，被封入的空氣柱長為 76 cm",
            "(D) 當玻璃管管口垂直向上時，被封入的空氣柱壓力為 38 cmHg",
            "(E) 當玻璃管管口垂直向上時，被封入的空氣柱長約為 25.3 cm"
          ],
          "ans": "(A)(C)(E)",
          "answerKeys": [
            "A",
            "C",
            "E"
          ],
          "note": "先畫出管口朝下與朝上直立圖標示水銀重力方向，再以 38 約分計算氣柱長。",
          "sol": "• (A) 正確：水平放置時水銀重量由管壁承擔，P<sub>0</sub> = <b>76 cmHg</b>，L<sub>0</sub> = 38 cm。<br>• (B) 錯、(C) 對（管口向下）：P<sub>1</sub> + 38 = 76 ⇒ P<sub>1</sub> = <b>38 cmHg</b>；76 × 38 = 38 × L<sub>1</sub> ⇒ L<sub>1</sub> = <b>76 cm</b>。<br>• (D) 錯、(E) 對（管口向上）：P<sub>2</sub> = 76 + 38 = <b>114 cmHg</b>；76 × 38 = 114 × L<sub>2</sub>（同除 38）⇒ L<sub>2</sub> = <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">3</span></span> ≈ <b>25.3 cm</b>。選 <b>(A)(C)(E)</b>。"
        },
        {
          "no": 6,
          "label": "經典母題 2-2",
          "type": "單選題",
          "svg": "<svg width=\"184\" height=\"150\" viewBox=\"0 0 235 190\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <circle cx=\"44\" cy=\"50\" r=\"27\" fill=\"#e0f2fe\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <text x=\"44\" y=\"46\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">未知</text>\n      <text x=\"44\" y=\"61\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">氣體</text>\n      <path d=\"M 71,50 L 92,50 L 92,134 A 20,20 0 0 0 132,134 L 132,16 L 146,16 L 146,134 A 34,34 0 0 1 78,134 L 78,62 L 69,62\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <path d=\"M 79,114 L 91,114 L 91,134 A 21,21 0 0 0 133,134 L 133,56 L 145,56 L 145,134 A 33,33 0 0 1 79,134 Z\" fill=\"#64748b\"/>\n      <text x=\"154\" y=\"34\" font-size=\"11.5\" font-weight=\"700\" fill=\"#dc2626\">← 真空</text>\n      <text x=\"164\" y=\"49\" font-size=\"11\" fill=\"#475569\">(閉口)</text>\n      <line x1=\"72\" y1=\"150\" x2=\"188\" y2=\"150\" stroke=\"#94a3b8\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <line x1=\"66\" y1=\"114\" x2=\"66\" y2=\"150\" stroke=\"#2563eb\" stroke-width=\"1.6\"/>\n      <text x=\"16\" y=\"136\" font-size=\"11.5\" font-weight=\"700\" fill=\"#2563eb\">20 cm</text>\n      <line x1=\"162\" y1=\"56\" x2=\"162\" y2=\"150\" stroke=\"#0d9488\" stroke-width=\"1.6\"/>\n      <text x=\"168\" y=\"108\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0d9488\">60 cm</text>\n      <line x1=\"78\" y1=\"114\" x2=\"150\" y2=\"114\" stroke=\"#dc2626\" stroke-width=\"1.3\" stroke-dasharray=\"3,2\"/>\n      <text x=\"85\" y=\"182\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">左端</text>\n      <text x=\"139\" y=\"182\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">右端</text>\n    </svg>",
          "stem": "若將右圖中<b>閉口式（右端真空）</b>壓力計改為<b>開口式</b>的壓力計（左端原高 20 cm、右端原高 60 cm，瓶內氣壓不變），則新壓力計的水銀柱將如何呈現？",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 右端與左端等高",
            "(B) 右端高於左端 40 cm",
            "(C) 右端高於左端 36 cm",
            "(D) 左端高於右端 36 cm",
            "(E) 左端高於右端 40 cm"
          ],
          "ans": "(D) 左端高於右端 36 cm",
          "answerKeys": [
            "D"
          ],
          "note": "分兩階段拆解：先由閉口真空端直接讀出瓶內真實氣壓，再與開口端 76 cmHg 比較大小。",
          "sol": "1. 由閉口真空求瓶壓：沿左端 20 cm 畫水平切線，P<sub>氣</sub> = 0 + (60 − 20) = <b>40 cmHg</b>。<br>2. 改為開口壓力計：外界大氣壓 <b>76 cmHg</b> > 瓶內 <b>40 cmHg</b>，外界把右端壓低、<b>左端頂高</b>。<br>3. 高度差 = 76 − 40 = <b>36 cm（左端高於右端 36 cm）</b>，選 <b>(D)</b>。"
        },
        {
          "no": 7,
          "label": "延伸類題 2-A",
          "type": "單選題",
          "svg": "",
          "stem": "一端封閉的細長玻璃管，封入長 <b>19 cm</b> 的水銀柱，水平放置時封閉空氣柱長為 <b>30.0 cm</b>（定溫）。若先將玻璃管轉為<b>管口垂直向下</b>，再轉為<b>管口垂直向上</b>，則兩種狀態下的空氣柱長度分別為多少 cm？",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 40.0 cm、24.0 cm",
            "(B) 24.0 cm、40.0 cm",
            "(C) 38.0 cm、22.0 cm",
            "(D) 45.0 cm、20.0 cm",
            "(E) 37.5 cm、24.0 cm"
          ],
          "ans": "(A) 40.0 cm、24.0 cm",
          "answerKeys": [
            "A"
          ],
          "note": "57、76、95 皆為 19 的倍數（3 : 4 : 5），先約分再乘可快速口算。",
          "sol": "水平初始：P<sub>0</sub> = 76 cmHg、L<sub>0</sub> = 30.0 cm。<br>1. 管口向下：P<sub>1</sub> = 76 − 19 = <b>57 cmHg</b> → L<sub>1</sub> = 30.0 × <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">57</span></span> = 30.0 × <span class=\"frac\"><span class=\"num\">4</span><span class=\"den\">3</span></span> = <b>40.0 cm</b>。<br>2. 管口向上：P<sub>2</sub> = 76 + 19 = <b>95 cmHg</b> → L<sub>2</sub> = 30.0 × <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">95</span></span> = 30.0 × <span class=\"frac\"><span class=\"num\">4</span><span class=\"den\">5</span></span> = <b>24.0 cm</b>。選 <b>(A)</b>。"
        },
        {
          "no": 8,
          "label": "延伸類題 2-B",
          "type": "單選題",
          "svg": "",
          "stem": "一容積 40 L 的鋼瓶內裝有壓力 13.0 atm 的氦氣。若在定溫下以此鋼瓶來填充體積為 2.0 L、壓力為 1.0 atm 的氣球，最多可填滿多少個氣球？",
          "given": "",
          "options": [
            "(A) 260",
            "(B) 240",
            "(C) 220",
            "(D) 200",
            "(E) 120"
          ],
          "ans": "(B) 240",
          "answerKeys": [
            "B"
          ],
          "note": "鋼瓶充氣至內外壓力相等（1.0 atm）時氣體便停止流出，可用氣體量須以壓力差 (P − 1.0) 計算。",
          "sol": "鋼瓶內必殘留 1.0 atm 充不出來，可用氣體量以壓力差計：<br>(13.0 − 1.0) atm × 40 L = 1.0 atm × 2.0 L × n ⇒ 480 = 2n ⇒ n = <b>240 個</b>，選 <b>(B)</b>。"
        }
      ]
    },
    {
      "id": 3,
      "title": "題型 3｜查理定律、絕對溫度基準分母與開口加熱",
      "short": "絕對溫度與查理",
      "summary": "① 定壓下體積變化率以「<b>起始絕對溫度 T<sub>1</sub></b>」為分母：<span class=\"frac\"><span class=\"num\">ΔV</span><span class=\"den\">V₁</span></span> = <span class=\"frac\"><span class=\"num\">ΔT</span><span class=\"den\">T₁</span></span>（僅從 0°C 出發分母才是 273）。② 開口剛性容器加熱屬定壓定容，<b>n ∝ 1/T</b>，先求剩餘比例 T<sub>1</sub>/T<sub>2</sub>，再核對題目問「剩餘」或「逸出」。",
      "questions": [
        {
          "no": 9,
          "label": "經典母題 3-1",
          "type": "單選題",
          "svg": "",
          "stem": "根據查理定律，在定壓下，一定量的理想氣體，其溫度由 100°C 上升至 101°C 時，體積變化為何？",
          "given": "",
          "options": [
            "(A) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">100</span></span>",
            "(B) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">273</span></span>",
            "(C) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">373</span></span>",
            "(D) 減少 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">100</span></span>",
            "(E) 減少 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">373</span></span>"
          ],
          "ans": "(C) 增加 1/373",
          "answerKeys": [
            "C"
          ],
          "note": "「每升 1°C 增加 1/273」是以 0°C 體積為基準；從 100°C (373 K) 起算，分母應為 373。",
          "sol": "1. 轉絕對溫度：T<sub>1</sub> = 100 + 273 = <b>373 K</b>，T<sub>2</sub> = 374 K。<br>2. 變化率 = <span class=\"frac\"><span class=\"num\">ΔT</span><span class=\"den\">T₁</span></span> = <span class=\"frac\"><span class=\"num\">374 − 373</span><span class=\"den\">373</span></span> = <b>增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">373</span></span></b>，選 <b>(C)</b>。"
        },
        {
          "no": 10,
          "label": "經典母題 3-2",
          "type": "單選題",
          "svg": "",
          "stem": "某一<b>開口且容積固定</b>的容器中裝有氧氣，當溫度由 27°C 加熱至 177°C 時，則<b>逸出</b>此容器的氧氣，佔原有氧氣多少百分比？",
          "given": "",
          "options": [
            "(A) 50%",
            "(B) 42%",
            "(C) 33.3%",
            "(D) 25%",
            "(E) 15.2%"
          ],
          "ans": "(C) 33.3%",
          "answerKeys": [
            "C"
          ],
          "note": "開口使瓶內壓力 P 固定、剛性瓶身使容積 V 固定（開放系統，n 會減少），對瓶內殘留氣體列式得 n留 ∝ 1/T；核對題目問「逸出」須以 1 相減。",
          "sol": "1. T<sub>1</sub> = 300 K、T<sub>2</sub> = 450 K；定壓定容下 n ∝ <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">T</span></span>。<br>2. 剩餘比例 = <span class=\"frac\"><span class=\"num\">300</span><span class=\"den\">450</span></span> = <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">3</span></span> → 逸出比例 = 1 − <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">3</span></span> = <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">3</span></span> ≈ <b>33.3%</b>，選 <b>(C)</b>。"
        },
        {
          "no": 11,
          "label": "延伸類題 3-A",
          "type": "單選題",
          "svg": "",
          "stem": "定壓定量下的氮氣，在下列何種溫度變化狀況下的<b>體積膨脹率</b>（<span class=\"frac\"><span class=\"num\">ΔV</span><span class=\"den\">V₁</span></span>）最大？",
          "given": "",
          "options": [
            "(A) 200 K → 220 K",
            "(B) 0°C → 20°C",
            "(C) 27°C → 57°C",
            "(D) 127°C → 167°C",
            "(E) 100 K → 115 K"
          ],
          "ans": "(E) 100 K → 115 K",
          "answerKeys": [
            "E"
          ],
          "note": "全部統一轉換為絕對溫度 K，再逐項計算 ΔT / T₁ 比較大小。",
          "sol": "比較 <span class=\"frac\"><span class=\"num\">ΔT</span><span class=\"den\">T₁</span></span>：(A) <span class=\"frac\"><span class=\"num\">20</span><span class=\"den\">200</span></span> = 10%；(B) <span class=\"frac\"><span class=\"num\">20</span><span class=\"den\">273</span></span> ≈ 7.3%；(C) <span class=\"frac\"><span class=\"num\">30</span><span class=\"den\">300</span></span> = 10%；(D) <span class=\"frac\"><span class=\"num\">40</span><span class=\"den\">400</span></span> = 10%；(E) <span class=\"frac\"><span class=\"num\">15</span><span class=\"den\">100</span></span> = <b>15%（最大）</b>，選 <b>(E)</b>。"
        },
        {
          "no": 12,
          "label": "延伸類題 3-B",
          "type": "單選題",
          "svg": "",
          "stem": "一個<b>開口且容積固定</b>的容器中裝滿氮氣，當溫度由 27°C 緩慢加熱至 227°C 時，<b>逸出</b>此容器的氮氣佔原有氮氣莫耳數的多少百分比？",
          "given": "",
          "options": [
            "(A) 20%",
            "(B) 40%",
            "(C) 50%",
            "(D) 60%",
            "(E) 88%"
          ],
          "ans": "(B) 40%",
          "answerKeys": [
            "B"
          ],
          "note": "27°C 與 227°C 分別為 300 K 與 500 K，記得核對題目問的是「逸出」比例。",
          "sol": "1. T<sub>1</sub> = 300 K、T<sub>2</sub> = 500 K。<br>2. 剩餘比例 = <span class=\"frac\"><span class=\"num\">300</span><span class=\"den\">500</span></span> = 60% → 逸出比例 = 1 − 60% = <b>40%</b>，選 <b>(B)</b>。"
        }
      ]
    },
    {
      "id": 4,
      "title": "題型 4｜排水集氣法壓力校正與飽和蒸氣壓",
      "short": "排水集氣與蒸氣壓",
      "summary": "① 水柱高度差先統一轉成 <b>mm</b> 再 <b>÷ 13.6</b> 得 mmHg。② 瓶內水面較低 → 760 + h；瓶內水面較高 → 760 − h。③ 務必扣掉該溫度的<b>飽和水蒸氣壓</b>才是乾燥氣體分壓（定溫有液態水共存時，壓縮體積水蒸氣壓維持定值）。",
      "questions": [
        {
          "no": 13,
          "label": "經典母題 4-1",
          "type": "單選題",
          "svg": "<svg width=\"194\" height=\"145\" viewBox=\"0 0 245 182\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <path d=\"M 14,76 L 14,156 L 230,156 L 230,76\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"2\"/>\n      <rect x=\"16\" y=\"98\" width=\"212\" height=\"56\" fill=\"#bae6fd\"/>\n      <path d=\"M 64,144 L 64,22 A 7,7 0 0 1 71,15 L 135,15 A 7,7 0 0 1 142,22 L 142,144\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <rect x=\"65\" y=\"126\" width=\"76\" height=\"18\" fill=\"#7dd3fc\"/>\n      <text x=\"103\" y=\"56\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">H₂(g)</text>\n      <text x=\"103\" y=\"73\" font-size=\"11\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0d9488\">+ H₂O(g)</text>\n      <line x1=\"39\" y1=\"64\" x2=\"39\" y2=\"92\" stroke=\"#dc2626\" stroke-width=\"2\"/>\n      <polygon points=\"39,96 34,88 44,88\" fill=\"#dc2626\"/>\n      <text x=\"39\" y=\"56\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#dc2626\">1 atm</text>\n      <line x1=\"64\" y1=\"126\" x2=\"174\" y2=\"126\" stroke=\"#dc2626\" stroke-width=\"1.3\" stroke-dasharray=\"3,2\"/>\n      <line x1=\"142\" y1=\"98\" x2=\"174\" y2=\"98\" stroke=\"#2563eb\" stroke-width=\"1.2\" stroke-dasharray=\"2,2\"/>\n      <line x1=\"164\" y1=\"99\" x2=\"164\" y2=\"125\" stroke=\"#dc2626\" stroke-width=\"1.6\"/>\n      <text x=\"171\" y=\"117\" font-size=\"11.5\" font-weight=\"700\" fill=\"#dc2626\">6.8 cm</text>\n      <text x=\"122\" y=\"175\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">瓶內水面較瓶外低 6.8 cm</text>\n    </svg>",
          "stem": "鋁片與鹽酸反應會產生氫氣，於 20°C、1 atm 時以排水集氣法收集氫氣，測得<b>集氣瓶內水面較瓶外低出 6.8 cm</b>（如右圖），瓶內氫氣體積為 1 L，則此乾燥氫氣的分壓為何？",
          "given": "參考數值：1 atm = 760 mmHg；20°C 水的飽和蒸氣壓 = 18 mmHg；水銀密度 13.6 g/cm³、水密度 1.0 g/cm³",
          "options": [
            "(A) 765 mmHg",
            "(B) 755 mmHg",
            "(C) 747 mmHg",
            "(D) 742 mmHg",
            "(E) 737 mmHg"
          ],
          "ans": "(C) 747 mmHg",
          "answerKeys": [
            "C"
          ],
          "note": "高度差單位常給 cm 而蒸氣壓給 mmHg，建議先將 6.8 cm 轉 68 mm 再除以 13.6。",
          "sol": "1. 水柱換水銀柱：6.8 cm = 68 mm → <span class=\"frac\"><span class=\"num\">68</span><span class=\"den\">13.6</span></span> = <b>5 mmHg</b>。<br>2. 瓶內水面較低（瓶壓 > 外界）→ P<sub>瓶總</sub> = 760 + 5 = <b>765 mmHg</b>。<br>3. 扣飽和水蒸氣壓：P<sub>H₂</sub> = 765 − 18 = <b>747 mmHg</b>，選 <b>(C)</b>。"
        },
        {
          "no": 14,
          "label": "延伸類題 4-A",
          "type": "單選題",
          "svg": "<svg width=\"198\" height=\"145\" viewBox=\"0 0 250 182\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <path d=\"M 14,96 L 14,156 L 236,156 L 236,96\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"2\"/>\n      <rect x=\"16\" y=\"124\" width=\"218\" height=\"30\" fill=\"#bae6fd\"/>\n      <path d=\"M 64,144 L 64,22 A 7,7 0 0 1 71,15 L 135,15 A 7,7 0 0 1 142,22 L 142,144\" fill=\"#ffffff\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <rect x=\"65\" y=\"80\" width=\"76\" height=\"64\" fill=\"#7dd3fc\"/>\n      <text x=\"103\" y=\"45\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">O₂(g)</text>\n      <text x=\"103\" y=\"62\" font-size=\"11\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0d9488\">+ H₂O(g)</text>\n      <line x1=\"39\" y1=\"90\" x2=\"39\" y2=\"118\" stroke=\"#dc2626\" stroke-width=\"2\"/>\n      <polygon points=\"39,122 34,114 44,114\" fill=\"#dc2626\"/>\n      <text x=\"39\" y=\"83\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#dc2626\">1 atm</text>\n      <line x1=\"64\" y1=\"80\" x2=\"174\" y2=\"80\" stroke=\"#2563eb\" stroke-width=\"1.2\" stroke-dasharray=\"2,2\"/>\n      <line x1=\"64\" y1=\"124\" x2=\"174\" y2=\"124\" stroke=\"#dc2626\" stroke-width=\"1.3\" stroke-dasharray=\"3,2\"/>\n      <line x1=\"164\" y1=\"81\" x2=\"164\" y2=\"123\" stroke=\"#dc2626\" stroke-width=\"1.6\"/>\n      <text x=\"171\" y=\"106\" font-size=\"11.5\" font-weight=\"700\" fill=\"#dc2626\">13.6 cm</text>\n      <text x=\"125\" y=\"175\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">瓶內水面較瓶外高 13.6 cm</text>\n    </svg>",
          "stem": "於 27°C、1 atm 下以排水集氣法收集難溶於水的氧氣，測得<b>集氣瓶內水面比瓶外高 13.6 cm</b>（如右圖）。則瓶內乾燥氧氣的分壓為多少 mmHg？",
          "given": "參考數值：1 atm = 760 mmHg；27°C 水的飽和蒸氣壓 = 26 mmHg；水銀密度 13.6 g/cm³、水密度 1.0 g/cm³",
          "options": [
            "(A) 750 mmHg",
            "(B) 744 mmHg",
            "(C) 734 mmHg",
            "(D) 724 mmHg",
            "(E) 714 mmHg"
          ],
          "ans": "(D) 724 mmHg",
          "answerKeys": [
            "D"
          ],
          "note": "瓶內水面「較高」代表瓶內氣壓小於外界大氣壓，須使用減號計算瓶內總壓。",
          "sol": "1. 水柱換水銀柱：13.6 cm = 136 mm → <span class=\"frac\"><span class=\"num\">136</span><span class=\"den\">13.6</span></span> = <b>10 mmHg</b>。<br>2. 瓶內水面較高（瓶壓 < 外界）→ P<sub>瓶總</sub> = 760 − 10 = <b>750 mmHg</b>。<br>3. 扣飽和水蒸氣壓：P<sub>O₂</sub> = 750 − 26 = <b>724 mmHg</b>，選 <b>(D)</b>。"
        },
        {
          "no": 15,
          "label": "延伸類題 4-B",
          "type": "單選題",
          "svg": "",
          "stem": "在 25°C 下，一附有可移動活塞的密閉容器內含有適量液態水與難溶於水的氮氣（N<sub>2</sub>），此時上方氣體總體積為 4.0 L、總壓為 784 mmHg。若在定溫下緩慢壓縮活塞，使氣體總體積減半為 2.0 L（仍有液態水共存，忽略液態水體積變化），則壓縮後的氣體總壓變為多少 mmHg？",
          "given": "參考數值：25°C 水的飽和蒸氣壓 = 24 mmHg",
          "options": [
            "(A) 1568 mmHg",
            "(B) 1544 mmHg",
            "(C) 1520 mmHg",
            "(D) 1496 mmHg",
            "(E) 808 mmHg"
          ],
          "ans": "(B) 1544 mmHg",
          "answerKeys": [
            "B"
          ],
          "note": "定溫壓縮含液態水容器時，僅乾燥氣體遵守波以耳定律；水蒸氣達飽和上限會凝結，分壓維持定值。",
          "sol": "1. 原始乾燥 N<sub>2</sub> 分壓 = 784 − 24 = <b>760 mmHg</b>。<br>2. 定溫體積減半：N<sub>2</sub> 壓力變 760 × <span class=\"frac\"><span class=\"num\">4.0</span><span class=\"den\">2.0</span></span> = <b>1520 mmHg</b>；水蒸氣凝結維持 <b>24 mmHg 不變</b>。<br>3. 壓縮後總壓 = 1520 + 24 = <b>1544 mmHg</b>，選 <b>(B)</b>。"
        }
      ]
    },
    {
      "id": 5,
      "title": "題型 5｜混合氣體平均分子量與含空氣容器加熱汽化",
      "short": "分壓與氣體混合",
      "summary": "① 看到 0°C、1 atm (STP) 直接用 <b>22.4 L/mol</b> 求總莫耳數與平均莫耳質量 M̄，再解 M<sub>1</sub>x + M<sub>2</sub>(1−x) = M̄。② 1 atm 下密封容器內原本已有 <b>1 atm 空氣</b>，升溫後先算空氣新分壓（P ∝ T），從總壓相減即得液體汽化分壓。",
      "questions": [
        {
          "no": 16,
          "label": "經典母題 5-1",
          "type": "單選題",
          "svg": "",
          "stem": "由氧氣（O<sub>2</sub>）與氦氣（He）組成的混合氣體可供潛水員使用，已知在 0°C、1 atm 時，其 16.8 L 的質量為 7.2 g，則氧氣與氦氣的分子數比為何？",
          "given": "參考數值：原子量 He = 4.0、O = 16.0",
          "options": [
            "(A) 1 : 4",
            "(B) 2 : 1",
            "(C) 3 : 1",
            "(D) 3 : 2",
            "(E) 4 : 1"
          ],
          "ans": "(A) 1 : 4",
          "answerKeys": [
            "A"
          ],
          "note": "0°C、1 atm 為 STP，1 mol 氣體佔 22.4 L，善用 16.8 / 22.4 = 3/4 可大幅簡化計算。",
          "sol": "1. 總莫耳數 n = <span class=\"frac\"><span class=\"num\">16.8</span><span class=\"den\">22.4</span></span> = <b>0.75 mol</b> → 平均莫耳質量 M̄ = <span class=\"frac\"><span class=\"num\">7.2</span><span class=\"den\">0.75</span></span> = <b>9.6 g/mol</b>。<br>2. 設 O<sub>2</sub> 莫耳分率為 x：32x + 4(1 − x) = 9.6 ⇒ 28x = 5.6 ⇒ x = <b>0.2</b>（He 佔 0.8）。<br>3. O<sub>2</sub> : He = 0.2 : 0.8 = <b>1 : 4</b>，選 <b>(A)</b>。"
        },
        {
          "no": 17,
          "label": "經典母題 5-2",
          "type": "非選計算題",
          "svg": "",
          "stem": "在 1.00 atm、27°C 下，將 80.0 g 某液體放入一個 10.0 L 的容器後密封。加熱至 127°C 時，測得密封容器內的壓力為 9.53 atm（假設 27°C 時該液體蒸氣壓可忽略，127°C 時完全汽化，忽略液體體積）。試求：<br>(1) 127°C 時，該液體完全汽化後的分壓為多少 atm？<br>(2) 該液體的莫耳質量（g/mol）與分子量各為何？",
          "given": "參考數值：氣體常數 R = 0.082 L·atm/(mol·K)",
          "options": [],
          "ans": "(1) 8.20 atm　(2) 32.0 g/mol（分子量 32.0）",
          "answerKeys": [],
          "note": "在 1.00 atm 下密封代表瓶內原本充滿空氣，127°C 時總壓為「升溫後空氣分壓 ＋ 汽化液體分壓」。",
          "sol": "1. 27°C = 300 K、127°C = 400 K；原有空氣升溫分壓 P<sub>空氣</sub> = 1.00 × <span class=\"frac\"><span class=\"num\">400</span><span class=\"den\">300</span></span> ≈ <b>1.33 atm</b>。<br>(1) 液體汽化分壓 P<sub>液</sub> = 9.53 − 1.33 = <b>8.20 atm</b>。<br>(2) M = <span class=\"frac\"><span class=\"num\">wRT</span><span class=\"den\">PV</span></span> = <span class=\"frac\"><span class=\"num\">80.0 × 0.082 × 400</span><span class=\"den\">8.20 × 10.0</span></span> → 0.082/8.20 = <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">100</span></span>、400/100 = 4、80/10 = 8 → M = <b>32.0 g/mol</b>（分子量 <b>32.0</b>）。"
        },
        {
          "no": 18,
          "label": "延伸類題 5-A",
          "type": "單選題",
          "svg": "",
          "stem": "在 0°C、1 atm 下，由氧氣（O<sub>2</sub>）與氦氣（He）組成的混合氣體 11.2 L，測得總質量為 9.0 g。則此 11.2 L 混合氣體中，總共含有多少莫耳的<b>原子</b>？",
          "given": "參考數值：原子量 He = 4.0、O = 16.0",
          "options": [
            "(A) 0.25 mol",
            "(B) 0.50 mol",
            "(C) 0.75 mol",
            "(D) 1.00 mol",
            "(E) 1.50 mol"
          ],
          "ans": "(C) 0.75 mol",
          "answerKeys": [
            "C"
          ],
          "note": "最後一步留意題目問的是「原子」莫耳數：O₂ 為雙原子分子（×2）、He 為單原子分子（×1）。",
          "sol": "1. n<sub>總</sub> = <span class=\"frac\"><span class=\"num\">11.2</span><span class=\"den\">22.4</span></span> = <b>0.50 mol</b>；M̄ = <span class=\"frac\"><span class=\"num\">9.0</span><span class=\"den\">0.50</span></span> = <b>18.0 g/mol</b>。<br>2. 32x + 4(1 − x) = 18 ⇒ x = 0.50，故 O<sub>2</sub> 與 He 各 <b>0.25 mol</b>。<br>3. 原子總莫耳數 = 0.25 × 2 + 0.25 × 1 = <b>0.75 mol</b>，選 <b>(C)</b>。"
        },
        {
          "no": 19,
          "label": "延伸類題 5-B",
          "type": "單選題",
          "svg": "",
          "stem": "在 27°C、1.00 atm 下，將 23.0 g 某揮發性液體 X 放入 10.0 L 剛性容器後密封（27°C 時液體蒸氣壓可忽略）。加熱至 127°C 使液體完全汽化，測得總壓 2.97 atm（忽略液體體積）。則液體 X 的分子量最接近下列何者？",
          "given": "參考數值：氣體常數 R = 0.082 L·atm/(mol·K)",
          "options": [
            "(A) 25.4",
            "(B) 32.0",
            "(C) 46.0",
            "(D) 58.0",
            "(E) 60.0"
          ],
          "ans": "(C) 46.0",
          "answerKeys": [
            "C"
          ],
          "note": "先減去 127°C 時原有空氣分壓（1.33 atm），再注意 1.64 × 10.0 與 0.082 × 400 (32.8) 可直接約分成 1/2。",
          "sol": "1. 原有空氣 127°C 分壓 = 1.00 × <span class=\"frac\"><span class=\"num\">400</span><span class=\"den\">300</span></span> ≈ 1.33 atm → P<sub>X</sub> = 2.97 − 1.33 = <b>1.64 atm</b>。<br>2. n<sub>X</sub> = <span class=\"frac\"><span class=\"num\">1.64 × 10.0</span><span class=\"den\">0.082 × 400</span></span> = <span class=\"frac\"><span class=\"num\">16.4</span><span class=\"den\">32.8</span></span> = <b>0.50 mol</b> → M = <span class=\"frac\"><span class=\"num\">23.0</span><span class=\"den\">0.50</span></span> = <b>46.0</b>，選 <b>(C)</b>。"
        }
      ]
    },
    {
      "id": 6,
      "title": "題型 6｜單位換算、差值法與化學計量綜合",
      "short": "單位換算與計量",
      "summary": "① 算式出現 R = 0.082 L·atm/(mol·K) 時，單位強制鎖定 <b>atm、L、mol、K、g、g/L</b>。② 全部數字排成一條大分數線，優先約分 760 與 24.6。③ 容器放氣前後用差值法 <b>ΔP·V = (Δw/M)RT</b> 消去容器重。",
      "questions": [
        {
          "no": 20,
          "label": "經典母題 6-1",
          "type": "單選題",
          "svg": "<svg width=\"198\" height=\"148\" viewBox=\"0 0 250 185\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"58\" y1=\"128\" x2=\"222\" y2=\"128\"/><line x1=\"58\" y1=\"98\" x2=\"222\" y2=\"98\"/>\n        <line x1=\"58\" y1=\"68\" x2=\"222\" y2=\"68\"/><line x1=\"58\" y1=\"38\" x2=\"222\" y2=\"38\"/>\n        <line x1=\"94\" y1=\"30\" x2=\"94\" y2=\"152\"/><line x1=\"130\" y1=\"30\" x2=\"130\" y2=\"152\"/>\n        <line x1=\"166\" y1=\"30\" x2=\"166\" y2=\"152\"/><line x1=\"202\" y1=\"30\" x2=\"202\" y2=\"152\"/>\n      </g>\n      <line x1=\"58\" y1=\"152\" x2=\"232\" y2=\"152\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"58\" y1=\"152\" x2=\"58\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"232,152 225,148 225,156\" fill=\"#0f172a\"/>\n      <polygon points=\"58,20 54,27 62,27\" fill=\"#0f172a\"/>\n      <text x=\"188\" y=\"179\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">T (K)</text>\n      <text x=\"54\" y=\"14\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">P(mmHg)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"58\" y=\"168\">250</text><text x=\"94\" y=\"168\">270</text><text x=\"130\" y=\"168\">290</text>\n        <text x=\"166\" y=\"168\">310</text><text x=\"202\" y=\"168\">330</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"52\" y=\"132\">190</text><text x=\"52\" y=\"102\">380</text><text x=\"52\" y=\"72\">570</text><text x=\"52\" y=\"42\">760</text>\n      </g>\n      <path d=\"M 58,142 Q 98,136 118,74 L 210,56\" fill=\"none\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <line x1=\"148\" y1=\"68\" x2=\"148\" y2=\"152\" stroke=\"#dc2626\" stroke-dasharray=\"3,2\" stroke-width=\"1.3\"/>\n      <line x1=\"58\" y1=\"68\" x2=\"148\" y2=\"68\" stroke=\"#dc2626\" stroke-dasharray=\"3,2\" stroke-width=\"1.3\"/>\n      <circle cx=\"148\" cy=\"68\" r=\"4.2\" fill=\"#dc2626\"/>\n      <text x=\"155\" y=\"85\" font-size=\"11\" font-weight=\"700\" fill=\"#dc2626\">(300 K, 570)</text>\n    </svg>",
          "stem": "將 7.5 g 某液態化合物置於 4.1 L 體積固定的密閉容器中，自溫度 250 K 開始加熱，容器內壓力對溫度的變化如右圖（折點後完全汽化，300 K 時壓力為 570 mmHg）。則此化合物之分子量最接近下列哪一數值？",
          "given": "參考數值：1 atm = 760 mmHg；氣體常數 R = 0.082 L·atm/(mol·K)",
          "options": [
            "(A) 45",
            "(B) 60",
            "(C) 75",
            "(D) 90",
            "(E) 105"
          ],
          "ans": "(B) 60",
          "answerKeys": [
            "B"
          ],
          "note": "先將 570/760 約成 3/4、4.1/24.6 約成 1/6，兩步就能得出 1/8 mol，避免冗長小數運算。",
          "sol": "1. 選完全汽化點 T = 300 K（RT = <b>24.6</b>）、P = <span class=\"frac\"><span class=\"num\">570</span><span class=\"den\">760</span></span> = <b><span class=\"frac\"><span class=\"num\">3</span><span class=\"den\">4</span></span> atm</b>。<br>2. n = <span class=\"frac\"><span class=\"num\">(3/4) × 4.1</span><span class=\"den\">24.6</span></span> = <span class=\"frac\"><span class=\"num\">3</span><span class=\"den\">4</span></span> × <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">6</span></span> = <b><span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">8</span></span> mol</b> → M = <span class=\"frac\"><span class=\"num\">7.5</span><span class=\"den\">1/8</span></span> = <b>60</b>，選 <b>(B)</b>。"
        },
        {
          "no": 21,
          "label": "經典母題 6-2",
          "type": "單選題",
          "svg": "",
          "stem": "將某氣體裝入 20.0 L 的玻璃容器中，測其總重量為 22.80 kg，壓力為 27.95 atm。若將部分氣體放出，容器總重量變為 22.50 kg，氣體壓力變為 19.60 atm。假設放出前後溫度均維持在 27°C，且此氣體為理想氣體，則此氣體 1 mol 的質量最接近多少 g？",
          "given": "參考數值：氣體常數 R = 0.082 L·atm/(mol·K)",
          "options": [
            "(A) 16",
            "(B) 28",
            "(C) 30",
            "(D) 32",
            "(E) 44"
          ],
          "ans": "(E) 44",
          "answerKeys": [
            "E"
          ],
          "note": "兩次總重相減即可直接消去玻璃容器重量；特別留意 Δw 單位須從 kg 換算為 g。",
          "sol": "1. ΔP = 27.95 − 19.60 = <b>8.35 atm</b>；Δw = 0.30 kg = <b>300 g</b>；27°C → RT = <b>24.6</b>。<br>2. M = <span class=\"frac\"><span class=\"num\">300 × 24.6</span><span class=\"den\">8.35 × 20.0</span></span> = <span class=\"frac\"><span class=\"num\">369</span><span class=\"den\">8.35</span></span> ≈ <b>44.2 g/mol</b>（最接近 44），選 <b>(E)</b>。"
        },
        {
          "no": 22,
          "label": "延伸類題 6-A",
          "type": "單選題",
          "svg": "",
          "stem": "將某理想氣體裝入 10.0 L 鋼瓶中，27°C 時測得總重為 15.60 kg、壓力為 14.80 atm。放出部分氣體後，在同溫 27°C 下總重降為 15.46 kg、壓力降為 2.50 atm。則此氣體最可能為下列何者？",
          "given": "參考數值：原子量 H = 1.0、C = 12.0、N = 14.0、O = 16.0；R = 0.082 L·atm/(mol·K)",
          "options": [
            "(A) CH₄",
            "(B) N₂",
            "(C) O₂",
            "(D) CO₂",
            "(E) NH₃"
          ],
          "ans": "(B) N₂",
          "answerKeys": [
            "B"
          ],
          "note": "算出 ΔP = 12.30 atm 後，與 27°C 的 RT = 24.6 呈現 1 : 2 關係，可迅速口算莫耳數。",
          "sol": "1. ΔP = 14.80 − 2.50 = <b>12.30 atm</b>；Δw = 0.14 kg = <b>140 g</b>；RT = <b>24.6</b>。<br>2. Δn = <span class=\"frac\"><span class=\"num\">12.30 × 10.0</span><span class=\"den\">24.6</span></span> = <b>5.0 mol</b> → M = <span class=\"frac\"><span class=\"num\">140</span><span class=\"den\">5.0</span></span> = <b>28.0 g/mol</b>（N<sub>2</sub>），選 <b>(B)</b>。"
        },
        {
          "no": 23,
          "label": "延伸類題 6-B",
          "type": "單選題",
          "svg": "",
          "stem": "金屬鋅與稀鹽酸完全反應會產生氫氣：Zn(s) + 2 HCl(aq) → ZnCl<sub>2</sub>(aq) + H<sub>2</sub>(g)。今將過量鋅片投入 <b>200 mL、2.00 M</b> 的鹽酸中，在 <b>25°C、1 atm</b> 下完全反應，最多可產生多少 L 的氫氣？",
          "given": "參考數值：25°C、1 atm 下理想氣體莫耳體積為 24.5 L/mol",
          "options": [
            "(A) 2.45 L",
            "(B) 4.90 L",
            "(C) 9.80 L",
            "(D) 12.25 L",
            "(E) 49.0 L"
          ],
          "ans": "(B) 4.90 L",
          "answerKeys": [
            "B"
          ],
          "note": "體積莫耳濃度公式 n = M × V 須使用「公升 (L)」，再依反應係數比 2 : 1 換算氫氣莫耳數。",
          "sol": "1. 200 mL = <b>0.200 L</b> → n<sub>HCl</sub> = 2.00 × 0.200 = <b>0.40 mol</b>。<br>2. 係數比 2 : 1 → n<sub>H₂</sub> = <b>0.20 mol</b> → V<sub>H₂</sub> = 0.20 × 24.5 = <b>4.90 L</b>，選 <b>(B)</b>。"
        }
      ]
    }
  ]
});
