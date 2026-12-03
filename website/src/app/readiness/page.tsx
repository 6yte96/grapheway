import Link from "next/link";
import data from "@/data/agent-readiness.json";
import { PROJECT_CONFIG } from "@/config";
import { canonical, pageMetadata } from "@/lib/seo";
import { ArrowUpRight } from "@/components/sub/Arrow";

const datasetLd = {
  "@context": "https://schema.org",
  "@type": "Dataset",
  name: "Agent Readiness Index",
  description:
    "A public audit of the documentation sites AI agents read most, scored for discovery, knowledge graph, MCP, robots policy and structured data.",
  url: canonical("/readiness/"),
  dateModified: data.updatedAt,
  creator: {
    "@type": "Organization",
    name: "Grapheway",
    url: "https://grapheway.6yte96.me/",
  },
  license: "https://www.gnu.org/licenses/gpl-3.0.html",
};

export const metadata = pageMetadata({
  title: `Agent Readiness Index | ${PROJECT_CONFIG.brand.name}`,
  description:
    "A live public audit of the documentation sites AI agents read most. Scores, grades and the exact gaps, with no visitor data.",
  path: "/readiness/",
  imageAlt: "The Grapheway Agent Readiness Index",
});

export default function ReadinessPage() {
  const results = data.results;
  const top = results.slice(0, 10);
  const updated = new Date(data.updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <section className="gw-sub">
      <div className="gw-wrap">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetLd) }}
        />

        <header className="gw-sub__hero gw-sub__hero--wide">
          <div className="gw-sub__hero-top">
            <span className="gw-kicker">Agent readiness</span>
            <span className="gw-sub__live">
              <span className="gw-sub__live-dot" aria-hidden="true" />
              Live audit
            </span>
          </div>
          <h1 className="gw-sub__title">
            The <em>Agent Readiness</em> Index
          </h1>
          <p className="gw-sub__lede">
            We audited {data.total} of the documentation sites agents read most.
            The average is {data.average}/100. {data.passing} scored B or better.
          </p>
          <div className="gw-sub__meta">
            <span>Public endpoints only</span>
            <span>No visitor data</span>
            <span>Audited {updated}</span>
          </div>
        </header>

        <div className="gw-sub__stats">
          <div className="gw-sub__stat">
            <span className="gw-sub__stat-label">Average score</span>
            <strong className="gw-sub__stat-value">{data.average}</strong>
            <span className="gw-sub__stat-note">out of 100</span>
          </div>
          <div className="gw-sub__stat">
            <span className="gw-sub__stat-label">At B or better</span>
            <strong className="gw-sub__stat-value">{data.passing}</strong>
            <span className="gw-sub__stat-note">of {data.total} sites</span>
          </div>
          <div className="gw-sub__stat">
            <span className="gw-sub__stat-label">Most common gap</span>
            <strong className="gw-sub__stat-value gw-sub__stat-value--text">
              {results[0]?.gaps[0] ?? "discovery card"}
            </strong>
            <span className="gw-sub__stat-note">
              present on almost no site
            </span>
          </div>
        </div>

        <div className="gw-tablewrap">
          <table className="gw-table gw-table--scores">
            <thead>
              <tr>
                <th>#</th>
                <th>Site</th>
                <th>Score</th>
                <th>Grade</th>
                <th>Gaps</th>
                <th>Report</th>
              </tr>
            </thead>
            <tbody>
              {top.map((site, idx) => (
                <tr key={site.slug}>
                  <td className="gw-table__num">{idx + 1}</td>
                  <td>
                    <span className="gw-table__site">
                      <strong>{site.name}</strong>
                      <span className="gw-table__url">{site.url}</span>
                    </span>
                  </td>
                  <td>
                    <span className="gw-table__score">
                      {site.score}/100
                    </span>
                  </td>
                  <td>
                    <span
                      className={`gw-grade gw-grade--${site.grade.toLowerCase()}`}
                    >
                      {site.grade}
                    </span>
                  </td>
                  <td>{site.gaps.length}</td>
                  <td>
                    <Link
                      href={`/readiness/${site.slug}`}
                      className="gw-textlink"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="gw-cta">
          <div>
            <h2>Your site is not on the list.</h2>
            <p>
              Run the same audit locally, then mount the surface in one command.
              The report gives you the exact gaps.
            </p>
          </div>
          <div className="gw-cta__side">
            <div className="gw-cta__commands">
              <code>
                npx grapheway audit{" "}
                {PROJECT_CONFIG.meta.url.replace(/\/$/, "")}
              </code>
              <code>
                npx grapheway init --url{" "}
                {PROJECT_CONFIG.meta.url.replace(/\/$/, "")}
              </code>
              <code>npx grapheway badge --url https://your.site</code>
            </div>
            <div className="gw-cta__links">
              <Link href="/adopters" className="gw-textlink">
                Adoption index
                <ArrowUpRight />
              </Link>
            </div>
          </div>
        </div>

        <p className="gw-sub__note">
          Methodology: a live public endpoint audit of discovery, graph, /agent,
          MCP, robots.txt AI policy, llms.txt, agents.json, JSON-LD and sitemap.
          A low score measures missing agent-native endpoints, not site quality.
          No visitor data is collected.{" "}
          <Link href="/adopters">See the adoption index</Link>
        </p>
      </div>
    </section>
  );
}
