import Link from "next/link";
import { Mark } from "./Mark";
import { OfflineNotice } from "./OfflineNotice";
import { footer, site } from "./content";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/grapheway";

export function LandingFooter({ home = true }: { home?: boolean }) {
  const year = new Date().getFullYear();

  return (
    <footer className="gw-footer">
      <div className="gw-wrap">
        <div className="gw-footer__top">
          <div className="gw-footer__brand">
            <Link href="/" className="gw-brand">
              <Mark size={24} />
              <span className="gw-brand__name">grapheway</span>
              <span className="gw-sr-only"> home</span>
            </Link>
            <p>{footer.tagline}</p>
            <span className="gw-footer__version">
              {site.version} / {site.status.toLowerCase()}
            </span>
          </div>

          <div className="gw-footer__columns">
            {footer.columns.map((column) => (
              <div className="gw-footer__col" key={column.title}>
                <h3>{column.title}</h3>
                <ul>
                  {column.links.map((link) => {
                    const isExternal = "external" in link && link.external;
                    return isExternal ? (
                      <li key={link.href}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {link.label}
                        </a>
                      </li>
                    ) : !home && link.href.startsWith("#") ? (
                      <li key={link.href}>
                        <a href={`${basePath}/${link.href}`}>{link.label}</a>
                      </li>
                    ) : (
                      <li key={link.href}>
                        <Link href={link.href}>{link.label}</Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="gw-footer__bottom">
          <p>
            &copy; {year} grapheway contributors. {site.license} License.
          </p>
          <div className="gw-footer__meta">
            <a href={`${basePath}/llms.txt`}>llms.txt</a>
            <a href={`${basePath}/agents.json`}>agents.json</a>
            <a href={`${basePath}/version.json`}>version.json</a>
            <a href={site.github} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
          </div>
        </div>

        <OfflineNotice />
      </div>
    </footer>
  );
}
