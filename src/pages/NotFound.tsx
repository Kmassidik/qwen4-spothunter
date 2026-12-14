import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import SiteLayout from '../components/SiteLayout';
import { useSeo } from '../lib/seo';

export default function NotFound() {
  useSeo({
    title: 'Page not found — SpotHunter',
    description: 'That page does not exist. Head back to SpotHunter.',
    path: '/404'
  });

  return (
    <SiteLayout>
      <section className="notfound">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        >
          <p className="notfound-code" aria-hidden="true">404</p>
          <h1>This spot is not on the map.</h1>
          <p>
            The page you were looking for does not exist. Maybe the link was never saved,
            or the spot moved.
          </p>
          <div className="hero-actions">
            <Link to="/" className="btn-hero">Back home</Link>
            <Link to="/app" className="btn-ghost">Open the app</Link>
          </div>
        </motion.div>
      </section>
    </SiteLayout>
  );
}