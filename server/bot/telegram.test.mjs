/**
 * Test to validate Telegram bot token
 */

import { describe, it, expect } from 'vitest';
import axios from 'axios';

describe('Telegram Bot Token Validation', () => {
  it('should validate the Telegram bot token', async () => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const recipientUserId = process.env.TELEGRAM_RECIPIENT_USER_ID;

    expect(botToken, 'TELEGRAM_BOT_TOKEN should be set').toBeDefined();
    expect(recipientUserId, 'TELEGRAM_RECIPIENT_USER_ID should be set').toBeDefined();

    if (!botToken || !recipientUserId) {
      console.log('⚠️  Skipping Telegram validation - credentials not set');
      return;
    }

    try {
      // Test bot token by getting bot info
      const response = await axios.get(
        `https://api.telegram.org/bot${botToken}/getMe`,
        { timeout: 10000 }
      );

      expect(response.status).toBe(200);
      expect(response.data.ok).toBe(true);
      expect(response.data.result).toBeDefined();
      expect(response.data.result.is_bot).toBe(true);

      console.log(`✅ Bot token is valid. Bot name: @${response.data.result.username}`);
    } catch (error) {
      console.error('❌ Invalid Telegram bot token:', error.message);
      throw new Error(`Invalid Telegram bot token: ${error.message}`);
    }
  });

  it('should validate the recipient user ID format', () => {
    const recipientUserId = process.env.TELEGRAM_RECIPIENT_USER_ID;

    expect(recipientUserId, 'TELEGRAM_RECIPIENT_USER_ID should be set').toBeDefined();

    if (!recipientUserId) {
      console.log('⚠️  Skipping recipient ID validation - not set');
      return;
    }

    const userId = parseInt(recipientUserId);
    expect(isNaN(userId), 'TELEGRAM_RECIPIENT_USER_ID should be a valid number').toBe(false);
    expect(userId > 0, 'TELEGRAM_RECIPIENT_USER_ID should be positive').toBe(true);

    console.log(`✅ Recipient user ID is valid: ${userId}`);
  });
});
