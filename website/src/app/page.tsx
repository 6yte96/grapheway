import { landingFontVars } from "@/lib/landing-fonts";
import { Agents } from "@/components/landing/Agents";
import { Clients } from "@/components/landing/Clients";
import { Close } from "@/components/landing/Close";
import { Hero } from "@/components/landing/Hero";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNav } from "@/components/landing/LandingNav";
import { SampleRun } from "@/components/landing/SampleRun";
import { Shift } from "@/components/landing/Shift";
import { Surface } from "@/components/landing/Surface";

/**
 * The landing surface is its own night edition. Subpages keep the reader's
 * theme; this page is a fixed art direction.
 *
 * Reader order: what it is, why it matters, how it runs, what is inside,
 * how to hand it to an agent, then the one action.
 */
export default function LandingPage() {
  return (
    <div className={`${landingFontVars} gw-page`}>
      <LandingNav />
      <main id="main" tabIndex={-1}>
        <Hero />
        <SampleRun />
        <Clients />
        <Shift />
        <Surface />
        <Agents />
        <Close />
      </main>
      <LandingFooter />
    </div>
  );
}
