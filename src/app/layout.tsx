import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SiteLift — Local Bad-Website Radar",
  description:
    "Scan local businesses on a map, detect outdated or missing websites, and email yourself complete lead dossiers to rebuild and pitch.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
