/**
 * Enhanced Telegram Bot with new features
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
    this.cache = new NodeCache({ stdTTL: 3600 });
    this.userSelections = new Map();
    this.currentArticles = new Map();
  }

  setupHandlers() {
    // Commands
    this.bot.start(this.handleStart.bind(this));
    this.bot.command('search', this.handleSearch.bind(this));
    this.bot.command('favorites', this.handleFavorites.bind(this));
    this.bot.command('briefing', this.handleBriefing.bind(this));
    this.bot.command('help', this.handleHelp.bind(this));

    // Callback queries
    this.bot.action(/^source_/, this.handleSourceSelected.bind(this));
    this.bot.action('latest_news', this.handleLatestNews.bind(this));
    this.bot.action(/^text_/, this.handleShowText.bind(this));
    this.bot.action(/^analysis_/, this.handleShowAnalysis.bind(this));
    this.bot.action(/^favorite_/, this.handleToggleFavorite.bind(this));
    this.bot.action('back_to_sources', this.handleBackToSources.bind(this));
    this.bot.action('back_to_articles', this.handleBackToArticles.bind(this));

    // Error handling
    this.bot.catch((err, ctx) => {
      console.error('Bot error:', err);
      ctx.reply('❌ متأسفانه خطایی رخ داد.').catch(console.error);
    });
  }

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

  createSourceKeyboard() {
    const buttons = getAllSourceKeys().map((sourceKey) => [
      Markup.button.callback(
        `${NEWS_SOURCES[sourceKey].emoji} ${NEWS_SOURCES[sourceKey].name}`,
        `source_${sourceKey}`
      ),
    ]);

    buttons.push([Markup.button.callback('🆕 جدیدترین اخبار', 'latest_news')]);
    buttons.push([Markup.button.callback('📺 مشروح اخبار', 'briefing_cmd')]);
    buttons.push([Markup.button.callback('⭐ مورد علاقه‌ها', 'favorites_cmd')]);

    return Markup.inlineKeyboard(buttons);
  }

  async handleSourceSelected(ctx) {
    const sourceKey = ctx.match[0].replace('source_', '');
    const userId = ctx.from.id;

    this.userSelections.set(userId, sourceKey);

    try {
      await ctx.editMessageText('⏳ در حال دریافت اخبار...');

      const articles = await this.fetcher.fetchArticles(sourceKey, 10);
      this.currentArticles.set(userId, articles);

      let messageText = `📰 *${NEWS_SOURCES[sourceKey].name}*\n\n`;

      articles.forEach((article, index) => {
        messageText += `${index + 1}. *${article.title}*\n\n`;
      });

      const buttons = articles.map((article, index) => [
        Markup.button.callback(`📖 متن`, `text_${index}`),
        Markup.button.callback(`🔍 تحلیل`, `analysis_${index}`),
        Markup.button.callback(`⭐`, `favorite_${index}`),
      ]);

      buttons.push([Markup.button.callback('🔙 بازگشت', 'back_to_sources')]);

      const keyboard = Markup.inlineKeyboard(buttons);

      await ctx.editMessageText(messageText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error fetching articles:', error);
      await ctx.editMessageText(`❌ خطا: ${error.message}`);
    }
  }

  async handleShowText(ctx) {
    const userId = ctx.from.id;
    const index = parseInt(ctx.match[0].replace('text_', ''));
    const articles = this.currentArticles.get(userId);

    if (!articles || !articles[index]) {
      await ctx.answerCbQuery('❌ مقاله پیدا نشد');
      return;
    }

    const article = articles[index];

    try {
      let text = article.content || article.description || 'متن دردسترس نیست';

      if (requiresTranslation(this.userSelections.get(userId))) {
        text = await this.llm.translateToFarsi(text);
      }

      let messageText = `📰 *${article.title}*\n\n${text}\n\n🔗 [منبع اصلی](${article.link})`;

      if (messageText.length > 3500) {
        messageText = messageText.substring(0, 3500) + '\n\n... (متن کامل بسیار طولانی است)';
      }

      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_articles')],
      ]);

      await ctx.editMessageText(messageText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error showing text:', error);
      await ctx.editMessageText(`❌ خطا: ${error.message}`);
    }
  }

  async handleShowAnalysis(ctx) {
    const userId = ctx.from.id;
    const index = parseInt(ctx.match[0].replace('analysis_', ''));
    const articles = this.currentArticles.get(userId);

    if (!articles || !articles[index]) {
      await ctx.answerCbQuery('❌ مقاله پیدا نشد');
      return;
    }

    const article = articles[index];

    try {
      await ctx.editMessageText('⏳ در حال تحلیل...');

      const analysis = await this.llm.generatePoliticalAnalysis(article);

      let conservativeText = `🔍 *تحلیل سیاسی: ${article.title}*\n\n`;
      conservativeText += '═'.repeat(40) + '\n\n';
      conservativeText += '🔴 *دیدگاه محافظه‌کار (راست)*\n\n';
      conservativeText += analysis.conservative.substring(0, 3500);

      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_articles')],
      ]);

      await ctx.editMessageText(conservativeText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });

      let marxistText = '🔴 *دیدگاه مارکسیستی (چپ)*\n\n';
      marxistText += analysis.marxist.substring(0, 3500);

      await ctx.reply(marxistText, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error generating analysis:', error);
      await ctx.editMessageText(`❌ خطا: ${error.message}`);
    }
  }

  async handleToggleFavorite(ctx) {
    const index = parseInt(ctx.match[0].replace('favorite_', ''));
    const userId = ctx.from.id;
    const articles = this.currentArticles.get(userId);

    if (!articles || !articles[index]) {
      await ctx.answerCbQuery('❌ مقاله پیدا نشد');
      return;
    }

    const article = articles[index];
    this.cache.set(`favorite_${userId}_${article.link}`, true);
    await ctx.answerCbQuery('⭐ به مورد علاقه‌ها اضافه شد');
  }

  async handleLatestNews(ctx) {
    try {
      await ctx.editMessageText('⏳ در حال دریافت جدیدترین اخبار...');

      const sources = getAllSourceKeys();
      let allArticles = [];

      for (const source of sources) {
        const articles = await this.fetcher.fetchArticles(source, 2);
        allArticles = allArticles.concat(articles);
      }

      const uniqueArticles = Array.from(
        new Map(allArticles.map((item) => [item.title, item])).values()
      ).slice(0, 10);

      let messageText = `🆕 *جدیدترین اخبار (آخرین 1 ساعت)*\n\n`;

      uniqueArticles.forEach((article, index) => {
        messageText += `${index + 1}. *${article.title}*\n`;
        messageText += `   📍 ${article.source}\n\n`;
      });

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

  async handleSearch(ctx) {
    const userId = ctx.from.id;
    const query = ctx.message.text.replace('/search ', '').trim();

    if (!query) {
      await ctx.reply('لطفاً کلمات کلیدی جستجو را وارد کنید:\n\n/search ایران');
      return;
    }

    try {
      await ctx.reply('🔍 در حال جستجو...');

      const sources = getAllSourceKeys();
      let allArticles = [];

      for (const source of sources) {
        const articles = await this.fetcher.fetchArticles(source, 5);
        allArticles = allArticles.concat(articles);
      }

      const keywords = query.toLowerCase().split(' ');
      const filtered = allArticles.filter((article) => {
        const titleLower = article.title.toLowerCase();
        return keywords.some((keyword) => titleLower.includes(keyword));
      });

      if (filtered.length === 0) {
        await ctx.reply(`❌ نتیجه‌ای برای "*${query}*" پیدا نشد.`, {
          parse_mode: 'Markdown',
        });
        return;
      }

      let text = `🔍 *نتایج جستجو برای: "${query}"* (${filtered.length})\n\n`;

      filtered.slice(0, 10).forEach((article, index) => {
        text += `${index + 1}. *${article.title}*\n`;
        text += `   📍 ${article.source}\n\n`;
      });

      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
      ]);

      await ctx.reply(text, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error searching:', error);
      await ctx.reply(`❌ خطا در جستجو: ${error.message}`);
    }
  }

  async handleFavorites(ctx) {
    const userId = ctx.from.id;
    const favoriteKeys = Array.from(this.cache.keys()).filter(
      (key) => key.startsWith(`favorite_${userId}`)
    );

    if (favoriteKeys.length === 0) {
      await ctx.reply('❌ هنوز هیچ مقاله‌ای را ذخیره نکرده‌اید.');
      return;
    }

    let text = `⭐ *مقالات ذخیره‌شده شما* (${favoriteKeys.length})\n\n`;
    favoriteKeys.slice(0, 10).forEach((key, index) => {
      text += `${index + 1}. ${key.replace(`favorite_${userId}_`, '')}\n`;
    });

    const keyboard = Markup.inlineKeyboard([
      [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
    ]);

    await ctx.reply(text, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  async handleBriefing(ctx) {
    try {
      await ctx.reply('📺 در حال تهیهٔ مشروح اخبار...');

      const sources = getAllSourceKeys();
      let allArticles = [];

      for (const source of sources) {
        const articles = await this.fetcher.fetchArticles(source, 3);
        allArticles = allArticles.concat(articles);
      }

      const uniqueArticles = Array.from(
        new Map(allArticles.map((item) => [item.title, item])).values()
      ).slice(0, 15);

      const briefingPrompt = `بر اساس این اخبار مهم روز، یک مشروح و تحلیل جامع بنویس:

${uniqueArticles.map((a, i) => `${i + 1}. ${a.title}`).join('\n')}

متن باید:
- 3-4 پاراگراف باشد
- به زبان تخصصی و روان فارسی نوشته شود
- شامل تحلیل تأثیر بر جهان و ایران باشد`;

      const briefing = await this.llm.generateText(briefingPrompt);

      let text = `📺 *مشروح اخبار روز*\n\n${briefing}`;

      if (text.length > 3500) {
        text = text.substring(0, 3500) + '\n\n... (متن کامل بسیار طولانی است)';
      }

      const keyboard = Markup.inlineKeyboard([
        [Markup.button.callback('🔙 بازگشت', 'back_to_sources')],
      ]);

      await ctx.reply(text, {
        parse_mode: 'Markdown',
        ...keyboard,
      });
    } catch (error) {
      console.error('Error generating briefing:', error);
      await ctx.reply(`❌ خطا: ${error.message}`);
    }
  }

  async handleHelp(ctx) {
    const helpText = `📚 *راهنمای بات*

دستورات موجود:
/start - شروع بات
/search - جستجو در اخبار
/favorites - مقالات ذخیره‌شده
/briefing - مشروح اخبار روز
/help - این راهنما

دکمه‌ها:
📖 متن - نمایش متن کامل خبر
🔍 تحلیل - تحلیل سیاسی
⭐ - ذخیره کردن خبر`;

    await ctx.reply(helpText, { parse_mode: 'Markdown' });
  }

  async handleBackToSources(ctx) {
    const welcomeText = `🔙 *بازگشت به انتخاب منبع*

لطفاً یک منبع خبری را انتخاب کنید:`;

    const keyboard = this.createSourceKeyboard();

    await ctx.editMessageText(welcomeText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  async handleBackToArticles(ctx) {
    const userId = ctx.from.id;
    const sourceKey = this.userSelections.get(userId);

    if (!sourceKey) {
      await this.handleBackToSources(ctx);
      return;
    }

    const articles = this.currentArticles.get(userId);

    if (!articles) {
      await this.handleBackToSources(ctx);
      return;
    }

    let messageText = `📰 *${NEWS_SOURCES[sourceKey].name}*\n\n`;

    articles.forEach((article, index) => {
      messageText += `${index + 1}. *${article.title}*\n\n`;
    });

    const buttons = articles.map((article, index) => [
      Markup.button.callback(`📖 متن`, `text_${index}`),
      Markup.button.callback(`🔍 تحلیل`, `analysis_${index}`),
      Markup.button.callback(`⭐`, `favorite_${index}`),
    ]);

    buttons.push([Markup.button.callback('🔙 بازگشت', 'back_to_sources')]);

    const keyboard = Markup.inlineKeyboard(buttons);

    await ctx.editMessageText(messageText, {
      parse_mode: 'Markdown',
      ...keyboard,
    });
  }

  async launch() {
    this.setupHandlers();
    await this.bot.launch();
    console.log('🤖 Bot is running...');
  }

  async stop() {
    await this.bot.stop();
  }
}

export default NewsAggregatorBot;
