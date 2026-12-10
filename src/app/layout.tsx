import type { Metadata } from "next";
import "./globals.css";
import { AppDataProvider } from "@/context/AppDataContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "IBPR & Personel Mapping | KAI Monitoring",
  description:
    "Integrasi Mapping IBPR (JPL, Stasiun, Rumah Istirahat, Jalur Rel) & Manajemen Personel (PJL, PPKA, Petugas Langsir) dengan Live Sync Google Sheets",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased">
        <AppDataProvider>
          <AppShell>{children}</AppShell>
        </AppDataProvider>
      </body>
    </html>
  );
}
