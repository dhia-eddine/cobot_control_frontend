import type { Metadata } from "next";
import SideNav from "@/components/side-nav";
import Header from "@/components/header";
import HeaderMobile from "@/components/header-mobile";
import MarginWidthWrapper from "@/components/margin-width-wrapper";
import PageWrapper from "@/components/page-wrapper";
import Footer from "@/components/footer";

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
              <Footer />
            </MarginWidthWrapper>
          </main>
        </div>
      </body>
    </html>
  );
}
