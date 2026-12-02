"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Footer } from "./Footer";
import { GraphCanvas } from "./GraphCanvas";
import { Header } from "./Header";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/grapheway";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLanding =
    pathname === "/" || pathname === basePath || pathname === `${basePath}/`;

  useEffect(() => {
    document.body.classList.toggle("gw-landing-body", isLanding);
    document.documentElement.classList.toggle("gw-landing-html", isLanding);
    return () => {
      document.body.classList.remove("gw-landing-body");
      document.documentElement.classList.remove("gw-landing-html");
    };
  }, [isLanding]);

  if (isLanding) return <>{children}</>;

  return (
    <>
      <div className="grain-overlay" aria-hidden="true" />
      <GraphCanvas />
      <Header />
      <main className="main">{children}</main>
      <Footer />
    </>
  );
}
