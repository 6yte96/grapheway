import Link from "next/link";
import { PROJECT_CONFIG } from "@/config";
import { releases } from "@/data/releases";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: `Release notes · ${PROJECT_CONFIG.brand.name}`,
  description:
    "What changed in grapheway, newest first. Honest probe failures, the verified hosted demo, production controls and the full release history.",
  path: "/releases/",
  imageAlt: "Grapheway release notes",
});

export default function ReleasesPage() {
  return (
    <section className="projects-section" style={{ paddingTop: "2rem" }}>
      <h1 className="sr-only">Release notes</h1>
      <div className="section-header">
        <div className="section-header-left">
          <p className="readiness-eyebrow">RELEASE NOTES</p>
          <h2 className="section-title">What changed, newest first</h2>
          <p className="section-description">
            Every release is small, documented and shipped from main. Follow the
            feed or read the full history on GitHub.
          </p>
        </div>
        <a
          href="https://github.com/6yte96/grapheway/releases.atom"
          target="_blank"
          rel="noopener noreferrer"
          className="support-btn"
        >
          <i className="fas fa-rss" aria-hidden="true" />
          <span>RSS feed</span>
        </a>
      </div>

      <div className="editorial-chronicle-list" style={{ marginTop: "1.5rem" }}>
        {releases.map((release) => (
          <article key={release.version} className="editorial-chronicle-card">
            <div className="chronicle-header">
              <div className="chronicle-title-row">
                <span className="postcard-tag boxed tilt-up chronicle-layer-tag">
                  {release.tag}
                </span>
                <h3 className="chronicle-role">
                  {release.version} · {release.title}
                </h3>
              </div>
              <span className="readiness-url">{release.date}</span>
            </div>
            <div className="chronicle-body">
              <p className="chronicle-text">{release.summary}</p>
              <ul className="readiness-release-list">
                {release.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <a
                href={release.href}
                target="_blank"
                rel="noopener noreferrer"
                className="readiness-link"
              >
                Full release notes →
              </a>
            </div>
          </article>
        ))}
      </div>

      <div className="readiness-cta">
        <div>
          <strong>Get the latest release.</strong>
          <p>
            One command, no account, no API key. Works with Next.js, Express,
            Hono, Node, static hosts, Cloudflare Workers, Deno and Bun.
          </p>
        </div>
        <div className="readiness-commands">
          <code>npx -y grapheway@latest init</code>
          <code>npx -y grapheway@latest audit https://your.site</code>
          <Link href="/docs" className="readiness-link">
            Read the docs →
          </Link>
        </div>
      </div>

      <p className="readiness-method">
        Full history:{" "}
        <Link href={PROJECT_CONFIG.links.github + "/releases"}>GitHub releases</Link>{" "}
        · <Link href="/readiness">Agent Readiness Index</Link> ·{" "}
        <Link href="/adopters">Adoption index</Link>
      </p>
    </section>
  );
}
