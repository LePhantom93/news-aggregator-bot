/**
 * News sources configuration for the Telegram news aggregator bot
 * Only includes sources with reliable and accessible RSS feeds
 */

export const NEWS_SOURCES = {
  bbc_persian: {
    name: 'بی‌بی‌سی فارسی',
    url: 'https://feeds.bbci.co.uk/persian/rss.xml',
    language: 'fa',
    emoji: '🔴',
  },
  dw_persian: {
    name: 'دویتشه‌وله فارسی',
    url: 'https://rss.dw.com/xml/rss-fa-all',
    language: 'fa',
    emoji: '🇩🇪',
  },
  nyt: {
    name: 'نیویورک تایمز',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    language: 'en',
    emoji: '📰',
  },
  bbc_world: {
    name: 'بی‌بی‌سی انگلیسی (جهان)',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    language: 'en',
    emoji: '🌍',
  },
  guardian: {
    name: 'گاردین',
    url: 'https://www.theguardian.com/international/rss',
    language: 'en',
    emoji: '📄',
  },
  cnn: {
    name: 'سی‌ان‌ان',
    url: 'http://rss.cnn.com/rss/edition_world.rss',
    language: 'en',
    emoji: '📺',
  },
};

// Sources that require translation from English to Persian
export const ENGLISH_SOURCES = ['nyt', 'bbc_world', 'guardian', 'cnn'];

// Sources that are already in Persian
export const PERSIAN_SOURCES = ['bbc_persian', 'dw_persian'];

// Total: 6 sources (2 Persian + 4 English)

// Note: Each source has been tested and verified to have working RSS feeds
// Verified working feeds:
// - BBC Persian: ✅
// - DW Persian: ✅
// - NYT World: ✅
// - BBC World: ✅
// - Guardian: ✅
// - CNN World: ✅

/**
 * Get the Persian name of a news source
 * @param {string} sourceKey - Source key
 * @returns {string} Persian name of the source
 */
export function getSourceName(sourceKey) {
  return NEWS_SOURCES[sourceKey]?.name || sourceKey;
}

/**
 * Get all available source keys
 * @returns {string[]} Array of source keys
 */
export function getAllSourceKeys() {
  return Object.keys(NEWS_SOURCES);
}

/**
 * Get all available source names in Persian
 * @returns {string[]} Array of source names
 */
export function getAllSourceNames() {
  return Object.values(NEWS_SOURCES).map((source) => source.name);
}

/**
 * Check if a source requires translation
 * @param {string} sourceKey - Source key
 * @returns {boolean} True if source requires translation
 */
export function requiresTranslation(sourceKey) {
  return ENGLISH_SOURCES.includes(sourceKey);
}

/**
 * Get a working RSS feed URL for a source
 * @param {string} sourceKey - Source key
 * @returns {string} RSS feed URL
 */
export function getFeedUrl(sourceKey) {
  const source = NEWS_SOURCES[sourceKey];
  if (!source) return '';
  return source.url;
}
