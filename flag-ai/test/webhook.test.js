const test = require("node:test");
const assert = require("node:assert/strict");
const webhook = require("../api/webhook");

function update(text, type = "private", overrides = {}) {
  return {
    update_id: 123,
    message: {
      text,
      chat: { id: 10, type },
      from: { id: 20, is_bot: false },
      ...overrides
    }
  };
}

test("private messages become questions", () => {
  assert.equal(webhook.replyText(update("Hello FLAG")).question, "Hello FLAG");
});

test("groups require an explicit /ask command", () => {
  assert.equal(webhook.replyText(update("Hello @FLAG_AI", "group")), null);
  assert.equal(webhook.replyText(update("/ask How do NFTs work?", "group")).question, "How do NFTs work?");
});

test("/ask commands addressed to a bot are accepted in groups", () => {
  assert.equal(webhook.replyText(update("/ask@FLAG_AI What is FLAG?", "supergroup")).question, "What is FLAG?");
});

test("start and help commands are matched exactly", () => {
  assert.match(webhook.replyText(update("/start")).text, /Welcome/);
  assert.match(webhook.replyText(update("/help")).text, /Commands/);
  assert.equal(webhook.replyText(update("/starting")), null);
});

test("oversized messages and bot-authored messages are ignored", () => {
  assert.equal(webhook.replyText(update("x".repeat(1201))), null);
  assert.equal(webhook.replyText(update("hello", "private", { from: { id: 99, is_bot: true } })), null);
});

test("rate limit blocks rapid repeat requests from the same chat user", () => {
  const key = "test-chat:test-user";
  assert.equal(webhook.isRateLimited(key, 1_000_000), false);
  assert.equal(webhook.isRateLimited(key, 1_000_001), true);
  assert.equal(webhook.isRateLimited(key, 1_005_000), false);
});
