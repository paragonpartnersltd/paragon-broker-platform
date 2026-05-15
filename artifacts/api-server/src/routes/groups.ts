import { Router, type IRouter } from "express";
import {
  CreateGroupBody,
  GetGroupParams,
  UpdateGroupParams,
  UpdateGroupBody,
  DeleteGroupParams,
  ListGroupsResponse,
  GetGroupResponse,
  UpdateGroupResponse,
} from "@workspace/api-zod";
import { groupService } from "../services/groupService";
import { auditLogService } from "../services/auditLogService";
import { getTenantContext } from "../middleware/tenantContext";

const router: IRouter = Router();

router.get("/groups", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const groups = await groupService.listGroups(ctx.tenantId);
  res.json(ListGroupsResponse.parse(groups));
});

router.post("/groups", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const parsed = CreateGroupBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const group = await groupService.createGroup(ctx.tenantId, ctx.orgId, { ...parsed.data, brokerUserId: ctx.tenantId } as any);
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "group.create", resourceType: "group", resourceId: group.id, ipAddress: auditLogService.getIp(req) });
  res.status(201).json(GetGroupResponse.parse(group));
});

router.get("/groups/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = GetGroupParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const group = await groupService.getGroup(params.data.id, ctx.tenantId);
  if (!group) { res.status(404).json({ error: "Group not found" }); return; }
  res.json(GetGroupResponse.parse(group));
});

router.patch("/groups/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = UpdateGroupParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const parsed = UpdateGroupBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.message }); return; }
  const group = await groupService.updateGroup(params.data.id, ctx.tenantId, parsed.data as any);
  if (!group) { res.status(404).json({ error: "Group not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "group.update", resourceType: "group", resourceId: params.data.id, ipAddress: auditLogService.getIp(req) });
  res.json(UpdateGroupResponse.parse(group));
});

router.delete("/groups/:id", async (req, res): Promise<void> => {
  const ctx = getTenantContext(req);
  if (!ctx) { res.status(401).json({ error: "Unauthorized" }); return; }
  const params = DeleteGroupParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: params.error.message }); return; }
  const group = await groupService.deleteGroup(params.data.id, ctx.tenantId);
  if (!group) { res.status(404).json({ error: "Group not found" }); return; }
  auditLogService.log({ tenantId: ctx.tenantId, orgId: ctx.orgId, userId: ctx.userId, action: "group.delete", resourceType: "group", resourceId: params.data.id, ipAddress: auditLogService.getIp(req) });
  res.sendStatus(204);
});

export default router;
