import Link from "next/link";
import articles from "@/data/articles.json";
import { PROJECT_CONFIG } from "@/config";
import { canonical, pageMetadata } from "@/lib/seo";
import { ArrowUpRight } from "@/components/sub/Arrow";

export const metadata = pageMetadata({
  title: `Writing | ${PROJECT_CONFIG.brand.name}`,
  description:
    "Practical writing on agent readiness, MCP, AI search and the live knowledge graph for websites.",
  path: "/blog/",
  imageAlt: "Grapheway writing",
});

const blogLd = {
  "@context": "https://schema.org",
  "@type": "Blog",
  name: `Writing | ${PROJECT_CONFIG.brand.name}`,
  url: canonical("/blog/"),
  blogPost: articles.map((article) => ({
    "@type": "BlogPosting",
    headline: article.title,
    description: article.description,
    datePublished: article.date,
    url: canonical(`/blog/${article.slug}/`),
  })),
};

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export default function BlogIndex() {
  return (
    <section className="gw-sub">
      <div className="gw-wrap">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(blogLd) }}
        />

        <header className="gw-sub__hero">
          <span className="gw-kicker">Writing</span>
          <h1 className="gw-sub__title">
            Notes on the <em>agentic</em> web
          </h1>
          <p className="gw-sub__lede">
            Practical guides for making a website readable and useful to AI
            agents. No hype, no fake numbers.
          </p>
        </header>

        <div className="gw-list">
          {articles.map((article) => (
            <Link
              key={article.slug}
              href={`/blog/${article.slug}`}
              className="gw-list__row"
            >
              <div className="gw-list__meta">
                <span>{formatDate(article.date)}</span>
                <span>{article.readingTime}</span>
              </div>
              <div>
                <h2 className="gw-list__title">{article.title}</h2>
                <p className="gw-list__desc">{article.description}</p>
                <div className="gw-list__foot">
                  {article.tags.map((tag) => (
                    <span key={tag} className="gw-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              <span className="gw-list__arrow">
                <ArrowUpRight size={15} />
              </span>
            </Link>
          ))}
        </div>

        <div className="gw-cta">
          <div>
            <h2>Want the setup instead of the theory?</h2>
            <p>
              Copy the agent prompt or run the quickstart. Both are on the docs
              page.
            </p>
          </div>
          <div className="gw-cta__side">
            <div className="gw-cta__commands">
              <code>npx -y grapheway@latest init</code>
            </div>
            <div className="gw-cta__links">
              <Link href="/setup" className="gw-textlink">
                Agent setup
                <ArrowUpRight />
              </Link>
              <Link href="/docs" className="gw-textlink">
                Docs
                <ArrowUpRight />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
