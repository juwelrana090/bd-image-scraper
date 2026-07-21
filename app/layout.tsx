import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "🇧🇩 BD Image Scraper" };

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#0d1117] text-[#c9d1d9] overflow-hidden">
        {children}
      </body>
    </html>
  );
}
