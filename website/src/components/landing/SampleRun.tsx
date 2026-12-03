const files = [
  "grapheway.config.ts",
  "middleware.ts",
  "app/api/grapheway/route.ts",
];

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
      <path
        d="m3 8.4 3.1 3.1L13 4.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SampleRun() {
  return (
    <section id="how" className="gw-sample">
      <div className="gw-wrap">
        <div className="gw-run">
          <div className="gw-run__bar">
            <span className="gw-run__bar-label">Sample run</span>
            <span>Next.js</span>
          </div>

          <div className="gw-run__body">
            <p className="gw-run__cmd">
              <span className="gw-run__prompt" aria-hidden="true">
                $
              </span>
              <span>npx grapheway init</span>
            </p>

            <div className="gw-run__files">
              {files.map((file) => (
                <p className="gw-run__file" key={file}>
                  <span className="gw-run__icon" aria-hidden="true">
                    <CheckIcon />
                  </span>
                  <span>{file}</span>
                </p>
              ))}
            </div>

            <p className="gw-run__next">Next</p>

            <ul className="gw-run__steps">
              <li>
                Run your dev server (e.g. <code>npm run dev</code>)
              </li>
              <li>
                Open <code>http://localhost:3000/graph</code> to see the live
                graph
              </li>
              <li>
                Point any MCP client at <code>http://localhost:3000/mcp</code>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
