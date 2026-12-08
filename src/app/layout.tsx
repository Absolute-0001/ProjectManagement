import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PlanForge PM — Collaborative Gantt & Project Management Suite",
  description:
    "No-login collaborative project management workspace with interactive Gantt charts, ProjectLibre (.pod/.xml) & Excel (.xlsx) import/export, Critical Path, RBS, Resource & Cost Optimization, and PDF Project Plans.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
