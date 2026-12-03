import "./docs.css";
import { landingFontVars } from "@/lib/landing-fonts";
import { LandingNav } from "@/components/landing/LandingNav";
import { LandingFooter } from "@/components/landing/LandingFooter";

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${landingFontVars} gw-page gw-docs-page`}>
      <LandingNav home={false} />
      <main id="main">{children}</main>
      <LandingFooter home={false} />
    </div>
  );
}
