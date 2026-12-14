import { describe, it, expect } from 'bun:test';
import { extractUrl, parseShareTarget, isKnownVideoPlatform } from './share';

describe('extractUrl', () => {
  it('extracts a bare URL', () => {
    expect(extractUrl('https://www.tiktok.com/@food/video/123')).toBe(
      'https://www.tiktok.com/@food/video/123'
    );
  });

  it('extracts a URL from surrounding text', () => {
    const text = 'check this out https://youtu.be/abc123 so good!!';
    expect(extractUrl(text)).toBe('https://youtu.be/abc123');
  });

  it('strips trailing punctuation', () => {
    expect(extractUrl('see https://example.com/x.')).toBe('https://example.com/x');
    expect(extractUrl('link: https://example.com/x, ok?')).toBe('https://example.com/x');
  });

  it('returns null when there is no URL', () => {
    expect(extractUrl('just some text about ramen')).toBeNull();
    expect(extractUrl('')).toBeNull();
  });

  it('rejects non-http schemes', () => {
    expect(extractUrl('ftp://example.com/file')).toBeNull();
    expect(extractUrl('javascript:alert(1)')).toBeNull();
  });

  it('finds the first URL when several are present', () => {
    expect(extractUrl('a https://one.com b https://two.com')).toBe('https://one.com');
  });
});

describe('parseShareTarget', () => {
  it('reads url and title params', () => {
    const params = new URLSearchParams('url=https://tiktok.com/@x/video/1&title=Amazing ramen');
    const r = parseShareTarget(params);
    expect(r.url).toBe('https://tiktok.com/@x/video/1');
    expect(r.name).toBe('Amazing ramen');
  });

  it('falls back to text param for the name', () => {
    const params = new URLSearchParams('url=https://youtu.be/xyz&text=Some text');
    expect(parseShareTarget(params).name).toBe('Some text');
  });

  it('handles missing params', () => {
    const r = parseShareTarget(new URLSearchParams(''));
    expect(r.url).toBeNull();
    expect(r.name).toBeNull();
  });

  it('ignores a non-url url param but keeps the title', () => {
    const params = new URLSearchParams('url=not a url&title=Name');
    const r = parseShareTarget(params);
    expect(r.url).toBeNull();
    expect(r.name).toBe('Name');
  });
});

describe('isKnownVideoPlatform', () => {
  it('recognizes known platforms', () => {
    expect(isKnownVideoPlatform('https://www.tiktok.com/@x/video/1')).toBe(true);
    expect(isKnownVideoPlatform('https://youtu.be/abc')).toBe(true);
    expect(isKnownVideoPlatform('https://www.youtube.com/watch?v=abc')).toBe(true);
    expect(isKnownVideoPlatform('https://www.instagram.com/reel/abc/')).toBe(true);
  });

  it('does not flag unknown hosts', () => {
    expect(isKnownVideoPlatform('https://example.com/video')).toBe(false);
  });
});