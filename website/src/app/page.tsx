import "./landing.css";
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import { Agents } from "@/components/landing/Agents";
import { Clients } from "@/components/landing/Clients";
import { Close } from "@/components/landing/Close";
import { Demo } from "@/components/landing/Demo";
import { Hero } from "@/components/landing/Hero";
import { AgentConsole } from "@/components/landing/AgentConsole";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNav } from "@/components/landing/LandingNav";
import { Shift } from "@/components/landing/Shift";
import { Surface } from "@/components/landing/Surface";

const instrumentSans = Instrument_Sans({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-landing",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-code",
  display: "swap",
});

/**
 * The landing surface is its own night edition. Subpages keep the reader's
 * theme; this page is a fixed art direction.
 *
 * Reader order: what it is, why it matters, how it runs, what is inside,
 * how to hand it to an agent, then the one action.
 */
export default function LandingPage() {
  return (
    <div
      className={`${instrumentSans.variable} ${instrumentSerif.variable} ${jetBrainsMono.variable} gw-page`}
    >
      <LandingNav />
      <main id="main" tabIndex={-1}>
        <Hero />
        <Clients />
        <Shift />
        <section id="how" className="gw-section gw-how">
          <div className="gw-wrap">
            <AgentConsole />
          </div>
        </section>
        <Demo />
        <Surface />
        <Agents />
        <Close />
      </main>
      <LandingFooter />
    </div>
  );
}
