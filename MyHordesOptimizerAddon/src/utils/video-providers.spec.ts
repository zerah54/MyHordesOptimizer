import { describe, expect, it } from 'vitest';

import { dailymotionProvider, isDirectVideoLink, type MatchedVideo, matchVideoLink, youtubeProvider } from './video-providers';

describe('matchVideoLink', () => {
    it('matches a YouTube watch URL', () => {
        const result: MatchedVideo | null = matchVideoLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
        expect(result?.provider).toBe(youtubeProvider);
        expect(result?.videoId).toBe('dQw4w9WgXcQ');
    });

    it('matches a youtu.be short URL', () => {
        const result: MatchedVideo | null = matchVideoLink('https://youtu.be/dQw4w9WgXcQ');
        expect(result?.provider).toBe(youtubeProvider);
        expect(result?.videoId).toBe('dQw4w9WgXcQ');
    });

    it('matches a YouTube shorts URL', () => {
        const result: MatchedVideo | null = matchVideoLink('https://www.youtube.com/shorts/dQw4w9WgXcQ');
        expect(result?.provider).toBe(youtubeProvider);
        expect(result?.videoId).toBe('dQw4w9WgXcQ');
    });

    it('matches a YouTube embed URL', () => {
        const result: MatchedVideo | null = matchVideoLink('https://www.youtube.com/embed/dQw4w9WgXcQ');
        expect(result?.provider).toBe(youtubeProvider);
        expect(result?.videoId).toBe('dQw4w9WgXcQ');
    });

    it('matches a Dailymotion video URL with a trailing slug', () => {
        const result: MatchedVideo | null = matchVideoLink('https://www.dailymotion.com/video/x7tgcev-some-title');
        expect(result?.provider).toBe(dailymotionProvider);
        expect(result?.videoId).toBe('x7tgcev');
    });

    it('matches a dai.ly short URL', () => {
        const result: MatchedVideo | null = matchVideoLink('https://dai.ly/x7tgcev');
        expect(result?.provider).toBe(dailymotionProvider);
        expect(result?.videoId).toBe('x7tgcev');
    });

    it('returns null for a non-video link', () => {
        expect(matchVideoLink('https://myhordes.eu/forum/thread/42')).toBeNull();
    });

    it('returns null for an image link (no false positive)', () => {
        expect(matchVideoLink('https://example.com/photo.png')).toBeNull();
    });

    it('returns null for a malformed URL instead of throwing (a relative path like "not a url" would resolve fine against document.baseURI, so this needs a string invalid even as a relative reference)', () => {
        expect(matchVideoLink('http://[invalid')).toBeNull();
    });
});

describe('youtubeProvider', () => {
    it('builds a predictable thumbnail URL', () => {
        expect(youtubeProvider.getThumbnailUrl('dQw4w9WgXcQ')).toBe('https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    });

    it('builds a nocookie embed URL', () => {
        expect(youtubeProvider.getEmbedUrl('dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    });
});

describe('dailymotionProvider', () => {
    it('builds the embed URL', () => {
        expect(dailymotionProvider.getEmbedUrl('x7tgcev')).toBe('https://www.dailymotion.com/embed/video/x7tgcev');
    });

    it('builds the thumbnail URL without any script call', () => {
        expect(dailymotionProvider.getThumbnailUrl('x7tgcev')).toBe('https://www.dailymotion.com/thumbnail/video/x7tgcev');
    });
});

describe('isDirectVideoLink', () => {
    it.each([
        'https://files.catbox.moe/a7axe7.mp4',
        'https://cdn.example.com/clip.MP4?x=1',
        'https://cdn.example.com/clip.webm',
    ])('matches a direct video file: %s', (href: string) => {
        expect(isDirectVideoLink(href)).toBe(true);
    });

    it.each([
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'https://example.com/mp4',
        'https://example.com/image.png',
    ])('rejects a non-file link: %s', (href: string) => {
        expect(isDirectVideoLink(href)).toBe(false);
    });
});
