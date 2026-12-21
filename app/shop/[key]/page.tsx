// Public online dokan: /shop/<company public key>
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import OrderForm from "./OrderForm";

export const dynamic = "force-dynamic";

async function load(key: string) {
  const c = await prisma.company.findUnique({ where: { publicKey: key } });
  if (!c) return null;
  const products = await prisma.product.findMany({ where: { companyId: c.id, active: true }, orderBy: { createdAt: "desc" } });
  return { c, products };
}

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const d = await load((await params).key);
  return { title: d ? `${d.c.name} - Shop` : "Shop" };
}

export default async function Shop({ params }: { params: Promise<{ key: string }> }) {
  const d = await load((await params).key);
  if (!d) notFound();
  const { c, products } = d;
  const color = (c.brandColors.match(/#[0-9a-fA-F]{6}/) || ["#B6F23C"])[0];
  return (
    <div style={{ minHeight: "100vh", background: "#0b0d10", color: "#e8ebf0", fontFamily: "'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "28px 20px 60px" }}>
        <div style={{ fontWeight: 800, fontSize: 22 }}>{c.name}</div>
        {c.offer && <p style={{ color: "#b8bfcb", marginTop: 6 }}>{c.offer}</p>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 18, marginTop: 24 }}>
          {products.map((p) => (
            <div key={p.id} style={{ background: "#13161b", border: "1px solid #262b34", borderRadius: 14, overflow: "hidden", display: "flex", flexDirection: "column" }}>
              {p.imageFile
                ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/media/${p.imageFile}`} alt={p.name} style={{ width: "100%", aspectRatio: "1", objectFit: "cover" }} />
                : <div style={{ aspectRatio: "1.6", background: "#1a1e25" }} />}
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{p.name}</div>
                {p.description && <div style={{ color: "#b8bfcb", fontSize: 14, whiteSpace: "pre-wrap" }}>{p.description}</div>}
                <div style={{ fontSize: 20, fontWeight: 800, color, marginTop: "auto" }}>{p.price.toLocaleString("en-US")} {c.currency}</div>
                <OrderForm apiKey={c.publicKey} productId={p.id} color={color} />
              </div>
            </div>
          ))}
        </div>
        {!products.length && <p style={{ color: "#8b93a1" }}>Ekhono kono product nai.</p>}
        <div style={{ marginTop: 40, fontSize: 12, color: "#8b93a1" }}>
          © {c.name}{c.privacyPolicyUrl ? <> · <a href={c.privacyPolicyUrl} style={{ color: "#8b93a1" }}>Privacy</a></> : null} · Payment: SSLCommerz (bKash, Nagad, card)
        </div>
      </div>
    </div>
  );
}
