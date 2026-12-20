# FLAG AI — Community Guardian

FLAG AI is a community assistant for the FLAG TON ecosystem and FLAG METAVERSE LAND. It is designed to answer project questions, explain the NFT reward concept, and run transparent community challenges.

## What this starter does

- Responds to private Telegram messages.
- In groups, responds only when a member uses `/ask your question` or `/ask@BotUsername your question` (to avoid spam).
- Uses the OpenAI API to generate answers in the user's language.
- Keeps replies factual and avoids promises about token price, profit, listings, audits, or exchange support.
- Does not hold wallets, request seed phrases, sign transactions, or distribute tokens.

## Required accounts and secrets

1. Create a Telegram bot with [@BotFather](https://t.me/BotFather) and copy its bot token.
2. Connect this repository to Vercel.
3. Add these Vercel environment variables:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_WEBHOOK_SECRET` — a long random secret used to authenticate Telegram webhook requests.
   - `OPENAI_API_KEY`
4. Deploy the project.
5. Register the webhook (replace placeholders):

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -d "url=https://<YOUR-VERCEL-DOMAIN>/api/webhook" \
  -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
```

6. Open the bot in Telegram and send `/start`. In a group, use `/ask your question`.

## Important

- Never paste bot tokens, API keys, wallet seed phrases, or private keys into public GitHub files or chat messages.
- The bot is not yet live until the required secrets are added and the webhook is registered.
- NFT rewards must be distributed manually by the project owner under clearly published rules. The bot must never ask users to connect a wallet or share recovery phrases.
- Before public launch, verify all project facts and links in the prompt below.

## Initial community challenge

**FLAG AI — 7-Day Community Builder**

1. Share one useful idea for the FLAG ecosystem.
2. Suggest one practical use for FLAG or the NFT collection.
3. Create an original slogan or community graphic.
4. Help a new member understand how to verify the official token and collection links.
5. Submit a transparent improvement suggestion.
6. Vote on the most useful community idea.
7. Publish a short weekly recap.

Any NFT reward, eligibility criteria, snapshot date, and selection method must be announced by the project owner before the challenge starts. Participation must not require buying or holding tokens.
