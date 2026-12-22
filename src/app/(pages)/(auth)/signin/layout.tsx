import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in · Cobot Control",
};

export default function SignInLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
