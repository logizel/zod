import { GeistSans } from "geist/font/sans";

import AppShell from "@/components/shell/AppShell";

import "./globals.css";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable}`}>
      <body className="min-h-screen bg-background font-sans">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
