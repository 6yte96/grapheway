import Link from "next/link";
import { PROJECT_CONFIG } from "@/config";
import { CommandBox } from "@/components/landing/CommandBox";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Grapheway docs",
  description:
    "Make any website readable by AI agents in one command. Quickstart for Next.js, Express, Hono, static hosts, stdio MCP and the hosted MCP demo.",
  path: "/docs/",
  imageAlt: "Grapheway documentation",
});

const faq = [
  {
    q: "How do I make my website readable by AI agents?",
    a: "Run npx grapheway init in your project. It detects Next.js, Express, Hono or a static host, writes grapheway.config.ts and mounts the agent surface. That includes discovery, a typed knowledge graph, an agent API and an open MCP endpoint.",
  },
  {
    q: "What is an MCP server for a website?",
    a: "An MCP server exposes a site's content and actions as native tools to AI clients such as Claude Desktop, Cursor and VS Code. Grapheway provides graph tools, your own actions and pages as markdown resources.",
  },
  {
    q: "Does the site owner have to opt in?",
    a: "No. npx grapheway probe <url> converts any public site into the same graph locally, respecting robots.txt and staying within the site's own origin. The opt in runtime makes the surface permanent and live.",
  },
  {
    q: "Is grapheway free?",
    a: "Yes. The protocol and runtime are GPLv3, with no account, no API key and no paid crawler. The hosted demo is rate limited but free.",
  },
  {
    q: "How is grapheway different from llms.txt?",
    a: "llms.txt is a static snapshot that someone maintains by hand. Grapheway is a live graph with typed nodes and edges, search, auditable paths, actions, realtime updates over SSE and MCP tools that agents can call.",
  },
];

const faqLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
};

function Code({ children }: { children: string }) {
  return (
    <div className="gw-docs__code">
      <pre tabIndex={0}>
        <code>{children}</code>
      </pre>
    </div>
  );
}

const routes = [
  {
    path: "/.well-known/agent",
    text: "Discovery, capabilities and endpoints.",
  },
  {
    path: "/graph/v1",
    text: "Nodes, edges, search, auditable paths and SSE updates.",
  },
  {
    path: "/agent",
    text: "Manifest, curated sections and declared actions.",
  },
  {
    path: "/agent/action",
    text: "Run an action over HTTP with the same implementation as MCP.",
  },
  {
    path: "/mcp",
    text: "Streamable HTTP MCP with graph tools, actions and markdown resources.",
  },
  {
    path: "/graph",
    text: "Human viewer for the same live graph.",
  },
];

const toc = [
  { id: "quickstart", label: "Quickstart" },
  { id: "agent", label: "Connect an agent" },
  { id: "routes", label: "Routes" },
  { id: "next", label: "Next.js App Router" },
  { id: "faq", label: "FAQ" },
];

export default function DocsPage() {
  return (
    <div className="gw-docs">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />

      <header className="gw-docs__hero">
        <span className="gw-kicker">Documentation</span>
        <h1 className="gw-docs__title">
          Make any website readable <em>by agents.</em>
        </h1>
        <p className="gw-docs__lede">
          One command mounts the surface. One command probes a site that has not
          opted in. One URL uses the hosted demo.
        </p>
        <div className="gw-docs__herocmd">
          <CommandBox
            command="npx grapheway init"
            hint="Detects your framework, writes one config and mounts the surface."
            label="Copy the install command"
          />
        </div>
      </header>

      <div className="gw-docs__layout">
        <aside className="gw-docs__toc">
          <span className="gw-label">On this page</span>
          <nav aria-label="On this page">
            {toc.map((item) => (
              <a key={item.id} href={`#${item.id}`}>
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        <div className="gw-docs__content">
          <section className="gw-docs__section" id="quickstart">
            <h2>Quickstart</h2>
            <p>
              Run the command in your project. It detects the framework and
              writes the config.
            </p>
            <Code>{`npx grapheway init
# detects Next.js, Express, Hono or static hosts
# writes the config and mounts the surface

npx grapheway init --url https://your-site.com
# builds a real config from a live probe

npx grapheway audit https://your-site.com
# 0 to 100 readiness score and exact gaps

npx grapheway badge --url https://your-site.com --out badge.svg --md
# embeddable SVG badge for your README`}</Code>
          </section>

          <section className="gw-docs__section" id="agent">
            <h2>Connect an agent</h2>
            <p>
              Local clients can launch a stdio server. Hosted clients can use
              the remote demo. Both expose the same graph tools and actions.
            </p>
            <Code>{`# stdio, no hosting and no port
npx grapheway mcp --probe https://expressjs.com

# print the exact client snippet
npx grapheway mcp-config --stdio --probe https://expressjs.com

# hosted demo, swap the url for any public site
https://grapheway-mcp.usmani3923.workers.dev/mcp?url=https://expressjs.com`}</Code>
          </section>

          <section className="gw-docs__section" id="routes">
            <h2>Routes</h2>
            <p>Every mounted site exposes the same surface.</p>
            <div className="gw-docs__tablewrap" tabIndex={0} role="region" aria-label="Routes table">
              <table className="gw-docs__table">
                <thead>
                  <tr>
                    <th scope="col">Route</th>
                    <th scope="col">What agents get</th>
                  </tr>
                </thead>
                <tbody>
                  {routes.map((route) => (
                    <tr key={route.path}>
                      <td>
                        <code>{route.path}</code>
                      </td>
                      <td>{route.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="gw-docs__section" id="next">
            <h2>Next.js App Router</h2>
            <p>
              grapheway init writes middleware.ts and one route handler. The
              middleware rewrites the agent surface to the handler and preserves
              the original path in a header.
            </p>
            <Code>{`// middleware.ts
import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const url = request.nextUrl.clone();
  url.pathname = "/api/grapheway";
  const headers = new Headers(request.headers);
  headers.set("x-grapheway-path", pathname);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = {
  matcher: ["/.well-known/agent", "/graph", "/graph/:path*", "/agent", "/agent/:path*", "/mcp"],
};`}</Code>
          </section>

          <section className="gw-docs__section" id="faq">
            <h2>FAQ</h2>
            <div className="gw-docs__faq">
              {faq.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </div>

      <section className="gw-docs__cta">
        <h2>Ready to see what agents see?</h2>
        <p>
          Audit any site, then mount the surface in one command. No account, no
          key and no paid crawler.
        </p>
        <CommandBox
          command="npx grapheway audit https://your-site.com"
          label="Copy the audit command"
        />
        <div className="gw-docs__links">
          <Link href="/readiness">Readiness index</Link>
          <Link href="/adopters">Live index</Link>
          <a
            href={PROJECT_CONFIG.links.github}
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          <a
            href={PROJECT_CONFIG.links.npm ?? "#"}
            target="_blank"
            rel="noopener noreferrer"
          >
            npm
          </a>
        </div>
      </section>
    </div>
  );
}
