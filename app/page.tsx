import Link from "next/link";

const portals = [
  { href: "/gallery", title: "GALLERY", subtitle: "Images and video collections", mark: "✧" },
  { href: "/oracle", title: "ORACLE", subtitle: "Private notes and reflections", mark: "◈" },
  { href: "/contacts", title: "CONTACTS", subtitle: "People and conversations", mark: "⌘" },
  { href: "/realm#telegram", title: "TELEGRAM", subtitle: "Connect your Telegram account", mark: "➤" },
];

export default function HomePage() {
  return (
    <main className="og-home">
      <div className="og-home-glow" aria-hidden="true" />
      <header className="og-header">
        <Link href="/" className="og-wordmark">NETHERWORLD</Link>
        <Link href="/realm" className="og-account-link">SIGN IN / ACCOUNT</Link>
      </header>
      <section className="og-center">
        <p className="og-kicker">WELCOME TO THE NETHERWORLD</p>
        <h1>THE NETHERWORLD<br /><span>DOMAIN</span></h1>
        <p className="og-intro">Choose where you want to go.</p>
        <nav className="og-portals" aria-label="Main sections">
          {portals.map((portal) => (
            <Link className="og-portal" href={portal.href} key={portal.title}>
              <span className="og-portal-mark" aria-hidden="true">{portal.mark}</span>
              <span className="og-portal-title">{portal.title}</span>
              <span className="og-portal-subtitle">{portal.subtitle}</span>
              <span className="og-portal-arrow" aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
        <p className="og-signin-note">Some sections require your Signet account.</p>
      </section>
      <footer className="og-footer">
        <span>NETherworld DOMAIN</span>
        <span>2D EXPERIENCE</span>
      </footer>
    </main>
  );
}
