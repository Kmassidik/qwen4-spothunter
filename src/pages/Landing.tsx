import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import SiteLayout from '../components/SiteLayout';
import { useSeo } from '../lib/seo';

const FEATURES = [
  {
    icon: '⚡',
    title: 'One-tap capture',
    body: 'Copy a TikTok / Reels / YouTube link, tap once. The spot is saved instantly — name from the share title, link kept as provenance. No forms, no typing, no login.'
  },
  {
    icon: '🗺️',
    title: 'Your spots on a real map',
    body: 'Drop a pin on any saved spot and it lands on an OpenStreetMap map. Tap a pin for details, dish notes, and one-tap directions in your maps app.'
  },
  {
    icon: '📍',
    title: 'Nearby nudges',
    body: 'Share your location and wishlist spots within ~2km get flagged "nearby" — so the ramen you saved three months ago finds you when you are actually in the neighborhood.'
  },
  {
    icon: '🏷️',
    title: 'Wishlist vs tried',
    body: 'Tag spots as tried or wishlist, with the date you went and what you ordered. Your food life, sorted — not a flat list of links you never open again.'
  },
  {
    icon: '🔒',
    title: 'Local-first, truly',
    body: 'Everything lives in your browser (IndexedDB). No account, no telemetry, no cloud, no AI reading your data. Export to JSON anytime and own it forever.'
  },
  {
    icon: '📤',
    title: 'Share & export',
    body: 'Export your whole library as JSON, import it on another device, or install SpotHunter as an app (PWA) so the share sheet works from any video app.'
  }
];

const STEPS = [
  { n: '1', title: 'Copy a video link', body: 'Scrolling TikTok, Reels, or YouTube and find a spot worth keeping? Copy the share link.' },
  { n: '2', title: 'Tap capture', body: 'Open SpotHunter and hit the capture button. One tap — the spot is saved with its source link.' },
  { n: '3', title: 'Pin it when ready', body: 'Open the map, drop a pin on the spot. Now it has directions, distance, and a place on your map.' },
  { n: '4', title: 'Go eat', body: 'Mark it tried, note the dish, and let nearby-spot nudges remind you what is close by.' }
];

export default function Landing() {
  useSeo({
    title: 'SpotHunter — viral food spots on a personal map, one tap to save',
    description:
      'Save viral food spots from TikTok, Reels and YouTube with one tap. Pin them on a real map, track tried vs wishlist, get nearby nudges. Local-first: no account, no telemetry, no cloud.',
    path: '/',
    keywords: ['save tiktok food spots', 'viral restaurant tracker', 'food wishlist app']
  });

  return (
    <SiteLayout>
      <section className="hero">
        <motion.div
          className="hero-inner"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          <p className="hero-kicker">Local-first · No account · No telemetry</p>
          <h1 className="hero-title">
            That viral ramen spot?
            <br />
            <span className="hero-accent">One tap from yours.</span>
          </h1>
          <p className="hero-sub">
            SpotHunter turns the food videos you scroll past into a map of places you
            actually want to eat. Copy a link, tap once, pin it later. Your spots stay
            in your browser — no account, no cloud, no AI reading your data.
          </p>
          <div className="hero-actions">
            <Link to="/app" className="btn-hero">⚡ Open SpotHunter</Link>
            <a className="btn-ghost" href="#how">See how it works</a>
          </div>
          <p className="hero-note">
            Works as a PWA — install it and the share sheet captures spots straight from
            TikTok, Reels, and YouTube.
          </p>
        </motion.div>
      </section>

      <section className="features" aria-label="Features">
        <h2 className="section-title">Everything a food-spot hoarder needs</h2>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <motion.article
              key={f.title}
              className="feature-card"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ type: 'spring', stiffness: 320, damping: 28, delay: i * 0.05 }}
              whileHover={{ y: -4 }}
            >
              <span className="feature-icon" aria-hidden="true">{f.icon}</span>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="how" id="how" aria-label="How it works">
        <h2 className="section-title">From scroll to spot in four steps</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.n}
              className="step"
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ type: 'spring', stiffness: 320, damping: 28, delay: i * 0.07 }}
            >
              <span className="step-n" aria-hidden="true">{s.n}</span>
              <div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </section>

      <section className="privacy" aria-label="Privacy">
        <motion.div
          className="privacy-card"
          initial={{ opacity: 0, scale: 0.97 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        >
          <h2 className="section-title">Your food life is yours</h2>
          <p>
            SpotHunter stores everything in your browser. There is no server that knows
            your spots, no account to leak, no analytics watching what you eat, and no AI
            parsing your library. Export your data as JSON whenever you want — it is a
            plain file you own.
          </p>
          <ul className="privacy-list">
            <li>✓ IndexedDB local storage</li>
            <li>✓ No account, ever</li>
            <li>✓ No telemetry or analytics</li>
            <li>✓ No AI, no cloud sync</li>
            <li>✓ JSON export / import</li>
          </ul>
        </motion.div>
      </section>

      <section className="cta-band" aria-label="Get started">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        >
          <h2>Stop losing good spots to the void.</h2>
          <p>Open SpotHunter and capture your first spot in one tap.</p>
          <Link to="/app" className="btn-hero">⚡ Open the app</Link>
        </motion.div>
      </section>
    </SiteLayout>
  );
}