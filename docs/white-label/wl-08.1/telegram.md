# Private Telegram ingestion

The implementation follows the [official Telegram Bot API](https://core.telegram.org/bots/api), including getMe, setWebhook, getFile and sendMessage. The hosted API download ceiling checked during development was 20 MB. The default local setting is 16 MiB and the lower applicable upload limit wins. Unsupported or oversized media prompts direct upload. File links are temporary and restricted to the server.

## Configure in approved staging

1. Create a dedicated bot through BotFather. Keep group participation disabled. Configure the bot username without @ and enter its token and an independent 16–256 character webhook secret using letters, digits, underscore or hyphen in /admin/imports.
2. Provide a trusted public HTTPS APP_URL and enable the server Telegram gate and admin switch. Use the live provider setting for real transport. Verify the bot identity and set the webhook. The callback is /api/v1/telegram on the APP_URL host and accepts message updates with X-Telegram-Bot-Api-Secret-Token.
3. Pair an authorized test store. The ten-minute start link carries a random single-use token. Only its digest is stored. The private chat must match its sender. Verify the pending numeric chat ID in management and confirm the store and processing consent.
4. Send a permitted photo with a caption. Check the bot summary, open the authenticated store review URL, save a draft and confirm that another account cannot access it. Test album, document, video, expired pairing and disconnection before rollout. Remove the webhook with the official deleteWebhook operation and revoke a compromised bot token during incident response.

## Conversation

Use /start with a pairing link, /help for instructions, /store to list stores and /store followed by a slug to select one. /drafts returns recent private links. Reply to a summary with a price, additional media or /cancel. /disconnect revokes the active connection. A link conveys no merchant login.

Update IDs are unique. Media groups wait four seconds for related messages and produce one waiting summary. Late messages outside that window can arrive separately. Replies use both chat and message IDs. The emulator verified a 35,000 MMK photo, a two-image album and a Burmese ၄၂၀၀၀ reply that changed the matching suggestion to 42,000 MMK. Live bot delivery remains NOT RUN. No public tunnel was opened.
