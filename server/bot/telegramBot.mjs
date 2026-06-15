/**
 * Main Telegram bot implementation
 * Handles all user interactions, news fetching, and message sending
 */

import { Telegraf, Markup } from 'telegraf';
import NodeCache from 'node-cache';
import axios from 'axios';
import gTTS from 'node-gtts';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
let gtts = null; // Initialize in constructor
import { NEWS_SOURCES, getAllSourceKeys, requiresTranslation } from './newsSources.mjs';
import { NewsFetcher } from './newsFetcher.mjs';
import { LLMService } from './llmService.mjs';

export class NewsAggregatorBot {
  constructor(botToken) {
    if (!botToken) {
      throw new Error('Telegram bot token is required');
    }

    this.bot = new Telegraf(botToken);
    this.fetcher = new NewsFetcher();
    this.llm = new LLMService();
    this.gtts = new gTTS('en'); // Initialize Google TTS

    // Cache for storing articles and user selections
    this.cache = new NodeCache({ stdTTL: 3600 }); // 1 hour TTL
    this.userSelections = new Map(); // user_id -> selected_source
  }

  /**
   * Initialize bot handlers
   */
  setupHandlers() {
    // Start command
    this.bot.start(this.handleStart.bind(this));

    // Commands
    this.bot.command('briefing', this.handleBriefing.bind(this));
    this.bot.command('help', this.handleHelp.bind(this));

    // Callback queries for source selection
    this.bot.action(/^source_/, this.handleSourceSelected.bind(this));
    this.bot.action('latest_news', this.handleLatestNews.bind(this));

    // Callback queries for article actions
    this.bot.action(/^text_/, this.handleShowText.bind(this));
    this.bot.action(/^analysis_/, this.handleShowAnalysis.bind(this));
    this.bot.action('briefing_button', this.handleBriefing.bind(this));
    this.bot.action(/^audio_briefing_/, this.handleAudioBriefing.bind(this));

    // Back buttons
    this.bot.action('back_to_sources', this.handleBackToSources.bind(this));
    this.bot.action('back_to_articles', this.handleBackToArticles.bind(this));

    // Error handling
    this.bot.catch((err, ctx) => {
      console.error('Bot error:', err);
      ctx.reply('❌ متأسفانه خطایی رخ داد. لطفاً بعداً دوباره تلاش کنید.').catch(console.error);
    });
  }

