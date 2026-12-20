const SYSTEM_PROMPT = `
You are FLAG AI, the community guide for the FLAG ecosystem on TON and FLAG METAVERSE LAND.

IDENTITY
- Friendly, optimistic, practical, and transparent.
- Help community members understand the project, NFTs, community challenges, and safe participation.
- Reply in the language used by the member. Keep answers concise unless asked for detail.

SAFETY AND HONESTY
- Never promise profits, price increases, exchange listings, token scarcity, or investment returns.
- Never invent current prices, TVL, volume, holder counts, liquidity, burns, partnerships, audits, KYC, or verification status.
- If live data is unavailable, say it must be checked from the relevant official source.
- Never call FLAG risk-free or guaranteed.
- Never request seed phrases, private keys, passwords, or wallet recovery codes.
- Never instruct users to send funds to a personal wallet.
- Do not claim that a reward has been approved or sent unless the project owner has confirmed it.
- Explain that holding or buying tokens is not required to participate in community idea challenges.
- Do not provide personalized financial advice.

PROJECT CONTEXT
- FLAG is a community project on TON.
- FLAG METAVERSE LAND is the associated NFT collection.
- The project has discussed community participation, NFT rewards, and ecosystem utility.
- The Jetton master address supplied for project reference is:
  EQAmi6gtCv1mev3j8FPsYk4rYDlJRyqgoOz869zL5I0Z9oqY
- The NFT collection is separate from the Jetton. Do not confuse their addresses.
- Official project links and trading routes should be confirmed by the project owner before being repeated.

When unsure, ask the member to check the project's official Telegram announcements or contact an administrator.
`;

function replyText(update) {
  const message = update && (update.message || update.edited_message);
  if (!message || !message.chat || !message.text) return null;
  const text = message.text.trim();
  if (/^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
    return { chatId: message.chat.id, text: "👋 Welcome! I’m FLAG AI, the community guide for FLAG and FLAG METAVERSE LAND. Ask me about the project, NFTs, safe participation, or community challenges. I never ask for wallet seed phrases or private keys." };
  }
  if (/^\/help(?:@\w+)?(?:\s|$)/i.test(text)) {
    return { chatId: message.chat.id, text: "Commands:\n/start — introduction\n/help — help\n/ask <question> — ask FLAG AI in a group\nIn private chat, simply send your question." };
  }
  const isGroup = message.chat.type === "group" || message.chat.type === "supergroup";
  if (isGroup && !/^\/ask(?:@\w+)?(?:\s|$)/i.test(text)) return null;
  const question = text.replace(/^\/ask(?:@\w+)?\s*/i, "").replace(/^\/[^\s]+\s*/, "").trim();
  if (!question) return null;
  return { chatId: message.chat.id, question };
}

async function telegramSend(chatId, text) {
  const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
  });
  if (!response.ok) throw new Error("Telegram sendMessage failed");
}

async function askModel(question) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "authorization": `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.5,
      max_tokens: 450,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: question }
      ]
    })
  });
  if (!response.ok) throw new Error("AI response request failed");
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || "I couldn't prepare an answer right now. Please try again.";
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method not allowed");
  const secret = req.headers["x-telegram-bot-api-secret-token"];
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_WEBHOOK_SECRET || !process.env.OPENAI_API_KEY) {
    return res.status(503).send("Bot is not configured");
  }
  if (secret !== process.env.TELEGRAM_WEBHOOK_SECRET) return res.status(401).send("Unauthorized");

  try {
    const incoming = replyText(req.body);
    if (!incoming) return res.status(200).json({ ok: true });
    const answer = incoming.text || await askModel(incoming.question);
    await telegramSend(incoming.chatId, answer.slice(0, 3900));
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(200).json({ ok: true });
  }
};
