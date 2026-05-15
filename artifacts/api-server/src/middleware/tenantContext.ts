import { Request } from "express";
import { getAuth } from "@clerk/express";

export interface TenantContext {
  userId: string;
  orgId: string | null;
  tenantId: string;
}

export function getTenantContext(req: Request): TenantContext | null {
  const { userId, orgId } = getAuth(req);
  if (!userId) return null;
  return {
    userId,
    orgId: orgId ?? null,
    tenantId: orgId ?? userId,
  };
}