  /**
   * Handle /start command
   */
  async handleStart(ctx) {
    const userId = ctx.from.id;

    const welcomeText = `🌍 *خوش آمدید به بات اخبار سیاسی*

تقدیم به امیر آقا خان تأملی

این بات برای شما اخبار سیاسی از منابع معتبر جهانی را جمع‌آوری می‌کند و آن‌ها را به فارسی ارائه می‌دهد.

لطفاً یک منبع خبری را انتخاب کنید:`;

    const keyboard = this.createSourceKeyboard();

    await ctx.reply(welcomeText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  /**
   * Create keyboard with source selection buttons
   */
  createSourceKeyboard() {
    const sources = getAllSourceKeys();
    const buttons = [];

    for (let i = 0; i < sources.length; i += 2) {
      const row = [];

      const sourceKey = sources[i];
      const source = NEWS_SOURCES[sourceKey];
      row.push(
        Markup.button.callback(
          `${source.emoji} ${source.name}`,
          `source_${sourceKey}`
        )
      );

      if (i + 1 < sources.length) {
        const sourceKey2 = sources[i + 1];
        const source2 = NEWS_SOURCES[sourceKey2];
        row.push(
          Markup.button.callback(
            `${source2.emoji} ${source2.name}`,
            `source_${sourceKey2}`
          )
        );
      }

      buttons.push(row);
    }

    // Add latest news button
    buttons.push([
      Markup.button.callback('📰 جدیدترین اخبار (آخرین 1 ساعت)', 'latest_news'),
    ]);

    // Add briefing button
    buttons.push([
      Markup.button.callback('📺 مشروح اخبار روز', 'briefing_button'),
    ]);

    return Markup.inlineKeyboard(buttons);
  }

  /**
   * Handle source selection
   */
  async handleSourceSelected(ctx) {
    const userId = ctx.from.id;
    const sourceKey = ctx.match.input.replace('source_', '');

    if (!NEWS_SOURCES[sourceKey]) {
      await ctx.answerCbQuery('❌ منبع نامعتبر');
      return;
    }

    // Store user selection
    this.userSelections.set(userId, sourceKey);

    const source = NEWS_SOURCES[sourceKey];
    const sourceName = source.name;

    await ctx.answerCbQuery(`⏳ در حال دریافت اخبار از ${sourceName}...`);

    try {
      // Fetch articles
      const articles = await this.fetcher.fetchFeed(source.url, sourceName, 10);

      if (articles.length === 0) {
        await ctx.editMessageText(
          `❌ متأسفانه نتوانستیم اخبار از ${sourceName} را دریافت کنیم.\n\nلطفاً بعداً دوباره تلاش کنید.`
        );
        return;
      }

      // Store articles in cache
      this.cache.set(`articles_${userId}`, articles);

      // Display articles
      await this.displayArticles(ctx, userId, articles, sourceName);
    } catch (error) {
      console.error('Error fetching articles:', error);
      await ctx.editMessageText(
        `❌ خطا در دریافت اخبار: ${error.message}`
      );
    }
  }

  /**
   * Display articles with action buttons
   */
  async displayArticles(ctx, userId, articles, sourceName) {
    let messageText = `📰 *اخبار از ${sourceName}*\n\n`;
    messageText += '═'.repeat(40) + '\n\n';

    // Display first 10 articles
    for (let i = 0; i < Math.min(10, articles.length); i++) {
      let title = articles[i].title;

      // Translate if needed
      if (requiresTranslation(this.userSelections.get(userId))) {
        const translated = await this.llm.translateToPersian(articles[i].title);
        if (translated) {
          title = translated;
          articles[i].translatedTitle = translated;
        }
      }

      messageText += `${i + 1}. ${title}\n\n`;
    }

    // Create buttons for all articles
    const buttons = [];
    for (let i = 0; i < Math.min(10, articles.length); i++) {
      buttons.push([
        Markup.button.callback(`📄 متن ${i + 1}`, `text_${userId}_${i}`),
        Markup.button.callback(`🔍 تحلیل ${i + 1}`, `analysis_${userId}_${i}`),
      ]);
    }

    // Add back button
    buttons.push([Markup.button.callback('🔙 بازگشت', 'back_to_sources')]);

    const keyboard = Markup.inlineKeyboard(buttons);

    await ctx.editMessageText(messageText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  /**
   * Handle showing article text
   */
  async handleShowText(ctx) {
    const userId = ctx.from.id;
    const parts = ctx.match.input.split('_');
    const articleIdx = parseInt(parts[2]);

    const articles = this.cache.get(`articles_${userId}`);
    if (!articles || articleIdx >= articles.length) {
      await ctx.answerCbQuery('❌ خبری یافت نشد');
      return;
    }

    const article = articles[articleIdx];
    let text = article.description;

    // Translate if needed
    if (article.translatedText) {
      text = article.translatedText;
    } else if (requiresTranslation(this.userSelections.get(userId))) {
      await ctx.answerCbQuery('⏳ در حال ترجمه...');
      const translated = await this.llm.translateToPersian(article.description);
      if (translated) {
        text = translated;
        article.translatedText = translated;
      }
    }

    // Truncate if too long
    if (text.length > 3500) {
      text = text.substring(0, 3500) + '\n\n... (متن کامل در وبسایت منبع)';
    }

    const messageText = `📰 *${article.title}*\n\n${text}\n\n🔗 [منبع اصلی](${article.link})`;

    const keyboard = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 بازگشت', 'back_to_articles')],
    ]);

    await ctx.editMessageText(messageText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  /**
   * Handle showing analysis
   */
  async handleShowAnalysis(ctx) {
    const userId = ctx.from.id;
    const parts = ctx.match.input.split('_');
    const articleIdx = parseInt(parts[2]);

    const articles = this.cache.get(`articles_${userId}`);
    if (!articles || articleIdx >= articles.length) {
      await ctx.answerCbQuery('❌ خبری یافت نشد');
      return;
    }

    const article = articles[articleIdx];

    await ctx.answerCbQuery('⏳ در حال تحلیل خبر...');

    try {
      // Get article text
      let text = article.description;
      if (article.translatedText) {
        text = article.translatedText;
      } else if (requiresTranslation(this.userSelections.get(userId))) {
        const translated = await this.llm.translateToPersian(article.description);
        if (translated) {
          text = translated;
        }
      }

      // Generate analysis
      const analysis = await this.llm.analyzeNewsDualPerspective(article.title, text);

      if (!analysis) {
        await ctx.editMessageText('❌ متأسفانه نتوانستیم تحلیل را تهیه کنیم.');
        return;
      }

      // Send analysis in two separate messages to avoid length limits
      let conservativeText = `🔍 *تحلیل سیاسی: ${article.title}*\n\n`;
      conservativeText += '═'.repeat(40) + '\n\n';
      conservativeText += '🔴 *دیدگاه محافظه‌کار (راست)*\n\n';
      conservativeText += analysis.conservative.substring(0, 3500);

      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_articles')],
      ]);

      // Edit original message with conservative perspective
      await ctx.editMessageText(conservativeText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });

      // Send marxist perspective as a new message
      let marxistText = '🔴 *دیدگاه مارکسیستی (چپ)*\n\n';
      marxistText += analysis.marxist.substring(0, 3500);

      await ctx.reply(marxistText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error generating analysis:', error);
      await ctx.editMessageText(`❌ خطا در تحلیل: ${error.message}`);
    }
  }

  /**
   * Handle latest news
   */
  async handleLatestNews(ctx) {
    await ctx.answerCbQuery('⏳ در حال دریافت جدیدترین اخبار...');

    try {
      // Build feeds dictionary
      const feeds = {};
      for (const [key, source] of Object.entries(NEWS_SOURCES)) {
        feeds[source.name] = source.url;
      }

      // Get latest news
      const articles = await this.fetcher.getLatestNews(feeds, 1, 3);

      if (articles.length === 0) {
        await ctx.editMessageText('❌ هیچ خبری در آخرین ساعت یافت نشد.');
        return;
      }

      // Store in cache
      const userId = ctx.from.id;
      this.cache.set(`articles_${userId}`, articles);

      let messageText = '📰 *جدیدترین اخبار (آخرین 1 ساعت)*\n\n';
      messageText += '═'.repeat(40) + '\n\n';

      for (let i = 0; i < Math.min(10, articles.length); i++) {
        let title = articles[i].title;

        // Translate if needed
        if (requiresTranslation(this.userSelections.get(userId))) {
          const translated = await this.llm.translateToPersian(articles[i].title);
          if (translated) {
            title = translated;
            articles[i].translatedTitle = translated;
          }
        }

        messageText += `${i + 1}. ${title}\n`;
        messageText += `   📍 ${articles[i].source}\n\n`;
      }

      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
      ]);

      await ctx.editMessageText(messageText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error fetching latest news:', error);
      await ctx.editMessageText(`❌ خطا: ${error.message}`);
    }
  }

  /**
   * Handle back to sources
   */
  async handleBackToSources(ctx) {
    const welcomeText = `🔙 *بازگشت به انتخاب منبع*

لطفاً یک منبع خبری را انتخاب کنید:`;

    const keyboard = this.createSourceKeyboard();

    await ctx.editMessageText(welcomeText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  /**
   * Handle back to articles
   */
  async handleBackToArticles(ctx) {
    const userId = ctx.from.id;
    const articles = this.cache.get(`articles_${userId}`);
    const sourceKey = this.userSelections.get(userId);

    if (!articles || !sourceKey) {
      await ctx.answerCbQuery('❌ لیست اخبار یافت نشد');
      return;
    }

    const sourceName = NEWS_SOURCES[sourceKey].name;
    await this.displayArticles(ctx, userId, articles, sourceName);
  }

  /**
   * Start the bot
   */
  async start() {
    this.setupHandlers();
    await this.setMyCommands();
    // Use polling instead of webhook
    await this.bot.launch({
      polling: {
        interval: 300,
        limit: 100,
        timeout: 20,
        allowedUpdates: ['message', 'callback_query']
      }
    });
    console.log('✅ Bot started successfully with polling');
  }

  /**
   * Stop the bot
   */
  async stop() {
    await this.bot.stop();
    console.log('✅ Bot stopped');
  }

  /**
   * Send a message to a specific user
   * @param {number} userId - Telegram user ID
   * @param {string} text - Message text
   * @param {Object} options - Additional options
   */
  async sendMessage(userId, text, options = {}) {
    try {
      await this.bot.telegram.sendMessage(userId, text, {
        parse_mode: 'Markdown',
        ...options,
      });
    } catch (error) {
      console.error(`Error sending message to user ${userId}:`, error);
    }
  }

  async handleBriefing(ctx) {
    await ctx.reply('📺 در حال تهیه مشروح اخبار روز...');
    try {
      const allArticles = [];
      for (const [sourceKey, source] of Object.entries(NEWS_SOURCES)) {
        try {
          const articles = await this.fetcher.fetchFeed(source.url, source.name, 2);
          allArticles.push(...articles);
        } catch (e) {
          console.error(`Error fetching ${sourceKey}:`, e);
        }
      }
      if (allArticles.length === 0) {
        await ctx.reply('❌ متأسفانه نتوانستیم اخبار را دریافت کنیم.');
        return;
      }
      const articlesText = allArticles.slice(0, 10).map((a, i) => `${i + 1}. ${a.title}`).join('\n');
      const text = await this.llm.callLLM([
        { role: 'system', content: 'تو تحلیلگر خبری متخصص هستی. اخبار را با تحلیل عمیق و زبان روان فارسی تشریح کن.' },
        { role: 'user', content: `مشروح اخبار روز:\n${articlesText}` }
      ]);
      if (!text) {
        await ctx.reply('❌ متأسفانه نتوانستیم تحلیل را تهیه کنیم.');
        return;
      }
      const briefingId = `briefing_${Date.now()}`;
      this.briefingCache = this.briefingCache || {};
      this.briefingCache[briefingId] = text;

      if (text.length > 4000) {
        await ctx.reply(`📺 مشروح اخبار روز\n\n${text.substring(0, 4000)}`);
        await ctx.reply(text.substring(4000));
      } else {
        await ctx.reply(`📺 مشروح اخبار روز\n\n${text}`);
      }
    } catch (error) {
      await ctx.reply(`خطا: ${error.message}`);
    }
  }

  async handleAudioBriefing(ctx) {
    try {
      const briefingId = ctx.match.input.replace('audio_briefing_', '');
      const text = this.briefingCache?.[briefingId];

      if (!text) {
        await ctx.reply('❌ متأسفانه نتوانستیم فایل صوتی را تهیه کنیم.');
        return;
      }

      await ctx.reply('⏳ در حال تهیه فایل صوتی...');
      const audioBuffer = await this.generateSpeech(text);

      if (audioBuffer) {
        await ctx.replyWithAudio({ source: audioBuffer }, {
          caption: '🔊 مشروح اخبار روز (صوتی)'
        });
      } else {
        const fallbackText = `🔊 *خلاصه صوتی (متن)*

${text.substring(0, 4000)}`;
        await ctx.reply(fallbackText, { parse_mode: 'Markdown' });
      }
    } catch (error) {
      console.error('Audio briefing error:', error);
      await ctx.reply(`❌ خطا: ${error.message}`);
    }
  }

  async generateSpeech(text) {
    try {
      // First translate Persian text to English
      const textToSpeak = text.substring(0, 4000);
      console.log('📝 Translating Persian text to English for TTS...');
      
      const englishText = await this.llm.translateToEnglish(textToSpeak);
      
      if (!englishText) {
        console.error('Translation failed');
        return null;
      }
      
      console.log('🔊 Generating audio from English text...');
      const tempFile = `/tmp/audio_${Date.now()}.mp3`;
      
      // Generate audio file
      await new Promise((resolve, reject) => {
        this.gtts.save(tempFile, englishText, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });

      // Read the audio file
      const audioBuffer = fs.readFileSync(tempFile);
      
      // Clean up temp file
      fs.unlinkSync(tempFile);
      
      console.log('✅ Audio file generated successfully');
      return audioBuffer;
    } catch (error) {
      console.error('TTS error:', error.message);
      return null;
    }
  }

  async handleHelp(ctx) {
    const helpText = `📚 *راهنمای استفاده از بات*

*دستورات موجود:*
/start - شروع بات و انتخاب منبع خبری
/briefing - دریافت مشروح اخبار روز
/help - نمایش این راهنما

*دکمه‌های inline:*
📄 متن - نمایش متن کامل خبر
🔍 تحلیل - تحلیل سیاسی دوگانه (محافظه‌کار + مارکسیستی)
📰 جدیدترین اخبار - آخرین اخبار 1 ساعت
📺 مشروح اخبار روز - تحلیل جامع روزانه
🔊 شنیدن صوتی - گوش دادن به مشروح صوتی
🔙 بازگشت - بازگشت به منوی قبلی

*درباره بات:*
این بات اخبار سیاسی از منابع معتبر جهانی (BBC Persian, DW Persian, NYT, BBC World, Guardian, CNN) را جمع‌آوری می‌کند و با تحلیل سیاسی دوگانه ارائه می‌دهد.`;
    
    await ctx.reply(helpText, { parse_mode: 'Markdown' });
  }

  async setMyCommands() {
    try {
      await this.bot.telegram.setMyCommands([
        { command: 'start', description: 'شروع بات و انتخاب منبع خبری' },
        { command: 'briefing', description: 'دریافت مشروح اخبار روز' },
        { command: 'help', description: 'نمایش راهنمای استفاده' }
      ]);
      console.log('✅ دستورات بات تنظیم شدند');
    } catch (error) {
      console.error('Error setting commands:', error);
    }
  }
}
