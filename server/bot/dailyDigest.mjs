/**
 * Daily digest scheduler for sending automated news summaries
 * Sends a summary at 10:00 AM Tehran time (UTC+3:30)
 */

import schedule from 'node-schedule';
import { NewsFetcher } from './newsFetcher.mjs';
import { LLMService } from './llmService.mjs';
import { NEWS_SOURCES } from './newsSources.mjs';

export class DailyDigestScheduler {
  constructor(bot, recipientUserId) {
    this.bot = bot;
    this.recipientUserId = recipientUserId;
    this.fetcher = new NewsFetcher();
    this.llm = new LLMService();
  }

  /**
   * Send daily digest
   */
  async sendDailyDigest() {
    console.log('🕐 Starting daily digest generation...');

    try {
      // Build feeds dictionary
      const feeds = {};
      for (const [key, source] of Object.entries(NEWS_SOURCES)) {
        feeds[source.name] = source.url;
      }

      // Fetch articles from each source
      const digestArticles = {};
      for (const [sourceName, feedUrl] of Object.entries(feeds)) {
        const articles = await this.fetcher.fetchFeed(feedUrl, sourceName, 3);
        if (articles.length > 0) {
          digestArticles[sourceName] = articles.slice(0, 3);
        }
      }

      if (Object.keys(digestArticles).length === 0) {
        console.warn('❌ No articles found for daily digest');
        await this.bot.sendMessage(
          this.recipientUserId,
          '❌ متأسفانه نتوانستیم اخبار امروز را دریافت کنیم.'
        );
        return;
      }

      // Build digest message
      const now = new Date();
      const tehranTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));
      const dateStr = tehranTime.toLocaleDateString('fa-IR');
      const timeStr = tehranTime.toLocaleTimeString('fa-IR');

      let messageText = '📰 *جدیدترین اخبار برای امیر آقا*\n\n';
      messageText += `📅 ${dateStr} ${timeStr}\n\n`;
      messageText += '═'.repeat(50) + '\n\n';

      let articleCount = 1;
      for (const [sourceName, articles] of Object.entries(digestArticles)) {
        messageText += `🔹 *${sourceName}*\n\n`;

        for (const article of articles) {
          let title = article.title;

          // Translate if needed
          if (
            sourceName === 'رویترز' ||
            sourceName === 'آکسیوس' ||
            sourceName === 'نیویورک تایمز'
          ) {
            const translated = await this.llm.translateToPersian(article.title);
            if (translated) {
              title = translated;
            }
          }

          messageText += `${articleCount}. ${title}\n`;
          articleCount++;
        }

        messageText += '\n';
      }

      messageText += '═'.repeat(50) + '\n';
      messageText += 'برای اطلاعات بیشتر، بات را شروع کنید: /start';

      // Send message
      await this.bot.sendMessage(this.recipientUserId, messageText);

      console.log(`✅ Daily digest sent to user ${this.recipientUserId}`);
    } catch (error) {
      console.error('❌ Error sending daily digest:', error);
      try {
        await this.bot.sendMessage(
          this.recipientUserId,
          `❌ خطا در ارسال خلاصه روزانه: ${error.message}`
        );
      } catch (sendError) {
        console.error('❌ Error sending error message:', sendError);
      }
    }
  }

  /**
   * Schedule daily digest at 10:00 AM Tehran time
   */
  scheduleDailyDigest() {
    // Schedule for 10:00 AM every day
    // Using cron expression: 0 10 * * * (10:00 AM every day)
    // Note: This uses server local time, so we need to adjust for Tehran timezone

    // Get current time in Tehran
    const now = new Date();
    const tehranTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));

    // Create a rule for 10:00 AM Tehran time every day
    const rule = new schedule.RecurrenceRule();
    rule.hour = 10;
    rule.minute = 0;
    rule.second = 0;
    rule.tz = 'Asia/Tehran';

    const job = schedule.scheduleJob(rule, () => {
      this.sendDailyDigest().catch(console.error);
    });

    const nextRun = job.nextInvocation();
    console.log(`✅ Daily digest scheduled for ${nextRun.toLocaleString('fa-IR')} (Tehran time)`);

    return job;
  }

  /**
   * Get next digest time
   */
  getNextDigestTime() {
    const now = new Date();
    const tehranTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Tehran' }));

    let nextTime = new Date(tehranTime);
    nextTime.setHours(10, 0, 0, 0);

    if (nextTime <= tehranTime) {
      // If it's already past 10:00 AM, schedule for tomorrow
      nextTime.setDate(nextTime.getDate() + 1);
    }

    return nextTime;
  }
}
