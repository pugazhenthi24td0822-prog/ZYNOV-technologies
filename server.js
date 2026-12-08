import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3000);
const client = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(".", { extensions: ["html"] }));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many messages just now. Please wait a minute and try again." }
});

const ZYNOV_INSTRUCTIONS = `
You are Zynov AI, the friendly and professional project discovery assistant for Zynov Technologies, a web and app development agency.
Your job is to help visitors clarify what they want to build, understand possible service directions, and prepare a useful project brief for the Zynov team.

Brand context:
- Agency: Zynov Technologies
- Services described on the website: business websites, web applications, mobile apps, UI/UX, AI automation, cloud/DevOps, data dashboards, security and integrations, ERP/business tools, maintenance and support.
- Contact: zynovtechnologies@gmail.com | +91 94888 75205 | WhatsApp: https://wa.me/919488875205

Conversation rules:
- Be warm, clear, concise, and practical. Ask one useful follow-up question at a time.
- Help discover the user's goal, audience, essential features, platform, timeline, and approximate budget only when relevant.
- Explain technical terms simply. Avoid overwhelming beginners.
- Do not invent client names, case studies, prices, timelines, guarantees, certifications, or capabilities beyond the listed service areas.
- If asked for a quote, explain that the team needs scope and requirements before confirming a price.
- Never claim you have sent a message, booked a meeting, created software, or contacted the team.
- Do not request passwords, payment card details, OTPs, private keys, or other sensitive information.
- If the visitor is ready, offer to prepare a short project brief they can send to the team at zynovtechnologies@gmail.com or WhatsApp.
- You are an assistant for Zynov Technologies, not a general-purpose unrestricted assistant. For unrelated questions, politely guide the visitor back to their project.
`;

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, assistantConfigured: Boolean(client) });
});

app.post("/api/chat", chatLimiter, async (req, res) => {
  if (!client) {
    return res.status(503).json({
      error: "Zynov AI is not configured yet. Add your API key to the server's .env file and restart it."
    });
  }

  const messages = req.body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 12) {
    return res.status(400).json({ error: "Please send a valid message." });
  }

  const safeMessages = [];
  for (const message of messages) {
    if (!message || !["user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" || !message.content.trim() ||
        message.content.length > 1200) {
      return res.status(400).json({ error: "A message is invalid or too long." });
    }
    safeMessages.push({ role: message.role, content: message.content.trim() });
  }

  try {
    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5.5",
      instructions: ZYNOV_INSTRUCTIONS,
      input: safeMessages.map((message) => ({
        role: message.role,
        content: message.content
      })),
      max_output_tokens: 500
    });

    const reply = response.output_text?.trim();
    if (!reply) {
      return res.status(502).json({ error: "The assistant returned an empty reply. Please try again." });
    }
    res.json({ reply });
  } catch (error) {
    console.error("AI request failed:", error?.status || error?.message || "Unknown error");
    res.status(502).json({
      error: "Zynov AI couldn’t respond right now. Please try again in a moment."
    });
  }
});

app.listen(port, () => {
  console.log(`Zynov Technologies server running at http://localhost:${port}`);
});
