const express = require("express");
const fetch = require("node-fetch");
const app = express();

app.use(express.json());

// ─── CONFIG ───────────────────────────────────────────────
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const PORT = process.env.PORT || 3000;
// ──────────────────────────────────────────────────────────

// Health check
app.get("/", (req, res) => {
  res.send("CRT Signal Server is live ✅");
});

// TradingView sends alerts here
app.post("/webhook", async (req, res) => {
  try {
    const payload = req.body;
    console.log("📩 Alert received:", payload);

    // ── Step 1: Call Claude API ──────────────────────────
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 400,
        system: `You are an NQ futures trading assistant specializing in CRT (Candle Range Theory) setups.
CRT rules: 
- Candle 1 sweep wick must break prior candle high/low by at least $10
- Candle 2 must be a strict inside bar (body and wicks fully contained within candle 1)
- Candle 3 must close past candle 1 extreme by at least $5

When given a setup alert, provide:
1. Quick validity check (does it sound clean?)
2. Key level to watch
3. Suggested stop placement
4. One sentence on market context if relevant

Be concise, direct, and trader-focused. Max 4 sentences.`,
        messages: [{
          role: "user",
          content: `CRT ${payload.direction || "unknown"} setup detected.
Ticker: ${payload.ticker || "NQ1!"}
Timeframe: ${payload.timeframe || "?"}m
Trigger Price: ${payload.price || "?"}
Time: ${payload.time || new Date().toISOString()}
Additional context: ${payload.comment || "none"}`
        }]
      })
    });

    const claudeData = await claudeResponse.json();
    const analysis = claudeData?.content?.[0]?.text || "Claude could not analyze this setup.";

    console.log("🤖 Claude says:", analysis);

    // ── Step 2: Send to Telegram ─────────────────────────
    const direction = payload.direction?.toUpperCase() || "SIGNAL";
    const emoji = direction === "BULLISH" ? "🟢" : direction === "BEARISH" ? "🔴" : "⚪";

    const message = `${emoji} *CRT ${direction} — NQ ${payload.timeframe || "?"}M*
💰 Price: \`${payload.price || "?"}\`
🕐 Time: ${payload.time || new Date().toISOString()}

🤖 *Claude Analysis:*
${analysis}`;

    await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
        parse_mode: "Markdown"
      })
    });

    console.log("📲 Telegram notified.");
    res.status(200).json({ success: true, analysis });

  } catch (err) {
    console.error("❌ Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 CRT Signal Server running on port ${PORT}`);
});
