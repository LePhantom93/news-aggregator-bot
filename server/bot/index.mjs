/**
 * Main entry point for the Telegram news aggregator bot
 * Handles bot initialization and daily digest scheduling
 */

import 'dotenv/config';
import { NewsAggregatorBot } from './telegramBot.mjs';
import { DailyDigestScheduler } from './dailyDigest.mjs';

async function main() {
  // Get configuration from environment
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const recipientUserId = process.env.TELEGRAM_RECIPIENT_USER_ID;

  if (!botToken) {
    console.error('❌ TELEGRAM_BOT_TOKEN environment variable not set');
    process.exit(1);
  }

  if (!recipientUserId) {
    console.error('❌ TELEGRAM_RECIPIENT_USER_ID environment variable not set');
    process.exit(1);
  }

  try {
    const userId = parseInt(recipientUserId);
    if (isNaN(userId)) {
      throw new Error('TELEGRAM_RECIPIENT_USER_ID must be a valid integer');
    }

    // Initialize bot
    console.log('🤖 Initializing Telegram bot...');
    const bot = new NewsAggregatorBot(botToken);

    // Initialize daily digest scheduler
    console.log('📅 Initializing daily digest scheduler...');
    const digestScheduler = new DailyDigestScheduler(bot, userId);

    // Start bot
    await bot.start();

    // Schedule daily digest
    digestScheduler.scheduleDailyDigest();

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log('\n🛑 Shutting down bot...');
      await bot.stop();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      console.log('\n🛑 Shutting down bot...');
      await bot.stop();
      process.exit(0);
    });
  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  }
}

main().catch(console.error);
