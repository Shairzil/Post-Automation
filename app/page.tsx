"use client";
import { useEffect, useState } from "react";

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [f, setF] = useState({ companyName: "", industry: "", name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me").then((r) => r.ok && (window.location.href = "/dashboard"));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(f),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(data.error || "Problem hoyeche");
    window.location.href = "/dashboard";
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="auth">
      <form className="card" onSubmit={submit}>
        <div className="logo" style={{ marginBottom: 6 }}>
          haeli<span>-</span>x
        </div>
        <p className="muted" style={{ marginTop: 0 }}>AI Marketing Agent — Facebook, Instagram, LinkedIn</p>

        {mode === "register" && (
          <>
            <label>Company name</label>
            <input value={f.companyName} onChange={set("companyName")} placeholder="nextED" required />
            <label>Industry</label>
            <input value={f.industry} onChange={set("industry")} placeholder="Study abroad consultancy" />
            <label>Apnar nam</label>
            <input value={f.name} onChange={set("name")} required />
          </>
        )}
        <label>Email</label>
        <input type="email" value={f.email} onChange={set("email")} required />
        <label>Password</label>
        <input type="password" value={f.password} onChange={set("password")} required minLength={8} />

        {err && <p style={{ color: "var(--red)" }}>{err}</p>}
        <button className="btn primary" style={{ width: "100%", marginTop: 16 }} disabled={busy}>
          {busy ? "Opekkha korun..." : mode === "login" ? "Login" : "Company account khulun"}
        </button>
        <p className="muted small" style={{ textAlign: "center", marginBottom: 0 }}>
          {mode === "login" ? "Notun company? " : "Account ache? "}
          <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "login" ? "register" : "login"); setErr(""); }}>
            {mode === "login" ? "Register" : "Login"}
          </a>
        </p>
      </form>
    </div>
  );
}
