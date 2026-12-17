import Link from "next/link";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__grid">
          <div>
            <p style={{ margin: 0, maxWidth: "34ch" }}>
              Hush finds the keys you leaked before the internet does. Free, in your browser, no sign-up.
            </p>
          </div>
          <div>
            <h4>Product</h4>
            <ul>
              <li><Link href="/scan">Scan a project</Link></li>
              <li><Link href="/scan?demo=1">Demo report</Link></li>
              <li><Link href="/rules">What it finds</Link></li>
            </ul>
          </div>
          <div>
            <h4>Learn</h4>
            <ul>
              <li><Link href="/playbook">Leaked a key? Start here</Link></li>
              <li><Link href="/how">How it works</Link></li>
              <li><Link href="/how#privacy">Privacy</Link></li>
            </ul>
          </div>
          <div>
            <h4>Built for</h4>
            <ul>
              <li><a href="https://rackitup.karmaenterprises.tech" target="_blank" rel="noreferrer">Rack It Up 2026</a></li>
              <li><a href="https://oxcode.ai" target="_blank" rel="noreferrer">Fix with OxCode</a></li>
            </ul>
            <h4 style={{ marginTop: 22 }}>Made by</h4>
            <ul>
              <li><a href="https://satejpatil.in" target="_blank" rel="noreferrer">Satej Patil ↗</a></li>
              <li>Ojas Mali</li>
            </ul>
          </div>
        </div>
        <div className="footer__big" aria-hidden>
          hush<span className="bar" />
        </div>
        <div className="footer__base">
          <span>Built by Team Apliss (<a href="https://satejpatil.in" target="_blank" rel="noreferrer">Satej Patil</a> &amp; Ojas Mali) for Rack It Up 2026 · Developer Tools &amp; Infra</span>
          <span>Hush never stores, sends or logs your secrets.</span>
        </div>
      </div>
    </footer>
  );
}
