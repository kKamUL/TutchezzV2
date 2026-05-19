import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chess AI Coach",
  description: "Next.js + FastAPI Chess App",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-slate-900 text-slate-100 dark:bg-slate-900 dark:text-slate-100">{children}</body>
    </html>
  );
}
