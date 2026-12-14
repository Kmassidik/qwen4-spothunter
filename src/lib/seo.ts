import { useEffect } from 'react';

interface SeoMeta {
  title: string;
  description: string;
  /** Path relative to site root, e.g. "/about". Defaults to current path. */
  path?: string;
  /** Extra keywords beyond the defaults. */
  keywords?: string[];
}

const SITE_URL = 'https://spothunter.app';
const DEFAULT_KEYWORDS = [
  'viral food spots',
  'food spot tracker',
  'restaurant wishlist',
  'local-first food app',
  'no account food app',
  'TikTok food map',
  'save restaurants',
  'food map',
  'personal food map'
];

function setMeta(selector: string, attr: string, value: string, create = true) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el && !create) return;
  if (!el) {
    el = document.createElement('meta');
    const [key, val] = selector.replace(/meta\[|\]/g, '').split('=');
    el.setAttribute(key.replace(/["']/g, ''), val.replace(/["']/g, ''));
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

/**
 * Per-route SEO: document title, description, keywords, canonical,
 * Open Graph + Twitter cards. Runs on mount and cleans up nothing
 * (each route sets its own values; that is the model).
 */
export function useSeo({ title, description, path, keywords }: SeoMeta) {
  useEffect(() => {
    document.title = title;
    setMeta('meta[name="description"]', 'content', description);
    setMeta(
      'meta[name="keywords"]',
      'content',
      [...DEFAULT_KEYWORDS, ...(keywords ?? [])].join(', ')
    );

    const canonical = `${SITE_URL}${path ?? window.location.pathname}`;
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonical;

    // Open Graph
    setMeta('meta[property="og:title"]', 'content', title);
    setMeta('meta[property="og:description"]', 'content', description);
    setMeta('meta[property="og:url"]', 'content', canonical);
    setMeta('meta[property="og:type"]', 'content', 'website');
    setMeta('meta[property="og:site_name"]', 'content', 'SpotHunter');

    // Twitter card
    setMeta('meta[name="twitter:card"]', 'content', 'summary_large_image');
    setMeta('meta[name="twitter:title"]', 'content', title);
    setMeta('meta[name="twitter:description"]', 'content', description);
  }, [title, description, path, keywords]);
}

export { SITE_URL };