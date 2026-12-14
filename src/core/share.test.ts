import { describe, it, expect } from 'bun:test';
import { extractUrl, parseShareTarget, isKnownVideoPlatform, parseYouTubeVideoId, nameFromShareText, quickDraftFrom } from './share';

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

  it('reads the Web Share Target name param (Chrome manifest mapping)', () => {
    const params = new URLSearchParams('url=https://tiktok.com/@x/video/1&name=Best ramen - TikTok');
    const r = parseShareTarget(params);
    expect(r.url).toBe('https://tiktok.com/@x/video/1');
    expect(r.name).toBe('Best ramen - TikTok');
  });

  it('prefers name over title when both are present', () => {
    const params = new URLSearchParams('url=https://youtu.be/xyz&name=FromName&title=FromTitle');
    expect(parseShareTarget(params).name).toBe('FromName');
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
describe('parseYouTubeVideoId', () => {
  it('extracts the id from watch, youtu.be, embed, and shorts URLs', () => {
    expect(parseYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(parseYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('returns null for non-YouTube or malformed URLs', () => {
    expect(parseYouTubeVideoId('https://vimeo.com/12345')).toBeNull();
    expect(parseYouTubeVideoId('https://youtube.com/watch?v=short')).toBeNull();
    expect(parseYouTubeVideoId('not a url')).toBeNull();
  });
});

describe('nameFromShareText', () => {
  it('strips platform suffixes from share-sheet titles', () => {
    expect(nameFromShareText('Viral ramen - TikTok', null)).toBe('Viral ramen');
    expect(nameFromShareText('Best tacos | Instagram', null)).toBe('Best tacos');
  });

  it('derives a platform name when there is no usable title', () => {
    expect(nameFromShareText(null, 'https://www.tiktok.com/@x/video/1')).toBe('tiktok spot');
    expect(nameFromShareText(undefined, 'https://youtu.be/abc')).toBe('youtu spot');
  });

  it('falls back to Saved spot', () => {
    expect(nameFromShareText(null, null)).toBe('Saved spot');
  });
});

describe('quickDraftFrom', () => {
  it('returns null without a url', () => {
    expect(quickDraftFrom('some text', null)).toBeNull();
  });

  it('uses a real title when the text does not contain the url', () => {
    const d = quickDraftFrom('Viral ramen - TikTok', 'https://www.tiktok.com/@food/video/1');
    expect(d).toEqual({ name: 'Viral ramen', sourceUrl: 'https://www.tiktok.com/@food/video/1' });
  });

  it('derives the name when the pasted text merely contains the url', () => {
    const d = quickDraftFrom('found this https://www.tiktok.com/@ramenking/video/7422 cool', 'https://www.tiktok.com/@ramenking/video/7422');
    expect(d?.name).toBe('tiktok spot');
  });
});
