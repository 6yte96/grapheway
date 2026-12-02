"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CommandBox } from "./CommandBox";
import { Mark } from "./Mark";
import { hero, navLinks, site } from "./content";

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true">
      <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.96 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.22 2.2.82A7.6 7.6 0 0 1 8 3.87c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.08-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
      <path
        d="m3.5 3.5 9 9m0-9-9 9"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" fill="none" aria-hidden="true">
      <path d="M2 5h12M2 11h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;

    const drawer = drawerRef.current;
    const getFocusables = () =>
      Array.from(
        drawer?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((node) => node.offsetParent !== null);

    closeRef.current?.focus();
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = getFocusables();
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      triggerRef.current?.focus();
    };
  }, [open]);

  const close = () => setOpen(false);

  const hashLink = (href: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    close();
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(href);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
      window.history.replaceState(null, "", href);
    });
  };

  return (
    <>
      <a className="gw-skip" href="#main">
        Skip to content
      </a>

      <header className={`gw-nav ${scrolled ? "is-scrolled" : ""}`}>
        <div className="gw-wrap gw-nav__inner">
          <div className="gw-pill gw-pill--brand">
            <Link href="/" className="gw-brand">
              <Mark size={22} />
              <span className="gw-brand__name">grapheway</span>
              <span className="gw-brand__beta">beta</span>
              <span className="gw-sr-only"> home</span>
            </Link>
          </div>

          <nav className="gw-pill gw-pill--links" aria-label="Primary">
            {navLinks.map((link) =>
              link.href.startsWith("/") ? (
                <Link key={link.href} href={link.href} className="gw-nav__link">
                  {link.label}
                </Link>
              ) : (
                <a key={link.href} href={link.href} className="gw-nav__link">
                  {link.label}
                </a>
              ),
            )}
          </nav>

          <div className="gw-pill gw-pill--actions">
            <a
              className="gw-nav__github"
              href={site.github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Grapheway on GitHub"
            >
              <GitHubIcon />
              <span>GitHub</span>
            </a>
            <a className="gw-btn gw-btn--accent gw-nav__install" href="#install">
              Install
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
                <path
                  d="M8 3v9M4.5 8.5 8 12l3.5-3.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
            <button
              ref={triggerRef}
              type="button"
              className="gw-menu-btn"
              aria-label="Open menu"
              aria-expanded={open}
              aria-controls="gw-drawer"
              onClick={() => setOpen(true)}
            >
              <MenuIcon />
            </button>
          </div>
        </div>
      </header>

      {open ? (
        <div
          id="gw-drawer"
          className="gw-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          ref={drawerRef}
        >
          <div className="gw-drawer__top">
            <Link href="/" className="gw-brand" onClick={close}>
              <Mark size={24} />
              <span className="gw-brand__name">grapheway</span>
            </Link>
            <button
              ref={closeRef}
              type="button"
              className="gw-drawer__close"
              aria-label="Close menu"
              onClick={close}
            >
              <CloseIcon />
            </button>
          </div>

          <nav className="gw-drawer__links" aria-label="Menu">
            {navLinks.map((link, index) =>
              link.href.startsWith("/") ? (
                <Link
                  key={link.href}
                  href={link.href}
                  className="gw-drawer__link"
                  onClick={close}
                >
                  <span className="gw-drawer__index">0{index + 1}</span>
                  {link.label}
                </Link>
              ) : (
                <a
                  key={link.href}
                  href={link.href}
                  className="gw-drawer__link"
                  onClick={hashLink(link.href)}
                >
                  <span className="gw-drawer__index">0{index + 1}</span>
                  {link.label}
                </a>
              ),
            )}
          </nav>

          <div className="gw-drawer__foot">
            <span className="gw-label">Start here</span>
            <CommandBox command={hero.command} label="Copy the install command" />
            <div className="gw-drawer__meta">
              <a
                href={site.github}
                target="_blank"
                rel="noopener noreferrer"
                className="gw-textlink"
                onClick={close}
              >
                GitHub
              </a>
              <span>{site.version}</span>
              <span>{site.license}</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
