import { AgentSetup } from "@/components/AgentSetup";
import { PROJECT_CONFIG } from "@/config";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: `Agent setup | ${PROJECT_CONFIG.brand.name}`,
  description:
    "Copy a prompt into Claude, Cursor, Codex or any coding agent to set up grapheway on your website, verify the agent surface and run the audit.",
  path: "/setup/",
  imageAlt: "Grapheway agent setup prompt",
});

export default function SetupPage() {
  const { agentSetup } = PROJECT_CONFIG;

  return (
    <section className="gw-sub">
      <div className="gw-wrap">
        <header className="gw-sub__hero">
          <span className="gw-kicker">Agent setup</span>
          <h1 className="gw-sub__title">{agentSetup.title}</h1>
          <p className="gw-sub__lede">{agentSetup.subtitle}</p>
          <div className="gw-sub__meta">
            <span>One prompt</span>
            <span>Any coding agent</span>
            <span>No account</span>
          </div>
        </header>

        <AgentSetup />
      </div>
    </section>
  );
}
