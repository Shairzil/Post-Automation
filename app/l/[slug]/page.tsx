// Public landing page: /l/<slug>  (ek offer, ek form)
// Pixel thakle PageView + form submit e Lead (server er Conversions API er sathe ek-i event_id, double count hoy na)
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import LeadForm from "./LeadForm";

export const dynamic = "force-dynamic";

type Content = {
  headline?: string; sub?: string; bullets?: string[]; offer?: string; urgency?: string; cta?: string;
  proof?: string[]; faq?: { q: string; a: string }[]; thanks?: string;
};

async function load(slug: string) {
  const page = await prisma.landingPage.findUnique({ where: { slug }, include: { company: true } });
  if (!page || page.status !== "LIVE") return null;
  return page;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) return { title: "Not found" };
  let c: Content = {};
  try { c = JSON.parse(page.content); } catch {}
  return { title: `${page.title} | ${page.company.name}`, description: c.sub || c.offer || "" };
}

function colors(raw: string) {
  const list = (raw || "").match(/#[0-9a-fA-F]{6}/g) || [];
  return { main: list[0] || "#B6F23C", accent: list[1] || list[0] || "#B6F23C" };
}

export default async function Landing({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await load(slug);
  if (!page) notFound();
  await prisma.landingPage.update({ where: { id: page.id }, data: { views: { increment: 1 } } }).catch(() => {});

  let c: Content = {};
  let questions: string[] = [];
  try { c = JSON.parse(page.content); } catch {}
  try { questions = JSON.parse(page.questions); } catch {}
  const co = page.company;
  const { main } = colors(co.brandColors);
  const pixel = co.pixelId.replace(/\D/g, "");

  return (
    <div style={{ minHeight: "100vh", background: "#0b0d10", color: "#e8ebf0", fontFamily: "'Hind Siliguri','Noto Sans Bengali',system-ui,sans-serif" }}>
      {pixel && (
        <>
          <script
            dangerouslySetInnerHTML={{
              __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`,
            }}
          />
          <noscript>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img height="1" width="1" style={{ display: "none" }} alt="" src={`https://www.facebook.com/tr?id=${pixel}&ev=PageView&noscript=1`} />
          </noscript>
        </>
      )}
      <div style={{ maxWidth: 1040, margin: "0 auto", padding: "28px 20px 60px" }}>
        <div style={{ fontWeight: 800, fontSize: 20, marginBottom: 28 }}>{co.name}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 32, alignItems: "start" }}>
          <div>
            {c.urgency && (
              <div style={{ display: "inline-block", border: `1px solid ${main}`, color: main, borderRadius: 99, padding: "4px 12px", fontSize: 13, marginBottom: 14 }}>
                {c.urgency}
              </div>
            )}
            <h1 style={{ fontSize: "clamp(28px, 5vw, 44px)", lineHeight: 1.15, margin: "0 0 14px" }}>{c.headline || page.title}</h1>
            {c.sub && <p style={{ fontSize: 18, color: "#b8bfcb", margin: "0 0 22px" }}>{c.sub}</p>}
            {!!c.bullets?.length && (
              <ul style={{ listStyle: "none", padding: 0, margin: "0 0 22px" }}>
                {c.bullets.map((b, i) => (
                  <li key={i} style={{ display: "flex", gap: 10, margin: "10px 0", fontSize: 16 }}>
                    <span style={{ color: main, fontWeight: 800 }}>✓</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
            {!!c.proof?.length && (
              <div style={{ display: "grid", gap: 8 }}>
                {c.proof.map((p, i) => (
                  <div key={i} style={{ background: "#13161b", border: "1px solid #262b34", borderRadius: 10, padding: "10px 14px", fontSize: 14 }}>{p}</div>
                ))}
              </div>
            )}
          </div>
          <div id="form" style={{ background: "#13161b", border: `1px solid ${main}55`, borderRadius: 14, padding: 22, position: "sticky", top: 20 }}>
            {c.offer && <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 14 }}>{c.offer}</div>}
            <LeadForm
              apiKey={co.publicKey}
              slug={page.slug}
              questions={questions}
              cta={c.cta || "Submit"}
              thanks={c.thanks || "Dhonnobad! Amra shighroi jogajog korbo."}
              color={main}
              pixel={!!pixel}
              privacyUrl={co.privacyPolicyUrl}
            />
          </div>
        </div>
        {!!c.faq?.length && (
          <div style={{ marginTop: 44 }}>
            <h2 style={{ fontSize: 22 }}>Proshno-uttor</h2>
            {c.faq.map((f, i) => (
              <details key={i} style={{ background: "#13161b", border: "1px solid #262b34", borderRadius: 10, padding: "12px 16px", margin: "8px 0" }}>
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>{f.q}</summary>
                <p style={{ color: "#b8bfcb", margin: "8px 0 0" }}>{f.a}</p>
              </details>
            ))}
          </div>
        )}
        <div style={{ marginTop: 40, fontSize: 12, color: "#8b93a1" }}>
          © {co.name}
          {co.privacyPolicyUrl ? <> · <a href={co.privacyPolicyUrl} style={{ color: "#8b93a1" }}>Privacy</a></> : null}
        </div>
      </div>
    </div>
  );
}
