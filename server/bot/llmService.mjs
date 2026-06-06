/**
 * LLM service for translating news and generating political analysis
 * Uses the Manus built-in LLM API
 */

import axios from 'axios';

export class LLMService {
  constructor() {
    this.apiUrl = process.env.BUILT_IN_FORGE_API_URL || '';
    this.apiKey = process.env.BUILT_IN_FORGE_API_KEY || '';
    this.timeout = 30000;
  }

  /**
   * Call the LLM API
   * @param {Array} messages - List of message objects with 'role' and 'content'
   * @param {number} temperature - Temperature for generation (0-1)
   * @returns {Promise<string|null>} Generated text or null if error
   */
  async callLLM(messages, temperature = 0.7) {
    if (!this.apiUrl || !this.apiKey) {
      console.error('LLM API credentials not configured');
      return null;
    }

    try {
      const response = await axios.post(
        `${this.apiUrl}/v1/chat/completions`,
        {
          model: 'gpt-4o-mini',
          messages,
          temperature,
          max_tokens: 2000,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: this.timeout,
        }
      );

      if (response.data?.choices?.[0]?.message?.content) {
        return response.data.choices[0].message.content;
      }

      console.warn('No choices in LLM response');
      return null;
    } catch (error) {
      console.error('LLM API request failed:', error.message);
      return null;
    }
  }

  /**
   * Translate text to Persian
   * @param {string} text - Text to translate
   * @param {string} sourceLanguage - Source language code (default: en)
   * @returns {Promise<string|null>} Translated text in Persian or null if error
   */
  async translateToPersian(text, sourceLanguage = 'en') {
    if (!text || text.trim().length === 0) {
      return null;
    }

    const messages = [
      {
        role: 'system',
        content:
          'You are a professional translator. Translate the given text to Persian (Farsi). Maintain the original meaning and tone. Provide only the translation without any additional commentary.',
      },
      {
        role: 'user',
        content: `Translate this ${sourceLanguage} text to Persian:\n\n${text}`,
      },
    ];

    return this.callLLM(messages, 0.3);
  }

  /**
   * Generate political analysis from two perspectives
   * @param {string} headline - News headline
   * @param {string} articleText - Full article text
   * @returns {Promise<Object|null>} Object with 'conservative' and 'marxist' keys
   */
  async analyzeNewsDualPerspective(headline, articleText) {
    if (!headline || !articleText) {
      return null;
    }

    // Conservative analysis
    const conservativeMessages = [
      {
        role: 'system',
        content: `You are a political analyst writing from a right-wing conservative perspective. 
Analyze the given news from a conservative viewpoint, focusing on:
1. How this affects traditional values and national sovereignty
2. Economic implications from a free-market perspective
3. Impact on Iran and the broader Middle East region
4. Concerns about government overreach or international interference
Keep the analysis balanced but clearly from a conservative viewpoint. Write in Persian. Keep it concise (max 500 words).`,
      },
      {
        role: 'user',
        content: `Analyze this news from a conservative perspective:\n\nHeadline: ${headline}\n\nArticle: ${articleText.substring(0, 1500)}`,
      },
    ];

    // Marxist analysis
    const marxistMessages = [
      {
        role: 'system',
        content: `You are a political analyst writing from a Marxist left-wing perspective.
Analyze the given news from a Marxist viewpoint, focusing on:
1. Class struggle and capitalist exploitation
2. Imperialism and international power dynamics
3. Impact on working class and oppressed peoples in Iran and globally
4. Systemic inequality and structural injustice
5. Revolutionary potential and resistance movements
Keep the analysis balanced but clearly from a Marxist perspective. Write in Persian. Keep it concise (max 500 words).`,
      },
      {
        role: 'user',
        content: `Analyze this news from a Marxist perspective:\n\nHeadline: ${headline}\n\nArticle: ${articleText.substring(0, 1500)}`,
      },
    ];

    const [conservativeAnalysis, marxistAnalysis] = await Promise.all([
      this.callLLM(conservativeMessages, 0.7),
      this.callLLM(marxistMessages, 0.7),
    ]);

    if (conservativeAnalysis && marxistAnalysis) {
      return {
        conservative: conservativeAnalysis,
        marxist: marxistAnalysis,
      };
    }

    return null;
  }

  /**
   * Summarize an article in Persian
   * @param {string} articleText - Full article text
   * @param {number} maxSentences - Maximum number of sentences in summary
   * @returns {Promise<string|null>} Summarized text in Persian or null if error
   */
  async summarizeArticle(articleText, maxSentences = 3) {
    if (!articleText || articleText.trim().length === 0) {
      return null;
    }

    const messages = [
      {
        role: 'system',
        content: `Summarize the given text in Persian in no more than ${maxSentences} sentences. Maintain the key information and original meaning.`,
      },
      {
        role: 'user',
        content: `Summarize this article:\n\n${articleText.substring(0, 2000)}`,
      },
    ];

    return this.callLLM(messages, 0.3);
  }

  /**
   * Translate Persian text to English
   * @param {string} text - Text to translate
   * @returns {Promise<string|null>} Translated text in English or null if error
   */
  async translateToEnglish(text) {
    if (!text || text.trim().length === 0) {
      return null;
    }

    const messages = [
      {
        role: 'system',
        content:
          'You are a professional translator. Translate the given text to English. Maintain the original meaning and tone. Provide only the translation without any additional commentary.',
      },
      {
        role: 'user',
        content: `Translate this Persian text to English:\n\n${text}`,
      },
    ];

    return this.callLLM(messages, 0.3);
  }
}
