import Link from "next/link";
import { notFound } from "next/navigation";
import data from "@/data/agent-readiness.json";
import { PROJECT_CONFIG } from "@/config";
import { canonical, pageMetadata } from "@/lib/seo";
import { ArrowUpRight } from "@/components/sub/Arrow";

export const dynamicParams = false;

export function generateStaticParams() {
  return data.results.map((site) => ({ slug: site.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = data.results.find((item) => item.slug === slug);
  if (!site) return { title: "Agent readiness report" };
  return pageMetadata({
    title: `${site.name} agent readiness ${site.score}/100 (${site.grade})`,
    description: `Public agent-readiness audit of ${site.url}. Score ${site.score}/100, grade ${site.grade}, ${site.gaps.length} gaps. Run the same audit with grapheway.`,
    path: `/readiness/${site.slug}/`,
    imageAlt: `${site.name} agent readiness report`,
  });
}

export default async function ReadinessReport({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const site = data.results.find((item) => item.slug === slug);
  if (!site) notFound();

  const checks = site.checks;
  const passed = checks.filter((c) => c.ok).length;
  const audited = new Date(data.updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: `${site.name} agent readiness ${site.score}/100`,
    description: `Public agent-readiness audit of ${site.url}. Score ${site.score}/100, grade ${site.grade}, ${site.gaps.length} gaps.`,
    datePublished: data.updatedAt,
    dateModified: data.updatedAt,
    mainEntityOfPage: canonical(`/readiness/${site.slug}/`),
    author: {
      "@type": "Organization",
      name: "Grapheway",
      url: "https://grapheway.6yte96.me/",
    },
  };

  return (
    <section className="gw-sub">
      <div className="gw-wrap">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }}
        />

        <header className="gw-sub__hero">
          <div className="gw-sub__hero-top">
            <span className="gw-kicker">Agent readiness report</span>
            <span className="gw-sub__live">
              <span className="gw-sub__live-dot" aria-hidden="true" />
              Public audit
            </span>
          </div>
          <h1 className="gw-sub__title">{site.name}</h1>
          <p className="gw-sub__lede">
            {site.url} audited {audited}. Every check below reads public
            endpoints only.
          </p>
          <div className="gw-sub__actions">
            <Link href="/readiness" className="gw-textlink">
              All reports
              <ArrowUpRight />
            </Link>
          </div>
        </header>

        <div className="gw-report">
          <div className="gw-report__score">
            <span className="gw-sub__stat-label">Score</span>
            <strong>{site.score}</strong>
            <span className="gw-report__score-note">
              out of 100, grade {site.grade}
            </span>
            <span className="gw-report__score-note">
              {passed}/{checks.length} checks passed
            </span>
          </div>
          <div className="gw-report__gaps">
            <span className="gw-sub__stat-label">What agents cannot do</span>
            {site.gaps.length ? (
              <ul>
                {site.gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
            ) : (
              <p>No gaps found. This site is fully agent-ready.</p>
            )}
          </div>
        </div>

        <div className="gw-sub__section">
          <div className="gw-sub__section-head">
            <h2 className="gw-sub__section-title">Every check</h2>
            <span className="gw-sub__section-note">
              {passed} pass / {checks.length - passed} gap
            </span>
          </div>

          <div className="gw-tablewrap">
            <table className="gw-table gw-table--checks">
              <thead>
                <tr>
                  <th>Check</th>
                  <th>Status</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((check) => (
                  <tr key={check.id}>
                    <td>{check.label}</td>
                    <td>
                      <span className={check.ok ? "gw-pass" : "gw-fail"}>
                        {check.ok ? "pass" : "gap"}
                      </span>
                    </td>
                    <td className="gw-table__detail">
                      {check.detail ?? "none"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="gw-cta">
          <div>
            <h2>Make {site.name.split(" ")[0]} agent-ready in one command.</h2>
            <p>
              The audit gives you the list. The runtime gives you the surface.
              No scraping, no API key, zero dependencies.
            </p>
          </div>
          <div className="gw-cta__side">
            <div className="gw-cta__commands">
              <code>npx grapheway init --url {site.url}</code>
              <code>npx grapheway audit {site.url}</code>
              <code>npx grapheway badge --url {site.url}</code>
            </div>
            <div className="gw-cta__links">
              <Link href="/docs" className="gw-textlink">
                Read the docs
                <ArrowUpRight />
              </Link>
              <a
                href={`https://github.com/6yte96/grapheway/issues/new?template=adopt.yml&title=${encodeURIComponent(`[re-audit] ${site.name}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="gw-textlink"
              >
                Request a re-audit
                <ArrowUpRight />
              </a>
            </div>
          </div>
        </div>

        <p className="gw-sub__note">
          Public endpoints only. No visitor data. A low score measures missing
          agent-native endpoints, not site quality.{" "}
          <Link href="/adopters">Adoption index</Link> /{" "}
          <Link href={PROJECT_CONFIG.links.github}>GitHub</Link>
        </p>
      </div>
    </section>
  );
}
