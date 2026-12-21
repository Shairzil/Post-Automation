"use client";
// Landing page er form: UTM, referral code, fbclid/fbc/fbp shoho lead pathay
import { useEffect, useState } from "react";

type Props = { apiKey: string; slug: string; questions: string[]; cta: string; thanks: string; color: string; pixel: boolean; privacyUrl: string };

function cookie(name: string) {
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : "";
}

export default function LeadForm({ apiKey, slug, questions, cta, thanks, color, pixel, privacyUrl }: Props) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [err, setErr] = useState("");
  const [track, setTrack] = useState<Record<string, string>>({});

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t: Record<string, string> = {};
    for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "ref"]) {
      const v = q.get(k);
      if (v) t[k] = v;
    }
    // referral/utm session e mone rakhi (page reload holeo)
    try {
      const saved = JSON.parse(sessionStorage.getItem("hx_track") || "{}");
      Object.assign(saved, t);
      sessionStorage.setItem("hx_track", JSON.stringify(saved));
      Object.assign(t, saved);
    } catch {}
    const fbclid = q.get("fbclid");
    t.fbc = cookie("_fbc") || (fbclid ? `fb.1.${Date.now()}.${fbclid}` : "");
    setTrack(t);
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data: Record<string, string> = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!/\d{10,}/.test((data.phone || "").replace(/\D/g, ""))) {
      setErr("Thik phone number din");
      return;
    }
    setState("sending");
    setErr("");
    const eventId = `lead-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await fetch(`/api/public/lead/${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, ...track, fbp: cookie("_fbp"), landing: slug, event_id: eventId, page_url: window.location.href }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Problem hoyeche");
      const w = window as unknown as { fbq?: (...a: unknown[]) => void };
      if (pixel && w.fbq) w.fbq("track", "Lead", {}, { eventID: eventId });
      setState("done");
      form.reset();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Problem hoyeche");
      setState("error");
    }
  }

  if (state === "done") {
    return (
      <div style={{ textAlign: "center", padding: "24px 0" }}>
        <div style={{ fontSize: 40, color }}>✓</div>
        <p style={{ fontSize: 17 }}>{thanks}</p>
      </div>
    );
  }

  const input: React.CSSProperties = {
    width: "100%", background: "#0b0d10", color: "#e8ebf0", border: "1px solid #262b34", borderRadius: 8,
    padding: "11px 12px", font: "inherit", fontSize: 15, marginBottom: 10, boxSizing: "border-box",
  };

  return (
    <form onSubmit={submit}>
      <input style={input} name="name" placeholder="Apnar nam *" required maxLength={100} />
      <input style={input} name="phone" placeholder="Phone (WhatsApp) *" required inputMode="tel" maxLength={20} />
      <input style={input} name="email" placeholder="Email (optional)" type="email" maxLength={120} />
      {questions.map((q, i) => (
        <input key={i} style={input} name={q.slice(0, 60)} placeholder={q} maxLength={200} />
      ))}
      {/* bot er jonno lukano field */}
      <input name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }} />
      <button
        type="submit"
        disabled={state === "sending"}
        style={{ width: "100%", background: color, color: "#0b0d10", border: 0, borderRadius: 8, padding: "13px", fontWeight: 700, fontSize: 16, cursor: "pointer", font: "inherit" }}
      >
        {state === "sending" ? "Pathano hocche..." : cta}
      </button>
      {err && <p style={{ color: "#ff6b6b", fontSize: 13 }}>{err}</p>}
      <p style={{ fontSize: 11, color: "#8b93a1", marginTop: 10 }}>
        Form puron korle amra apnar sathe phone/WhatsApp e jogajog korbo.
        {privacyUrl ? <> <a href={privacyUrl} style={{ color: "#8b93a1" }}>Privacy policy</a></> : null}
      </p>
    </form>
  );
}
