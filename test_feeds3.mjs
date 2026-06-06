import axios from 'axios';

const feeds = {
  bbc_persian: 'https://feeds.bbci.co.uk/persian/rss.xml',
  dw_persian: 'https://rss.dw.com/xml/rss-fa-all',
  nyt: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
  bbc_world: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  guardian: 'https://www.theguardian.com/international/rss',
  cnn: 'http://rss.cnn.com/rss/edition_world.rss',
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
