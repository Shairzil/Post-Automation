// Editorial poster er majher neon chobi: app nije aanke (SVG -> PNG). Free, protibar brand er lime rong, ar bishoy onujayi icon.
// f = body (kach), o = mota kacher border, i = ujjol lime glyph, d = shoru detail, n = glowing dot
type Icon = { f: string; o?: string; i?: string; d?: string; n?: [number, number][]; label: string; words: RegExp };

const rr = (x: number, y: number, w: number, h: number, r = 14) =>
  `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}z`;
const circ = (x: number, y: number, r: number) => `M${x - r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0z`;
const gear = (cx: number, cy: number, r1: number, r2: number, n: number) => {
  const p: string[] = [];
  for (let k = 0; k < n; k++) for (const [a, r] of [[-0.3, r1], [-0.2, r2], [0.2, r2], [0.3, r1]] as const) {
    const t = ((k + a) / n) * Math.PI * 2 - Math.PI / 2;
    p.push(`${(cx + Math.cos(t) * r).toFixed(1)},${(cy + Math.sin(t) * r).toFixed(1)}`);
  }
  return `M${p.join("L")}z`;
};

// protita icon 400 x 400 box e
export const ICONS: Record<string, Icon> = {
  shield: { label: "PROTECTED", words: /secur|threat|attack|guard|protect|risk|govern|approval|trust/i, f: "M200,20L350,70V205C350,295 285,350 200,385C115,350 50,295 50,205V70z", i: "M135,200L183,250L272,150", d: "M200,62L312,99V205C312,272 264,316 200,344C136,316 88,272 88,205V99z", n: [[200, 62], [312, 99], [88, 99], [200, 344], [312, 205], [88, 205]] },
  server: { label: "ALWAYS MONITORED", words: /server|uptime|downtime|hosting|network|infrastructure|\bIT\b/, f: `${rr(70, 45, 260, 90)}${rr(70, 155, 260, 90)}${rr(70, 265, 260, 90)}`, i: "M105,90h70M105,200h70M105,310h70", d: "M205,78h60M205,102h60M205,188h60M205,212h60M205,298h60M205,322h60M200,135v20M200,245v20", n: [[295, 90], [295, 200], [295, 310]] },
  medicine: { label: "EXPIRY TRACKED", words: /pharma|medicine|drug|expir|prescription/i, f: `${rr(120, 25, 160, 60, 12)}${rr(95, 100, 210, 270, 34)}`, i: "M200,190v90M155,235h90", d: `M150,40v30M175,40v30M200,40v30M225,40v30M250,40v30${rr(118, 160, 164, 150, 10)}M118,335h164`, n: [[118, 160], [282, 160], [118, 310], [282, 310]] },
  pill: { label: "ZERO WASTE", words: /capsule|tablet|waste|dose/i, f: "M95,215L215,95A64,64 0 0 1 305,185L185,305A64,64 0 0 1 95,215z", i: "M155,155L245,245", d: "M118,222L148,192M222,118A34,34 0 0 1 262,118M60,330h90M250,330h90M105,330v-24M295,330v-24", n: [[60, 330], [340, 330], [200, 200]] },
  shelf: { label: "STOCK IN SYNC", words: /stock|shelf|shelves|inventory|reorder/i, f: rr(45, 30, 310, 340, 16), i: `${rr(80, 72, 62, 70, 6)}${rr(160, 90, 52, 52, 6)}${rr(248, 180, 66, 70, 6)}${rr(80, 288, 52, 52, 6)}${rr(150, 270, 74, 70, 6)}`, d: `M62,145h276M62,253h276M62,343h276${rr(232, 84, 42, 58, 5)}${rr(284, 100, 36, 42, 5)}${rr(82, 195, 46, 55, 5)}${rr(142, 185, 40, 65, 5)}`, n: [[62, 145], [338, 145], [62, 253], [338, 253]] },
  box: { label: "SMART SUPPLY", words: /package|supply|warehouse|deliver|order/i, f: "M200,30L350,110V285L200,370L50,285V110z", o: "M50,110L200,195L350,110M200,195V370", i: "M125,70L275,152V215", d: "M80,250L165,298M80,225L130,253M235,298L320,250", n: [[200, 195], [50, 110], [350, 110], [200, 30], [200, 370]] },
  forecast: { label: "DEMAND FORECAST", words: /forecast|predict|demand|trend|season|ahead|future/i, f: rr(35, 50, 330, 290, 20), i: "M70,270C110,265 125,205 160,215S205,160 230,150", d: "M70,300h260M70,85v215M70,230h260M70,160h260M230,85v215M230,150L262,122M276,112L300,94M230,150L330,178M230,150L330,70", n: [[160, 215], [230, 150], [300, 94]] },
  growth: { label: "MEASURED GROWTH", words: /revenue|sales|growth|profit|result|convert|conversion|roi|boost/i, f: `${rr(55, 240, 60, 120, 8)}${rr(135, 190, 60, 170, 8)}${rr(215, 135, 60, 225, 8)}${rr(295, 75, 60, 285, 8)}`, i: "M50,190L130,130L195,150L320,35M262,32H322V92", d: "M75,270h20M155,220h20M235,165h20M315,105h20M40,378h330", n: [[130, 130], [195, 150]] },
  chat: { label: "INSTANT REPLY", words: /chat|message|inbox|reply|support|faq|whatsapp|messenger/i, f: "M70,40H330A32,32 0 0 1 362,72V235A32,32 0 0 1 330,267H190L110,345V267H70A32,32 0 0 1 38,235V72A32,32 0 0 1 70,40z", i: "M125,153v2M200,153v2M275,153v2", d: "M75,75h90M75,230h70M255,230h70M325,75v45", n: [[75, 75], [325, 120], [325, 230]] },
  clinic: { label: "PATIENT CARE, 24/7", words: /clinic|patient|doctor|hospital|appointment|health/i, f: "M140,40H260V140H360V260H260V360H140V260H40V140H140z", i: "M65,200H140L165,145L200,260L230,175L248,200H335", d: "M162,62H238V162H338M338,238H238V338H162V238H62M62,162H162V62", n: [[162, 62], [338, 162], [238, 338], [62, 238]] },
  clock: { label: "ALWAYS ON", words: /24\/7|clock|time|hour|around the/i, f: circ(200, 200, 165), i: "M200,105V200L265,240", d: `${circ(200, 200, 132)}M200,68v18M200,314v18M68,200h18M314,200h18M107,107l12,12M281,281l12,12M107,293l12,-12M281,119l12,-12`, n: [[200, 200], [200, 68], [332, 200], [200, 332], [68, 200]] },
  automation: { label: "RUNS ITSELF", words: /automat|process|workflow|efficien|repetitive|task/i, f: gear(200, 200, 135, 175, 10), i: "M155,200a45,45 0 1 1 13,32M168,232l-24,2M168,232l0,26", d: `${circ(200, 200, 98)}`, n: [[200, 102], [298, 200], [200, 298], [102, 200]] },
  flow: { label: "BUILT WITHOUT CODE", words: /no.?code|without cod|build|integrat|setup|drag/i, f: `${rr(15, 150, 130, 100, 16)}${rr(255, 150, 130, 100, 16)}${rr(135, 20, 130, 90, 16)}${rr(135, 290, 130, 90, 16)}`, i: "M80,150V85A20,20 0 0 1 100,65H135M265,65H300A20,20 0 0 1 320,85V150M80,250V315A20,20 0 0 0 100,335H135M265,335H300A20,20 0 0 0 320,315V250", d: "M40,185h80M40,212h45M280,185h80M280,212h45M160,52h80M160,78h45M160,322h80M160,348h45M145,200h110", n: [[135, 65], [265, 65], [135, 335], [265, 335], [200, 200]] },
  marketing: { label: "RIGHT TIME, RIGHT AUDIENCE", words: /market|campaign|promot|\bads?\b|advert|audience|reach/i, f: "M60,155H130L290,65V325L130,235H60A18,18 0 0 1 42,217V173A18,18 0 0 1 60,155zM95,240H150L172,340H118z", i: "M320,140C345,165 345,225 320,250M345,105C392,155 392,235 345,285", d: "M130,155V235M155,165L265,105M155,225L265,285", n: [[290, 65], [290, 325]] },
  social: { label: "SCHEDULED", words: /social|post|content|schedul|facebook|instagram/i, f: rr(105, 20, 190, 360, 30), i: "M200,240C150,205 150,165 176,160C190,158 198,168 200,176C202,168 210,158 224,160C250,165 250,205 200,240z", d: `M175,42h50${rr(125, 65, 150, 235, 8)}M125,325h70M125,345h110M60,130h30M50,160h40M310,220h40M310,250h30`, n: [[60, 130], [350, 220], [255, 335]] },
  audit: { label: "AI READINESS", words: /audit|assess|review|check|analy|report|insight/i, f: `${circ(170, 170, 130)}M262,285L285,262L372,349A16,16 0 0 1 349,372z`, i: "M112,205V165M150,205V135M188,205V155M226,205V115", d: `${circ(170, 170, 100)}M100,222h142`, n: [[170, 70], [270, 170], [170, 270], [70, 170]] },
  funnel: { label: "LEAD TO SALE", words: /funnel|lead|deal|clos|crm|pipeline/i, f: "M40,50H360L245,200V320L155,365V200z", i: "M95,95H305M135,145H265M175,195H225", d: "M200,225v90M110,20v14M170,10v24M230,10v24M290,20v14", n: [[110, 20], [170, 10], [230, 10], [290, 20], [200, 335]] },
  store: { label: "RETAIL, CONNECTED", words: /retail|shop|store|customer|\bpos\b|billing|checkout/i, f: `M75,45H325L365,140H35z${rr(60, 155, 280, 210, 8)}`, i: "M35,140a41,41 0 0 0 82,0a41,41 0 0 0 83,0a41,41 0 0 0 83,0a41,41 0 0 0 82,0", d: `${rr(90, 220, 95, 100, 6)}${rr(220, 220, 85, 145, 6)}M117,140L135,45M200,140V45M283,140L265,45`, n: [[288, 295], [75, 45], [325, 45]] },
  target: { label: "ONE CLEAR GOAL", words: /goal|target|strategy|focus|plan|level/i, f: circ(190, 210, 155), i: "M190,210L345,55M345,55V20M345,55H380", d: `${circ(190, 210, 110)}${circ(190, 210, 62)}`, n: [[190, 210], [190, 100], [80, 210], [190, 320]] },
  data: { label: "ONE SOURCE OF TRUTH", words: /data|database|record|sync|system/i, f: "M60,80C60,20 340,20 340,80V320C340,380 60,380 60,320z", i: "M60,80C60,140 340,140 340,80", d: "M60,160C60,220 340,220 340,160M60,240C60,300 340,300 340,240", n: [[100, 185], [100, 265], [100, 335], [300, 185], [300, 265]] },
};
export const ICON_KEYS = Object.keys(ICONS);

