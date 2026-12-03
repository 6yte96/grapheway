/**
 * Hosted-demo chrome for the graph viewer.
 *
 * The hosted demo (`GET /graph?url=<site>`) is the only surface that gets this
 * layer: a designed HUD, a copyable MCP setup, keyboard/touch support, focus
 * emphasis and reduced-motion paths. The mounted-site viewer (`VIEWER_HTML`)
 * is left untouched, so nothing here can regress a site that serves its own
 * graph.
 *
 * Everything is a plain string: inline CSS, inline markup and one inline
 * script. The demo's CSP is `default-src 'none'` with inline script/style, so
 * there is no font, icon, image or script request. Keep this file free of
 * template literals and `${` markers: `buildViewerHtml` concatenates the
 * strings and the viewer test asserts no `${` survives into the page.
 */

export const HOSTED_CSS = String.raw`
  /* ── hosted demo chrome ─────────────────────────────────────────── */
  body.gw-hosted {
    --bg: #070b12;
    --panel: rgba(13, 20, 33, 0.86);
    --panel-solid: #0d1523;
    --line: rgba(148, 163, 184, 0.18);
    --line-strong: rgba(148, 163, 184, 0.3);
    --ink: #eef3fa;
    --ink-dim: #a9b6c8;
    --ink-faint: #8292a8;
    --amber: #f6bd52;
    --cyan: #4ad3ef;
    --rose: #fb7f9b;
    --hud-h: 96px;
    background:
      radial-gradient(1100px 680px at 78% -12%, rgba(74, 211, 239, 0.09), transparent 62%),
      radial-gradient(900px 620px at 8% 112%, rgba(167, 139, 250, 0.08), transparent 62%),
      linear-gradient(rgba(148, 163, 184, 0.04) 1px, transparent 1px),
      linear-gradient(90deg, rgba(148, 163, 184, 0.04) 1px, transparent 1px),
      var(--bg);
    background-size: auto, auto, 40px 40px, 40px 40px, auto;
  }
  body.gw-hosted ::selection { background: rgba(246, 189, 82, 0.3); }
  body.gw-hosted :focus-visible { outline: 2px solid var(--amber); outline-offset: 2px; }
  body.gw-hosted .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0;
  }

  /* ── HUD ────────────────────────────────────────────────────────── */
  body.gw-hosted .hud {
    inset: calc(10px + env(safe-area-inset-top)) 10px auto 10px;
    z-index: 30;
    padding: 9px 10px;
    border-radius: 16px;
    background: linear-gradient(180deg, rgba(22, 33, 52, 0.95), rgba(10, 17, 28, 0.93));
    border: 1px solid var(--line);
    box-shadow: 0 22px 60px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    backdrop-filter: blur(14px);
    gap: 10px;
  }
  body.gw-hosted .hud-main { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
  body.gw-hosted .brand {
    flex: none; display: flex; flex-direction: row; align-items: center; gap: 9px;
    padding: 0 10px 0 2px; border-right: 1px solid var(--line);
  }
  body.gw-hosted .brand .mark { width: 22px; height: 22px; color: var(--amber); flex: none; }
  body.gw-hosted .brand-txt { display: flex; flex-direction: column; line-height: 1; color: var(--ink); }
  body.gw-hosted .brand b {
    font-family: var(--serif); font-size: 17px; font-weight: 600; letter-spacing: 0.01em; color: var(--ink);
  }
  body.gw-hosted .brand em {
    font-style: normal; font-family: var(--mono); font-size: 8px; letter-spacing: 0.26em;
    text-transform: uppercase; color: var(--ink-faint); margin-top: 4px;
  }

  body.gw-hosted .target {
    display: inline-flex; align-items: center; gap: 8px; min-width: 0; max-width: 34ch;
    padding: 6px 10px; border: 1px solid var(--line); border-radius: 999px;
    background: rgba(7, 11, 18, 0.7); color: var(--ink); cursor: pointer;
    font-family: var(--mono); font-size: 10.5px; text-align: left;
    transition: border-color 0.18s ease, background 0.18s ease;
  }
  body.gw-hosted .target .target-k {
    flex: none; font-size: 8px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--ink-faint);
  }
  body.gw-hosted .target .target-v {
    min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-dim);
  }
  body.gw-hosted .target .copy-ico { width: 12px; height: 12px; flex: none; color: var(--ink-faint); }
  body.gw-hosted .target:hover { border-color: rgba(246, 189, 82, 0.45); background: rgba(246, 189, 82, 0.06); }
  body.gw-hosted .target:hover .copy-ico { color: var(--amber); }
  body.gw-hosted .target.copied { border-color: rgba(52, 211, 153, 0.5); }
  body.gw-hosted .target.copied .copy-ico { color: var(--concept); }

  body.gw-hosted .state {
    display: inline-flex; align-items: center; gap: 7px; flex: none;
    padding: 5px 9px; border: 1px solid var(--line); border-radius: 999px;
    background: rgba(7, 11, 18, 0.62);
    font-family: var(--mono); font-size: 9px; letter-spacing: 0.16em; text-transform: uppercase;
    color: var(--ink-dim); white-space: nowrap;
  }
  body.gw-hosted .state .state-sub {
    font-size: 8px; letter-spacing: 0.08em; text-transform: none; color: var(--ink-faint);
    border-left: 1px solid var(--line); padding-left: 7px;
  }
  body.gw-hosted .state[data-state="snapshot"] {
    color: var(--amber); border-color: rgba(246, 189, 82, 0.38); background: rgba(246, 189, 82, 0.09);
  }
  body.gw-hosted .state[data-state="snapshot"] .dot { background: var(--amber); box-shadow: 0 0 8px rgba(246, 189, 82, 0.8); }
  body.gw-hosted .state[data-state="live"] { color: var(--concept); border-color: rgba(52, 211, 153, 0.35); }
  body.gw-hosted .state[data-state="warn"] { color: var(--cyan); border-color: rgba(74, 211, 239, 0.35); }
  body.gw-hosted .state[data-state="error"] { color: var(--rose); border-color: rgba(251, 127, 155, 0.38); }
  body.gw-hosted .state[data-state="error"] .dot { background: var(--rose); box-shadow: 0 0 8px rgba(251, 127, 155, 0.8); }
  body.gw-hosted .state[data-state="empty"] { color: var(--ink-faint); }
  body.gw-hosted .state[data-state="empty"] .dot { background: var(--ink-faint); box-shadow: none; }
  body.gw-hosted .state[data-state="pending"] {
    color: var(--amber); border-color: rgba(246, 189, 82, 0.3); background: rgba(246, 189, 82, 0.07);
  }
  body.gw-hosted .state[data-state="pending"] .dot {
    background: var(--amber); box-shadow: 0 0 8px rgba(246, 189, 82, 0.65);
  }

  body.gw-hosted .stats {
    display: flex; align-items: center; flex: none; font-family: var(--mono);
  }
  body.gw-hosted .stat {
    display: flex; flex-direction: column; line-height: 1.05; padding: 0 9px;
    border-left: 1px solid var(--line);
  }
  body.gw-hosted .stat:first-child { border-left: 0; padding-left: 0; }
  body.gw-hosted .stat-version { display: none; }
  body.gw-hosted .stat i { font-style: normal; font-size: 8px; letter-spacing: 0.2em; color: var(--ink-faint); text-transform: uppercase; }
  body.gw-hosted .stat b { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--ink); margin-top: 2px; }
  body.gw-hosted .stat b.amber { color: var(--amber); }

  body.gw-hosted .search {
    position: relative; margin-left: 0; flex: 1 1 240px; min-width: 168px;
  }
  body.gw-hosted .search .search-ico {
    position: absolute; left: 12px; top: 50%; width: 15px; height: 15px;
    translate: 0 -50%; color: var(--ink-faint); pointer-events: none;
  }
  body.gw-hosted .search::before,
  body.gw-hosted .search::after { display: none; }
  body.gw-hosted .search input {
    width: 100%; height: 38px; padding: 0 38px 0 35px;
    background: rgba(7, 11, 18, 0.78); border: 1px solid var(--line); border-radius: 10px;
    color: var(--ink); font-family: var(--sans); font-size: 13px;
    outline: none; transition: border-color 0.18s ease, box-shadow 0.18s ease;
  }
  body.gw-hosted .search input::-webkit-search-cancel-button,
  body.gw-hosted .search input::-webkit-search-decoration { -webkit-appearance: none; appearance: none; }
  body.gw-hosted .search .search-clear {
    position: absolute; right: 7px; top: 50%; translate: 0 -50%;
    width: 26px; height: 26px; display: grid; place-items: center;
    border: 0; border-radius: 7px; background: none; color: var(--ink-faint);
    font-size: 15px; line-height: 1; cursor: pointer;
  }
  body.gw-hosted .search .search-clear:hover { background: rgba(148, 163, 184, 0.14); color: var(--ink); }
  body.gw-hosted .search .search-clear:focus-visible { outline: 2px solid var(--amber); outline-offset: 0; }
  body.gw-hosted .search input::placeholder { color: var(--ink-faint); }
  body.gw-hosted .search input:focus {
    border-color: var(--amber); box-shadow: 0 0 0 3px rgba(246, 189, 82, 0.14);
  }
  body.gw-hosted .results {
    top: calc(100% + 8px); left: 0; width: min(460px, calc(100vw - 24px));
    max-height: min(420px, 62vh); border-radius: 12px;
    background: linear-gradient(180deg, #141f31, #0b121d);
    border: 1px solid var(--line-strong);
    box-shadow: 0 22px 60px rgba(0, 0, 0, 0.6);
    backdrop-filter: none;
    z-index: 45;
  }
  body.gw-hosted .results .item { padding: 10px 12px; transition: background 0.14s ease; }
  body.gw-hosted .results .item:hover,
  body.gw-hosted .results .item.active,
  body.gw-hosted .results .item:focus {
    background: rgba(74, 211, 239, 0.1);
    outline: 1px solid rgba(74, 211, 239, 0.28); outline-offset: -1px;
  }
  body.gw-hosted .results .item b { font-size: 12.5px; color: var(--ink); }
  body.gw-hosted .results .item i { font-size: 9.5px; letter-spacing: 0.03em; }
  body.gw-hosted .results .empty { padding: 14px 12px; font-size: 11px; }

  body.gw-hosted .tools { display: flex; align-items: center; gap: 6px; flex: none; }
  body.gw-hosted .tbtn {
    height: 36px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    background: rgba(7, 11, 18, 0.62); border: 1px solid var(--line); border-radius: 9px;
    color: var(--ink-dim); font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.12em;
    text-transform: uppercase; cursor: pointer; white-space: nowrap;
    transition: border-color 0.18s ease, color 0.18s ease, background 0.18s ease;
  }
  body.gw-hosted .tbtn svg { width: 14px; height: 14px; flex: none; }
  body.gw-hosted .tbtn:hover { border-color: rgba(74, 211, 239, 0.5); color: var(--ink); background: rgba(74, 211, 239, 0.07); }
  body.gw-hosted .tbtn.on {
    border-color: rgba(246, 189, 82, 0.5); color: var(--amber); background: rgba(246, 189, 82, 0.1);
    box-shadow: 0 0 0 3px rgba(246, 189, 82, 0.1);
  }
  body.gw-hosted .tbtn[aria-busy="true"] { opacity: 0.55; cursor: progress; }
  body.gw-hosted .tbtn:disabled { opacity: 0.55; cursor: progress; }

  body.gw-hosted .mcp-btn {
    height: 36px; padding: 0 13px; display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    flex: none; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.22);
    background: linear-gradient(180deg, #f8c65e, #efac30); color: #1b1203;
    font-family: var(--mono); font-size: 9.5px; font-weight: 700; letter-spacing: 0.12em;
    text-transform: uppercase; text-decoration: none; cursor: pointer;
    box-shadow: 0 8px 22px rgba(240, 174, 51, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.45);
    transition: filter 0.16s ease, transform 0.16s ease;
  }
  body.gw-hosted .mcp-btn svg { width: 14px; height: 14px; flex: none; }
  body.gw-hosted .mcp-btn:hover { filter: brightness(1.06); }
  body.gw-hosted .mcp-btn:active { transform: translateY(1px); }

  /* ── stage / nodes / edges ─────────────────────────────────────── */
  body.gw-hosted #stage { top: var(--stage-top, 104px); touch-action: none; }
  body.gw-hosted #viewport { transform-origin: 0 0; }
  body.gw-hosted .edge { stroke-opacity: 0.34; transition: opacity 0.22s ease, stroke-width 0.22s ease; }
  body.gw-hosted .edge.hl {
    stroke-opacity: 0.95; stroke-width: 2.4;
    filter: drop-shadow(0 0 5px rgba(246, 189, 82, 0.55));
  }
  body.gw-hosted .node .halo { transition: opacity 0.18s ease; }
  body.gw-hosted .node .core { transition: stroke 0.18s ease, stroke-width 0.18s ease; }
  body.gw-hosted .node.sel .core {
    stroke: var(--amber); stroke-width: 2.2;
    filter: drop-shadow(0 0 6px rgba(246, 189, 82, 0.55));
  }
  body.gw-hosted .node.sel .halo { opacity: 0.9; }
  body.gw-hosted .node:focus-visible { outline: none; }
  body.gw-hosted .node:focus-visible .core {
    stroke: #ffffff; stroke-width: 2.6;
    filter: drop-shadow(0 0 7px rgba(255, 255, 255, 0.7));
  }
  body.gw-hosted .node:focus-visible .halo { opacity: 1; }
  body.gw-hosted .node text {
    font-family: var(--mono); font-size: 11px; font-weight: 500; fill: #dde7f5;
    paint-order: stroke; stroke: rgba(7, 11, 18, 0.92); stroke-width: 3.5px; pointer-events: none;
    transition: opacity 0.2s ease;
  }
  body.gw-hosted .node text.gw-label-hidden { opacity: 0; }
  body.gw-hosted .node:hover text.gw-label-hidden,
  body.gw-hosted .node.sel text.gw-label-hidden,
  body.gw-hosted .node:focus-visible text.gw-label-hidden { opacity: 1; }
  body.gw-hosted.gw-focus .node.gw-dim text { opacity: 0; }
  body.gw-hosted.gw-focus .node.gw-dim:hover text { opacity: 1; }
  body.gw-hosted .node.gw-dim { opacity: 0.16; }
  body.gw-hosted .node.gw-dim:hover { opacity: 0.8; }
  body.gw-hosted .node.gw-neighbor { opacity: 0.95; }
  body.gw-hosted.gw-focus .edge { opacity: 0.1; }
  body.gw-hosted.gw-focus .edge.gw-focus-edge { opacity: 1; stroke-width: 2.2; stroke-opacity: 0.95; }
  body.gw-hosted .node, body.gw-hosted .edge { transition: opacity 0.22s ease; }

  /* ── drawer ────────────────────────────────────────────────────── */
  body.gw-hosted .drawer {
    top: var(--stage-top, 104px); right: 10px; bottom: 10px;
    width: min(392px, calc(100vw - 20px)); padding: 18px;
    border-radius: 16px; border: 1px solid var(--line);
    background: linear-gradient(180deg, rgba(18, 28, 45, 0.97), rgba(9, 15, 25, 0.97));
    box-shadow: -24px 0 70px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.05);
    backdrop-filter: blur(16px);
    transition: transform 0.34s cubic-bezier(0.2, 0.9, 0.3, 1);
    scrollbar-width: thin; scrollbar-color: rgba(148, 163, 184, 0.3) transparent;
  }
  body.gw-hosted .drawer::-webkit-scrollbar { width: 8px; }
  body.gw-hosted .drawer::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.26); border-radius: 999px; }
  body.gw-hosted .drawer .x {
    top: 12px; right: 12px; width: 32px; height: 32px; display: grid; place-items: center;
    border-radius: 8px; color: var(--ink-dim); font-size: 15px; line-height: 1;
    transition: background 0.16s ease, color 0.16s ease;
  }
  body.gw-hosted .drawer .x:hover { background: rgba(148, 163, 184, 0.12); color: var(--ink); }
  body.gw-hosted .drawer .kicker {
    font-family: var(--mono); font-size: 8.5px; letter-spacing: 0.26em; text-transform: uppercase;
    color: var(--amber); margin-bottom: 7px;
  }
  body.gw-hosted .drawer h2 {
    font-family: var(--serif); font-size: 21px; font-weight: 500; line-height: 1.28;
    color: var(--ink); padding-right: 30px; word-break: break-word;
  }
  body.gw-hosted .drawer .id {
    font-family: var(--mono); font-size: 9.5px; line-height: 1.5; color: var(--ink-faint);
    word-break: break-all; margin: 8px 0 14px; padding: 8px 9px; border-radius: 8px;
    background: rgba(7, 11, 18, 0.6); border: 1px solid var(--line);
  }
  body.gw-hosted .drawer .props { gap: 6px 12px; font-size: 12px; line-height: 1.5; }
  body.gw-hosted .drawer .props dt {
    font-family: var(--mono); font-size: 9px; color: var(--ink-faint);
    text-transform: uppercase; letter-spacing: 0.1em; padding-top: 2px;
  }
  body.gw-hosted .drawer .props dd { color: var(--ink); word-break: break-word; }
  body.gw-hosted .drawer h3 {
    display: flex; align-items: center; gap: 8px;
    font-family: var(--mono); font-size: 8.5px; letter-spacing: 0.24em; text-transform: uppercase;
    color: var(--ink-faint); font-weight: 600; margin: 18px 0 8px;
  }
  body.gw-hosted .drawer h3::after { content: ""; height: 1px; flex: 1; background: var(--line); }
  body.gw-hosted .nb {
    display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 7px 9px;
    border-radius: 8px; cursor: pointer; font-size: 12px; border: 1px solid transparent;
    color: var(--ink-dim); transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
  }
  body.gw-hosted .nb:hover, body.gw-hosted .nb:focus-visible {
    background: rgba(74, 211, 239, 0.08); border-color: rgba(74, 211, 239, 0.26); color: var(--ink);
  }
  body.gw-hosted .nb .sw { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  body.gw-hosted .nb i { font-style: normal; font-family: var(--mono); font-size: 10px; color: var(--ink-faint); flex: none; }
  body.gw-hosted .nb span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  body.gw-hosted .drawer .actions { display: flex; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
  body.gw-hosted .drawer .actions .tbtn { height: 34px; }

  body.gw-hosted .path-row { gap: 7px; margin: 12px 0; }
  body.gw-hosted .path-row input {
    height: 38px; padding: 0 10px; border-radius: 9px; font-family: var(--mono); font-size: 11px;
    background: rgba(7, 11, 18, 0.7); border: 1px solid var(--line); color: var(--ink); outline: none;
  }
  body.gw-hosted .path-row input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(246, 189, 82, 0.12); }
  body.gw-hosted .path-step {
    border-left: 2px solid rgba(246, 189, 82, 0.35); padding: 8px 10px; margin: 4px 0 4px 6px;
    background: linear-gradient(90deg, rgba(246, 189, 82, 0.05), transparent);
    border-radius: 0 8px 8px 0;
  }
  body.gw-hosted .path-step .route { font-size: 10.5px; word-break: break-all; }
  body.gw-hosted .path-step .note { font-size: 10px; line-height: 1.5; }

  /* ── legend, hint, credit, zoom ────────────────────────────────── */
  body.gw-hosted .legend {
    left: 10px; bottom: 10px; z-index: 24;
    gap: 12px; padding: 8px 12px; border-radius: 11px; flex-wrap: wrap;
    background: linear-gradient(180deg, rgba(19, 29, 46, 0.92), rgba(9, 15, 25, 0.92));
    border: 1px solid var(--line); box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
  }
  body.gw-hosted .legend .lg { font-size: 9.5px; }
  body.gw-hosted .hint {
    right: auto; left: 50%; bottom: 15px; translate: -50% 0;
    font-size: 9px; color: var(--ink-faint); opacity: 0.85; white-space: nowrap;
  }
  body.gw-hosted .gw-credit {
    right: 10px; bottom: 10px; z-index: 23; border-radius: 9px;
    background: rgba(9, 15, 25, 0.86); font-size: 9px; max-width: 260px;
  }
  body.gw-hosted .gw-credit .credit-short { display: none; }
  body.gw-hosted .gw-credit .credit-long { display: inline; }
  body.gw-hosted .zoombar {
    position: fixed; right: 10px; bottom: 56px; z-index: 25;
    display: flex; flex-direction: column; align-items: stretch; gap: 2px;
    padding: 4px; border-radius: 12px; border: 1px solid var(--line);
    background: rgba(13, 20, 33, 0.9); backdrop-filter: blur(10px);
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
  }
  body.gw-hosted .zoombar button {
    width: 34px; height: 34px; display: grid; place-items: center;
    background: none; border: 0; border-radius: 8px; color: var(--ink-dim); cursor: pointer;
    transition: background 0.16s ease, color 0.16s ease;
  }
  body.gw-hosted .zoombar button:hover { background: rgba(148, 163, 184, 0.12); color: var(--ink); }
  body.gw-hosted .zoombar button:focus-visible { outline: 2px solid var(--amber); outline-offset: -2px; }
  body.gw-hosted .zoombar svg { width: 15px; height: 15px; }
  body.gw-hosted .zoom-pct {
    font-family: var(--mono); font-size: 8px; color: var(--ink-faint); text-align: center;
    padding: 2px 0 1px; border-top: 1px solid var(--line); font-variant-numeric: tabular-nums;
  }
  body.gw-hosted .gw-touch-hint { display: none; }

  /* ── filters panel ─────────────────────────────────────────────── */
  body.gw-hosted .filters {
    top: var(--stage-top, 104px); right: 10px; z-index: 35;
    width: min(262px, calc(100vw - 20px)); padding: 14px; border-radius: 14px;
    background: linear-gradient(180deg, rgba(19, 29, 46, 0.98), rgba(9, 15, 25, 0.98));
    border: 1px solid var(--line-strong); box-shadow: 0 22px 60px rgba(0, 0, 0, 0.6);
  }
  body.gw-hosted .filters h4 { font-size: 8.5px; letter-spacing: 0.24em; margin: 10px 0 8px; }
  body.gw-hosted .chip {
    display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 6px 8px;
    border-radius: 8px; cursor: pointer; font-size: 11.5px; color: var(--ink-dim);
    transition: background 0.14s ease, color 0.14s ease;
  }
  body.gw-hosted .chip:hover, body.gw-hosted .chip:focus-visible { background: rgba(148, 163, 184, 0.1); color: var(--ink); }
  body.gw-hosted .chip .sw { width: 9px; height: 9px; border-radius: 3px; flex: none; }
  body.gw-hosted .chip.off { opacity: 0.4; text-decoration: line-through; }

  /* ── loading / empty ───────────────────────────────────────────── */
  body.gw-hosted .loading {
    z-index: 18; gap: 14px; animation: none;
    background:
      radial-gradient(620px 320px at 50% 42%, rgba(74, 211, 239, 0.07), transparent 70%),
      rgba(7, 11, 18, 0.9);
  }
  body.gw-hosted .loading .spin { width: 36px; height: 36px; border-width: 3px; }
  body.gw-hosted .loading-note { max-width: 330px; text-align: center; line-height: 1.65; font-size: 10px; color: var(--ink-faint); }
  body.gw-hosted .empty-state {
    z-index: 18; padding: 24px; text-align: center;
    background: radial-gradient(620px 320px at 50% 42%, rgba(246, 189, 82, 0.05), transparent 70%);
  }
  body.gw-hosted .empty-state b { font-size: 26px; color: var(--ink); }
  body.gw-hosted .empty-state span { max-width: 440px; line-height: 1.6; font-size: 11px; }
  body.gw-hosted .gw-retry {
    margin-top: 12px; border-color: rgba(246, 189, 82, 0.5); color: var(--amber);
    background: rgba(246, 189, 82, 0.1);
  }
  body.gw-hosted .gw-retry:hover { background: rgba(246, 189, 82, 0.18); }
  body.gw-hosted.gw-loading .zoombar,
  body.gw-hosted.gw-loading .legend,
  body.gw-hosted.gw-loading .hint,
  body.gw-hosted.gw-loading .gw-touch-hint,
  body.gw-hosted.gw-offline .zoombar,
  body.gw-hosted.gw-offline .hint,
  body.gw-hosted.gw-offline .gw-touch-hint,
  body.gw-hosted.gw-empty .zoombar,
  body.gw-hosted.gw-empty .hint,
  body.gw-hosted.gw-empty .gw-touch-hint { display: none; }
  body.gw-hosted [hidden] { display: none !important; }

  /* ── tooltip ───────────────────────────────────────────────────── */
  body.gw-hosted .tooltip {
    background: rgba(8, 13, 22, 0.97); border: 1px solid var(--line-strong);
    border-radius: 11px; padding: 10px 12px; max-width: min(360px, calc(100vw - 24px));
    box-shadow: 0 18px 50px rgba(0, 0, 0, 0.6);
  }
  body.gw-hosted .tooltip b { font-size: 12px; color: var(--ink); }
  body.gw-hosted .tooltip .row { font-family: var(--sans); font-size: 11px; line-height: 1.5; }

  /* ── MCP setup dialog ──────────────────────────────────────────── */
  body.gw-hosted .gw-modal {
    position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; padding: 16px;
    background: rgba(3, 7, 12, 0.74); backdrop-filter: blur(8px);
  }
  body.gw-hosted .gw-modal[hidden] { display: none; }
  body.gw-hosted .gw-card {
    position: relative; width: min(580px, 100%);
    max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px);
    overflow: auto; padding: 22px 22px 20px; border-radius: 18px;
    background: linear-gradient(180deg, #121d30, #0a111c);
    border: 1px solid var(--line-strong);
    box-shadow: 0 34px 90px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }
  body.gw-hosted .gw-card .gw-x {
    position: absolute; top: 14px; right: 14px; width: 34px; height: 34px;
    display: grid; place-items: center; border: 1px solid transparent; border-radius: 9px;
    background: none; color: var(--ink-dim); cursor: pointer;
  }
  body.gw-hosted .gw-card .gw-x:hover { background: rgba(148, 163, 184, 0.12); color: var(--ink); }
  body.gw-hosted .gw-card .kicker {
    font-family: var(--mono); font-size: 8.5px; letter-spacing: 0.26em; text-transform: uppercase;
    color: var(--amber); margin-bottom: 7px;
  }
  body.gw-hosted .gw-card h2 { font-family: var(--serif); font-size: 23px; font-weight: 500; line-height: 1.2; color: var(--ink); padding-right: 34px; }
  body.gw-hosted .gw-lede {
    margin-top: 9px; font-size: 12px; line-height: 1.6; color: var(--ink-dim); max-width: 52ch;
  }
  body.gw-hosted .gw-field { margin-top: 18px; }
  body.gw-hosted .gw-field label {
    display: block; font-family: var(--mono); font-size: 8.5px; letter-spacing: 0.2em;
    text-transform: uppercase; color: var(--ink-faint); margin-bottom: 7px;
  }
  body.gw-hosted .gw-copyrow { display: flex; align-items: flex-start; gap: 8px; }
  body.gw-hosted .gw-copyrow input,
  body.gw-hosted .gw-copyrow textarea {
    flex: 1; min-width: 0; width: 100%; padding: 10px 12px;
    background: rgba(7, 11, 18, 0.8); border: 1px solid var(--line); border-radius: 10px;
    color: var(--ink); font-family: var(--mono); font-size: 10.5px; line-height: 1.55;
    outline: none; resize: vertical;
  }
  body.gw-hosted .gw-copyrow input:focus,
  body.gw-hosted .gw-copyrow textarea:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(246, 189, 82, 0.12); }
  body.gw-hosted .gw-copyrow textarea { min-height: 120px; }
  body.gw-hosted .gw-copy {
    flex: none; height: 38px; padding: 0 12px; border-radius: 9px;
    border: 1px solid rgba(246, 189, 82, 0.45); background: rgba(246, 189, 82, 0.1);
    color: var(--amber); font-family: var(--mono); font-size: 9px; letter-spacing: 0.14em;
    text-transform: uppercase; cursor: pointer; transition: background 0.16s ease;
  }
  body.gw-hosted .gw-copy:hover { background: rgba(246, 189, 82, 0.18); }
  body.gw-hosted .gw-copy.ok { border-color: rgba(52, 211, 153, 0.5); color: var(--concept); background: rgba(52, 211, 153, 0.12); }
  body.gw-hosted .gw-note {
    margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--line);
    font-size: 10.5px; line-height: 1.6; color: var(--ink-faint);
  }

  /* ── responsive ────────────────────────────────────────────────── */
  @media (max-width: 1400px) {
    body.gw-hosted .stats { display: none; }
    body.gw-hosted .hint { display: none; }
  }
  @media (min-width: 1401px) {
    body.gw-hosted .target { flex: none; }
  }
  @media (max-width: 1260px) {
    body.gw-hosted .hud { padding: 9px; }
    body.gw-hosted .hud-main {
      display: grid; grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas:
        "brand state"
        "target mcp"
        "search search"
        "tools tools";
      gap: 7px 9px;
    }
    body.gw-hosted .brand { grid-area: brand; border-right: 0; padding: 0 2px; }
    body.gw-hosted .state { grid-area: state; justify-self: end; }
    body.gw-hosted .target { grid-area: target; max-width: none; width: 100%; }
    body.gw-hosted .mcp-btn { grid-area: mcp; justify-self: end; }
    body.gw-hosted .search { grid-area: search; width: 100%; min-width: 0; }
    body.gw-hosted .tools { grid-area: tools; }
    body.gw-hosted .results { width: 100%; }
  }
  @media (max-width: 900px) {
    body.gw-hosted .legend { display: none; }
    body.gw-hosted .gw-touch-hint {
      display: block; position: fixed; top: calc(var(--stage-top) + 8px); left: 16px; right: 16px;
      z-index: 19; text-align: center; pointer-events: none;
      font-family: var(--mono); font-size: 9px; letter-spacing: 0.06em; color: var(--ink-faint);
    }
  }
  @media (min-width: 601px) and (max-width: 900px) {
    body.gw-hosted .hud-main {
      grid-template-areas:
        "brand state"
        "target mcp"
        "search tools";
    }
  }
  @media (min-width: 901px) and (max-width: 1260px) {
    body.gw-hosted .hud-main {
      grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-areas:
        "brand state mcp"
        "target search tools";
    }
    body.gw-hosted .target { width: auto; }
  }
  @media (max-width: 720px) {
    body.gw-hosted .hud { inset: calc(8px + env(safe-area-inset-top)) 8px auto 8px; border-radius: 14px; padding: 8px; }
    body.gw-hosted .brand .mark { width: 18px; height: 18px; }
    body.gw-hosted .brand b { font-size: 15px; }
    body.gw-hosted .state { padding: 4px 8px; }
    body.gw-hosted .tools { gap: 5px; overflow-x: auto; scrollbar-width: none; padding-bottom: 1px; }
    body.gw-hosted .tools::-webkit-scrollbar { display: none; }
    body.gw-hosted .tbtn { flex: none; }
    body.gw-hosted .tbtn span { display: none; }
    body.gw-hosted .tbtn { width: 36px; height: 36px; padding: 0; }
    body.gw-hosted .mcp-btn { height: 36px; padding: 0 10px; font-size: 9px; }
    body.gw-hosted .target { min-height: 36px; }
    body.gw-hosted .search input { height: 36px; }
    body.gw-hosted .results .item { padding: 12px; }
    body.gw-hosted .drawer {
      top: auto; left: 8px; right: 8px; bottom: 8px;
      width: auto; max-height: min(66vh, 600px); border-radius: 18px;
      padding: 18px 16px calc(18px + env(safe-area-inset-bottom));
      transform: translateY(112%);
    }
    body.gw-hosted .drawer.open { transform: translateY(0); }
    body.gw-hosted .drawer::before {
      content: ""; position: absolute; top: 8px; left: 50%; width: 38px; height: 4px;
      translate: -50% 0; border-radius: 999px; background: rgba(148, 163, 184, 0.3);
    }
    body.gw-hosted .filters {
      top: auto; left: 8px; right: 8px; bottom: 8px; width: auto; max-height: 62vh;
      overflow: auto; border-radius: 18px; padding-bottom: calc(14px + env(safe-area-inset-bottom));
    }
    body.gw-hosted .zoombar { bottom: 50px; right: 8px; }
    body.gw-hosted .gw-credit {
      right: 8px; bottom: 8px; max-width: none; font-size: 8.5px; padding: 6px 9px;
      white-space: nowrap;
    }
    body.gw-hosted .gw-credit .credit-long { display: none; }
    body.gw-hosted .gw-credit .credit-short { display: inline; }
    body.gw-hosted .gw-credit b { display: inline; }
    body.gw-hosted.gw-drawer-open .zoombar { opacity: 0; pointer-events: none; }
    body.gw-hosted .gw-card { padding: 20px 16px; border-radius: 16px; }
    body.gw-hosted .gw-card h2 { font-size: 21px; }
  }
  @media (max-width: 420px) {
    body.gw-hosted .brand em { display: none; }
    body.gw-hosted .state .state-sub { display: none; }
    body.gw-hosted .target { font-size: 10px; }
  }

  /* ── motion ────────────────────────────────────────────────────── */
  @media (prefers-reduced-motion: no-preference) {
    body.gw-hosted .hud { animation: gw-rise 0.5s cubic-bezier(0.2, 0.9, 0.3, 1) both; }
    body.gw-hosted .legend { animation: gw-rise 0.5s 0.1s cubic-bezier(0.2, 0.9, 0.3, 1) both; }
    body.gw-hosted #viewport { opacity: 0; }
    body.gw-hosted.gw-settled #viewport { opacity: 1; transition: opacity 0.55s cubic-bezier(0.2, 0.8, 0.2, 1); }
    body.gw-hosted .node.sel .halo { animation: gw-ring 2.4s ease-out infinite; }
    body.gw-hosted .edge.hl { animation: gw-breathe 2.6s ease-in-out infinite; }
    body.gw-hosted .gw-card { animation: gw-card-in 0.22s cubic-bezier(0.2, 0.9, 0.3, 1) both; }
    body.gw-hosted .gw-modal { animation: gw-fade-in 0.18s ease-out both; }
  }
  @keyframes gw-rise { from { opacity: 0; transform: translateY(-10px); } }
  @keyframes gw-card-in { from { opacity: 0; transform: translateY(8px) scale(0.985); } }
  @keyframes gw-fade-in { from { opacity: 0; } }
  @keyframes gw-ring {
    0% { opacity: 0.75; }
    50% { opacity: 0.25; }
    100% { opacity: 0.75; }
  }
  @keyframes gw-breathe {
    0%, 100% { filter: drop-shadow(0 0 3px rgba(246, 189, 82, 0.4)); }
    50% { filter: drop-shadow(0 0 7px rgba(246, 189, 82, 0.7)); }
  }
  @media (prefers-reduced-motion: reduce) {
    body.gw-hosted *,
    body.gw-hosted *::before,
    body.gw-hosted *::after {
      animation-duration: 0.001ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.001ms !important;
      scroll-behavior: auto !important;
    }
    body.gw-hosted #viewport { opacity: 1 !important; transition: none !important; }
  }
`;

