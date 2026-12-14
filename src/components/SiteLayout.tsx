import { Link, NavLink } from 'react-router-dom';

/**
 * Shared marketing chrome: top nav + footer. Used by Landing, About, 404.
 * The app itself (/app) renders its own topbar and does not use this.
 */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <header className="site-nav">
        <div className="site-nav-inner">
          <Link to="/" className="site-logo" aria-label="SpotHunter home">
            <span className="site-logo-mark" aria-hidden="true">◉</span> SpotHunter
          </Link>
          <nav className="site-links" aria-label="Primary">
            <NavLink to="/" end>Home</NavLink>
            <NavLink to="/about">About</NavLink>
            <Link to="/app" className="site-cta">Open the app</Link>
          </nav>
        </div>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <p>
            <strong>SpotHunter</strong> — viral food spots on a personal map.
            Local-first: your data stays in your browser. No account, no telemetry, no cloud.
          </p>
          <nav className="site-footer-links" aria-label="Footer">
            <Link to="/">Home</Link>
            <Link to="/about">About</Link>
            <Link to="/app">App</Link>
            <a href="/sitemap.xml">Sitemap</a>
          </nav>
          <p className="site-footer-fine">
            Map tiles © OpenStreetMap contributors. Made for people who save ramen spots at 2am.
          </p>
        </div>
      </footer>
    </div>
  );
}