/** AI er deya icon thik na hole lekha dekhe beche ney */
export function pickIcon(key: string | undefined, text: string): string {
  const k = String(key || "").toLowerCase().trim();
  if (ICONS[k]) return k;
  let best = "automation", score = 0;
  for (const [name, ic] of Object.entries(ICONS)) {
    const n = (text.match(new RegExp(ic.words.source, "gi")) || []).length;
    if (n > score) { best = name; score = n; }
  }
  return best;
}

function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function heroSvg(key: string, w: number, h: number, accent: string, seed: number, photo = "", fill = 0.46) {
  const ic = ICONS[key] || ICONS.automation;
  const r = rng(seed + key.length * 97);
  const cx = w / 2, cy = h / 2, s = Math.min(h * 0.74, w * fill) / 400, half = 170 * s;
  // rong: gahro shobuj alo + halka mint kach + lime rekha
  const pale = "#EAFFC4", mint = "#E2F6D6", green = "#7ACB34", deep = "#365F27";
  let glow = "", lines = "", dots = "", grads = "";
  let gid = 0;
  /** shuru te miliye jay, matha ujjol - alor rekha */
  const streak = (x0: number, x1: number, y: number, sw: number, o: number) => {
    const id = `k${gid++}`;
    grads += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x0}" y1="0" x2="${x1}" y2="0"><stop offset="0" stop-color="${accent}" stop-opacity="0"/><stop offset=".7" stop-color="${accent}"/><stop offset="1" stop-color="${pale}"/></linearGradient>`;
    // shoja rekhar bbox er height 0, tai rect
    const x = Math.min(x0, x1), L = Math.abs(x1 - x0);
    lines += `<rect x="${x}" y="${y - sw / 2}" width="${L}" height="${sw}" rx="${sw / 2}" stroke="none" fill="url(#${id})" opacity="${o}"/>`;
    glow += `<rect x="${x + (x1 > x0 ? L * 0.4 : 0)}" y="${y - sw * 1.6}" width="${L * 0.6}" height="${sw * 3.2}" rx="${sw}" stroke="none" fill="${green}" opacity="${o * 0.5}"/>`;
  };
  for (const side of [-1, 1]) {
    for (let k = -3; k <= 3; k++) {
      const y0 = cy + k * 9 * s, y1 = cy + k * (30 + r() * 9) * s;
      const x0 = cx + side * half * 0.35, x1 = cx + side * (half + (55 + r() * 50) * s), x2 = x1 + side * Math.max(20 * s, Math.abs(y1 - y0) * 1.25);
      const far = r() < 0.35, x3 = far ? cx + side * (w / 2 + 10) : cx + side * Math.min(w / 2 - 24, Math.abs(x2 - cx) + (90 + r() * 210) * s);
      const p = `M${x0},${y0}H${x1}C${(x1 + x2) / 2},${y0} ${(x1 + x2) / 2},${y1} ${x2},${y1}H${x3}`;
      glow += `<path d="${p}" stroke="${green}" stroke-width="${5 * s}" opacity="${0.22 + r() * 0.2}"/>`;
      lines += `<path d="${p}" stroke="${r() < 0.5 ? accent : "#8FBF5A"}" stroke-width="${(1 + r() * 0.9) * s}" opacity="${0.45 + r() * 0.35}"/>`;
      if (k !== 0 && r() < 0.75) streak(x2 - side * 10 * s, x3, y1, (3 + r() * 3.4) * s, 0.75 + r() * 0.25);
      if (!far) { dots += `<circle cx="${x3}" cy="${y1}" r="${(4 + r() * 2.4) * s}" fill="${pale}"/>`; glow += `<circle cx="${x3}" cy="${y1}" r="${13 * s}" fill="${green}" stroke="none"/>`; }
      if (r() < 0.5) { // choto dag
        const tx = x2 + side * (20 + r() * 80) * s;
        lines += `<path d="M${tx},${y1 + 11 * s}h${side * 74 * s}" stroke="${mint}" stroke-width="${6 * s}" stroke-linecap="butt" stroke-dasharray="${1.4 * s} ${4.6 * s}" opacity=".3"/>`;
      }
    }
    // icon er kach theke beriye asha ujjol beam
    streak(cx + side * w * 0.5, cx + side * half * 0.6, cy, 7 * s, 0.95);
    for (let k = 0; k < 9; k++) {
      const y = cy + (r() - 0.5) * 62 * s, a = half * (0.75 + r() * 0.2), L = (70 + r() * 170) * s;
      streak(cx + side * (a + L), cx + side * a, y, (0.9 + r() * 1.8) * s, 0.35 + r() * 0.5);
    }
  }
  for (const [amp, op] of [[15, 0.8], [23, 0.45], [9, 0.65], [19, 0.3]]) { // dheu
    let p = "";
    for (let x = cx + half; x <= w + 8; x += 6) p += `${p ? "L" : "M"}${x},${(cy + Math.sin((x - cx) / (44 * s) + amp) * amp * s * Math.min(1, (x - cx - half) / (130 * s))).toFixed(1)}`;
    lines += `<path d="${p}" stroke="${accent}" stroke-width="${1.4 * s}" opacity="${op}"/>`;
    glow += `<path d="${p}" stroke="${green}" stroke-width="${5 * s}" opacity="${op * 0.5}"/>`;
  }
  for (let k = 0; k < 90; k++) {
    const a = r() * 6.283, near = r() < 0.55, q = (near ? 165 + r() * 90 : 170 + r() * 330) * s;
    const x = near ? cx + Math.sign(Math.cos(a)) * q * (1 + r() * 0.35) : cx + Math.cos(a) * q * 1.2, y = near ? cy + (r() - 0.5) * 150 * s : cy + Math.sin(a) * q * 0.8;
    dots += `<circle cx="${x}" cy="${y}" r="${(0.6 + r() * r() * 2.8) * s}" fill="${r() < 0.4 ? pale : accent}" opacity="${0.2 + r() * 0.65}"/>`;
  }
  const o = `${ic.f}${ic.o || ""}`;
  const nodes = (ic.n || []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${green}" opacity=".75" filter="url(#b6)"/><circle cx="${x}" cy="${y}" r="5.6" fill="#C6F56A"/><circle cx="${x}" cy="${y}" r="2.4" fill="${pale}"/>`).join("");
  const ray = (deg: number, L: number, op: number) => `<ellipse cx="200" cy="200" rx="${L}" ry="1.7" fill="url(#ray)" opacity="${op}" transform="rotate(${deg} 200 200)"/>`;
  // AI chobi thakle: ager theme (alo, line, kacher frame) hubohu thake, shudhu frame er bhitore icon er bodole chobi
  const fr = rr(35, 35, 330, 330, 30);
  const sides = ([[35, 135], [35, 265], [365, 135], [365, 265]] as const).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${green}" opacity=".75" filter="url(#b6)"/><circle cx="${x}" cy="${y}" r="5.6" fill="#C6F56A"/><circle cx="${x}" cy="${y}" r="2.4" fill="${pale}"/>`).join("");
  const framed = !photo ? "" : `<ellipse cx="34" cy="200" rx="92" ry="46" fill="url(#flare)" opacity=".85"/><ellipse cx="366" cy="200" rx="92" ry="46" fill="url(#flare)" opacity=".85"/>
<path d="${fr}" stroke="${green}" stroke-width="30" opacity=".62" filter="url(#b16)"/>
<path d="${fr}" fill="#0B170B"/>
<g clip-path="url(#p)"><image x="35" y="35" width="330" height="330" preserveAspectRatio="xMidYMid slice" xlink:href="${photo}"/><path d="M-40,250L230,-60H300L-10,380z" fill="#fff" opacity=".045"/><path d="${fr}" stroke="${green}" stroke-width="34" opacity=".35" filter="url(#b6)"/></g>
<path d="${fr}" stroke="url(#edge)" stroke-width="15"/><path d="${fr}" stroke="#1B301A" stroke-width="11.4"/><path d="${fr}" stroke="url(#frame)" stroke-width="11.4"/><path d="${fr}" stroke="${mint}" stroke-width="1.3" opacity=".55"/>
${sides}`;
  return `<svg xmlns:xlink="http://www.w3.org/1999/xlink" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>${grads}
<radialGradient id="bg"><stop offset="0" stop-color="${deep}" stop-opacity=".95"/><stop offset=".45" stop-color="#264620" stop-opacity=".72"/><stop offset=".75" stop-color="#1A3017" stop-opacity=".36"/><stop offset="1" stop-color="#0E1C0D" stop-opacity="0"/></radialGradient>
<radialGradient id="ray"><stop offset="0" stop-color="#F4FFC9"/><stop offset=".3" stop-color="${accent}" stop-opacity=".7"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
<radialGradient id="flare"><stop offset="0" stop-color="#FBFFE6"/><stop offset=".25" stop-color="${pale}" stop-opacity=".8"/><stop offset=".55" stop-color="${green}" stop-opacity=".4"/><stop offset="1" stop-color="${green}" stop-opacity="0"/></radialGradient>
<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#CFE3CB" stop-opacity=".42"/><stop offset=".5" stop-color="#6F9A62" stop-opacity=".14"/><stop offset="1" stop-color="#A9CF98" stop-opacity=".30"/></linearGradient>
<linearGradient id="frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D3E6CF" stop-opacity=".62"/><stop offset=".4" stop-color="#4F7A42" stop-opacity=".34"/><stop offset=".62" stop-color="#7DB062" stop-opacity=".42"/><stop offset="1" stop-color="#CDEBBB" stop-opacity=".58"/></linearGradient>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4FFEC"/><stop offset=".35" stop-color="#A5E070"/><stop offset=".6" stop-color="${mint}"/><stop offset="1" stop-color="#9BE05A"/></linearGradient>
<filter id="b6" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="b16" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="17"/></filter>
<filter id="bl" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><feGaussianBlur stdDeviation="${7 * s}"/></filter>
<clipPath id="c"><path d="${ic.f}"/></clipPath>
<clipPath id="p"><path d="${fr}"/></clipPath>
</defs>
<ellipse cx="${cx}" cy="${cy}" rx="${w * 0.56}" ry="${h * 0.56}" fill="url(#bg)"/>
<g fill="none" stroke-linecap="round" filter="url(#bl)">${glow}</g>
<g fill="none" stroke-linecap="round">${lines}</g>${dots}
<g transform="translate(${cx - 200 * s},${cy - 200 * s}) scale(${s})" fill="none" stroke-linejoin="round" stroke-linecap="round">
${framed || `<ellipse cx="34" cy="200" rx="92" ry="46" fill="url(#flare)" opacity=".85"/><ellipse cx="366" cy="200" rx="92" ry="46" fill="url(#flare)" opacity=".85"/>
<path d="${o}" stroke="${green}" stroke-width="30" opacity=".62" filter="url(#b16)"/>
<path d="${ic.f}" fill="#0B170B" fill-opacity=".9"/><path d="${ic.f}" fill="url(#glass)"/>
<g clip-path="url(#c)"><rect x="-20" y="-20" width="220" height="440" fill="#E3F2DF" opacity=".10"/><path d="M-40,250L230,-60H300L-10,380z" fill="#fff" opacity=".06"/><path d="${ic.f}" stroke="${green}" stroke-width="40" opacity=".4" filter="url(#b6)"/><path d="${ic.f}" stroke="#A9E85A" stroke-width="25" opacity=".9"/></g>
<path d="${o}" stroke="url(#edge)" stroke-width="21"/><path d="${o}" stroke="#1B301A" stroke-width="17.4"/><path d="${o}" stroke="url(#frame)" stroke-width="17.4"/><path d="${o}" stroke="${mint}" stroke-width="1.3" opacity=".55"/>
${ic.d ? `<path d="${ic.d}" stroke="${green}" stroke-width="7" opacity=".45" filter="url(#b6)"/><path d="${ic.d}" stroke="#B4E763" stroke-width="2.3" opacity=".85"/>` : ""}
${ic.i ? `<path d="${ic.i}" stroke="${green}" stroke-width="38" opacity="1" filter="url(#b16)"/><path d="${ic.i}" stroke="#E4FBC0" stroke-width="20"/><path d="${ic.i}" stroke="#86C945" stroke-width="15.5"/><path d="${ic.i}" stroke="#CDF592" stroke-width="8" opacity=".8"/><path d="${ic.i}" stroke="#F6FFE4" stroke-width="1.8" opacity=".9"/>` : ""}
${nodes}
${ray(45, 150, 0.55)}${ray(-45, 150, 0.5)}${ray(0, 190, 0.4)}<circle cx="200" cy="200" r="40" fill="url(#flare)" opacity=".38"/>`}</g></svg>`;
}

/** AI chobi ke theme er rong e ane: kalo-gahro shobuj-lime. AI je rong-i dik, design ager motoi lage */
async function neonPhoto(buf: Buffer, accent: string) {
  const sharp = (await import("sharp")).default;
  const S = 720, T = 800; // T theke majher S nei, jate jinish ta ektu boro dekhay
  const px = await sharp(buf).resize(T, T, { fit: "cover" }).extract({ left: 40, top: 40, width: S, height: S }).greyscale().toColourspace("b-w").raw().toBuffer();
  // kinarar rong = background, oita ke kalo dhore; shobcheye ujjol ongsho ke puro alo
  const edge: number[] = [];
  for (let k = 0; k < S; k++) edge.push(px[k], px[(S - 1) * S + k], px[k * S], px[k * S + S - 1]);
  const lo = Math.min(90, edge.sort((a, b) => a - b)[edge.length >> 1] + 5);
  const sorted = Uint8Array.from(px).sort();
  const hi = Math.max(lo + 60, sorted[Math.floor(sorted.length * 0.99)]);
  const stops: [number, string][] = [[0, "#0B170B"], [0.35, "#2F5C1F"], [0.65, "#7ACB34"], [0.85, accent], [1, "#F6FFE4"]];
  const rgb = (x: string) => [1, 3, 5].map((k) => parseInt(x.slice(k, k + 2), 16));
  const lut = Array.from({ length: 256 }, (_, v) => {
    const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
    const n = stops.findIndex(([p]) => p >= t) || 1;
    const [p0, c0] = stops[n - 1], [p1, c1] = stops[n];
    const q = (t - p0) / (p1 - p0), a = rgb(c0), b = rgb(c1);
    return a.map((x, k) => Math.round(x + (b[k] - x) * q));
  });
  const out = Buffer.alloc(S * S * 3);
  for (let k = 0; k < S * S; k++) out.set(lut[px[k]], k * 3);
  return sharp(out, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
}

export async function heroImage(key: string, w: number, h: number, accent: string, seed: number, photo?: Buffer | null, fill?: number): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const uri = photo ? `data:image/png;base64,${(await neonPhoto(photo, accent)).toString("base64")}` : "";
  return sharp(Buffer.from(heroSvg(key, Math.round(w), Math.round(h), accent, seed, uri, fill))).png().toBuffer();
}