export const HOSTED_HUD = String.raw`<header class="hud">
  <div class="hud-main">
    <div class="brand">
      <svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
        <circle cx="6" cy="7" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="13" cy="18" r="2"/>
        <path d="M8 7.4 16 6.2M7.1 8.9l4.6 7.2M17 8l-2.4 7.2"/>
      </svg>
      <span class="brand-txt"><b>Grapheway</b><em>graph observatory</em></span>
    </div>
    <button class="target" id="gwTargetBtn" type="button" aria-label="Copy target URL">
      <span class="target-k">target</span>
      <span class="target-v" id="sTarget">site</span>
      <svg class="copy-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>
      </svg>
    </button>
    <div class="state" id="gwState" role="status" aria-live="polite">
      <span class="dot" id="dot" aria-hidden="true"></span>
      <span id="liveTxt">CONNECTING</span>
      <span class="state-sub" id="gwStateSub"></span>
    </div>
    <div class="stats">
      <div class="stat"><i>Nodes</i><b id="sNodes">—</b></div>
      <div class="stat"><i>Edges</i><b id="sEdges">—</b></div>
      <div class="stat stat-version"><i>Version</i><b id="sVersion" class="amber">0</b></div>
    </div>
    <div class="search">
      <svg class="search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>
      </svg>
      <input id="q" type="search" placeholder="Search the graph…" aria-label="Search the graph"
             role="combobox" aria-autocomplete="list" aria-controls="qResults" aria-expanded="false"
             autocomplete="off" spellcheck="false">
      <button class="search-clear" id="gwClear" type="button" aria-label="Clear search" hidden>×</button>
      <div class="results" id="qResults" role="listbox" aria-label="Search results"></div>
    </div>
    <div class="tools" role="toolbar" aria-label="Graph tools">
      <button class="tbtn" id="btnPath" type="button" aria-label="Open the path inspector" aria-pressed="false" title="Inspect a path">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
          <circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h3.5a3 3 0 0 1 3 3v6a3 3 0 0 0 3 3H17"/>
        </svg><span>Path</span>
      </button>
      <button class="tbtn" id="btnLabels" type="button" aria-label="Toggle node labels" aria-pressed="false" title="Toggle labels">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 12V4h8l9 9-8 8-9-9Z"/><circle cx="7.5" cy="7.5" r="1.3"/>
        </svg><span>Labels</span>
      </button>
      <button class="tbtn" id="btnFilters" type="button" aria-label="Open the legend and filters" aria-expanded="false" title="Legend and filters">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h10M4 18h6"/>
        </svg><span>Legend</span>
      </button>
      <button class="tbtn" id="btnExport" type="button" aria-label="Export the graph as JSON" title="Export JSON">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>
        </svg><span>Export</span>
      </button>
    </div>
    <a class="mcp-btn" id="btnMcp" href="#" target="_blank" rel="noopener noreferrer" style="display:none" aria-label="Open MCP setup for this graph">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3M13 15h4"/>
      </svg><span>Open MCP</span>
    </a>
  </div>
</header>`;

