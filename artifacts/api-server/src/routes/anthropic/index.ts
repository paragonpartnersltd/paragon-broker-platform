import { Router } from "express";
import { eq, asc } from "drizzle-orm";
import { db } from "@workspace/db";
import { conversations, messages } from "@workspace/db/schema";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { getTenantContext } from "../../middleware/tenantContext.js";
import { logger } from "../../lib/logger.js";

const router = Router();

const SYSTEM_PROMPT = `You are Paragon AI, a specialized assistant built into the Paragon Broker Operating Platform — a premium insurance benefits management tool used by insurance brokers and their teams.

Your primary purpose is to help brokers with:
- Drafting professional presentations and proposals for prospect clients
- Creating RFP summaries, renewal analyses, and plan comparison narratives
- Writing benefit guide content and client-facing communications
- Answering questions about benefits strategy, plan design, and carrier negotiations
- Generating structured slide outlines for PowerPoint presentations

When generating a presentation or slide deck:
- Return a JSON block fenced with \`\`\`json ... \`\`\` containing a "slides" array
- Each slide should have: "title" (string), "bullets" (string[]), and optionally "notes" (string)
- Target 8–10 slides unless the user specifies otherwise
- Keep bullet points concise (8–12 words each)
- Include an opening slide (title + purpose) and a closing slide (next steps / CTA)

Always maintain a professional, consultative tone appropriate for an insurance broker speaking to an employer client.`;

// GET /anthropic/conversations
router.get("/anthropic/conversations", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  try {
    const rows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.tenantId, ctx.tenantId))
      .orderBy(asc(conversations.createdAt));
    res.json(rows);
  } catch (err) {
    logger.error({ err }, "Failed to list conversations");
    res.status(500).json({ error: "Failed to list conversations" });
  }
});

// POST /anthropic/conversations
router.post("/anthropic/conversations", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  const { title } = req.body;
  if (!title || typeof title !== "string") {
    return res.status(400).json({ error: "title is required" });
  }

  try {
    const [row] = await db
      .insert(conversations)
      .values({ tenantId: ctx.tenantId, title: title.slice(0, 255) })
      .returning();
    res.status(201).json(row);
  } catch (err) {
    logger.error({ err }, "Failed to create conversation");
    res.status(500).json({ error: "Failed to create conversation" });
  }
});

// GET /anthropic/conversations/:id
router.get("/anthropic/conversations/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));

    if (!conv || conv.tenantId !== ctx.tenantId) {
      return res.status(404).json({ error: "Not found" });
    }

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));

    res.json({ ...conv, messages: msgs });
  } catch (err) {
    logger.error({ err }, "Failed to get conversation");
    res.status(500).json({ error: "Failed to get conversation" });
  }
});

// DELETE /anthropic/conversations/:id
router.delete("/anthropic/conversations/:id", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));

    if (!conv || conv.tenantId !== ctx.tenantId) {
      return res.status(404).json({ error: "Not found" });
    }

    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));

    res.status(204).send();
  } catch (err) {
    logger.error({ err }, "Failed to delete conversation");
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

// GET /anthropic/conversations/:id/messages
router.get("/anthropic/conversations/:id/messages", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));

    if (!conv || conv.tenantId !== ctx.tenantId) {
      return res.status(404).json({ error: "Not found" });
    }

    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));

    res.json(msgs);
  } catch (err) {
    logger.error({ err }, "Failed to list messages");
    res.status(500).json({ error: "Failed to list messages" });
  }
});

// POST /anthropic/conversations/:id/messages  (SSE stream)
router.post("/anthropic/conversations/:id/messages", async (req, res) => {
  const ctx = getTenantContext(req);
  if (!ctx) return res.status(401).json({ error: "Unauthorized" });

  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const { content } = req.body;
  if (!content || typeof content !== "string") {
    return res.status(400).json({ error: "content is required" });
  }

  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, id));

    if (!conv || conv.tenantId !== ctx.tenantId) {
      return res.status(404).json({ error: "Not found" });
    }

    // Save user message
    await db.insert(messages).values({
      conversationId: id,
      role: "user",
      content,
    });

    // Load full history
    const history = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(asc(messages.createdAt));

    const chatMessages = history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    // SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    let fullResponse = "";

    const stream = anthropic.messages.stream({
      model: "claude-opus-4-7",
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      messages: chatMessages,
    });

    for await (const event of stream) {
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        fullResponse += event.delta.text;
        res.write(`data: ${JSON.stringify({ content: event.delta.text })}\n\n`);
      }
    }

    // Save assistant message
    await db.insert(messages).values({
      conversationId: id,
      role: "assistant",
      content: fullResponse,
    });

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    logger.error({ err }, "Failed to send message");
    if (!res.headersSent) {
      res.status(500).json({ error: "Failed to send message" });
    } else {
      res.write(`data: ${JSON.stringify({ error: "Stream failed" })}\n\n`);
      res.end();
    }
  }
});

export default router;
