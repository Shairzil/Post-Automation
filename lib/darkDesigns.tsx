// Kalo theme er aro 24 ta design (layout 8-31). template.tsx er editorial() theke daka hoy.
import React from "react";
import { ICONS } from "./hero";

/** app er aanka icon, shudhu rekha */
function lineIcon(key: string, color: string, width: number) {
  const ic = ICONS[key] || ICONS.automation;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"><path d="${ic.f}${ic.o || ""}"/>${ic.d ? `<path d="${ic.d}" stroke-width="${width * 0.6}"/>` : ""}${ic.i ? `<path d="${ic.i}" stroke-width="${width * 1.4}"/>` : ""}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

export type DarkCtx = {
  W: number; H: number; scale: number; tall: boolean; pad: number;
  dark: string; accent: string; cream: string; grey: string; line: string;
  bg: string | null; head: string; acc: string; fs: number; body: string;
  points: string[]; tag: string[]; icon: string; heroLabel: string; num: string; series: string;
  label: React.ReactNode; footer: React.ReactNode;
  mono: any; serif: any;
};
/** content = majher ongsho; ownLabel/ownFooter = design nijei upor/niche boshiyeche */
export type DarkResult = { content: React.ReactNode; ownLabel?: boolean; ownFooter?: boolean };

export function darkDesign(v: number, c: DarkCtx): DarkResult | null {
  const { W, H, scale: s, tall, pad, dark, accent, cream, grey, line, bg, fs } = c;
  const row = { display: "flex" } as const;
  const col = { display: "flex", flexDirection: "column" } as const;
  const list = (c.points.length >= 2 ? c.points : c.tag).filter(Boolean).slice(0, tall ? 3 : 2);
  const rule = <div style={{ ...row, height: 1, background: line }} />;

  const headline = (size: number, center = false) => (
    <div style={{ ...col, alignItems: center ? "center" : "flex-start", textAlign: center ? "center" : "left" }}>
      <div style={{ ...row, color: cream, fontSize: size, lineHeight: 1.08, letterSpacing: s }}>{c.head}</div>
      {c.acc ? <div style={{ ...row, color: accent, fontSize: size, lineHeight: 1.08, letterSpacing: s, marginTop: 4 * s }}>{c.acc}</div> : null}
    </div>
  );
  const body = (size: number, extra: any = {}) => c.body ? <div style={{ ...row, color: cream, fontSize: size * s, lineHeight: 1.45, ...c.serif, ...extra }}>{c.body}</div> : null;
  const small = (text: string, color = accent, size = 19, extra: any = {}) => (
    <div style={{ ...row, color, fontSize: size * s, letterSpacing: 2 * s, ...c.mono, ...extra }}>{text}</div>
  );
  const img = c.bg ? <img src={c.bg} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover" }} /> : null;
  /** chobi: baki pura jayga */
  const art = (extra: any = {}) => <div style={{ ...row, flex: 1, position: "relative", marginLeft: -pad, marginRight: -pad, ...extra }}>{img}</div>;
  const heroLabel = (extra: any = {}) => c.heroLabel && tall ? small(c.heroLabel.toUpperCase(), accent, 20, { justifyContent: "center", ...extra }) : null;
  const gap = (n: number, m = n / 2) => (tall ? n : m) * s;

  switch (v) {
    case 8: // Boro chobi: chobi upore boro, headline niche majhkhane
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          {art()}
          {heroLabel({ marginBottom: gap(26) })}
          <div style={{ ...col, alignItems: "center", marginBottom: gap(44) }}>
            <div style={{ ...row, width: 90 * s, height: 6 * s, background: accent, marginBottom: gap(30) }} />
            {headline(fs * 1.15, true)}
          </div>
        </div>
      ) };
    case 9: // Alert card: point gula notification er moto
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(52) }}>{headline(fs)}</div>
          {art()}
          <div style={{ ...col, gap: 18 * s, marginBottom: gap(40) }}>
            {list.map((p, k) => (
              <div key={k} style={{ ...row, alignItems: "center", gap: 26 * s, padding: `${gap(24, 16)}px ${30 * s}px`, borderRadius: 22 * s, border: `1.5px solid ${accent}${k ? "33" : "99"}`, background: k ? "#111311" : "#161B10", boxShadow: k ? "none" : `0 0 ${30 * s}px ${accent}33`, marginLeft: k * 30 * s, marginRight: k * 30 * s }}>
                <div style={{ ...row, width: 18 * s, height: 18 * s, borderRadius: 99, background: accent, boxShadow: `0 0 ${16 * s}px ${accent}` }} />
                <div style={{ ...row, flex: 1, color: cream, fontSize: 28 * s, ...c.serif }}>{p}</div>
                {small("NOW", grey, 16)}
              </div>
            ))}
          </div>
        </div>
      ) };
    case 10: // Terminal
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(52) }}>{headline(fs)}</div>
          {art()}
          <div style={{ ...col, borderRadius: 20 * s, border: `1.5px solid ${accent}55`, background: "#0D100C", marginBottom: gap(40) }}>
            <div style={{ ...row, alignItems: "center", gap: 12 * s, padding: `${18 * s}px ${26 * s}px`, borderBottom: `1px solid ${line}` }}>
              {[accent, "#55613F", "#2E3426"].map((x) => <div key={x} style={{ ...row, width: 16 * s, height: 16 * s, borderRadius: 99, background: x }} />)}
              {small(`~/${c.series.toLowerCase().replace(/\s*\/\s*/g, "/").replace(/\s+/g, "-")}`, grey, 17, { marginLeft: 12 * s })}
            </div>
            <div style={{ ...col, gap: gap(18, 12), padding: `${gap(30, 20)}px ${32 * s}px` }}>
              {list.map((p, k) => (
                <div key={k} style={{ ...row, alignItems: "center", gap: 18 * s }}>
                  <div style={{ ...row, color: accent, fontSize: 24 * s, ...c.mono }}>{">"}</div>
                  <div style={{ ...row, flex: 1, color: cream, fontSize: 23 * s, ...c.mono }}>{p}</div>
                  {small("[ OK ]", accent, 20)}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) };
    case 11: { // Orbit: chobir charpashe point
      const pill = (p: string, pos: any) => (
        <div style={{ position: "absolute", ...pos, ...row, alignItems: "center", gap: 14 * s, padding: `${14 * s}px ${24 * s}px`, borderRadius: 99, border: `1.5px solid ${accent}88`, background: "rgba(10,14,8,0.94)", boxShadow: `0 0 ${24 * s}px ${accent}33`, maxWidth: W * 0.44 }}>
          <div style={{ ...row, width: 12 * s, height: 12 * s, borderRadius: 99, background: accent }} />
          <div style={{ ...row, color: cream, fontSize: 21 * s, ...c.mono }}>{p}</div>
        </div>
      );
      const at = [{ top: "6%", left: 56 * s }, { top: "17%", left: W * 0.55 }, { bottom: "6%", left: 120 * s }];
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, alignItems: "center", marginTop: gap(56) }}>{headline(fs, true)}</div>
          {art()}
          <div style={{ ...row, justifyContent: "center", marginBottom: gap(44) }}>{body(27, { maxWidth: "84%", justifyContent: "center", textAlign: "center" })}</div>
          <div style={{ position: "absolute", left: -pad, right: -pad, top: H * (tall ? 0.19 : 0.22), height: H * (tall ? 0.49 : 0.42), display: "flex" }}>
            {list.map((p, k) => <React.Fragment key={k}>{pill(p, at[k])}</React.Fragment>)}
          </div>
        </div>
      ) };
    }
    case 12: // 3 dhap: nicher dike flow
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(52) }}>{headline(fs)}</div>
          {art()}
          {heroLabel({ marginBottom: gap(30) })}
          <div style={{ ...row, position: "relative", gap: 24 * s, marginBottom: gap(44) }}>
            <div style={{ position: "absolute", left: 30 * s, right: 30 * s, top: 37 * s, height: 2, background: `${accent}55`, display: "flex" }} />
            {list.map((p, k) => (
              <div key={k} style={{ ...col, flex: 1, alignItems: "flex-start", gap: 20 * s }}>
                <div style={{ ...row, width: 76 * s, height: 76 * s, borderRadius: 99, alignItems: "center", justifyContent: "center", border: `${2 * s}px solid ${accent}`, background: k === list.length - 1 ? accent : dark, color: k === list.length - 1 ? dark : accent, fontSize: 24 * s, fontWeight: 700, ...c.mono }}>{String(k + 1).padStart(2, "0")}</div>
                <div style={{ ...row, color: cream, fontSize: 25 * s, lineHeight: 1.35, ...c.serif }}>{p}</div>
              </div>
            ))}
          </div>
        </div>
      ) };
    case 13: { // Side rail: bame lime patti
      const rail = 120 * s;
      return { ownLabel: true, ownFooter: true, content: (
        <div style={{ ...row, position: "absolute", top: -48 * s, left: -pad, width: W, height: H }}>
          <div style={{ ...col, width: rail, height: H, background: accent, alignItems: "center", justifyContent: "space-between", padding: `${48 * s}px 0` }}>
            <div style={{ ...row, width: 24 * s, height: 24 * s, background: dark }} />
            <div style={{ ...row, width: H * 0.6, justifyContent: "center", transform: "rotate(-90deg)", color: dark, fontSize: 30 * s, fontWeight: 700, letterSpacing: 8 * s, whiteSpace: "nowrap", position: "absolute", top: H / 2 - 20 * s, left: rail / 2 - H * 0.3, ...c.mono }}>{c.series}</div>
            {small(c.num, dark, 30, { fontWeight: 700 })}
          </div>
          <div style={{ ...col, width: W - rail, padding: `${gap(72, 40)}px ${56 * s}px ${52 * s}px` }}>
            {headline(fs)}
            <div style={{ ...row, flex: 1, position: "relative", marginLeft: -56 * s, marginRight: -56 * s }}>{img}</div>
            <div style={{ ...row, marginBottom: gap(44) }}>{body(27)}</div>
            {c.footer}
          </div>
        </div>
      ) };
    }
    case 14: // Window: pura post ekta glow kora frame er bhitor
      return { ownFooter: true, content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, flex: 1, marginTop: gap(34, 20), marginBottom: gap(34, 20), marginLeft: -24 * s, marginRight: -24 * s, borderRadius: 28 * s, border: `2px solid ${accent}66`, boxShadow: `0 0 ${50 * s}px ${accent}22`, overflow: "hidden" }}>
            <div style={{ ...row, justifyContent: "space-between", alignItems: "center", padding: `${20 * s}px ${30 * s}px`, background: "#141A0E", borderBottom: `1px solid ${accent}44` }}>
              <div style={{ ...row, gap: 12 * s }}>{[accent, "#55613F", "#2E3426"].map((x) => <div key={x} style={{ ...row, width: 18 * s, height: 18 * s, borderRadius: 99, background: x }} />)}</div>
              {small(c.heroLabel ? c.heroLabel.toUpperCase() : c.series, accent, 18)}
            </div>
            <div style={{ ...row, flex: 1, position: "relative" }}>{img}</div>
            <div style={{ ...col, padding: `${gap(34, 20)}px ${30 * s}px`, gap: gap(24, 14), borderTop: `1px solid ${line}` }}>
              {headline(fs * 0.92)}
              {tall ? body(25) : null}
            </div>
          </div>
          {c.footer}
        </div>
      ) };
    case 15: // Bottom sheet: chobi upore, niche panel
      return { ownFooter: true, content: (
        <div style={{ ...col, flex: 1 }}>
          {art()}
          <div style={{ ...col, marginLeft: -pad, marginRight: -pad, marginBottom: -52 * s, padding: `${gap(48, 28)}px ${pad}px ${52 * s}px`, borderTopLeftRadius: 48 * s, borderTopRightRadius: 48 * s, borderTop: `${3 * s}px solid ${accent}`, background: "#121410" }}>
            {headline(fs)}
            <div style={{ ...row, marginTop: gap(26, 14), marginBottom: gap(36, 20) }}>{body(26)}</div>
            {c.footer}
          </div>
        </div>
      ) };
    case 16: { // Lime tape: tircha patti
      const words = [...c.tag, ...c.tag, ...c.tag].map((t) => t.toUpperCase()).join("   •   ");
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(56) }}>{headline(fs * 1.1)}</div>
          <div style={{ ...col, flex: 1, position: "relative", marginLeft: -pad, marginRight: -pad }}>
            {img}
            <div style={{ position: "absolute", left: -60 * s, top: gap(40, 16), width: W + 120 * s, height: 72 * s, display: "flex", alignItems: "center", overflow: "hidden", background: accent, transform: "rotate(-4deg)" }}>
              <div style={{ ...row, whiteSpace: "nowrap", color: dark, fontSize: 24 * s, fontWeight: 700, letterSpacing: 3 * s, ...c.mono }}>{words}</div>
            </div>
          </div>
          <div style={{ ...row, marginBottom: gap(44) }}>{body(27, { maxWidth: "82%" })}</div>
        </div>
      ) };
    }
    case 17: { // Bento: chhoto chhoto ghor
      const tile = (extra: any = {}) => ({ ...col, borderRadius: 26 * s, border: `1.5px solid ${line}`, background: "#10120F", ...extra });
      return { content: (
        <div style={{ ...col, flex: 1, gap: 20 * s, marginTop: gap(36, 20), marginBottom: gap(36, 20) }}>
          <div style={tile({ padding: `${gap(40, 24)}px ${36 * s}px` })}>{headline(fs * 0.94)}</div>
          <div style={{ ...row, flex: 1, gap: 20 * s }}>
            <div style={tile({ width: W * 0.52, position: "relative", overflow: "hidden", border: `1.5px solid ${accent}55` })}>{img}</div>
            <div style={{ ...col, flex: 1, gap: 20 * s }}>
              <div style={tile({ flex: 1, justifyContent: "center", alignItems: "flex-start", padding: 30 * s, background: accent, border: "none" })}>
                <div style={{ ...row, color: dark, fontSize: (tall ? 96 : 70) * s, lineHeight: 1 }}>{c.num}</div>
                {small(c.heroLabel.toUpperCase(), dark, 18, { marginTop: 14 * s, fontWeight: 700 })}
              </div>
              {list.slice(0, tall ? 2 : 1).map((p, k) => (
                <div key={k} style={tile({ flex: 1, justifyContent: "center", padding: 30 * s })}>
                  <div style={{ ...row, width: 40 * s, height: 5 * s, background: accent, marginBottom: 18 * s }} />
                  <div style={{ ...row, color: cream, fontSize: 27 * s, lineHeight: 1.35, ...c.serif }}>{p}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) };
    }
    case 18: // Quote: boro udhriti chinho
      return { content: (
        <div style={{ ...col, flex: 1, alignItems: "stretch" }}>
          <div style={{ ...row, justifyContent: "center", color: accent, fontSize: (tall ? 230 : 160) * s, lineHeight: 1, height: (tall ? 130 : 90) * s, marginTop: gap(40, 20) }}>“</div>
          <div style={{ ...col, alignItems: "center" }}>{headline(fs * 1.15, true)}</div>
          {art()}
          <div style={{ ...row, justifyContent: "center", marginBottom: gap(44) }}>{body(28, { maxWidth: "80%", justifyContent: "center", textAlign: "center" })}</div>
        </div>
      ) };
    case 19: // Control panel: point gula ON switch
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(52) }}>{headline(fs)}</div>
          {art()}
          <div style={{ ...col, marginBottom: gap(40) }}>
            {list.map((p, k) => (
              <div key={k} style={{ ...row, alignItems: "center", justifyContent: "space-between", gap: 30 * s, padding: `${gap(24, 14)}px 0`, borderTop: `1px solid ${line}` }}>
                <div style={{ ...row, flex: 1, color: cream, fontSize: 30 * s, ...c.serif }}>{p}</div>
                {small("ON", accent, 18, { fontWeight: 700 })}
                <div style={{ ...row, width: 96 * s, height: 48 * s, borderRadius: 99, background: accent, justifyContent: "flex-end", alignItems: "center", padding: `0 ${5 * s}px`, boxShadow: `0 0 ${20 * s}px ${accent}55` }}>
                  <div style={{ ...row, width: 38 * s, height: 38 * s, borderRadius: 99, background: dark }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) };
    case 20: { // Giant type: pura post jure boro lekha
      const words = [...c.head.split(/\s+/).map((t) => ({ t, a: false })), ...c.acc.split(/\s+/).filter(Boolean).map((t) => ({ t, a: true }))];
      const max = Math.max(9, ...words.map((x) => x.t.length));
      const lines: { t: string; a: boolean }[] = [];
      for (const x of words) {
        const last = lines[lines.length - 1];
        if (last && last.a === x.a && (last.t + " " + x.t).length <= max) last.t += " " + x.t;
        else lines.push({ ...x });
      }
      const size = Math.min((W - 2 * pad) / (Math.max(...lines.map((l) => l.t.length)) * 0.8), (H * (tall ? 0.54 : 0.44)) / (lines.length * 1.08));
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, flex: 1, justifyContent: "center" }}>
            {lines.map((l, k) => <div key={k} style={{ ...row, color: l.a ? accent : cream, fontSize: size, lineHeight: 1.08, whiteSpace: "nowrap" }}>{l.t}</div>)}
          </div>
          <div style={{ ...row, alignItems: "center", gap: 32 * s, marginBottom: gap(44) }}>
            <div style={{ ...row, width: 120 * s, height: 120 * s, borderRadius: 99, background: accent, alignItems: "center", justifyContent: "center" }}>
              <img src={lineIcon(c.icon, dark, 18)} style={{ width: 82 * s, height: 82 * s }} />
            </div>
            <div style={{ ...row, flex: 1 }}>{body(27)}</div>
          </div>
        </div>
      ) };
    }
    case 21: // Boro outline icon: pichone boro rekha-chitro
      return { content: (
        <div style={{ ...col, flex: 1, justifyContent: "flex-end" }}>
          <img src={lineIcon(c.icon, accent, 5)} style={{ position: "absolute", top: tall ? 0 : -30 * s, right: -pad - W * 0.06, width: W * (tall ? 0.7 : 0.5), height: W * (tall ? 0.7 : 0.5), opacity: 0.9 }} />
          {c.heroLabel ? small(c.heroLabel.toUpperCase(), accent, 21, { marginBottom: gap(28) }) : null}
          {headline(fs * 1.35)}
          <div style={{ ...row, marginTop: gap(34), marginBottom: gap(48) }}>{body(29, { maxWidth: "78%" })}</div>
        </div>
      ) };
    case 22: // Phone: mobile screen er bhitor
      return { content: (
        <div style={{ ...col, flex: 1, alignItems: "center" }}>
          <div style={{ ...col, alignItems: "center", marginTop: gap(44) }}>{headline(fs * 0.9, true)}</div>
          <div style={{ ...col, flex: 1, width: W * 0.6, marginTop: gap(40), marginBottom: gap(34), borderRadius: 70 * s, border: `${10 * s}px solid #2A2F24`, background: "#0C0F0A", boxShadow: `0 0 ${60 * s}px ${accent}33`, overflow: "hidden", alignItems: "stretch" }}>
            <div style={{ ...row, justifyContent: "center", padding: `${18 * s}px 0` }}><div style={{ ...row, width: 170 * s, height: 36 * s, borderRadius: 99, background: "#23271E" }} /></div>
            <div style={{ ...row, flex: 1, position: "relative" }}>{img}</div>
            <div style={{ ...col, gap: 14 * s, padding: `${gap(20, 12)}px ${24 * s}px ${gap(30, 16)}px` }}>
              {list.map((p, k) => (
                <div key={k} style={{ ...row, alignItems: "center", gap: 18 * s, padding: `${gap(18, 12)}px ${22 * s}px`, borderRadius: 22 * s, background: "#181D12" }}>
                  <div style={{ ...row, width: 14 * s, height: 14 * s, borderRadius: 99, background: accent }} />
                  <div style={{ ...row, flex: 1, color: cream, fontSize: 24 * s, ...c.serif }}>{p}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) };
    case 23: { // Radar: gol ring er majhe icon
      const D = Math.min(W * 0.86, H * (tall ? 0.52 : 0.44));
      const ring = (d: number, a: string, extra: any = {}) => <div style={{ position: "absolute", left: (W - 2 * pad - d) / 2, top: (D - d) / 2, width: d, height: d, borderRadius: d, border: `${2 * s}px solid ${accent}${a}`, display: "flex", ...extra }} />;
      const at = [{ top: D * 0.08, left: 0 }, { top: D * 0.3, right: 0 }, { bottom: D * 0.08, left: D * 0.1 }];
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(52) }}>{headline(fs)}</div>
          <div style={{ ...col, flex: 1, justifyContent: "center" }}>
            <div style={{ ...row, position: "relative", width: W - 2 * pad, height: D }}>
              {ring(D, "33")}{ring(D * 0.72, "66", { borderStyle: "dashed" })}
              {ring(D * 0.46, "FF", { background: accent, boxShadow: `0 0 ${70 * s}px ${accent}77` })}
              <img src={lineIcon(c.icon, dark, 14)} style={{ position: "absolute", left: (W - 2 * pad - D * 0.3) / 2, top: D * 0.35, width: D * 0.3, height: D * 0.3 }} />
              {list.map((p, k) => (
                <div key={k} style={{ position: "absolute", ...at[k], ...row, alignItems: "center", gap: 14 * s, padding: `${14 * s}px ${22 * s}px`, borderRadius: 14 * s, background: "#141A0E", border: `1.5px solid ${accent}` }}>
                  <div style={{ ...row, color: cream, fontSize: 21 * s, ...c.mono }}>{p}</div>
                </div>
              ))}
            </div>
          </div>
          <div style={{ ...row, marginBottom: gap(44) }}>{body(27, { maxWidth: "82%" })}</div>
        </div>
      ) };
    }
    case 24: // Boro list: shudhu 01 02 03
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(56) }}>{headline(fs * 1.05)}</div>
          <div style={{ ...col, flex: 1, marginTop: gap(48), marginBottom: gap(40) }}>
            {list.map((p, k) => (
              <div key={k} style={{ ...row, flex: 1, alignItems: "center", gap: 44 * s, borderTop: `${2 * s}px solid ${accent}55` }}>
                <div style={{ ...row, width: 230 * s, color: accent, fontSize: (tall ? 140 : 96) * s, lineHeight: 1 }}>{String(k + 1).padStart(2, "0")}</div>
                <div style={{ ...row, flex: 1, color: cream, fontSize: 42 * s, lineHeight: 1.3, ...c.serif }}>{p}</div>
              </div>
            ))}
          </div>
        </div>
      ) };
    case 25: // Tircha lime band er bhitor headline
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          {art()}
          <div style={{ ...col, marginLeft: -pad - 60 * s, marginRight: -pad - 60 * s, padding: `${gap(46, 26)}px ${pad + 60 * s}px`, background: accent, transform: "rotate(-5deg)", boxShadow: `0 0 ${60 * s}px ${accent}55` }}>
            <div style={{ ...row, color: dark, fontSize: fs * 1.15, lineHeight: 1.08 }}>{c.head}</div>
            {c.acc ? <div style={{ ...row, color: dark, fontSize: fs * 0.72, lineHeight: 1.15, marginTop: 14 * s }}>{c.acc}</div> : null}
          </div>
          <div style={{ ...row, marginTop: gap(84, 50), marginBottom: gap(44) }}>{body(27, { maxWidth: "82%" })}</div>
        </div>
      ) };
    case 26: { // Spotlight: boro gol er bhitor chobi
      const D = Math.min(W * 0.72, H * (tall ? 0.41 : 0.37));
      return { content: (
        <div style={{ ...col, flex: 1, alignItems: "center" }}>
          <div style={{ ...col, alignItems: "center", marginTop: gap(48) }}>{headline(fs, true)}</div>
          <div style={{ ...col, flex: 1, justifyContent: "center", alignItems: "center" }}>
            <div style={{ ...row, width: D + 56 * s, height: D + 56 * s, borderRadius: D, border: `${2 * s}px dashed ${accent}88`, alignItems: "center", justifyContent: "center" }}>
              <div style={{ ...row, position: "relative", width: D, height: D, borderRadius: D, overflow: "hidden", border: `${8 * s}px solid ${accent}`, background: "#0C1209", boxShadow: `0 0 ${80 * s}px ${accent}66` }}>{img}</div>
            </div>
          </div>
          {c.heroLabel && tall ? <div style={{ ...row, background: accent, color: dark, borderRadius: 99, padding: `${10 * s}px ${30 * s}px`, fontSize: 20 * s, fontWeight: 700, letterSpacing: 2 * s, marginBottom: gap(28), ...c.mono }}>{c.heroLabel.toUpperCase()}</div> : null}
          <div style={{ ...row, justifyContent: "center", marginBottom: gap(40) }}>{body(27, { maxWidth: "84%", justifyContent: "center", textAlign: "center" })}</div>
        </div>
      ) };
    }
    case 27: { // Ticket
      const notch = (pos: any) => <div style={{ position: "absolute", right: 190 * s - 28 * s, ...pos, width: 56 * s, height: 56 * s, borderRadius: 99, background: dark, display: "flex" }} />;
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          {art()}
          <div style={{ ...row, position: "relative", background: accent, borderRadius: 30 * s, marginBottom: gap(36) }}>
            <div style={{ ...col, flex: 1, padding: `${gap(44, 26)}px ${42 * s}px`, gap: 18 * s }}>
              <div style={{ ...row, color: dark, fontSize: fs * 0.95, lineHeight: 1.08 }}>{c.head}</div>
              {c.acc ? <div style={{ ...row, color: dark, fontSize: fs * 0.62, lineHeight: 1.15 }}>{c.acc}</div> : null}
            </div>
            <div style={{ ...col, width: 190 * s, alignItems: "center", justifyContent: "center", borderLeft: `${3 * s}px dashed ${dark}`, color: dark }}>
              {small("NO.", dark, 22, { fontWeight: 700 })}
              <div style={{ ...row, fontSize: 84 * s, lineHeight: 1.1 }}>{c.num}</div>
            </div>
            {notch({ top: -28 * s })}{notch({ bottom: -28 * s })}
          </div>
          <div style={{ ...row, marginBottom: gap(40) }}>{body(27, { maxWidth: "84%" })}</div>
        </div>
      ) };
    }
    case 28: { // Chat: headline ta message, point gula reply
      const bubble = (mine: boolean, child: React.ReactNode, key?: number) => (
        <div key={key} style={{ ...row, justifyContent: mine ? "flex-end" : "flex-start" }}>
          <div style={{ ...row, maxWidth: W * 0.74, borderRadius: 34 * s, borderBottomRightRadius: mine ? 6 * s : 34 * s, borderBottomLeftRadius: mine ? 34 * s : 6 * s, padding: `${gap(24, 16)}px ${34 * s}px`, background: mine ? accent : "#171B12" }}>{child}</div>
        </div>
      );
      return { content: (
        <div style={{ ...col, flex: 1, gap: gap(22, 14), marginTop: gap(44, 24), marginBottom: gap(36, 20) }}>
          {bubble(false, <div style={{ ...col }}>{headline(fs * 0.8)}</div>)}
          <div style={{ ...row, flex: 1, position: "relative", width: W * 0.74, borderRadius: 34 * s, overflow: "hidden", border: `1.5px solid ${accent}44`, background: "#0C1209" }}>{img}</div>
          {list.map((p, k) => bubble(true, <div style={{ ...row, color: dark, fontSize: 29 * s, fontWeight: 700, ...c.serif }}>{p}</div>, k))}
        </div>
      ) };
    }
    case 29: { // Magazine cover: series er naam bishal
      const word = (c.series.split("/")[1] || "INSIGHT").trim();
      const size = Math.min(230 * s, (W - 2 * pad) / (word.length * 0.82));
      return { content: (
        <div style={{ ...col, flex: 1, alignItems: "center" }}>
          <div style={{ ...row, justifyContent: "center", color: accent, fontSize: size, lineHeight: 1, marginTop: gap(44) }}>{word}</div>
          <div style={{ ...row, alignSelf: "stretch", flex: 1, position: "relative", marginLeft: -pad, marginRight: -pad, marginTop: -size * 0.12 }}>{img}</div>
          <div style={{ ...col, alignItems: "center", marginBottom: gap(30) }}>{headline(fs * 1.05, true)}</div>
          <div style={{ ...row, alignSelf: "stretch", justifyContent: "center", marginBottom: gap(40) }}>{body(25, { maxWidth: "80%", justifyContent: "center", textAlign: "center" })}</div>
        </div>
      ) };
    }
    case 30: { // Flow chart
      const wire = <div style={{ ...row, width: 5 * s, height: gap(40, 20), background: accent }} />;
      return { content: (
        <div style={{ ...col, flex: 1 }}>
          <div style={{ ...col, marginTop: gap(52) }}>{headline(fs)}</div>
          <div style={{ ...col, flex: 1, justifyContent: "center", alignItems: "center" }}>
            <div style={{ ...row, width: (tall ? 140 : 100) * s, height: (tall ? 140 : 100) * s, borderRadius: 40 * s, border: `${3 * s}px solid ${accent}`, background: "#121A0B", boxShadow: `0 0 ${50 * s}px ${accent}66`, alignItems: "center", justifyContent: "center" }}>
              <img src={lineIcon(c.icon, accent, 15)} style={{ width: (tall ? 92 : 68) * s, height: (tall ? 92 : 68) * s }} />
            </div>
            {list.map((p, k) => (
              <div key={k} style={{ ...col, alignItems: "center" }}>
                {wire}
                <div style={{ ...row, width: W * 0.68, justifyContent: "center", padding: `${gap(26, 14)}px ${30 * s}px`, borderRadius: 24 * s, border: `2px solid ${accent}`, background: k === list.length - 1 ? accent : "#10130C" }}>
                  <div style={{ ...row, color: k === list.length - 1 ? dark : cream, fontSize: 32 * s, ...c.serif }}>{p}</div>
                </div>
              </div>
            ))}
          </div>
          {tall ? <div style={{ ...row, alignSelf: "stretch", justifyContent: "center", marginBottom: gap(40) }}>{body(25, { justifyContent: "center", textAlign: "center", maxWidth: "84%" })}</div> : null}
        </div>
      ) };
    }
    case 31: // Ulta rong: lime background, kalo lekha
      return { ownLabel: true, ownFooter: true, content: (
        <div style={{ ...col, position: "absolute", top: -48 * s, left: -pad, width: W, height: H, background: accent }}>
          <div style={{ ...col, flex: 1, padding: `${48 * s}px ${pad}px ${gap(40, 22)}px` }}>
            {small(c.series, dark, 20, { fontWeight: 700 })}
            <div style={{ ...row, color: dark, fontSize: fs * 1.3, lineHeight: 1.08, marginTop: gap(44) }}>{c.head}</div>
            {c.acc ? <div style={{ ...row, color: dark, fontSize: fs * 0.78, lineHeight: 1.15, marginTop: 16 * s }}>{c.acc}</div> : null}
            <div style={{ ...row, flex: 1, position: "relative", marginTop: gap(40), borderRadius: 36 * s, overflow: "hidden", background: dark }}>{img}</div>
            {tall ? <div style={{ ...row, color: dark, fontSize: 27 * s, lineHeight: 1.45, marginTop: gap(30), ...c.serif }}>{c.body}</div> : null}
          </div>
          <div style={{ ...col, padding: `0 ${pad}px ${52 * s}px`, background: dark }}>{c.footer}</div>
        </div>
      ) };
  }
  return null;
}