export const HOSTED_CREDIT = String.raw`<a class="gw-credit" href="https://github.com/6yte96/grapheway" target="_blank" rel="noopener noreferrer"
   title="grapheway — the open protocol for agent-ready websites">
  <b>◆</b><span class="credit-long">powered by grapheway · make your site agent-ready</span><span class="credit-short">grapheway</span>
</a>`;

export const HOSTED_EXTRA = String.raw`<div class="zoombar" role="group" aria-label="Zoom the graph">
  <button id="gwZoomIn" type="button" aria-label="Zoom in" title="Zoom in">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
  </button>
  <button id="gwFit" type="button" aria-label="Fit the graph to the view" title="Fit graph">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>
  </button>
  <button id="gwZoomOut" type="button" aria-label="Zoom out" title="Zoom out">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
  </button>
  <span class="zoom-pct" id="gwZoomPct" aria-hidden="true">100%</span>
</div>

<div class="gw-touch-hint" aria-hidden="true">Drag to pan · pinch or +/− to zoom · tap a node</div>

<div class="gw-modal" id="gwMcp" hidden>
  <div class="gw-card" role="dialog" aria-modal="true" aria-labelledby="gwMcpTitle">
    <button class="gw-x" id="gwMcpX" type="button" aria-label="Close MCP setup" data-modal-focus>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
    </button>
    <div class="kicker">Model Context Protocol</div>
    <h2 id="gwMcpTitle">Use this graph from an agent</h2>
    <p class="gw-lede">This endpoint exposes the same cached snapshot as the page: graph queries, node detail and the site's actions as MCP tools. Read-only, rate-limited, no account.</p>
    <div class="gw-field">
      <label for="gwMcpUrl">Endpoint</label>
      <div class="gw-copyrow">
        <input id="gwMcpUrl" type="text" readonly spellcheck="false">
        <button class="gw-copy" type="button" data-copy="url">Copy</button>
      </div>
    </div>
    <div class="gw-field">
      <label for="gwMcpJson">Client config</label>
      <div class="gw-copyrow">
        <textarea id="gwMcpJson" readonly rows="6" spellcheck="false"></textarea>
        <button class="gw-copy" type="button" data-copy="json">Copy</button>
      </div>
    </div>
    <p class="gw-note">Paste the config into Cursor, Claude Desktop, VS Code or any MCP client. The demo is a snapshot: reload the page to pick up a new crawl.</p>
  </div>
</div>

<div class="sr-only" id="gwLive" role="status" aria-live="polite" aria-atomic="true"></div>
<noscript><style>body.gw-hosted #viewport { opacity: 1 !important; }</style></noscript>`;

