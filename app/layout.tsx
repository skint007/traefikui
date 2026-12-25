import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TraefikUI",
  description: "Self-hosted web UI for managing Traefik reverse proxy configuration",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
