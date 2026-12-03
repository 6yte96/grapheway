import { readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { marked } from "marked";
import articles from "@/data/articles.json";
import { canonical, OG_IMAGE, pageMetadata } from "@/lib/seo";
import { ArrowUpRight } from "@/components/sub/Arrow";

export const dynamicParams = false;

export function generateStaticParams() {
  return articles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = articles.find((item) => item.slug === slug);
  if (!article) return { title: "Article" };
  return pageMetadata({
    title: `${article.title} | grapheway`,
    description: article.description,
    path: `/blog/${article.slug}/`,
    imageAlt: article.title,
  });
}

/**
 * Markdown already gives us safe static HTML. This only adds keyboard access
 * to the two regions that can scroll on a phone: code blocks and tables.
 */
function enhanceArticleHtml(html: string) {
  return html
    .replace(/<pre>/g, '<pre tabindex="0">')
    .replace(
      /<table>/g,
      '<div class="gw-tablewrap" tabindex="0" role="region" aria-label="Data table"><table>',
    )
    .replace(/<\/table>/g, "</table></div>");
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = articles.find((item) => item.slug === slug);
  if (!article) notFound();

  const source = readFileSync(
    join(process.cwd(), "..", "docs", "articles", article.file),
    "utf-8",
  );
  const markdown = source.replace(/^# .+\r?\n/, "").trim();
  const html = enhanceArticleHtml(
    await marked.parse(markdown, { gfm: true }),
  );
  const url = canonical(`/blog/${article.slug}/`);
  const date = new Date(article.date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  const articleLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    datePublished: article.date,
    dateModified: article.date,
    mainEntityOfPage: url,
    image: OG_IMAGE,
    keywords: article.tags.join(", "),
    author: {
      "@type": "Person",
      name: "6yte96",
      url: "https://github.com/6yte96",
    },
    publisher: {
      "@type": "Organization",
      name: "Grapheway",
      url: "https://grapheway.6yte96.me/",
    },
  };

  return (
    <article className="gw-sub gw-article">
      <div className="gw-wrap gw-article__wrap">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }}
        />

        <Link href="/blog" className="gw-textlink">
          All writing
        </Link>

        <header className="gw-article__head">
          <span className="gw-kicker">Writing</span>
          <h1 className="gw-article__title">{article.title}</h1>
          <p className="gw-article__deck">{article.description}</p>
          <div className="gw-article__meta">
            <span>{date}</span>
            <span>{article.readingTime}</span>
            {article.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </header>

        <div
          className="gw-article__body"
          dangerouslySetInnerHTML={{ __html: html }}
        />

        <div className="gw-cta">
          <div>
            <h2>Run it on your site.</h2>
            <p>
              Audit any public site, then mount the agent surface in one
              command. No account, no API key, no paid crawler.
            </p>
          </div>
          <div className="gw-cta__side">
            <div className="gw-cta__commands">
              <code>npx -y grapheway@latest audit https://your.site</code>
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

        <p className="gw-sub__note">
          Written by 6yte96, the maintainer of grapheway.{" "}
          <Link href="/blog">More writing</Link> /{" "}
          <Link href="/docs">Docs</Link> /{" "}
          <Link href="/readiness">Agent Readiness Index</Link>
        </p>
      </div>
    </article>
  );
}