export const HOSTED_SCRIPT = String.raw`(function () {
  "use strict";

  var cfgEl = document.getElementById("gw-viewer-config");
  var CFG = {};
  try { CFG = cfgEl ? JSON.parse(cfgEl.textContent || "{}") : {}; } catch (e) { CFG = {}; }
  var TARGET = typeof CFG.target === "string" ? CFG.target : "";
  var MCP = typeof CFG.mcp === "string" ? CFG.mcp : "";
  if (!TARGET && !MCP) return;

  var body = document.body;
  body.classList.add("gw-hosted");
  var API = typeof CFG.api === "string"
    ? CFG.api
    : location.pathname.replace(/\/graph\/?$/, "").replace(/\/+$/, "");
  function api(path) {
    if (!TARGET) return API + path;
    return API + path + (path.indexOf("?") === -1 ? "?" : "&") + "url=" + encodeURIComponent(TARGET);
  }

  function $(id) { return document.getElementById(id); }
  function on(el, type, fn, opts) { if (el) el.addEventListener(type, fn, opts || false); }

  var hud = document.querySelector(".hud");
  var svg = $("svg");
  var vg = $("viewport");
  var stage = $("stage");
  var drawer = $("drawer");
  var drawerBody = $("drawerBody");
  var drawerX = $("drawerX");
  var filters = $("filters");
  var empty = $("empty");
  var loading = document.querySelector(".loading");
  var q = $("q");
  var qResults = $("qResults");
  var clearBtn = $("gwClear");
  var search = document.querySelector(".search");
  var btnPath = $("btnPath");
  var btnLabels = $("btnLabels");
  var btnFilters = $("btnFilters");
  var btnExport = $("btnExport");
  var sTarget = $("sTarget");
  var gwState = $("gwState");
  var liveTxt = $("liveTxt");
  var gwStateSub = $("gwStateSub");
  var targetBtn = $("gwTargetBtn");
  var liveRegion = $("gwLive");
  var zoomPct = $("gwZoomPct");
  var modal = $("gwMcp");
  var modalUrl = $("gwMcpUrl");
  var modalJson = $("gwMcpJson");
  var modalX = $("gwMcpX");

  function announce(msg) { if (liveRegion) liveRegion.textContent = msg; }
  function hostOf(value) {
    try { return new URL(value).host.replace(/^www\./, ""); }
    catch (e) { return value; }
  }

  // ── layout: keep the graph and panels clear of a wrapping HUD ────
  var lastStageTop = null;
  function measureHud(notify) {
    if (!hud) return;
    var rect = hud.getBoundingClientRect();
    var top = Math.ceil(rect.bottom + 10);
    body.style.setProperty("--hud-h", Math.ceil(rect.height) + "px");
    body.style.setProperty("--stage-top", top + "px");
    if (notify && lastStageTop !== null && lastStageTop !== top) {
      window.dispatchEvent(new Event("resize"));
    }
    lastStageTop = top;
  }
  function scheduleMeasure() {
    requestAnimationFrame(function () { requestAnimationFrame(function () { measureHud(true); }); });
  }
  if (window.ResizeObserver && hud) new ResizeObserver(function () { measureHud(true); }).observe(hud);
  on(window, "resize", scheduleMeasure);

  // ── target / state ───────────────────────────────────────────────
  function formatTarget() {
    if (!TARGET || !sTarget) return;
    var u;
    try { u = new URL(TARGET); } catch (e) { return; }
    var host = u.host.replace(/^www\./, "");
    var path = (u.pathname === "/" ? "" : u.pathname) + (u.search || "");
    sTarget.textContent = host + path;
    sTarget.setAttribute("title", TARGET);
    if (targetBtn) targetBtn.setAttribute("aria-label", "Copy target URL " + TARGET);
    document.title = "Graph Observatory · " + host;
  }

  function describeState(t) {
    if (t === "SNAPSHOT") return "10-min cache";
    if (t === "LIVE") return "live patches";
    if (t === "RECONNECTING") return "retrying";
    if (t === "OFFLINE") return "unreachable";
    if (t === "EMPTY") return "no nodes";
    return "";
  }
  function syncState() {
    if (!liveTxt) return;
    var t = (liveTxt.textContent || "").trim();
    var s = t === "SNAPSHOT" ? "snapshot"
      : t === "LIVE" ? "live"
      : t === "OFFLINE" ? "error"
      : t === "RECONNECTING" ? "warn"
      : t === "EMPTY" ? "empty"
      : "pending";
    if (gwState) {
      gwState.setAttribute("data-state", s);
      gwState.setAttribute("title", t === "SNAPSHOT"
        ? "Cached snapshot. The first view crawls up to 8 pages; the snapshot is cached for 10 minutes."
        : t);
    }
    if (gwStateSub) gwStateSub.textContent = describeState(t);
    body.classList.toggle("gw-loading", t === "CONNECTING" || t === "RECONNECTING");
    body.classList.toggle("gw-offline", t === "OFFLINE");
    body.classList.toggle("gw-empty", t === "EMPTY");
    body.classList.toggle("gw-ready", t === "SNAPSHOT" || t === "LIVE");
    if (empty) {
      var title = empty.querySelector("b");
      var msg = empty.querySelector("span");
      if (t === "OFFLINE" && title && msg) {
        title.textContent = "Could not load the graph";
        msg.textContent = "The graph API did not respond. It may be rate-limited or temporarily unavailable.";
      } else if (t === "EMPTY" && title && msg) {
        title.textContent = "This graph has no nodes";
        msg.textContent = "The site was crawled, but no pages or sections were found.";
      }
    }
    var retry = $("gwRetry");
    if (retry) {
      if (t === "OFFLINE") retry.removeAttribute("hidden");
      else retry.setAttribute("hidden", "");
    }
  }
  if (liveTxt) new MutationObserver(syncState).observe(liveTxt, { childList: true, characterData: true, subtree: true });

  // ── clipboard ────────────────────────────────────────────────────
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (!ok) throw new Error("copy failed");
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    }
    return new Promise(function (resolve, reject) {
      try { legacyCopy(text); resolve(); } catch (e) { reject(e); }
    });
  }
  function flashCopy(el, label) {
    if (!el) return;
    var original = el.getAttribute("data-label") || el.textContent;
    el.setAttribute("data-label", original);
    el.textContent = label;
    el.classList.add("ok");
    setTimeout(function () { el.textContent = original; el.classList.remove("ok"); }, 1500);
  }

  // ── MCP setup dialog ─────────────────────────────────────────────
  var modalReturnFocus = null;
  function fillMcp() {
    if (!MCP) return;
    if (modalUrl) modalUrl.value = MCP;
    if (modalJson) modalJson.value = JSON.stringify({ mcpServers: { grapheway: { url: MCP } } }, null, 2);
  }
  function openModal() {
    if (!modal) return;
    modalReturnFocus = document.activeElement;
    fillMcp();
    modal.hidden = false;
    body.classList.add("gw-modal-open");
    if (modalX) modalX.focus();
  }
  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    body.classList.remove("gw-modal-open");
    if (modalReturnFocus && modalReturnFocus.focus) modalReturnFocus.focus();
  }
  function trapTab(ev) {
    if (!modal) return;
    var f = modal.querySelectorAll("a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex='-1'])");
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
  }
  on(modal, "click", function (ev) {
    if (ev.target === modal) { closeModal(); return; }
    var copyBtn = ev.target && ev.target.closest ? ev.target.closest("[data-copy]") : null;
    if (copyBtn) {
      var kind = copyBtn.getAttribute("data-copy");
      var text = kind === "json" ? (modalJson ? modalJson.value : "") : (modalUrl ? modalUrl.value : "");
      copyText(text).then(function () {
        flashCopy(copyBtn, "Copied");
        announce(kind === "json" ? "Client config copied" : "Endpoint copied");
      }, function () {
        announce("Copy failed. Select the text and copy it.");
      });
    }
  });
  on(modalX, "click", closeModal);
  on(modal, "keydown", function (ev) {
    if (ev.key === "Escape") { ev.preventDefault(); closeModal(); }
    else if (ev.key === "Tab") trapTab(ev);
  });

  // ── export ───────────────────────────────────────────────────────
  var exportBusy = false;
  function doExport() {
    if (exportBusy) return;
    exportBusy = true;
    if (btnExport) { btnExport.disabled = true; btnExport.setAttribute("aria-busy", "true"); }
    announce("Preparing graph export");
    fetch(api("/graph/v1/graph")).then(function (r) {
      if (!r.ok) throw new Error("export");
      return r.json();
    }).then(function (d) {
      var blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = (hostOf(TARGET) || "graph").replace(/[^a-z0-9.-]+/gi, "-") + "-graph.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      announce("Graph exported as JSON");
    }).catch(function () {
      announce("Export failed. Try again.");
    }).then(function () {
      exportBusy = false;
      if (btnExport) { btnExport.disabled = false; btnExport.removeAttribute("aria-busy"); }
    });
  }

  // Intercept the HUD actions before the base viewer's own listeners:
  // MCP becomes a config dialog, Export gets a busy state and a named file.
  on(hud, "click", function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    var mcp = t.closest("#btnMcp");
    if (mcp) { ev.preventDefault(); ev.stopPropagation(); openModal(); return; }
    var exp = t.closest("#btnExport");
    if (exp) { ev.preventDefault(); ev.stopPropagation(); doExport(); return; }
  }, true);

  on(targetBtn, "click", function () {
    if (!TARGET) return;
    copyText(TARGET).then(function () {
      if (targetBtn) {
        targetBtn.classList.add("copied");
        setTimeout(function () { targetBtn.classList.remove("copied"); }, 1400);
      }
      announce("Target URL copied");
    }, function () { announce("Copy failed"); });
  });

  // ── drawer / focus management ────────────────────────────────────
  var lastId = null;
  var drawerWasOpen = false;
  function focusNode(id) {
    if (!vg || !id) return;
    var els = vg.querySelectorAll(".node");
    for (var i = 0; i < els.length; i++) {
      if (els[i].getAttribute("data-id") === id) { els[i].focus(); return; }
    }
  }
  function syncDrawer() {
    if (!drawer) return;
    var open = drawer.classList.contains("open");
    if (open === drawerWasOpen) return;
    drawerWasOpen = open;
    if (open) {
      body.classList.add("gw-drawer-open");
      drawer.inert = false;
      drawer.setAttribute("aria-hidden", "false");
      var idEl = drawerBody ? drawerBody.querySelector(".id") : null;
      var h2 = drawerBody ? drawerBody.querySelector("h2") : null;
      if (idEl) lastId = idEl.textContent;
      if (drawerX) drawerX.focus();
      if (h2) announce("Details for " + h2.textContent);
    } else {
      body.classList.remove("gw-drawer-open");
      drawer.inert = true;
      drawer.setAttribute("aria-hidden", "true");
      clearFocusClasses();
      body.classList.remove("gw-focus");
      var restoreId = lastId;
      // The node elements are recreated by the base render on close; wait a
      // tick so the viewport observer has re-applied tabindex before focusing.
      if (restoreId) setTimeout(function () { focusNode(restoreId); }, 0);
    }
  }
  if (drawer) {
    drawer.inert = true;
    drawer.setAttribute("aria-hidden", "true");
    drawer.setAttribute("role", "complementary");
    drawer.setAttribute("aria-label", "Graph details");
    new MutationObserver(syncDrawer).observe(drawer, { attributes: true, attributeFilter: ["class"] });
  }
  function enhanceDrawer() {
    if (!drawerBody) return;
    var rows = drawerBody.querySelectorAll(".nb");
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i].hasAttribute("tabindex")) {
        rows[i].setAttribute("tabindex", "0");
        rows[i].setAttribute("role", "button");
      }
    }
    applyFocus();
    labelDeclutter();
  }
  if (drawerBody) new MutationObserver(enhanceDrawer).observe(drawerBody, { childList: true, subtree: true });
  on(drawerBody, "keydown", function (ev) {
    var row = ev.target && ev.target.closest ? ev.target.closest(".nb") : null;
    if (row && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); row.click(); }
  });

  // ── filters / toolbar state ──────────────────────────────────────
  function enhanceChips() {
    if (!filters) return;
    var chips = filters.querySelectorAll(".chip");
    for (var i = 0; i < chips.length; i++) {
      var chip = chips[i];
      if (!chip.hasAttribute("tabindex")) chip.setAttribute("tabindex", "0");
      chip.setAttribute("role", "button");
      chip.setAttribute("aria-pressed", chip.classList.contains("off") ? "false" : "true");
      var txt = (chip.textContent || "").replace(/\s+/g, " ").trim();
      if (!chip.hasAttribute("aria-label")) chip.setAttribute("aria-label", "Toggle " + txt);
    }
  }
  if (filters) new MutationObserver(enhanceChips).observe(filters, { childList: true, subtree: true });
  on(filters, "keydown", function (ev) {
    var chip = ev.target && ev.target.closest ? ev.target.closest(".chip") : null;
    if (chip && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); chip.click(); }
  });
  function syncToolbar() {
    if (btnPath) btnPath.setAttribute("aria-pressed", btnPath.classList.contains("on") ? "true" : "false");
    if (btnLabels) btnLabels.setAttribute("aria-pressed", btnLabels.classList.contains("on") ? "true" : "false");
    if (btnFilters) btnFilters.setAttribute("aria-expanded", filters && filters.classList.contains("open") ? "true" : "false");
  }
  if (window.MutationObserver) {
    var meta = { attributes: true, attributeFilter: ["class"] };
    if (btnPath) new MutationObserver(syncToolbar).observe(btnPath, meta);
    if (btnLabels) new MutationObserver(syncToolbar).observe(btnLabels, meta);
    if (btnFilters) new MutationObserver(syncToolbar).observe(btnFilters, meta);
    if (filters) new MutationObserver(syncToolbar).observe(filters, meta);
  }

  // ── search keyboard + aria ───────────────────────────────────────
  var activeResult = -1;
  function resultEls() { return qResults ? qResults.querySelectorAll(".item") : []; }
  function highlightResult(items) {
    for (var i = 0; i < items.length; i++) {
      var isOn = i === activeResult;
      if (isOn) items[i].classList.add("active"); else items[i].classList.remove("active");
      items[i].setAttribute("aria-selected", isOn ? "true" : "false");
    }
    var el = items[activeResult];
    if (el) {
      if (q) q.setAttribute("aria-activedescendant", el.id);
      if (el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
    } else if (q) {
      q.removeAttribute("aria-activedescendant");
    }
  }
  function enhanceResults() {
    if (!qResults || !q) return;
    var items = resultEls();
    for (var i = 0; i < items.length; i++) {
      if (!items[i].id) items[i].id = "gw-opt-" + i;
      items[i].setAttribute("role", "option");
      items[i].setAttribute("tabindex", "-1");
      if (!items[i].hasAttribute("aria-selected")) items[i].setAttribute("aria-selected", "false");
    }
    if (qResults.classList.contains("open")) {
      if (items.length) announce(items.length + " result" + (items.length === 1 ? "" : "s") + " available");
      else if (qResults.querySelector(".empty")) announce("No matching nodes");
    }
    if (activeResult >= items.length) activeResult = items.length - 1;
  }
  function syncExpanded() {
    if (!q || !qResults) return;
    var open = qResults.classList.contains("open");
    q.setAttribute("aria-expanded", open ? "true" : "false");
    if (!open) { activeResult = -1; q.removeAttribute("aria-activedescendant"); }
    syncClear();
  }
  function syncClear() {
    if (!clearBtn) return;
    if (q && q.value) clearBtn.removeAttribute("hidden");
    else clearBtn.setAttribute("hidden", "");
  }
  if (qResults && window.MutationObserver) {
    new MutationObserver(enhanceResults).observe(qResults, { childList: true, subtree: true });
    new MutationObserver(syncExpanded).observe(qResults, { attributes: true, attributeFilter: ["class"] });
  }
  on(q, "input", function () {
    activeResult = -1;
    if (q) q.removeAttribute("aria-activedescendant");
    syncClear();
  });
  on(clearBtn, "click", function () {
    if (!q) return;
    q.value = "";
    if (qResults) { qResults.classList.remove("open"); qResults.innerHTML = ""; }
    activeResult = -1;
    q.removeAttribute("aria-activedescendant");
    q.setAttribute("aria-expanded", "false");
    q.dispatchEvent(new Event("input", { bubbles: true }));
    q.focus();
    syncClear();
  });
  on(search, "keydown", function (ev) {
    var items = resultEls();
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      if (!items.length) return;
      ev.preventDefault(); ev.stopPropagation();
      activeResult = ev.key === "ArrowDown"
        ? (activeResult + 1) % items.length
        : (activeResult <= 0 ? items.length - 1 : activeResult - 1);
      highlightResult(items);
    } else if (ev.key === "Enter") {
      if (!items.length) return;
      ev.preventDefault(); ev.stopPropagation();
      var pick = items[activeResult >= 0 ? activeResult : 0];
      if (pick) pick.click();
    } else if (ev.key === "Escape") {
      ev.preventDefault(); ev.stopPropagation();
      if (q) q.value = "";
      if (qResults) { qResults.classList.remove("open"); qResults.innerHTML = ""; }
      activeResult = -1;
      if (q) { q.removeAttribute("aria-activedescendant"); q.setAttribute("aria-expanded", "false"); q.focus(); }
    }
  }, true);

  // ── nodes: keyboard, labels, focus emphasis ──────────────────────
  function nodeLabel(n) {
    var t = n.querySelector("text");
    if (t && t.textContent) return t.textContent.trim();
    return n.getAttribute("data-id") || "node";
  }
  function enhanceNodes() {
    if (!vg) return;
    var els = vg.querySelectorAll(".node");
    for (var i = 0; i < els.length; i++) {
      var n = els[i];
      var label = nodeLabel(n);
      n.setAttribute("tabindex", "0");
      n.setAttribute("role", "button");
      n.setAttribute("focusable", "true");
      n.setAttribute("aria-label", "Open details for " + label);
      if (!n.getAttribute("title")) n.setAttribute("title", label);
    }
  }
  function activateNode(n) {
    if (!n) return;
    var r = n.getBoundingClientRect();
    var x = r.left + r.width / 2;
    var y = r.top + r.height / 2;
    n.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window }));
    window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window }));
  }
  on(svg, "keydown", function (ev) {
    if (ev.key !== "Enter" && ev.key !== " " && ev.key !== "Spacebar") return;
    var n = ev.target && ev.target.closest ? ev.target.closest(".node") : null;
    if (!n) return;
    ev.preventDefault();
    activateNode(n);
  });

  function keyOf(x, y) {
    return Math.round(Number(x) * 10) + "," + Math.round(Number(y) * 10);
  }
  function transformKey(el) {
    var m = /translate\(\s*([-\d.]+)[\s,]+([-\d.]+)\s*\)/.exec(el.getAttribute("transform") || "");
    return m ? keyOf(m[1], m[2]) : "";
  }
  function clearFocusClasses() {
    if (!vg) return;
    var dim = vg.querySelectorAll(".gw-dim, .gw-neighbor");
    for (var i = 0; i < dim.length; i++) dim[i].classList.remove("gw-dim", "gw-neighbor");
    var edges = vg.querySelectorAll(".gw-focus-edge");
    for (var j = 0; j < edges.length; j++) edges[j].classList.remove("gw-focus-edge");
  }
  function applyFocus() {
    if (!vg || !drawer || !drawerBody) return;
    if (!drawer.classList.contains("open")) { body.classList.remove("gw-focus"); return; }
    var idEl = drawerBody.querySelector(".id");
    if (!idEl) { body.classList.remove("gw-focus"); clearFocusClasses(); return; }
    var id = idEl.textContent;
    lastId = id;
    var nodes = vg.querySelectorAll(".node");
    var sel = null;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].getAttribute("data-id") === id) { sel = nodes[i]; break; }
    }
    if (!sel) { body.classList.remove("gw-focus"); return; }
    var selKey = transformKey(sel);
    if (!selKey) return;
    var neighbors = {};
    var lines = vg.querySelectorAll(".edge");
    for (var j = 0; j < lines.length; j++) {
      var line = lines[j];
      line.classList.remove("gw-focus-edge");
      var k1 = keyOf(line.getAttribute("x1"), line.getAttribute("y1"));
      var k2 = keyOf(line.getAttribute("x2"), line.getAttribute("y2"));
      if (k1 === selKey) { neighbors[k2] = 1; line.classList.add("gw-focus-edge"); }
      else if (k2 === selKey) { neighbors[k1] = 1; line.classList.add("gw-focus-edge"); }
    }
    for (var k = 0; k < nodes.length; k++) {
      var n = nodes[k];
      n.classList.remove("gw-dim", "gw-neighbor");
      if (n === sel) continue;
      if (neighbors[transformKey(n)] || n.classList.contains("sel")) n.classList.add("gw-neighbor");
      else n.classList.add("gw-dim");
    }
    body.classList.add("gw-focus");
  }

  // ── label hierarchy: keep page/hub labels, hide collisions ──────
  function nodePriority(n) {
    var core = n.querySelector(".core");
    var fill = ((core && core.getAttribute("fill")) || "").toLowerCase();
    if (fill === "#7dd3fc") return 100;
    if (fill === "#f5b942") return 70;
    if (fill === "#a78bfa") return 62;
    if (fill === "#fb7185") return 60;
    if (fill === "#34d399") return 55;
    return 30;
  }
  function labelDeclutter() {
    if (!vg) return;
    var nodes = vg.querySelectorAll(".node");
    var nodeKeys = [];
    var i;
    for (i = 0; i < nodes.length; i++) nodeKeys[i] = transformKey(nodes[i]);
    var degree = {};
    var lines = vg.querySelectorAll(".edge");
    for (i = 0; i < lines.length; i++) {
      var k1 = keyOf(lines[i].getAttribute("x1"), lines[i].getAttribute("y1"));
      var k2 = keyOf(lines[i].getAttribute("x2"), lines[i].getAttribute("y2"));
      degree[k1] = (degree[k1] || 0) + 1;
      degree[k2] = (degree[k2] || 0) + 1;
    }
    var list = [];
    var stageBox = stage ? stage.getBoundingClientRect() : null;
    var stageRight = stageBox ? stageBox.right : window.innerWidth;
    for (i = 0; i < nodes.length; i++) {
      var text = nodes[i].querySelector("text");
      if (!text) continue;
      var core = nodes[i].querySelector(".core");
      var baseX = (parseFloat(core && core.getAttribute("r")) || 6) + 6;
      text.setAttribute("text-anchor", "start");
      text.setAttribute("x", baseX);
      text.classList.remove("gw-label-hidden");
      var selected = nodes[i].classList.contains("sel");
      var priority = nodePriority(nodes[i]) + Math.min(degree[nodeKeys[i]] || 0, 12) + (selected ? 500 : 0);
      list.push({ text: text, priority: priority, selected: selected, baseX: baseX });
    }
    // Measure once, after all classes are reset, so the browser does one
    // layout pass instead of one per label. Labels that would run off the
    // right of the stage flip to the left of their node.
    for (i = 0; i < list.length; i++) {
      var rect = list[i].text.getBoundingClientRect();
      if (rect.right > stageRight - 12) {
        list[i].text.setAttribute("text-anchor", "end");
        list[i].text.setAttribute("x", -list[i].baseX);
        rect = list[i].text.getBoundingClientRect();
      }
      list[i].rect = rect;
    }
    list.sort(function (a, b) { return b.priority - a.priority; });
    var boxes = [];
    // Reserve the fixed overlays so a label never renders underneath them.
    function reserve(el, pad) {
      if (!el) return;
      var cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return;
      var b = el.getBoundingClientRect();
      if (b.width && b.height) boxes.push({ l: b.left - pad, t: b.top - pad, r: b.right + pad, b: b.bottom + pad });
    }
    reserve(document.querySelector(".zoombar"), 4);
    reserve(document.querySelector(".gw-credit"), 2);
    reserve(document.querySelector(".legend"), 2);
    reserve(document.querySelector(".gw-touch-hint"), 2);
    for (i = 0; i < list.length; i++) {
      var item = list[i];
      var r = item.rect;
      if (!r.width || !r.height) continue;
      var box = { l: r.left - 2, t: r.top - 2, r: r.right + 2, b: r.bottom + 2 };
      var hit = false;
      for (var j = 0; j < boxes.length; j++) {
        var o = boxes[j];
        if (box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t) { hit = true; break; }
      }
      if (hit && !item.selected) item.text.classList.add("gw-label-hidden");
      else boxes.push(box);
    }
  }
  var declutterTimer = null;
  function scheduleDeclutter() {
    if (declutterTimer) clearTimeout(declutterTimer);
    declutterTimer = setTimeout(labelDeclutter, 70);
  }

  // ── zoom / touch ─────────────────────────────────────────────────
  function updateZoom() {
    if (!vg || !zoomPct) return;
    var m = /scale\(([-\d.]+)\)/.exec(vg.getAttribute("transform") || "");
    if (m) zoomPct.textContent = Math.round(Number(m[1]) * 100) + "%";
  }
  if (vg && window.MutationObserver) {
    new MutationObserver(function () { updateZoom(); scheduleDeclutter(); })
      .observe(vg, { attributes: true, attributeFilter: ["transform"] });
  }
  function zoomBy(dir) {
    if (!svg) return;
    var r = svg.getBoundingClientRect();
    svg.dispatchEvent(new WheelEvent("wheel", {
      deltaY: dir > 0 ? -80 : 80,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2,
      bubbles: true, cancelable: true
    }));
  }
  on($("gwZoomIn"), "click", function () { zoomBy(1); });
  on($("gwZoomOut"), "click", function () { zoomBy(-1); });
  on($("gwFit"), "click", function () {
    if (svg) svg.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, view: window }));
  });

  var touch = null;
  function touchDist(touches) {
    var dx = touches[0].clientX - touches[1].clientX;
    var dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  on(stage, "touchstart", function (ev) {
    if (ev.touches.length === 1) {
      var t = ev.touches[0];
      var node = ev.target && ev.target.closest ? ev.target.closest(".node") : null;
      touch = { kind: "drag", sx: t.clientX, sy: t.clientY };
      (node || svg).dispatchEvent(new MouseEvent("mousedown", {
        bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY, view: window
      }));
      ev.preventDefault();
    } else if (ev.touches.length === 2) {
      touch = { kind: "pinch", dist: touchDist(ev.touches) };
      ev.preventDefault();
    }
  }, { passive: false });
  on(stage, "touchmove", function (ev) {
    if (!touch) return;
    if (touch.kind === "drag" && ev.touches.length === 1) {
      var t = ev.touches[0];
      window.dispatchEvent(new MouseEvent("mousemove", {
        bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY, view: window
      }));
      ev.preventDefault();
    } else if (touch.kind === "pinch" && ev.touches.length === 2) {
      var d = touchDist(ev.touches);
      var ratio = touch.dist ? d / touch.dist : 1;
      if (ratio > 1.05 || ratio < 0.95) {
        var cx = (ev.touches[0].clientX + ev.touches[1].clientX) / 2;
        var cy = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
        svg.dispatchEvent(new WheelEvent("wheel", {
          deltaY: ratio > 1 ? -60 : 60, clientX: cx, clientY: cy, bubbles: true, cancelable: true
        }));
        touch.dist = d;
      }
      ev.preventDefault();
    }
  }, { passive: false });
  on(stage, "touchend", function () {
    if (!touch) return;
    if (touch.kind === "drag") window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, view: window }));
    touch = null;
  }, { passive: false });
  on(stage, "touchcancel", function () {
    if (touch && touch.kind === "drag") window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, view: window }));
    touch = null;
  }, { passive: false });

  // ── escape closes the topmost surface ────────────────────────────
  on(document, "keydown", function (ev) {
    if (ev.key !== "Escape") return;
    if (modal && !modal.hidden) { closeModal(); return; }
    if (drawer && drawer.classList.contains("open")) { if (drawerX) drawerX.click(); return; }
    if (filters && filters.classList.contains("open")) { if (btnFilters) btnFilters.click(); }
  });

  // ── boot ─────────────────────────────────────────────────────────
  function init() {
    formatTarget();
    if (svg) { svg.setAttribute("role", "group"); svg.setAttribute("aria-label", "Knowledge graph"); }
    if (filters) { filters.setAttribute("role", "region"); filters.setAttribute("aria-label", "Legend and filters"); }
    syncState();
    syncClear();
    syncDrawer();
    syncToolbar();
    enhanceNodes();
    labelDeclutter();
    enhanceChips();
    enhanceResults();
    enhanceDrawer();
    updateZoom();
    measureHud(false);
    // The base viewer measured the full-height stage before this chrome
    // narrowed it; re-measure so the initial layout uses the visible area.
    window.dispatchEvent(new Event("resize"));
    scheduleMeasure();
    if (loading && TARGET) {
      var note = document.createElement("span");
      note.className = "loading-note";
      note.textContent = "First view crawls up to 8 pages, then stays cached for 10 minutes.";
      loading.appendChild(note);
    }
    if (empty) {
      var retry = document.createElement("button");
      retry.id = "gwRetry";
      retry.type = "button";
      retry.className = "tbtn gw-retry";
      retry.hidden = true;
      retry.textContent = "Try again";
      retry.addEventListener("click", function () { location.reload(); });
      empty.appendChild(retry);
    }
    setTimeout(formatTarget, 80);
  }

  var settleTimer = null;
  var settled = false;
  var autoZoomed = false;
  function markSettled() {
    if (settled) return;
    settled = true;
    // A phone fit leaves a lot of unused margin (the base viewer reserves
    // 160 px on each side). One wheel step before the fade-in uses that
    // space without cropping the graph.
    if (!autoZoomed && window.matchMedia && window.matchMedia("(max-width: 720px)").matches) {
      autoZoomed = true;
      zoomBy(1);
      labelDeclutter();
    }
    body.classList.add("gw-settled");
    if (loading) loading.style.display = "none";
  }
  function settleSoon() {
    if (settled) return;
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(markSettled, 260);
  }
  if (vg && window.MutationObserver) {
    new MutationObserver(function () {
      enhanceNodes();
      applyFocus();
      labelDeclutter();
      settleSoon();
    }).observe(vg, { childList: true });
  }
  setTimeout(function () {
    var n = $("sNodes");
    if (!settled && n && (n.textContent || "").trim() !== "—") markSettled();
  }, 4000);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();`;
