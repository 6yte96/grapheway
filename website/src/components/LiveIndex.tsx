"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PROJECT_CONFIG } from "@/config";
import { ArrowUpRight } from "./sub/Arrow";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "/grapheway";

const ADOPT_URL =
  "https://github.com/6yte96/grapheway/issues/new?template=adopt.yml&title=%5Badopt%5D+";
const INDEX_URL = "https://grapheway.6yte96.me/adopters/";
const BADGE_URL =
  "https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fgrapheway.6yte96.me%2Fadopters.json&query=%24.total&label=agent-ready%20sites&color=0b0e15";

interface Site {
  name: string;
  url: string;
  surface?: string;
  status?: string;
  note?: string;
  addedAt?: string;
  verified?: boolean;
}

interface IndexData {
  updatedAt?: string;
  total?: number;
  verified?: number;
  sites?: Site[];
}

interface Live {
  stars: number | null;
  downloads: number | null;
  indexed: number | null;
  updatedAt: string | null;
}

const format = (value: number | null): string =>
  value === null ? "n/a" : new Intl.NumberFormat("en-US").format(value);

export function LiveIndex() {
  const { liveIndex } = PROJECT_CONFIG;
  const [data, setData] = useState<IndexData>({});
  const [live, setLive] = useState<Live>({
    stars: null,
    downloads: null,
    indexed: null,
    updatedAt: null,
  });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setFailed(false);

      const [index, github, npm] = await Promise.allSettled([
        fetch(`${BASE}/adopters.json`, { cache: "no-store" }).then((r) =>
          r.ok ? r.json() : Promise.reject(new Error("index")),
        ),
        fetch("https://api.github.com/repos/6yte96/grapheway", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("github")))),
        fetch("https://api.npmjs.org/downloads/point/last-month/grapheway", {
          cache: "no-store",
        }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("npm")))),
      ]);

      if (cancelled) return;

      const idx: IndexData =
        index.status === "fulfilled" ? (index.value as IndexData) : {};
      const stars =
        github.status === "fulfilled"
          ? Number((github.value as { stargazers_count?: number }).stargazers_count)
          : NaN;
      const downloads =
        npm.status === "fulfilled"
          ? Number((npm.value as { downloads?: number }).downloads)
          : NaN;

      setData(idx);
      setLive({
        stars: Number.isFinite(stars) ? stars : null,
        downloads: Number.isFinite(downloads) ? downloads : null,
        indexed:
          typeof idx.total === "number"
            ? idx.total
            : (idx.sites?.length ?? null),
        updatedAt: idx.updatedAt ?? null,
      });
      setFailed(index.status === "rejected");
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const sites = data.sites ?? [];
  const updated = live.updatedAt
    ? new Date(live.updatedAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <div>
      <div className="gw-sub__stats">
        <div className="gw-sub__stat">
          <span className="gw-sub__stat-label">Indexed sites</span>
          <strong className="gw-sub__stat-value">
            {loading ? "..." : format(live.indexed)}
          </strong>
          <span className="gw-sub__stat-note">
            {data.verified
              ? `${data.verified} verified by a public agent card`
              : "self submitted"}
          </span>
        </div>
        <div className="gw-sub__stat">
          <span className="gw-sub__stat-label">GitHub stars</span>
          <strong className="gw-sub__stat-value">
            {loading ? "..." : format(live.stars)}
          </strong>
          <span className="gw-sub__stat-note">live from the GitHub API</span>
        </div>
        <div className="gw-sub__stat">
          <span className="gw-sub__stat-label">npm downloads / month</span>
          <strong className="gw-sub__stat-value">
            {loading ? "..." : format(live.downloads)}
          </strong>
          <span className="gw-sub__stat-note">live from the npm registry</span>
        </div>
      </div>

      <noscript>
        <p className="gw-noscript">
          Live counts need JavaScript. Read{" "}
          <a href={`${BASE}/adopters.json`}>adopters.json</a> for the raw index.
        </p>
      </noscript>

      <div className="gw-live__list" aria-busy={loading}>
        {loading ? (
          <div className="gw-live__empty" role="status">
            Reading the live index
          </div>
        ) : failed && sites.length === 0 ? (
          <div className="gw-live__empty" role="alert">
            The live index could not be read right now.{" "}
            <button
              type="button"
              className="gw-textlink"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Try again
            </button>{" "}
            or read{" "}
            <a href={`${BASE}/adopters.json`}>adopters.json</a> directly.
          </div>
        ) : sites.length === 0 ? (
          <div className="gw-live__empty">{liveIndex.empty}</div>
        ) : (
          sites.map((site) => (
            <a
              key={`${site.name}-${site.url}`}
              href={site.url}
              target="_blank"
              rel="noopener noreferrer"
              className="gw-live__row"
            >
              <span className="gw-live__site">
                <strong>{site.name}</strong>
                {site.note ? <span>{site.note}</span> : null}
              </span>
              <span className="gw-live__tags">
                {site.surface ? <span>{site.surface}</span> : null}
                <span
                  className={`gw-live__status ${
                    site.status === "verified" || site.verified
                      ? "is-verified"
                      : ""
                  }`}
                >
                  {site.status === "verified" || site.verified
                    ? "verified"
                    : (site.status ?? "listed")}
                </span>
                <span className="gw-live__arrow" aria-hidden="true">
                  <ArrowUpRight />
                </span>
              </span>
            </a>
          ))
        )}
      </div>

      <div className="gw-live__actions">
        <a
          href={ADOPT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="gw-btn gw-btn--accent"
        >
          {liveIndex.ctaAdd}
        </a>
        <Link href="/" className="gw-textlink">
          Back to the overview
          <ArrowUpRight />
        </Link>
        <Link href="/readiness" className="gw-textlink">
          Agent Readiness Index
          <ArrowUpRight />
        </Link>
      </div>

      <div className="gw-live__badge">
        <span className="gw-live__badge-label">{liveIndex.ctaBadge}</span>
        <code>{`[![agent-ready sites](${BADGE_URL})](${INDEX_URL})`}</code>
        <span className="gw-live__updated">
          {updated ? `index refreshed ${updated}` : "index refreshes daily"}
        </span>
      </div>
    </div>
  );
}
