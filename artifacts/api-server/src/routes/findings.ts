import { Router, type IRouter } from "express";
import {
  ListFindingsParams,
  CreateFindingParams,
  CreateFindingBody,
  DeleteFindingParams,
  ListFindingsResponse,
  ListFindingsResponseItem,
} from "@workspace/api-zod";
import { getAuth } from "@clerk/express";
import { findingService } from "../services/findingService";

const router: IRouter = Router();

router.get("/audits/:auditId/findings", async (req, res): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = ListFindingsParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const findings = await findingService.listFindings(params.data.auditId, userId);
  if (findings === null) { res.status(404).json({ error: "Audit not found" }); return; }
  res.json(ListFindingsResponse.parse(findings));
});

router.post("/audits/:auditId/findings", async (req, res): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = CreateFindingParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const parsed = CreateFindingBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const finding = await findingService.createFinding(params.data.auditId, userId, parsed.data as any);
  if (finding === null) { res.status(404).json({ error: "Audit not found" }); return; }
  res.status(201).json(ListFindingsResponseItem.parse(finding));
});

router.delete("/audits/:auditId/findings/:id", async (req, res): Promise<void> => {
  const { userId } = getAuth(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = DeleteFindingParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const result = await findingService.deleteFinding(params.data.auditId, params.data.id, userId);
  if (result === "audit_not_found") { res.status(404).json({ error: "Audit not found" }); return; }
  if (result === "finding_not_found") { res.status(404).json({ error: "Finding not found" }); return; }
  res.sendStatus(204);
});

export default router;
