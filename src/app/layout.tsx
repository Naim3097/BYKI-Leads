import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BYKI Leads · Workshop CRM",
  description: "Lead management for BYKI workshop partners",
  icons: { icon: "/brand/byki-logo.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
