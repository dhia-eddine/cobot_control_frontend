import AppFrame from "@/components/shell/AppFrame";

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AppFrame>{children}</AppFrame>;
}
