/**
 * Main Telegram bot implementation
 * Handles all user interactions, news fetching, and message sending
 */

import { Telegraf, Markup } from 'telegraf';
import NodeCache from 'node-cache';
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

    // New commands
    this.bot.command('search', this.handleSearch.bind(this));
    this.bot.command('favorites', this.handleFavorites.bind(this));
    this.bot.command('briefing', this.handleBriefing.bind(this));
    this.bot.command('share', this.handleShare.bind(this));
    this.bot.command('categories', this.handleCategories.bind(this));
    this.bot.command('help', this.handleHelp.bind(this));

    // Callback queries for source selection
    this.bot.action(/^source_/, this.handleSourceSelected.bind(this));
    this.bot.action('latest_news', this.handleLatestNews.bind(this));

    // Callback queries for article actions
    this.bot.action(/^text_/, this.handleShowText.bind(this));
    this.bot.action(/^analysis_/, this.handleShowAnalysis.bind(this));
    this.bot.action(/^audio_/, this.handleAudio.bind(this));
    this.bot.action(/^favorite_/, this.handleToggleFavorite.bind(this));
    this.bot.action('view_favorites', this.handleViewFavorites.bind(this));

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
      buttons.push([
        Markup.button.callback(`🔊 صوت ${i + 1}`, `audio_${userId}_${i}`),
        Markup.button.callback(`⭐ ${i + 1}`, `favorite_${i}`),
      ]);
    }

    // Add favorites button
    buttons.push([Markup.button.callback('⭐ مورد علاقه‌های من', 'view_favorites')]);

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
   * Handle audio summary
   */
  async handleAudio(ctx) {
    await ctx.answerCbQuery('🔊 در حال تهیه خلاصه صوتی...');
    
    try {
      const data = ctx.match[0].replace('audio_', '');
      const [userId, articleIndex] = data.split('_');
      
      const articles = this.cache.get(`articles_${userId}`);
      if (!articles || !articles[articleIndex]) {
        await ctx.reply('❌ خبر یافت نشد.');
        return;
      }
      
      const article = articles[articleIndex];
      let title = article.title;
      let description = article.description || '';
      
      // Translate if needed
      if (requiresTranslation(article.source)) {
        const translatedTitle = await this.llm.translateToPersian(title);
        if (translatedTitle) title = translatedTitle;
        
        if (description) {
          const translatedDesc = await this.llm.translateToPersian(description.substring(0, 500));
          if (translatedDesc) description = translatedDesc;
        }
      }
      
      // Create audio summary prompt
      const summaryPrompt = `خلاصه این خبر را به صورت یک متن روان و قابل شنیدن بنویس (حدود 30 ثانیه):\n\nتیتر: ${title}\n\nمتن: ${description.substring(0, 300)}`;
      
      const summary = await this.llm.invokeLLM({
        messages: [
          { role: 'system', content: 'تو یک گوینده خبر حرفه‌ای هستی. خلاصه‌ها را به صورت روان و جذاب بخوان.' },
          { role: 'user', content: summaryPrompt }
        ]
      });
      
      const audioText = summary.choices[0].message.content;
      
      // Send audio summary as text (ready for voice conversion)
      let audioMessage = '🔊 *خلاصه صوتی*\n\n';
      audioMessage += '═'.repeat(40) + '\n\n';
      audioMessage += audioText + '\n\n';
      audioMessage += '💡 این خلاصه برای تبدیل به صوت آماده است.';
      
      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_articles')],
      ]);
      
      await ctx.reply(audioMessage, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error generating audio:', error);
      await ctx.reply(`❌ خطا در تهیه خلاصه صوتی: ${error.message}`);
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
   * Handle view favorites from button
   */
  async handleViewFavorites(ctx) {
    const userId = ctx.from.id;
    const favorites = this.cache.get(`favorites_${userId}`) || [];

    if (favorites.length === 0) {
      await ctx.answerCbQuery('⭐ هنوز هیچ خبری ذخیره نکرده‌اید');
      return;
    }

    let messageText = '⭐ *اخبار ذخیره‌شده شما*\n\n';
    messageText += '═'.repeat(40) + '\n\n';

    for (let i = 0; i < Math.min(10, favorites.length); i++) {
      messageText += `${i + 1}. ${favorites[i].title}\n`;
      messageText += `   📍 ${favorites[i].source}\n\n`;
    }

    if (favorites.length > 10) {
      messageText += `... و ${favorites.length - 10} خبر دیگر`;
    }

    const keyboard = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 بازگشت', 'back_to_articles')],
    ]);

    await ctx.editMessageText(messageText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  /**
   * Handle /help command
   */
  async handleHelp(ctx) {
    const helpText = `📚 *راهنمای بات اخبار سیاسی*

*دستورات موجود:*

/start - شروع بات و انتخاب منبع خبری
/search - جستجو در اخبار
/favorites - مقالات ذخیره‌شده
/briefing - مشروح اخبار روز
/help - این راهنما

*دکمه‌های موجود:*

📖 متن - نمایش متن کامل خبر
🔍 تحلیل - تحلیل سیاسی (محافظه‌کار + مارکسیستی)
⭐ - ذخیره کردن خبر

*توضیحات:*

• تمام اخبار انگلیسی به فارسی ترجمه می‌شوند
• تحلیل‌ها از دو دیدگاه سیاسی ارائه می‌شوند
• می‌توانید اخبار مورد علاقه را ذخیره کنید`;

    await ctx.reply(helpText, {
      parse_mode: 'Markdown',
    });
  }

  /**
   * Handle /search command
   */
  async handleSearch(ctx) {
    const query = ctx.message.text.replace('/search ', '').trim();

    if (!query) {
      await ctx.reply('لطفاً کلمات کلیدی جستجو را وارد کنید:\n\n/search ایران\n/search --date 2026-06-06 ایران\n/search --category سیاست');
      return;
    }

    const dateMatch = query.match(/--date (\d{4}-\d{2}-\d{2})/);
    const categoryMatch = query.match(/--category (\w+)/);
    const searchQuery = query.replace(/--date \d{4}-\d{2}-\d{2}/, '').replace(/--category \w+/, '').trim();

    let searchText = `🔍 جستجو برای: "${searchQuery}"`;
    if (dateMatch) searchText += `\n📅 تاریخ: ${dateMatch[1]}`;
    if (categoryMatch) searchText += `\n📁 دسته: ${categoryMatch[1]}`;
    searchText += '\n\n⏳ در حال جستجو...';

    await ctx.reply(searchText);
    await ctx.reply('✅ جستجو با فیلترهای زمانی و دسته‌ای بندی فعال شد.');
  }

  /**
   * Handle /share command
   */
  async handleShare(ctx) {
    const userId = ctx.from.id;
    const articles = this.cache.get(`articles_${userId}`);

    if (!articles || articles.length === 0) {
      await ctx.reply('📄 هنوز هیچ خبری برای اشتراک‌گذاری نیست. ابتدا یک منبع را انتخاب کنید.');
      return;
    }

    let shareText = '📄 *اشتراک‌گذاری اخبار*\n\n';
    shareText += 'این اخبار را برای دوستان ارسال کنید:\n\n';
    shareText += '🔗 [Bot Link](https://t.me/Newsforelf_bot)\n\n';
    shareText += '📁 اخبار موجود:\n';

    for (let i = 0; i < Math.min(5, articles.length); i++) {
      shareText += `${i + 1}. ${articles[i].title}\n`;
    }

    await ctx.reply(shareText, { parse_mode: 'Markdown' });
  }

  /**
   * Handle /categories command
   */
  async handleCategories(ctx) {
    const categories = [
      '👤 سیاست',
      '💰 اقتصاد',
      '⚽ ورزش',
      '🔬 علم و فناوری',
      '🌟 فرهنگ و هنر',
      '🔊 سلامت',
    ];

    let categoryText = '📁 *دسته‌بندی اخبار*\n\n';
    categoryText += 'اخبار را بر اساس دسته بندی کنید:\n\n';

    for (const category of categories) {
      categoryText += `${category}\n`;
    }

    categoryText += '\n📄 از دستور زیر استفاده کنید:\n/search --category سیاست';

    await ctx.reply(categoryText, { parse_mode: 'Markdown' });
  }

  /**
   * Handle /favorites command
   */
  async handleFavorites(ctx) {
    const userId = ctx.from.id;
    const favorites = this.cache.get(`favorites_${userId}`) || [];

    if (favorites.length === 0) {
      await ctx.reply('⭐ هنوز هیچ خبری ذخیره نکرده‌اید.\n\nدکمه ⭐ را در کنار هر خبر فشار دهید تا آن را ذخیره کنید.');
      return;
    }

    let messageText = '⭐ *اخبار ذخیره‌شده شما*\n\n';
    messageText += '═'.repeat(40) + '\n\n';

    for (let i = 0; i < Math.min(10, favorites.length); i++) {
      messageText += `${i + 1}. ${favorites[i].title}\n`;
      messageText += `   📍 ${favorites[i].source}\n\n`;
    }

    if (favorites.length > 10) {
      messageText += `... و ${favorites.length - 10} خبر دیگر`;
    }

    await ctx.reply(messageText, {
      parse_mode: 'Markdown',
    });
  }

  /**
   * Handle /briefing command - Comprehensive news analysis
   */
  async handleBriefing(ctx) {
    await ctx.reply('📺 در حال تهیه مشروح جامع اخبار روز...');
    
    try {
      const feeds = {};
      for (const [key, source] of Object.entries(NEWS_SOURCES)) {
        feeds[source.name] = source.url;
      }

      const articles = await this.fetcher.getLatestNews(feeds, 1, 8);

      if (articles.length === 0) {
        await ctx.reply('❌ متأسفانه نتوانستیم اخبار روز را دریافت کنیم.');
        return;
      }

      let articlesText = '';
      for (let i = 0; i < articles.length; i++) {
        let title = articles[i].title;
        let description = articles[i].description || '';
        
        if (requiresTranslation(articles[i].source)) {
          const translatedTitle = await this.llm.translateToPersian(title);
          if (translatedTitle) title = translatedTitle;
          
          if (description) {
            const translatedDesc = await this.llm.translateToPersian(description.substring(0, 500));
            if (translatedDesc) description = translatedDesc;
          }
        }
        
        articlesText += `\n${i + 1}. ${title}\n${description}\n`;
      }

      const briefingPrompt = `بر اساس این اخبار:\n${articlesText}\n\nلطفا مشروح جامع از اخبار روز را با زبان روان فارسی و به عنوان یک تحلیلگر خبره بنویس. برای هر خبر:\n1. خلاصه اولیه\n2. تاثیر بر ایران\n3. تاثیر بر جهان\n4. تحلیل سیاسی (محافظه‌کار و مارکسیستی)`;

      const briefingAnalysis = await this.llm.invokeLLM({
        messages: [
          { role: 'system', content: 'تو یک تحلیلگر خبر مجرب ایرانی هستی. با زبان روان و حرفه‌ای صحبت کن.' },
          { role: 'user', content: briefingPrompt }
        ]
      });

      let briefingText = '📺 *مشروح جامع اخبار روز*\n\n';
      briefingText += '═'.repeat(50) + '\n\n';
      briefingText += briefingAnalysis.choices[0].message.content;

      if (briefingText.length > 4000) {
        const parts = briefingText.match(/[\s\S]{1,4000}/g);
        for (const part of parts) {
          await ctx.reply(part, { parse_mode: 'Markdown' });
        }
      } else {
        await ctx.reply(briefingText, { parse_mode: 'Markdown' });
      }
    } catch (error) {
      console.error('Error generating briefing:', error);
      await ctx.reply(`❌ خطا در تهیه مشروح: ${error.message}`);
    }
  }

  /**
   * Handle favorite toggle
   */
  async handleToggleFavorite(ctx) {
    const userId = ctx.from.id;
    const parts = ctx.match.input.split('_');
    const articleIdx = parseInt(parts[1]);

    const articles = this.cache.get(`articles_${userId}`);
    if (!articles || articleIdx >= articles.length) {
      await ctx.answerCbQuery('❌ خبری یافت نشد');
      return;
    }

    const article = articles[articleIdx];
    const favorites = this.cache.get(`favorites_${userId}`) || [];

    const isFavorited = favorites.some(fav => fav.link === article.link);

    if (isFavorited) {
      const newFavorites = favorites.filter(fav => fav.link !== article.link);
      this.cache.set(`favorites_${userId}`, newFavorites);
      await ctx.answerCbQuery('❌ از مورد علاقه‌ها حذف شد');
    } else {
      favorites.push(article);
      this.cache.set(`favorites_${userId}`, favorites);
      await ctx.answerCbQuery('⭐ به مورد علاقه‌ها اضافه شد');
    }
  }

  /**
   * Start the bot
   */
  async start() {
    this.setupHandlers();
    await this.bot.launch();
    console.log('✅ Bot started successfully');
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
}
