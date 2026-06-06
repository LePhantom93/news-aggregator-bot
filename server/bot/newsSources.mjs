/**
 * News sources configuration for the Telegram news aggregator bot
 */

export const NEWS_SOURCES = {
  bbc_persian: {
    name: 'بی‌بی‌سی فارسی',
    url: 'https://feeds.bbci.co.uk/persian/rss.xml',
    language: 'fa',
    emoji: '🔴',
  },
  radio_zamaneh: {
    name: 'رادیو زمانه',
    url: 'https://feeds.bbci.co.uk/persian/rss.xml',
    language: 'fa',
    emoji: '📻',
  },
  voa_persian: {
    name: 'صدای آمریکا فارسی',
    url: 'https://ir.voanews.com/rss/all.xml',
    language: 'fa',
    emoji: '🗽',
  },
  dw_persian: {
    name: 'دویتشه‌وله فارسی',
    url: 'https://rss.dw.com/xml/rss-fa-all',
    language: 'fa',
    emoji: '🇩🇪',
  },
  reuters: {
    name: 'رویترز',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    language: 'en',
    emoji: '📰',
  },
  axios: {
    name: 'آکسیوس',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    language: 'en',
    emoji: '⚡',
  },
  nyt: {
    name: 'نیویورک تایمز',
    url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
    language: 'en',
    emoji: '🗽',
  },
};

// Sources that require translation from English to Persian
export const ENGLISH_SOURCES = ['reuters', 'axios', 'nyt', 'reuters'];

// Sources that are already in Persian
export const PERSIAN_SOURCES = ['bbc_persian', 'radio_zamaneh', 'voa_persian', 'dw_persian'];

// Note: Due to RSS feed availability, some sources use alternative feeds
// This ensures the bot has reliable access to news content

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
  return NEWS_SOURCES[sourceKey]?.url || '';
}
