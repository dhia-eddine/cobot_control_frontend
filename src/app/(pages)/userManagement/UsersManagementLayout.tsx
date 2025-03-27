import type { Metadata } from "next";
import SideNav from "@/components/side-nav"; // Ensure the path is correct
import Header from "@/components/header"; // Ensure the path is correct
import HeaderMobile from "@/components/header-mobile"; // Ensure the path is correct
import MarginWidthWrapper from "@/components/margin-width-wrapper"; // Ensure the path is correct
import PageWrapper from "@/components/page-wrapper"; // Ensure the path is correct

export const metadata: Metadata = {
  title: "Users Management",
  description: "Manage users in the application.",
};

export default function UsersManagementLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <div className="flex">
          <SideNav />
          <main className="flex-1">
            <MarginWidthWrapper>
              <Header />
              <HeaderMobile />
              <PageWrapper>{children}</PageWrapper>
            </MarginWidthWrapper>
          </main>
        </div>
      </body>
    </html>
  );
}
