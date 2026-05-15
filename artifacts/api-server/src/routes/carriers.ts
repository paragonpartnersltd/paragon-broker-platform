import { Router } from "express";
import Anthropic from "@anthropic-ai/sdk";
import { carrierLogoService } from "../services/carrierLogoService";
import { carrierContactRepository } from "../repositories/carrierContactRepository";
import { carrierDocumentRepository } from "../repositories/carrierDocumentRepository";
import { getTenantContext } from "../middleware/tenantContext";

function getAnthropicClient() {
  return new Anthropic({
    apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY,
    baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  });
}

const VALID_DOC_CATEGORIES = [
  "bonus", "commission_schedule", "enrollment_form", "network_guide",
  "producer_guide", "underwriting_guidelines", "other",
] as const;

const router = Router();

router.get("/carrier-logos", async (req, res): Promise<void> => {
  try {
    const logos = await carrierLogoService.listLogos();
    res.json(logos);
  } catch {
    res.status(500).json({ error: "Failed to fetch carrier logos" });
  }
});

router.put("/carrier-logos", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { carrierName, logoDataUrl } = req.body as { carrierName: string; logoDataUrl: string };
    const logo = await carrierLogoService.upsertLogo(carrierName, logoDataUrl);
    res.json(logo);
  } catch (err: any) {
    if (err.message?.includes("required")) {
      res.status(400).json({ error: err.message });
    } else {
      res.status(500).json({ error: "Failed to save carrier logo" });
    }
  }
});

router.delete("/carrier-logos/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const id = parseInt(req.params.id, 10);
    await carrierLogoService.deleteLogo(id);
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete carrier logo" });
  }
});

// ── Carrier Contacts (eligibility inboxes) ────────────────────────────────────

router.get("/carrier-contacts", async (req, res): Promise<void> => {
  try {
    const { carrier } = req.query as { carrier?: string };
    const contacts = carrier
      ? await carrierContactRepository.findByCarrier(carrier)
      : await carrierContactRepository.findAll();
    res.json(contacts);
  } catch {
    res.status(500).json({ error: "Failed to fetch carrier contacts" });
  }
});

router.post("/carrier-contacts", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { carrierName, contactName, email, department, notes } = req.body as {
      carrierName: string;
      contactName?: string;
      email: string;
      department?: string;
      notes?: string;
    };
    if (!carrierName?.trim() || !email?.trim()) {
      res.status(400).json({ error: "carrierName and email are required" });
      return;
    }
    const contact = await carrierContactRepository.create({
      carrierName: carrierName.trim(),
      contactName: contactName?.trim() || null,
      email: email.trim(),
      department: department?.trim() || "Eligibility",
      notes: notes?.trim() || null,
    });
    res.status(201).json(contact);
  } catch {
    res.status(500).json({ error: "Failed to create carrier contact" });
  }
});

router.put("/carrier-contacts/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const id = parseInt(req.params.id, 10);
    const { carrierName, contactName, email, department, notes } = req.body as {
      carrierName?: string;
      contactName?: string;
      email?: string;
      department?: string;
      notes?: string;
    };
    const contact = await carrierContactRepository.update(id, {
      ...(carrierName !== undefined && { carrierName: carrierName.trim() }),
      ...(contactName !== undefined && { contactName: contactName.trim() || null }),
      ...(email !== undefined && { email: email.trim() }),
      ...(department !== undefined && { department: department.trim() || "Eligibility" }),
      ...(notes !== undefined && { notes: notes.trim() || null }),
    });
    res.json(contact);
  } catch {
    res.status(500).json({ error: "Failed to update carrier contact" });
  }
});

router.delete("/carrier-contacts/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const id = parseInt(req.params.id, 10);
    await carrierContactRepository.delete(id);
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete carrier contact" });
  }
});

// ── Carrier Documents ─────────────────────────────────────────────────────────

router.get("/carrier-documents", async (req, res): Promise<void> => {
  try {
    const docs = await carrierDocumentRepository.findAllMeta();
    res.json(docs);
  } catch {
    res.status(500).json({ error: "Failed to fetch carrier documents" });
  }
});

router.get("/carrier-documents/:id/download", async (req, res): Promise<void> => {
  try {
    const id = parseInt(req.params.id, 10);
    const doc = await carrierDocumentRepository.findById(id);
    if (!doc) { res.status(404).json({ error: "Document not found" }); return; }

    const base64Data = doc.fileData.includes(",") ? doc.fileData.split(",")[1] : doc.fileData;
    const buffer = Buffer.from(base64Data, "base64");

    res.setHeader("Content-Type", doc.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(doc.fileName)}"`);
    res.send(buffer);
  } catch {
    res.status(500).json({ error: "Failed to download document" });
  }
});

router.post("/carrier-documents/parse-meta", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { fileName, mimeType } = req.body as { fileName: string; mimeType?: string };
    if (!fileName?.trim()) {
      res.status(400).json({ error: "fileName is required" });
      return;
    }
    const anthropic = getAnthropicClient();
    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-5",
      max_tokens: 512,
      messages: [{
        role: "user",
        content: `You are an insurance document classifier for a benefits brokerage platform.

Given a file name and MIME type, identify:
1. carrierName — the insurance carrier (e.g. "UnitedHealthcare", "Aetna", "Cigna", "Blue Cross"). Empty string if unclear.
2. category — one of exactly: bonus, commission_schedule, enrollment_form, network_guide, producer_guide, underwriting_guidelines, other
3. title — a clean, human-readable document title derived from the filename (no extension, replace underscores/dashes with spaces, proper case)

File name: ${fileName}
MIME type: ${mimeType ?? "unknown"}

Respond ONLY with valid JSON, no markdown, no extra text:
{"carrierName":"...","category":"...","title":"..."}`,
      }],
    });
    const textBlock = message.content.find(c => c.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      res.status(500).json({ error: "No AI response" });
      return;
    }
    try {
      const parsed = JSON.parse(textBlock.text.trim());
      const category = VALID_DOC_CATEGORIES.includes(parsed.category) ? parsed.category : "other";
      res.json({
        carrierName: (parsed.carrierName ?? "").trim(),
        category,
        title: (parsed.title ?? fileName.replace(/\.[^/.]+$/, "")).trim(),
      });
    } catch {
      res.status(500).json({ error: "Failed to parse AI response" });
    }
  } catch {
    res.status(500).json({ error: "Failed to classify document" });
  }
});

router.post("/carrier-documents", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const { carrierName, title, category, fileName, mimeType, fileData, notes } = req.body as {
      carrierName: string;
      title: string;
      category?: string;
      fileName: string;
      mimeType?: string;
      fileData: string;
      notes?: string;
    };
    if (!carrierName?.trim() || !title?.trim() || !fileName?.trim() || !fileData) {
      res.status(400).json({ error: "carrierName, title, fileName, and fileData are required" });
      return;
    }
    const doc = await carrierDocumentRepository.create({
      carrierName: carrierName.trim(),
      title: title.trim(),
      category: category?.trim() || "other",
      fileName: fileName.trim(),
      mimeType: mimeType?.trim() || "application/octet-stream",
      fileData,
      notes: notes?.trim() || null,
    });
    // Return without fileData in the response
    const { fileData: _fd, ...meta } = doc;
    res.status(201).json(meta);
  } catch {
    res.status(500).json({ error: "Failed to save carrier document" });
  }
});

router.delete("/carrier-documents/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  try {
    const id = parseInt(req.params.id, 10);
    await carrierDocumentRepository.delete(id);
    res.status(204).end();
  } catch {
    res.status(500).json({ error: "Failed to delete carrier document" });
  }
});

export default router;
