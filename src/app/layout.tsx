import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cobot Control",
  description: "Cobot control frontend",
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
