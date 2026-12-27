import Link from "next/link";

export default function HomePage() {
  return (
    <main className="entrance-page">
      <div className="weather-layer" aria-hidden="true" />
      <div className="moon-haze" aria-hidden="true" />
      <header className="entrance-header">
        <span className="crest-mark" aria-hidden="true">N</span>
        <span className="wordmark">NETHERWORLD CASTLE</span>
        <span className="header-rule" />
        <span className="header-caption">THE ROYAL DOMAIN</span>
      </header>
      <section className="gate-scene">
        <div className="gate-silhouette" aria-hidden="true">
          <div className="gate-tower gate-tower-left" />
          <div className="gate-tower gate-tower-right" />
          <div className="gate-arch">
            <div className="gate-inner">
              <div className="gate-door gate-door-left" />
              <div className="gate-door gate-door-right" />
              <div className="gate-seal">N</div>
            </div>
          </div>
          <span className="gate-flame gate-flame-left" />
          <span className="gate-flame gate-flame-right" />
        </div>
        <div className="entrance-copy">
          <p className="eyebrow">THE CASTLE IS THE ENTIRE WORLD</p>
          <h1>Netherworld<br /><em>Castle.</em></h1>
          <p className="entrance-description">Beyond the iron gate lies an ancient royal domain of halls, galleries, private chambers and the Imperial Sanctum. Enter by your Signet.</p>
          <Link className="gate-action" href="/realm">
            <span>Approach the Signet Portal</span>
            <span className="action-arrow" aria-hidden="true">↗</span>
          </Link>
          <p className="entrance-footnote">AUTHORIZED RESIDENTS · SIGNET ACCESS</p>
        </div>
      </section>
      <footer className="entrance-footer">
        <span>ANCIENT STONE · IRON · SILENCE</span>
        <span className="footer-divider" />
        <span>THE NETHERWORLD DOMAIN</span>
      </footer>
    </main>
  );
}
