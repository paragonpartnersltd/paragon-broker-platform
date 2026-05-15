import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import router from "./routes";
import { logger } from "./lib/logger";
import { CLERK_PROXY_PATH, clerkProxyMiddleware } from "./middlewares/clerkProxyMiddleware";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

function buildAllowedOrigins(): string[] | boolean {
  const origins: string[] = [];
  const dev = process.env.REPLIT_DEV_DOMAIN;
  if (dev) origins.push(`https://${dev}`);
  const extra = process.env.ALLOWED_ORIGINS ?? "";
  for (const o of extra.split(",").map((s) => s.trim()).filter(Boolean)) {
    origins.push(o);
  }
  if (origins.length === 0) {
    return process.env.NODE_ENV === "production" ? false : true;
  }
  return origins;
}

app.use(cors({ credentials: true, origin: buildAllowedOrigins() }));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use(clerkMiddleware());

app.use("/api", router);

export default app;
