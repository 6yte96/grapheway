import Link from "next/link";
import { ArrowUpRight } from "@/components/sub/Arrow";

export const metadata = {
  title: "Page not found | grapheway",
};

export default function NotFound() {
  return (
    <section className="gw-sub gw-404">
      <div className="gw-wrap">
        <span className="gw-kicker">404</span>
        <h1>This path is not on the graph.</h1>
        <p>
          The page you asked for does not exist. Start from the landing page,
          read the docs, or open the readiness index.
        </p>
        <div className="gw-sub__actions">
          <Link href="/" className="gw-btn gw-btn--accent">
            Back to home
          </Link>
          <Link href="/docs" className="gw-textlink">
            Docs
            <ArrowUpRight />
          </Link>
          <Link href="/readiness" className="gw-textlink">
            Readiness index
            <ArrowUpRight />
          </Link>
        </div>
      </div>
    </section>
  );
}
