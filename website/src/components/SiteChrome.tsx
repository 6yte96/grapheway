"use client";

import { usePathname } from "next/navigation";
import { landingFontVars } from "@/lib/landing-fonts";
import { LandingFooter } from "./landing/LandingFooter";
import { LandingNav } from "./landing/LandingNav";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/grapheway";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const selfShelled =
    pathname === "/" ||
    pathname === basePath ||
    pathname === `${basePath}/` ||
    pathname === "/docs" ||
    pathname === "/docs/" ||
    pathname === `${basePath}/docs` ||
    pathname === `${basePath}/docs/`;

  if (selfShelled) return <>{children}</>;

  return (
    <div className={`${landingFontVars} gw-page gw-subpage`}>
      <LandingNav home={false} />
      <main id="main" className="gw-subpage__main">
        {children}
      </main>
      <LandingFooter home={false} />
    </div>
  );
}
