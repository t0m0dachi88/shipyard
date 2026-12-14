import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Shipyard — Self-Hosted Deployment Engine",
  description:
    "Self-hosted frontend deployment platform powered by isolated Docker build containers, MinIO S3 storage, and real-time Redis log streaming.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html className="dark" lang="en">
      <body className={`${inter.className} antialiased bg-zinc-950 text-zinc-100 selection:bg-cyan-500/30 selection:text-cyan-200`}>
        {children}
      </body>
    </html>
  );
}
