import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import SiteLayout from '../components/SiteLayout';
import { useSeo } from '../lib/seo';

const PRINCIPLES = [
  {
    title: 'Local-first is a feature, not a limitation',
    body: 'Your spots live in your browser\'s IndexedDB. That means the app works at the restaurant doorway with no signal, loads instantly, and no company can lose, sell, or leak your data — because there is no company holding it.'
  },
  {
    title: 'One tap beats one form',
    body: 'People do not want to fill in forms at 1am while a video plays. Capture is a single tap: the spot is saved from the link alone, and every detail (pin, address, dish) is optional and can be added later.'
  },
  {
    title: 'No AI reading your library',
    body: 'SpotHunter does not parse your spots, train on them, or "smart" anything about them. Extraction happens on the source you chose (the share link), not on your private collection.'
  },
  {
    title: 'Your data never leaves your device',
    body: 'No server stores your spots, no account to leak, no lock-in, no "contact support to delete your account" — there is no account. Everything lives in your browser and nowhere else.'
  }
];

const STACK = [
  ['React 19 + TypeScript', 'The app itself, fully typed.'],
  ['Motion (successor to Framer Motion)', 'Springs, staggered entrances, exit animations — motion as a design layer.'],
  ['MapLibre GL + OpenStreetMap', 'Real, open map tiles. No Google key, no tracking.'],
  ['IndexedDB via idb', 'Local storage that survives reloads and works offline.'],
  ['Vite + PWA', 'Fast build, installable app, share-sheet capture on mobile.']
];

export default function About() {
  useSeo({
    title: 'About SpotHunter — local-first, one-tap food spot tracker',
    description:
      'Why SpotHunter exists: viral food spots deserve a home that is not another account-gated cloud app. Local-first storage, one-tap capture, no AI, no telemetry.',
    path: '/about',
    keywords: ['local-first app', 'no account app', 'privacy food app']
  });

  return (
    <SiteLayout>
      <section className="about-hero">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          <h1>About SpotHunter</h1>
          <p className="about-lede">
            Every food app you have ever installed wants an account, a subscription, or
            access to your camera roll. SpotHunter wants one thing: a tap. Copy the link
            of a video that made you hungry, tap once, and the spot is saved — on your
            device, in your browser, forever.
          </p>
        </motion.div>
      </section>

      <section className="about-principles" aria-label="Principles">
        <h2 className="section-title">What we believe</h2>
        <div className="principle-grid">
          {PRINCIPLES.map((p, i) => (
            <motion.article
              key={p.title}
              className="principle-card"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ type: 'spring', stiffness: 320, damping: 28, delay: i * 0.05 }}
            >
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </motion.article>
          ))}
        </div>
      </section>

      <section className="about-stack" aria-label="Built with">
        <h2 className="section-title">Built with</h2>
        <ul className="stack-list">
          {STACK.map(([name, why]) => (
            <li key={name}>
              <strong>{name}</strong> — {why}
            </li>
          ))}
        </ul>
      </section>

      <section className="about-cta" aria-label="Try it">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        >
          <h2 className="section-title">Try it — it costs nothing because it stores nothing</h2>
          <Link to="/app" className="btn-hero">⚡ Open SpotHunter</Link>
        </motion.div>
      </section>
    </SiteLayout>
  );
}