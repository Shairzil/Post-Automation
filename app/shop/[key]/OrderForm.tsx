"use client";
import { useState } from "react";

export default function OrderForm({ apiKey, productId, color }: { apiKey: string; productId: string; color: string }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [msg, setMsg] = useState("");
  const input: React.CSSProperties = {
    width: "100%", background: "#0b0d10", color: "#e8ebf0", border: "1px solid #262b34", borderRadius: 8, padding: "10px 12px", font: "inherit", marginBottom: 8, boxSizing: "border-box",
  };
  const btn: React.CSSProperties = { width: "100%", background: color, color: "#0b0d10", border: 0, borderRadius: 8, padding: 12, fontWeight: 700, cursor: "pointer", font: "inherit" };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState("sending");
    setMsg("");
    const data: Record<string, string> = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    new URLSearchParams(window.location.search).forEach((v, k) => { if (k.startsWith("utm_") || k === "ref") data[k] = v; });
    try {
      const res = await fetch(`/api/public/order/${apiKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, productId }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || "Problem hoyeche");
      if (out.payUrl) { window.location.href = out.payUrl; return; }
      setState("done");
      setMsg(out.message);
    } catch (err: unknown) {
      setState("idle");
      setMsg(err instanceof Error ? err.message : "Problem hoyeche");
    }
  }

  if (state === "done") return <p style={{ color }}>{msg}</p>;
  if (!open) return <button style={btn} onClick={() => setOpen(true)}>Order korun</button>;
  return (
    <form onSubmit={submit}>
      <input style={input} name="name" placeholder="Nam *" required maxLength={100} />
      <input style={input} name="phone" placeholder="Phone *" required inputMode="tel" maxLength={20} />
      <input style={input} name="email" type="email" placeholder="Email" maxLength={120} />
      <input style={input} name="address" placeholder="Thikana (delivery hole)" maxLength={300} />
      <input style={input} name="qty" type="number" min={1} max={20} defaultValue={1} />
      <button style={btn} disabled={state === "sending"}>{state === "sending" ? "Hocche..." : "Order + Payment"}</button>
      {msg && <p style={{ color: "#ff6b6b", fontSize: 13 }}>{msg}</p>}
    </form>
  );
}
