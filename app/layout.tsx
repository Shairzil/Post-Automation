import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "haeli-x Marketing Agent",
  description: "AI marketing agents for Facebook, Instagram and LinkedIn",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body>{children}</body>
    </html>
  );
}
