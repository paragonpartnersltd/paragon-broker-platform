import { Request, Response, NextFunction } from "express";

const WINDOW_MS = 60 * 60 * 1000;
const MAX_SENDS = 20;

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rfpSendRateLimit(req: Request, res: Response, next: NextFunction) {
  const tenantId: string = (req as any).__tenantId ?? req.ip ?? "unknown";
  const now = Date.now();
  const bucket = buckets.get(tenantId);

  if (!bucket || now > bucket.resetAt) {
    buckets.set(tenantId, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  if (bucket.count >= MAX_SENDS) {
    return res.status(429).json({
      error: "Too many RFP sends. Please wait before sending again.",
      retryAfterMs: bucket.resetAt - now,
    });
  }

  bucket.count += 1;
  return next();
}
