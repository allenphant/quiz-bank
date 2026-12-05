window.CHEM_CHAPTERS = window.CHEM_CHAPTERS || [];
window.CHEM_CHAPTERS.push({
  "id": "ch2_gas",
  "code": "第 2 章",
  "title": "氣體",
  "subtitle": "選修化學 I（物質與能量・2-1～2-4）",
  "description": "涵蓋函數圖形判讀、壓力計與波以耳、絕對溫度與開口加熱、排水集氣、混合氣體分壓與差值法，含前三題型強化類題。",
  "checks": [
    "溫標／座標軸",
    "單位核對",
    "分數約分",
    "邊界與問法"
  ],
  "overview": [
    {
      "title": "壓力與液柱平衡",
      "body": "1 atm = 76 cmHg = 760 mmHg = 1033.6 cmH₂O；水柱換水銀柱一律 ÷ 13.6。同液體同水平面左右壓力必相等。"
    },
    {
      "title": "絕對溫度與基準分母",
      "body": "所有氣體公式一律換成 T(K) = °C + 273；定壓膨脹率 ΔV/V₁ = ΔT/T₁ 以起始 T₁ 為分母。開口剛性容器加熱屬開放系統（P、V 固定，n 減少），殘留氣體滿足 n留 ∝ 1/T。"
    },
    {
      "title": "理想氣體方程式與單位鎖定",
      "body": "出現 R = 0.082 L·atm/(mol·K) 時強制統一 atm、L、mol、K、g、g/L；常用速算：0°C 1 atm = 22.4 L/mol、25°C 1 atm = 24.5 L/mol、27°C RT = 24.6。"
    },
    {
      "title": "道耳頓分壓與飽和蒸氣壓",
      "body": "排水集氣先由液面差求瓶內總壓，再扣該溫度飽和水蒸氣壓；含空氣密封容器加熱汽化須先扣升溫後的空氣分壓。"
    }
  ],
  "rows": [
    {
      "rowId": "r1",
      "catId": 1,
      "catShort": "函數圖形判讀",
      "title": "V–T / P–T 直線斜率與分子量、壓力、莫耳數比",
      "summary": "將 PV = nRT 移項為「縱軸 y = (斜率) × 橫軸 x」，直接看出斜率與 M、P、n 為正比或反比。",
      "questions": [
        {
          "no": 1,
          "variantLabel": "經典母題",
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
          "no": 4,
          "variantLabel": "類題 1",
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
        },
        {
          "no": 24,
          "variantLabel": "類題 2",
          "label": "強化練習 1-1",
          "type": "單選題",
          "svg": "<svg width=\"198\" height=\"148\" viewBox=\"0 0 250 185\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"32\" y1=\"119\" x2=\"225\" y2=\"119\"/><line x1=\"32\" y1=\"86\" x2=\"225\" y2=\"86\"/>\n        <line x1=\"32\" y1=\"53\" x2=\"225\" y2=\"53\"/><line x1=\"180\" y1=\"24\" x2=\"180\" y2=\"152\"/>\n      </g>\n      <line x1=\"20\" y1=\"152\" x2=\"236\" y2=\"152\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"138\" y1=\"158\" x2=\"138\" y2=\"14\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"236,152 229,148 229,156\" fill=\"#0f172a\"/>\n      <polygon points=\"138,14 134,21 142,21\" fill=\"#0f172a\"/>\n      <text x=\"196\" y=\"178\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">T (°C)</text>\n      <text x=\"146\" y=\"22\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">V (L)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"32\" y=\"169\">-273</text><text x=\"138\" y=\"169\">0</text><text x=\"180\" y=\"169\">100</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"132\" y=\"123\">3</text><text x=\"132\" y=\"90\">6</text><text x=\"132\" y=\"57\">9</text>\n      </g>\n      <!-- Y passes through (-273, 0) -> (32,152) and (100, 9) -> (180,53) -->\n      <line x1=\"32\" y1=\"152\" x2=\"210\" y2=\"33\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n      <!-- X passes through (-273, 0) -> (32,152) and (100, 3) -> (180,119) -->\n      <line x1=\"32\" y1=\"152\" x2=\"216\" y2=\"111\" stroke=\"#0d9488\" stroke-width=\"2.4\"/>\n      <line x1=\"180\" y1=\"53\" x2=\"138\" y2=\"53\" stroke=\"#2563eb\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <line x1=\"180\" y1=\"119\" x2=\"138\" y2=\"119\" stroke=\"#0d9488\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <circle cx=\"180\" cy=\"53\" r=\"3.6\" fill=\"#2563eb\"/>\n      <circle cx=\"180\" cy=\"119\" r=\"3.6\" fill=\"#0d9488\"/>\n      <text x=\"214\" y=\"38\" font-size=\"13\" font-weight=\"700\" fill=\"#2563eb\">Y</text>\n      <text x=\"221\" y=\"114\" font-size=\"13\" font-weight=\"700\" fill=\"#0d9488\">X</text>\n    </svg>",
          "stem": "如右圖為 X、Y 兩種不同理想氣體於<b>同壓、同重量</b>時，其體積隨攝氏溫度變化所得之關係直線。已知在 100°C 時，Y 氣體體積為 9.0 L、X 氣體體積為 3.0 L，則兩氣體分子量之比 M<sub>X</sub> : M<sub>Y</sub> 為何？",
          "given": "",
          "options": [
            "(A) 3 : 1",
            "(B) 1 : 3",
            "(C) 9 : 1",
            "(D) 1 : 9",
            "(E) 2 : 3"
          ],
          "ans": "(A) 3 : 1",
          "answerKeys": [
            "A"
          ],
          "note": "同壓、同重量、同溫時，體積與分子量成反比（越輕的氣體莫耳數越多、體積越大），比值順序建議寫出再核對。",
          "sol": "1. 移項為「縱軸 = 斜率 × 橫軸」：由 PV = <span class=\"frac\"><span class=\"num\">w</span><span class=\"den\">M</span></span>RT 得 V = (<span class=\"frac\"><span class=\"num\">wR</span><span class=\"den\">MP</span></span>) · T<sub>(K)</sub>。<br>2. 因 P、w 相同，同溫下 V ∝ <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">M</span></span>；在 100°C (373 K) 讀圖得 V<sub>X</sub> : V<sub>Y</sub> = 3.0 : 9.0 = <b>1 : 3</b>。<br>3. 取反比得 M<sub>X</sub> : M<sub>Y</sub> = <b>3 : 1</b>，選 <b>(A)</b>。"
        },
        {
          "no": 27,
          "variantLabel": "類題 3",
          "label": "強化練習 1-4",
          "type": "單選題",
          "svg": "<svg width=\"185\" height=\"136\" viewBox=\"0 0 225 165\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <line x1=\"36\" y1=\"136\" x2=\"210\" y2=\"136\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"36\" y1=\"136\" x2=\"36\" y2=\"18\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"210,136 203,132 203,140\" fill=\"#0f172a\"/>\n      <polygon points=\"36,18 32,25 40,25\" fill=\"#0f172a\"/>\n      <text x=\"170\" y=\"157\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">T (K)</text>\n      <text x=\"36\" y=\"12\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">V (L)</text>\n      <text x=\"25\" y=\"149\" font-size=\"11\" fill=\"#475569\">0</text>\n      <line x1=\"36\" y1=\"136\" x2=\"112\" y2=\"24\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <line x1=\"36\" y1=\"136\" x2=\"192\" y2=\"96\" stroke=\"#0d9488\" stroke-width=\"2.5\"/>\n      <text x=\"118\" y=\"34\" font-size=\"12\" font-weight=\"700\" fill=\"#2563eb\">P₁ (斜率 4 倍)</text>\n      <text x=\"178\" y=\"88\" font-size=\"12\" font-weight=\"700\" fill=\"#0d9488\">P₂</text>\n    </svg>",
          "stem": "取<b>相同莫耳數</b>的同一理想氣體，分別在固定壓力 P<sub>1</sub> 與 P<sub>2</sub> 下測量體積 V 對絕對溫度 T (K) 的關係，得兩條過原點直線，且 P<sub>1</sub> 直線的斜率為 P<sub>2</sub> 直線的 4 倍（如右圖）。則壓力比 P<sub>1</sub> : P<sub>2</sub> 為何？",
          "given": "",
          "options": [
            "(A) 4 : 1",
            "(B) 2 : 1",
            "(C) 1 : 4",
            "(D) 1 : 16",
            "(E) 16 : 1"
          ],
          "ans": "(C) 1 : 4",
          "answerKeys": [
            "C"
          ],
          "note": "將方程式移項寫成 V = (nR/P) · T，可看出同莫耳數下斜率與壓力 P 成反比。",
          "sol": "1. 移項：V = (<span class=\"frac\"><span class=\"num\">nR</span><span class=\"den\">P</span></span>) · T，莫耳數 n 相同，故斜率 ∝ <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">P</span></span>。<br>2. 斜率比 P<sub>1</sub> : P<sub>2</sub> = 4 : 1 ⇒ 壓力比 P<sub>1</sub> : P<sub>2</sub> = <b>1 : 4</b>，選 <b>(C)</b>。"
        },
        {
          "no": 28,
          "variantLabel": "類題 4",
          "label": "強化練習 1-5",
          "type": "單選題",
          "svg": "<svg width=\"194\" height=\"145\" viewBox=\"0 0 245 182\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"48\" y1=\"126\" x2=\"216\" y2=\"126\"/><line x1=\"48\" y1=\"98\" x2=\"216\" y2=\"98\"/>\n        <line x1=\"48\" y1=\"70\" x2=\"216\" y2=\"70\"/><line x1=\"48\" y1=\"42\" x2=\"216\" y2=\"42\"/>\n        <line x1=\"162\" y1=\"24\" x2=\"162\" y2=\"154\"/>\n      </g>\n      <line x1=\"48\" y1=\"154\" x2=\"226\" y2=\"154\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"48\" y1=\"154\" x2=\"48\" y2=\"16\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"226,154 219,150 219,158\" fill=\"#0f172a\"/>\n      <polygon points=\"48,16 44,23 52,23\" fill=\"#0f172a\"/>\n      <text x=\"184\" y=\"177\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">T (K)</text>\n      <text x=\"48\" y=\"11\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">P (atm)</text>\n      <text x=\"36\" y=\"168\" font-size=\"11\" fill=\"#475569\">0</text>\n      <text x=\"162\" y=\"170\" font-size=\"11\" font-weight=\"700\" fill=\"#475569\" text-anchor=\"middle\">300</text>\n      <text x=\"42\" y=\"46\" font-size=\"11\" font-weight=\"700\" fill=\"#2563eb\" text-anchor=\"end\">6.0</text>\n      <text x=\"42\" y=\"113\" font-size=\"11\" font-weight=\"700\" fill=\"#0d9488\" text-anchor=\"end\">2.4</text>\n      <!-- 甲: (48,154) -> (162,42) -> (192,13) -->\n      <line x1=\"48\" y1=\"154\" x2=\"188\" y2=\"16\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <!-- 乙: (48,154) -> (162,109) -> (205,92) -->\n      <line x1=\"48\" y1=\"154\" x2=\"205\" y2=\"92\" stroke=\"#0d9488\" stroke-width=\"2.5\"/>\n      <line x1=\"48\" y1=\"42\" x2=\"162\" y2=\"42\" stroke=\"#2563eb\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <line x1=\"48\" y1=\"109\" x2=\"162\" y2=\"109\" stroke=\"#0d9488\" stroke-dasharray=\"4,3\" stroke-width=\"1.3\"/>\n      <circle cx=\"162\" cy=\"42\" r=\"3.8\" fill=\"#2563eb\"/>\n      <circle cx=\"162\" cy=\"109\" r=\"3.8\" fill=\"#0d9488\"/>\n      <text x=\"194\" y=\"25\" font-size=\"12.5\" font-weight=\"700\" fill=\"#2563eb\">甲</text>\n      <text x=\"210\" y=\"96\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0d9488\">乙</text>\n    </svg>",
          "stem": "取甲、乙兩瓶<b>容積相同</b>的密閉容器，分別裝入 n<sub>甲</sub> 與 n<sub>乙</sub> 莫耳的理想氣體，測量容器內壓力 P 對絕對溫度 T (K) 的關係，得兩條過原點直線（如右圖）。在 300 K 時，甲的壓力為 6.0 atm、乙的壓力為 2.4 atm，則莫耳數比 n<sub>甲</sub> : n<sub>乙</sub> 為何？",
          "given": "",
          "options": [
            "(A) 2 : 5",
            "(B) 3 : 1",
            "(C) 1 : 3",
            "(D) 5 : 2",
            "(E) 5 : 3"
          ],
          "ans": "(D) 5 : 2",
          "answerKeys": [
            "D"
          ],
          "note": "這題是 P–T 圖且容積相同：移項後斜率 (nR/V) 與莫耳數 n 成「正比」，動筆移項就不會誤取反比。",
          "sol": "1. 移項：P = (<span class=\"frac\"><span class=\"num\">nR</span><span class=\"den\">V</span></span>) · T，容積 V 相同，故同溫下壓力（與斜率）與莫耳數 n 成<b>正比</b>（P ∝ n）。<br>2. 取 300 K 比較：n<sub>甲</sub> : n<sub>乙</sub> = P<sub>甲</sub> : P<sub>乙</sub> = 6.0 : 2.4 = <b>5 : 2</b>，選 <b>(D)</b>。"
        }
      ]
    },
    {
      "rowId": "r2",
      "catId": 1,
      "catShort": "函數圖形判讀",
      "title": "V–P 與 P–V 圖：座標軸辨識、定溫雙曲線與溫度比",
      "summary": "讀圖先圈縱軸與橫軸名稱；對定量氣體 T ∝ PV（長方形面積），PV 乘積相等的雙曲線為定溫（波以耳定律）。",
      "questions": [
        {
          "no": 2,
          "variantLabel": "經典母題",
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
          "variantLabel": "類題 1",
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
          "no": 25,
          "variantLabel": "類題 2",
          "label": "強化練習 1-2",
          "type": "非選計算題",
          "svg": "<svg width=\"194\" height=\"170\" viewBox=\"0 0 245 215\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"77\" y1=\"30\" x2=\"77\" y2=\"180\"/><line x1=\"107\" y1=\"30\" x2=\"107\" y2=\"180\"/>\n        <line x1=\"137\" y1=\"30\" x2=\"137\" y2=\"180\"/><line x1=\"167\" y1=\"30\" x2=\"167\" y2=\"180\"/>\n        <line x1=\"197\" y1=\"30\" x2=\"197\" y2=\"180\"/>\n        <line x1=\"47\" y1=\"150\" x2=\"210\" y2=\"150\"/><line x1=\"47\" y1=\"120\" x2=\"210\" y2=\"120\"/>\n        <line x1=\"47\" y1=\"90\" x2=\"210\" y2=\"90\"/><line x1=\"47\" y1=\"60\" x2=\"210\" y2=\"60\"/>\n        <line x1=\"47\" y1=\"30\" x2=\"210\" y2=\"30\"/>\n      </g>\n      <line x1=\"47\" y1=\"180\" x2=\"222\" y2=\"180\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"47\" y1=\"180\" x2=\"47\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"222,180 215,176 215,184\" fill=\"#0f172a\"/>\n      <polygon points=\"47,20 43,27 51,27\" fill=\"#0f172a\"/>\n      <text x=\"172\" y=\"210\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">P (atm)</text>\n      <text x=\"47\" y=\"13\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">V (L)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"38\" y=\"194\">0</text><text x=\"77\" y=\"195\">1</text><text x=\"107\" y=\"195\">2</text>\n        <text x=\"137\" y=\"195\">3</text><text x=\"167\" y=\"195\">4</text><text x=\"197\" y=\"195\">5</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"40\" y=\"154\">1</text><text x=\"40\" y=\"124\">2</text><text x=\"40\" y=\"94\">3</text>\n        <text x=\"40\" y=\"64\">4</text><text x=\"40\" y=\"34\">5</text>\n      </g>\n      <!-- A(1,1)=(77,150), B(1,2)=(77,120), E(1,4)=(77,60), C(2,2)=(107,120), D(4,1)=(167,150), F(2,1)=(107,150) -->\n      <line x1=\"77\" y1=\"150\" x2=\"77\" y2=\"60\" stroke=\"#2563eb\" stroke-width=\"2.4\"/>\n      <line x1=\"77\" y1=\"150\" x2=\"167\" y2=\"150\" stroke=\"#0d9488\" stroke-width=\"2.2\"/>\n      <path d=\"M 77,60 Q 90,100 107,120 Q 130,141 167,150\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.4\"/>\n      <circle cx=\"77\" cy=\"150\" r=\"3.8\" fill=\"#0f172a\"/>\n      <circle cx=\"77\" cy=\"120\" r=\"3.8\" fill=\"#2563eb\"/>\n      <circle cx=\"77\" cy=\"60\" r=\"3.8\" fill=\"#dc2626\"/>\n      <circle cx=\"107\" cy=\"120\" r=\"3.8\" fill=\"#dc2626\"/>\n      <circle cx=\"167\" cy=\"150\" r=\"3.8\" fill=\"#dc2626\"/>\n      <circle cx=\"107\" cy=\"150\" r=\"3.8\" fill=\"#0d9488\"/>\n      <text x=\"61\" y=\"166\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0f172a\">A</text>\n      <text x=\"60\" y=\"124\" font-size=\"12.5\" font-weight=\"700\" fill=\"#2563eb\">B</text>\n      <text x=\"85\" y=\"66\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">E</text>\n      <text x=\"114\" y=\"116\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">C</text>\n      <text x=\"168\" y=\"141\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">D</text>\n      <text x=\"104\" y=\"168\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0d9488\">F</text>\n    </svg>",
          "stem": "在 200 K、1 atm 下，取 1.0 L 的氮氣（A 點），其體積、壓力、溫度之變化如右圖。試回答下列問題：<br>(1) A–B–E 與 E–C–D 間之變化，分別可用何種氣體定律解釋？<br>(2) E 點與 F 點的絕對溫度各為多少 K？<br>(3) B 點與 F 點的溫度比 T<sub>B</sub> : T<sub>F</sub> 為何？",
          "given": "",
          "options": [],
          "ans": "(1) 查理、波以耳　(2) 800 K、400 K　(3) 1 : 1",
          "answerKeys": [],
          "note": "先圈出縱軸是 V (L)、橫軸是 P (atm)；定量氣體溫度直接與 P × V 乘積成正比。",
          "sol": "(1) A–B–E 壓力固定 1 atm（定壓膨脹）→ <b>查理定律</b>；E(1×4)、C(2×2)、D(4×1) 的 PV 乘積皆為 4（定溫）→ <b>波以耳定律</b>。<br>(2) 以 T ∝ PV 求溫度：基準 A(1×1 = 1) 對應 <b>200 K</b>；E(1×4 = 4) → <b>800 K</b>；F(2×1 = 2) → <b>400 K</b>。<br>(3) B(1×2 = 2) → 400 K，故 T<sub>B</sub> : T<sub>F</sub> = 400 : 400 = <b>1 : 1</b>。"
        },
        {
          "no": 26,
          "variantLabel": "類題 3",
          "label": "強化練習 1-3",
          "type": "單選題",
          "svg": "<svg width=\"194\" height=\"170\" viewBox=\"0 0 245 215\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <g stroke=\"#e2e8f0\" stroke-width=\"1\">\n        <line x1=\"77\" y1=\"30\" x2=\"77\" y2=\"180\"/><line x1=\"107\" y1=\"30\" x2=\"107\" y2=\"180\"/>\n        <line x1=\"137\" y1=\"30\" x2=\"137\" y2=\"180\"/><line x1=\"167\" y1=\"30\" x2=\"167\" y2=\"180\"/>\n        <line x1=\"197\" y1=\"30\" x2=\"197\" y2=\"180\"/>\n        <line x1=\"47\" y1=\"150\" x2=\"210\" y2=\"150\"/><line x1=\"47\" y1=\"120\" x2=\"210\" y2=\"120\"/>\n        <line x1=\"47\" y1=\"90\" x2=\"210\" y2=\"90\"/><line x1=\"47\" y1=\"60\" x2=\"210\" y2=\"60\"/>\n        <line x1=\"47\" y1=\"30\" x2=\"210\" y2=\"30\"/>\n      </g>\n      <line x1=\"47\" y1=\"180\" x2=\"222\" y2=\"180\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <line x1=\"47\" y1=\"180\" x2=\"47\" y2=\"20\" stroke=\"#0f172a\" stroke-width=\"1.6\"/>\n      <polygon points=\"222,180 215,176 215,184\" fill=\"#0f172a\"/>\n      <polygon points=\"47,20 43,27 51,27\" fill=\"#0f172a\"/>\n      <text x=\"176\" y=\"210\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\">V (L)</text>\n      <text x=\"47\" y=\"13\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0f172a\" text-anchor=\"middle\">P (atm)</text>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"middle\">\n        <text x=\"38\" y=\"194\">0</text><text x=\"77\" y=\"195\">1</text><text x=\"107\" y=\"195\">2</text>\n        <text x=\"137\" y=\"195\">3</text><text x=\"167\" y=\"195\">4</text><text x=\"197\" y=\"195\">5</text>\n      </g>\n      <g font-size=\"11\" fill=\"#475569\" text-anchor=\"end\">\n        <text x=\"40\" y=\"154\">1</text><text x=\"40\" y=\"124\">2</text><text x=\"40\" y=\"94\">3</text>\n        <text x=\"40\" y=\"64\">4</text><text x=\"40\" y=\"34\">5</text>\n      </g>\n      <!-- A(1,1)=(77,150), B(1,4)=(77,60), C(2,4)=(107,60), D(4,2)=(167,120) -->\n      <line x1=\"77\" y1=\"150\" x2=\"77\" y2=\"60\" stroke=\"#2563eb\" stroke-width=\"2.5\"/>\n      <line x1=\"77\" y1=\"60\" x2=\"107\" y2=\"60\" stroke=\"#0d9488\" stroke-width=\"2.5\"/>\n      <path d=\"M 107,60 Q 130,98 167,120\" fill=\"none\" stroke=\"#dc2626\" stroke-width=\"2.5\"/>\n      <line x1=\"47\" y1=\"120\" x2=\"167\" y2=\"120\" stroke=\"#94a3b8\" stroke-dasharray=\"4,3\" stroke-width=\"1.2\"/>\n      <line x1=\"167\" y1=\"120\" x2=\"167\" y2=\"180\" stroke=\"#94a3b8\" stroke-dasharray=\"4,3\" stroke-width=\"1.2\"/>\n      <circle cx=\"77\" cy=\"150\" r=\"3.8\" fill=\"#0f172a\"/>\n      <circle cx=\"77\" cy=\"60\" r=\"3.8\" fill=\"#2563eb\"/>\n      <circle cx=\"107\" cy=\"60\" r=\"3.8\" fill=\"#0d9488\"/>\n      <circle cx=\"167\" cy=\"120\" r=\"3.8\" fill=\"#dc2626\"/>\n      <text x=\"61\" y=\"165\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0f172a\">A</text>\n      <text x=\"61\" y=\"57\" font-size=\"12.5\" font-weight=\"700\" fill=\"#2563eb\">B</text>\n      <text x=\"112\" y=\"55\" font-size=\"12.5\" font-weight=\"700\" fill=\"#0d9488\">C</text>\n      <text x=\"174\" y=\"116\" font-size=\"12.5\" font-weight=\"700\" fill=\"#dc2626\">D</text>\n    </svg>",
          "stem": "在 150 K、1 atm 下，取 1.0 L 之某理想氣體（圖中 A 點），改變變因繪得右方關係圖。下列敘述何者<b>錯誤</b>？",
          "given": "",
          "options": [
            "(A) A→B 為定容升溫過程，B 點溫度為 600 K",
            "(B) B→C 可用查理定律解釋",
            "(C) C 點的絕對溫度為 1200 K",
            "(D) C→D 為定溫降壓過程，可用波以耳定律解釋",
            "(E) D 點的絕對溫度為 300 K"
          ],
          "ans": "(E)",
          "answerKeys": [
            "E"
          ],
          "note": "本題縱軸與橫軸對調為 P–V 圖，讀圖前先圈出兩軸名稱再判斷定容與定壓區段。",
          "sol": "縱軸為 <b>P (atm)</b>、橫軸為 <b>V (L)</b>，基準 A(1×1 = 1) → 150 K。<br>• B(V=1, P=4)：PV = 4 → T<sub>B</sub> = 600 K（定容升溫，(A) 對）；B→C 定壓 4 atm 膨脹屬查理定律（(B) 對）。<br>• C(V=2, P=4)：PV = 8 → T<sub>C</sub> = 1200 K（(C) 對）；D(V=4, P=2)：PV = 8 → 與 C 同溫皆為 <b>1200 K</b>（(D) 對，<b>(E) 錯誤</b>）。"
        }
      ]
    },
    {
      "rowId": "r3",
      "catId": 2,
      "catShort": "壓力計與波以耳",
      "title": "水銀玻璃管：水平、朝下與朝上的重力方向與氣柱長",
      "summary": "水平 P = 76、管口朝下 P = 76 − h、管口朝上 P = 76 + h（維持 cmHg 不必轉 atm），代 P₁L₁ = P₂L₂ 並善用 19、38 約分。",
      "questions": [
        {
          "no": 5,
          "variantLabel": "經典母題",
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
          "no": 7,
          "variantLabel": "類題 1",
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
          "no": 29,
          "variantLabel": "類題 2",
          "label": "強化練習 2-1",
          "type": "多選題",
          "svg": "<svg width=\"232\" height=\"82\" viewBox=\"0 0 300 105\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <text x=\"112\" y=\"18\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">水平放置（初始狀態）</text>\n      <path d=\"M 18,30 L 204,30 M 18,58 L 204,58 M 18,30 A 14,14 0 0 0 18,58\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"2\"/>\n      <rect x=\"20\" y=\"32\" width=\"104\" height=\"24\" fill=\"#dbeafe\"/>\n      <text x=\"72\" y=\"48\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">空氣柱</text>\n      <rect x=\"124\" y=\"32\" width=\"58\" height=\"24\" fill=\"#64748b\"/>\n      <text x=\"153\" y=\"48\" font-size=\"11\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#ffffff\">水銀柱</text>\n      <line x1=\"234\" y1=\"44\" x2=\"208\" y2=\"44\" stroke=\"#dc2626\" stroke-width=\"2\"/>\n      <polygon points=\"206,44 214,39 214,49\" fill=\"#dc2626\"/>\n      <text x=\"266\" y=\"41\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#dc2626\">1 atm</text>\n      <text x=\"266\" y=\"56\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">76 cmHg</text>\n      <line x1=\"20\" y1=\"74\" x2=\"124\" y2=\"74\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <line x1=\"20\" y1=\"69\" x2=\"20\" y2=\"79\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <line x1=\"124\" y1=\"69\" x2=\"124\" y2=\"79\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <text x=\"72\" y=\"95\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">45 cm</text>\n      <line x1=\"124\" y1=\"74\" x2=\"182\" y2=\"74\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <line x1=\"182\" y1=\"69\" x2=\"182\" y2=\"79\" stroke=\"#0f172a\" stroke-width=\"1.3\"/>\n      <text x=\"153\" y=\"95\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">19 cm</text>\n    </svg>",
          "stem": "一端封閉的細長玻璃管，封入長為 19 cm 的水銀柱，保持水平時，被封入的空氣柱長為 45 cm（如右圖，定溫）。下列敘述哪些正確？【應選 3 項】",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 此時，被封入的空氣柱壓力為 76 cmHg",
            "(B) 當玻璃管管口垂直向下時，被封入的空氣柱壓力大於 76 cmHg",
            "(C) 當玻璃管管口垂直向下時，被封入的空氣柱長為 60 cm",
            "(D) 當玻璃管管口垂直向上時，被封入的空氣柱壓力為 57 cmHg",
            "(E) 當玻璃管管口垂直向上時，被封入的空氣柱長為 36 cm"
          ],
          "ans": "(A)(C)(E)",
          "answerKeys": [
            "A",
            "C",
            "E"
          ],
          "note": "先標出水銀重力方向求出管口朝下 (57 cmHg) 與朝上 (95 cmHg) 的壓力，再用 19 的倍數（3 : 4 : 5）快速約分。",
          "sol": "• (A) 對：水平放置時水銀重由管壁承擔，P<sub>0</sub> = <b>76 cmHg</b>，L<sub>0</sub> = 45 cm。<br>• (B) 錯、(C) 對（管口向下）：P<sub>1</sub> = 76 − 19 = <b>57 cmHg</b>；L<sub>1</sub> = 45 × <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">57</span></span> = 45 × <span class=\"frac\"><span class=\"num\">4</span><span class=\"den\">3</span></span> = <b>60 cm</b>。<br>• (D) 錯、(E) 對（管口向上）：P<sub>2</sub> = 76 + 19 = <b>95 cmHg</b>；L<sub>2</sub> = 45 × <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">95</span></span> = 45 × <span class=\"frac\"><span class=\"num\">4</span><span class=\"den\">5</span></span> = <b>36 cm</b>。選 <b>(A)(C)(E)</b>。"
        },
        {
          "no": 32,
          "variantLabel": "類題 3",
          "label": "強化練習 2-4",
          "type": "單選題",
          "svg": "",
          "stem": "一端封閉的細長玻璃管，封入長 <b>38 cm</b> 的水銀柱，水平放置時封閉空氣柱長為 <b>24.0 cm</b>（定溫）。若先將玻璃管轉為<b>管口垂直向下</b>，再轉為<b>管口垂直向上</b>，則兩種狀態下的空氣柱長度分別為多少 cm？",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 16.0 cm、48.0 cm",
            "(B) 48.0 cm、16.0 cm",
            "(C) 36.0 cm、12.0 cm",
            "(D) 48.0 cm、12.0 cm",
            "(E) 32.0 cm、16.0 cm"
          ],
          "ans": "(B) 48.0 cm、16.0 cm",
          "answerKeys": [
            "B"
          ],
          "note": "38、76、114 皆為 38 的倍數（1 : 2 : 3），先約分再乘可迅速算出整數解，並核對題目詢問順序。",
          "sol": "水平初始：P<sub>0</sub> = 76 cmHg、L<sub>0</sub> = 24.0 cm。<br>1. 管口向下：P<sub>1</sub> = 76 − 38 = <b>38 cmHg</b> → L<sub>1</sub> = 24.0 × <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">38</span></span> = <b>48.0 cm</b>。<br>2. 管口向上：P<sub>2</sub> = 76 + 38 = <b>114 cmHg</b> → L<sub>2</sub> = 24.0 × <span class=\"frac\"><span class=\"num\">76</span><span class=\"den\">114</span></span> = 24.0 × <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">3</span></span> = <b>16.0 cm</b>。選 <b>(B)</b>。"
        }
      ]
    },
    {
      "rowId": "r4",
      "catId": 2,
      "catShort": "壓力計與波以耳",
      "title": "閉口式真空 U 型管壓力計改開口式（左右高低反轉）",
      "summary": "先由閉口真空端直接讀出瓶內真實氣壓，再與開口外界 76 cmHg 比大小，判斷左端較高或右端較高。",
      "questions": [
        {
          "no": 6,
          "variantLabel": "經典母題",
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
          "no": 30,
          "variantLabel": "類題 1",
          "label": "強化練習 2-2",
          "type": "單選題",
          "svg": "<svg width=\"184\" height=\"150\" viewBox=\"0 0 235 190\" xmlns=\"http://www.w3.org/2000/svg\" font-family=\"Noto Sans CJK TC, sans-serif\">\n      <circle cx=\"44\" cy=\"50\" r=\"27\" fill=\"#e0f2fe\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <text x=\"44\" y=\"46\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">未知</text>\n      <text x=\"44\" y=\"61\" font-size=\"11.5\" text-anchor=\"middle\" font-weight=\"700\" fill=\"#0f172a\">氣體</text>\n      <path d=\"M 71,50 L 92,50 L 92,134 A 20,20 0 0 0 132,134 L 132,16 L 146,16 L 146,134 A 34,34 0 0 1 78,134 L 78,62 L 69,62\" fill=\"none\" stroke=\"#0f172a\" stroke-width=\"1.8\"/>\n      <path d=\"M 79,120 L 91,120 L 91,134 A 21,21 0 0 0 133,134 L 133,50 L 145,50 L 145,134 A 33,33 0 0 1 79,134 Z\" fill=\"#64748b\"/>\n      <text x=\"154\" y=\"32\" font-size=\"11.5\" font-weight=\"700\" fill=\"#dc2626\">← 真空</text>\n      <text x=\"164\" y=\"47\" font-size=\"11\" fill=\"#475569\">(閉口)</text>\n      <line x1=\"72\" y1=\"150\" x2=\"188\" y2=\"150\" stroke=\"#94a3b8\" stroke-dasharray=\"3,2\" stroke-width=\"1.2\"/>\n      <line x1=\"66\" y1=\"120\" x2=\"66\" y2=\"150\" stroke=\"#2563eb\" stroke-width=\"1.6\"/>\n      <text x=\"16\" y=\"139\" font-size=\"11.5\" font-weight=\"700\" fill=\"#2563eb\">15 cm</text>\n      <line x1=\"162\" y1=\"50\" x2=\"162\" y2=\"150\" stroke=\"#0d9488\" stroke-width=\"1.6\"/>\n      <text x=\"168\" y=\"105\" font-size=\"11.5\" font-weight=\"700\" fill=\"#0d9488\">65 cm</text>\n      <line x1=\"78\" y1=\"120\" x2=\"150\" y2=\"120\" stroke=\"#dc2626\" stroke-width=\"1.3\" stroke-dasharray=\"3,2\"/>\n      <text x=\"85\" y=\"182\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">左端</text>\n      <text x=\"139\" y=\"182\" font-size=\"11\" text-anchor=\"middle\" fill=\"#475569\">右端</text>\n    </svg>",
          "stem": "若將右圖中<b>閉口式（右端真空）</b>壓力計改為<b>開口式</b>的壓力計（左端原高 15 cm、右端原高 65 cm，瓶內氣壓不變），則新壓力計的水銀柱將如何呈現？",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 右端與左端等高",
            "(B) 右端高於左端 50 cm",
            "(C) 右端高於左端 26 cm",
            "(D) 左端高於右端 26 cm",
            "(E) 左端高於右端 50 cm"
          ],
          "ans": "(D) 左端高於右端 26 cm",
          "answerKeys": [
            "D"
          ],
          "note": "分兩步拆解：先從閉口真空端直接讀出瓶內真實氣壓，再與開口端外界大氣壓 76 cmHg 比大小。",
          "sol": "1. 由閉口真空求瓶壓：沿左端 15 cm 畫水平切線，P<sub>氣</sub> = 0 + (65 − 15) = <b>50 cmHg</b>。<br>2. 改為開口壓力計：外界大氣壓 <b>76 cmHg > 瓶內 50 cmHg</b>，外界把右端壓低、左端頂高。<br>3. 高度差 = 76 − 50 = <b>26 cm（左端高於右端 26 cm）</b>，選 <b>(D)</b>。"
        },
        {
          "no": 31,
          "variantLabel": "類題 2",
          "label": "強化練習 2-3",
          "type": "單選題",
          "svg": "",
          "stem": "一密閉氣體瓶連接<b>閉口式（右端真空）</b>U 型管水銀壓力計，測得左端水銀面高 12 cm、右端水銀面高 100 cm。若在瓶內氣壓不變下，將此壓力計改為<b>開口式</b>壓力計，則新壓力計的水銀柱將如何呈現？",
          "given": "參考數值：外界大氣壓 1 atm = 76 cmHg",
          "options": [
            "(A) 右端高於左端 12 cm",
            "(B) 左端高於右端 12 cm",
            "(C) 右端高於左端 24 cm",
            "(D) 左端高於右端 24 cm",
            "(E) 右端高於左端 88 cm"
          ],
          "ans": "(A) 右端高於左端 12 cm",
          "answerKeys": [
            "A"
          ],
          "note": "與第 7 題對照：本題瓶壓大於 76 cmHg，改開口後會換成瓶內氣體把左端壓低、右端頂高。",
          "sol": "1. 由閉口真空求瓶壓：P<sub>氣</sub> = 0 + (100 − 12) = <b>88 cmHg</b>。<br>2. 改為開口壓力計：瓶內 <b>88 cmHg > 外界 76 cmHg</b>，瓶內氣體把左端壓低、右端頂高。<br>3. 高度差 = 88 − 76 = <b>12 cm（右端高於左端 12 cm）</b>，選 <b>(A)</b>。"
        }
      ]
    },
    {
      "rowId": "r5",
      "catId": 2,
      "catShort": "壓力計與波以耳",
      "title": "高壓鋼瓶充氣球（內外等壓 1 atm 殘壓邊界）",
      "summary": "鋼瓶充氣至內外壓力相等（1.0 atm）即停止流出，可用氣體量須以壓力差 (P − 1.0) × V 計算。",
      "questions": [
        {
          "no": 8,
          "variantLabel": "經典母題",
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
        },
        {
          "no": 33,
          "variantLabel": "類題 1",
          "label": "強化練習 2-5",
          "type": "單選題",
          "svg": "",
          "stem": "一容積 <b>50 L</b> 的鋼瓶內裝有壓力 <b>16.0 atm</b> 的氮氣。若在定溫下以此鋼瓶來填充體積為 <b>2.5 L</b>、壓力為 <b>1.0 atm</b> 的氣球，最多可填滿多少個氣球？",
          "given": "",
          "options": [
            "(A) 320",
            "(B) 310",
            "(C) 300",
            "(D) 250",
            "(E) 150"
          ],
          "ans": "(C) 300",
          "answerKeys": [
            "C"
          ],
          "note": "鋼瓶充氣至內外壓力相等（1.0 atm）時氣體便停止流出，可用氣體量須以壓力差 (16.0 − 1.0) atm 計算。",
          "sol": "鋼瓶內必殘留 1.0 atm 充不出來，可用氣體量以壓力差計：<br>(16.0 − 1.0) atm × 50 L = 1.0 atm × 2.5 L × n ⇒ 750 = 2.5n ⇒ n = <b>300 個</b>，選 <b>(C)</b>。"
        }
      ]
    },
    {
      "rowId": "r6",
      "catId": 3,
      "catShort": "絕對溫度與查理",
      "title": "查理定律：定壓體積變化率與起始絕對溫度分母",
      "summary": "定壓膨脹或收縮率以起始絕對溫度 T₁ 為分母：ΔV/V₁ = ΔT/T₁（僅從 0°C 出發分母才是 273）。",
      "questions": [
        {
          "no": 9,
          "variantLabel": "經典母題",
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
          "no": 11,
          "variantLabel": "類題 1",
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
          "no": 34,
          "variantLabel": "類題 2",
          "label": "強化練習 3-1",
          "type": "單選題",
          "svg": "",
          "stem": "根據查理定律，在定壓下，一定量的理想氣體，其溫度由 <b>27°C 上升至 28°C</b> 時，體積變化為何？",
          "given": "",
          "options": [
            "(A) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">27</span></span>",
            "(B) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">300</span></span>",
            "(C) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">273</span></span>",
            "(D) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">301</span></span>",
            "(E) 減少 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">300</span></span>"
          ],
          "ans": "(B) 增加 1/300",
          "answerKeys": [
            "B"
          ],
          "note": "「每升 1°C 增加 1/273」是以 0°C 體積為基準；從 27°C (300 K) 起算，分母應為起始絕對溫度 300。",
          "sol": "1. 轉絕對溫度：T<sub>1</sub> = 27 + 273 = <b>300 K</b>，T<sub>2</sub> = 301 K。<br>2. 變化率 = <span class=\"frac\"><span class=\"num\">ΔT</span><span class=\"den\">T₁</span></span> = <span class=\"frac\"><span class=\"num\">301 − 300</span><span class=\"den\">300</span></span> = <b>增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">300</span></span></b>，選 <b>(B)</b>。"
        },
        {
          "no": 35,
          "variantLabel": "類題 3",
          "label": "強化練習 3-2",
          "type": "單選題",
          "svg": "",
          "stem": "在定壓下，一定量的理想氣體，其溫度由 <b>127°C 降低至 125°C</b> 時，其體積較原本（127°C 時）變化為何？",
          "given": "",
          "options": [
            "(A) 減少 <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">127</span></span>",
            "(B) 減少 <span class=\"frac\"><span class=\"num\">2</span><span class=\"den\">273</span></span>",
            "(C) 減少 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">199</span></span>",
            "(D) 減少 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">200</span></span>",
            "(E) 增加 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">200</span></span>"
          ],
          "ans": "(D) 減少 1/200",
          "answerKeys": [
            "D"
          ],
          "note": "降溫時體積縮小，分母依然以「原本起始狀態」的絕對溫度 T₁ = 400 K 計算。",
          "sol": "1. 轉絕對溫度：T<sub>1</sub> = 127 + 273 = <b>400 K</b>，T<sub>2</sub> = 398 K（ΔT = −2 K）。<br>2. 變化率 = <span class=\"frac\"><span class=\"num\">−2</span><span class=\"den\">400</span></span> = −<span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">200</span></span>，即<b>減少 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">200</span></span></b>，選 <b>(D)</b>。"
        },
        {
          "no": 36,
          "variantLabel": "類題 4",
          "label": "強化練習 3-3",
          "type": "單選題",
          "svg": "",
          "stem": "定壓定量下的氦氣，在下列何種溫度變化狀況下的<b>體積膨脹率（<span class=\"frac\"><span class=\"num\">ΔV</span><span class=\"den\">V₁</span></span>）</b>最大？",
          "given": "",
          "options": [
            "(A) 250 K → 275 K",
            "(B) 0°C → 27°C",
            "(C) 27°C → 87°C",
            "(D) 127°C → 187°C",
            "(E) 227°C → 302°C"
          ],
          "ans": "(C) 27°C → 87°C",
          "answerKeys": [
            "C"
          ],
          "note": "不可只看溫差 ΔT 大小，必須全部換成絕對溫度 K 後逐項計算 ΔT / T₁ 比較。",
          "sol": "比較 <span class=\"frac\"><span class=\"num\">ΔT</span><span class=\"den\">T₁</span></span>：(A) <span class=\"frac\"><span class=\"num\">25</span><span class=\"den\">250</span></span> = 10%；(B) <span class=\"frac\"><span class=\"num\">27</span><span class=\"den\">273</span></span> ≈ 9.9%；(C) <span class=\"frac\"><span class=\"num\">60</span><span class=\"den\">300</span></span> = <b>20%（最大）</b>；(D) <span class=\"frac\"><span class=\"num\">60</span><span class=\"den\">400</span></span> = 15%；(E) <span class=\"frac\"><span class=\"num\">75</span><span class=\"den\">500</span></span> = 15%，選 <b>(C)</b>。"
        }
      ]
    },
    {
      "rowId": "r7",
      "catId": 3,
      "catShort": "絕對溫度與查理",
      "title": "開口剛性容器加熱：剩餘比例與逸出比例對照",
      "summary": "開口使瓶內 P 固定、剛性瓶身使容積 V 固定（開放系統，n 會減少），瓶內殘留氣體 n留 ∝ 1/T；務必核對所問為「剩餘」或「逸出」。",
      "questions": [
        {
          "no": 10,
          "variantLabel": "經典母題",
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
          "no": 12,
          "variantLabel": "類題 1",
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
        },
        {
          "no": 37,
          "variantLabel": "類題 2",
          "label": "強化練習 3-4",
          "type": "單選題",
          "svg": "",
          "stem": "某一開口且容積固定的容器中裝有氧氣，當溫度由 <b>27°C 加熱至 127°C</b> 時，則<b>逸出</b>此容器的氧氣，佔原有氧氣多少百分比？",
          "given": "",
          "options": [
            "(A) 25%",
            "(B) 33.3%",
            "(C) 20%",
            "(D) 75%",
            "(E) 78.7%"
          ],
          "ans": "(A) 25%",
          "answerKeys": [
            "A"
          ],
          "note": "開口使瓶內 P 固定、剛性瓶身使容積 V 固定（開放系統，n 會減少）；用查理定律膨脹觀點驗證時，分母須取同溫膨脹後總體積。",
          "sol": "1. T<sub>1</sub> = 300 K、T<sub>2</sub> = 400 K；對瓶內殘留氣體列式（P、V 固定）得 n<sub>留</sub> ∝ <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">T</span></span>。<br>2. 剩餘比例 = <span class=\"frac\"><span class=\"num\">300</span><span class=\"den\">400</span></span> = 75% → 逸出比例 = 1 − 75% = <b>25%</b>，選 <b>(A)</b>。（膨脹驗證：定壓膨脹為 <span class=\"frac\"><span class=\"num\">4</span><span class=\"den\">3</span></span>V、溢出 <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">3</span></span>V，以同溫總體積為分母得 <span class=\"frac\"><span class=\"num\">1/3</span><span class=\"den\">4/3</span></span> = 25%，不可誤算為 33.3%。）"
        },
        {
          "no": 38,
          "variantLabel": "類題 3",
          "label": "強化練習 3-5",
          "type": "單選題",
          "svg": "",
          "stem": "一個開口且容積固定的容器中裝滿空氣，當溫度由 <b>127°C 緩慢加熱至 227°C</b> 時，<b>留在容器內</b>的空氣莫耳數佔原有空氣的多少百分比？",
          "given": "",
          "options": [
            "(A) 20%",
            "(B) 25%",
            "(C) 56%",
            "(D) 75%",
            "(E) 80%"
          ],
          "ans": "(E) 80%",
          "answerKeys": [
            "E"
          ],
          "note": "圈出題目關鍵字：本題問的是「留在容器內（剩餘）」的比例，算出 T₁/T₂ 後即為答案，不必再以 1 相減。",
          "sol": "1. 轉絕對溫度：T<sub>1</sub> = 127 + 273 = <b>400 K</b>，T<sub>2</sub> = 227 + 273 = <b>500 K</b>。<br>2. 瓶內殘留氣體滿足 n<sub>留</sub> ∝ <span class=\"frac\"><span class=\"num\">1</span><span class=\"den\">T</span></span>，故留在容器內的比例 = <span class=\"frac\"><span class=\"num\">T₁</span><span class=\"den\">T₂</span></span> = <span class=\"frac\"><span class=\"num\">400</span><span class=\"den\">500</span></span> = <b>80%</b>，選 <b>(E)</b>。"
        }
      ]
    },
    {
      "rowId": "r8",
      "catId": 4,
      "catShort": "排水集氣與蒸氣壓",
      "title": "排水集氣法液面高度差校正與飽和水蒸氣壓",
      "summary": "水柱高轉 mm 再 ÷ 13.6 得 mmHg；瓶內較低用 760 + h、較高用 760 − h，最後必扣飽和蒸氣壓；定溫有液態水共存時壓縮體積蒸氣壓不變。",
      "questions": [
        {
          "no": 13,
          "variantLabel": "經典母題",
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
          "variantLabel": "類題 1",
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
          "variantLabel": "類題 2",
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
      "rowId": "r9",
      "catId": 5,
      "catShort": "分壓與氣體混合",
      "title": "混合氣體平均分子量、分子數比與總原子莫耳數",
      "summary": "看到 0°C、1 atm (STP) 直接用 22.4 L/mol 求總莫耳數與平均莫耳質量，解出各成分比例後再核對問「分子」或「原子」。",
      "questions": [
        {
          "no": 16,
          "variantLabel": "經典母題",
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
          "no": 18,
          "variantLabel": "類題 1",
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
        }
      ]
    },
    {
      "rowId": "r10",
      "catId": 5,
      "catShort": "分壓與氣體混合",
      "title": "含空氣密封容器加熱汽化（扣升溫空氣分壓）",
      "summary": "1 atm 下密封代表原瓶已含 1 atm 空氣，升溫後先由 P ∝ T 算出空氣新分壓，從總壓扣除即得汽化液體分壓。",
      "questions": [
        {
          "no": 17,
          "variantLabel": "經典母題",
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
          "no": 19,
          "variantLabel": "類題 1",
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
      "rowId": "r11",
      "catId": 6,
      "catShort": "單位換算與計量",
      "title": "單位鎖定約分、容器放氣差值法與化學計量綜合",
      "summary": "算式含 R = 0.082 時強制統一 atm、L、mol、K、g；容器放氣前後以差值法 ΔP·V = (Δw/M)RT 消去空瓶重。",
      "questions": [
        {
          "no": 20,
          "variantLabel": "經典母題",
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
          "variantLabel": "類題 1",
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
          "variantLabel": "類題 2",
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
          "variantLabel": "類題 3",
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
