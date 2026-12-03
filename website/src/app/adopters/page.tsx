import { LiveIndex } from "@/components/LiveIndex";
import { PROJECT_CONFIG } from "@/config";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: `Agent-Ready Index | ${PROJECT_CONFIG.brand.name}`,
  description:
    "Public sites that publish a machine-readable agent surface. Knowledge graphs, llms.txt, agent cards and MCP endpoints, read from a self-submitted registry.",
  path: "/adopters/",
  imageAlt: "The Grapheway Agent-Ready Index",
});

export default function AdoptersPage() {
  const { liveIndex } = PROJECT_CONFIG;

  return (
    <section className="gw-sub">
      <div className="gw-wrap">
        <header className="gw-sub__hero gw-sub__hero--wide">
          <div className="gw-sub__hero-top">
            <span className="gw-kicker">Live index</span>
            <span className="gw-sub__live">
              <span className="gw-sub__live-dot" aria-hidden="true" />
              Live
            </span>
          </div>
          <h1 className="gw-sub__title">{liveIndex.title}</h1>
          <p className="gw-sub__lede">{liveIndex.subtitle}</p>
        </header>

        <LiveIndex />
      </div>
    </section>
  );
}
