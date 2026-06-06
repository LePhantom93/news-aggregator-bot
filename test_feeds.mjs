import axios from 'axios';

const feeds = {
  bbc: 'https://feeds.bbci.co.uk/persian/rss.xml',
  radio_zamaneh: 'https://www.radiozamaneh.com/feed/',
  voa: 'https://ir.voanews.com/rss/all.xml',
  dw: 'https://rss.dw.com/xml/rss-fa-all',
  reuters: 'https://feeds.reuters.com/reuters/worldNews',
  axios_feed: 'https://www.axios.com/feed.rss',
  nyt: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
};

for (const [name, url] of Object.entries(feeds)) {
  try {
    const response = await axios.get(url, {
      timeout: 5000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    console.log(`✅ ${name}: OK (${response.status})`);
  } catch (error) {
    console.log(`❌ ${name}: FAIL (${error.message})`);
  }
}
