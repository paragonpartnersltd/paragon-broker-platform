import { logger } from "../lib/logger";

export interface MailAttachment {
  filename: string;
  contentType: string;
  contentBytes: string;
}

export interface SendMailParams {
  to: string[];
  cc?: string[];
  subject: string;
  bodyHtml: string;
  attachments?: MailAttachment[];
}

export interface SendMailResult {
  msMessageId?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
  "image/png",
  "image/jpeg",
]);

export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 10;
export { ALLOWED_MIME_TYPES };

function assertGraphConfigured() {
  const tenantId = process.env.MS_TENANT_ID;
  const clientId = process.env.MS_CLIENT_ID;
  const clientSecret = process.env.MS_CLIENT_SECRET;
  const from = process.env.RFP_FROM_EMAIL;
  if (!tenantId || !clientId || !clientSecret || !from) {
    throw new Error(
      "Microsoft Graph not configured. Set MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, and RFP_FROM_EMAIL in Replit Secrets."
    );
  }
  return { tenantId, clientId, clientSecret, from };
}

async function getAccessToken(tenantId: string, clientId: string, clientSecret: string): Promise<string> {
  const url = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://graph.microsoft.com/.default",
  });

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const text = await resp.text();
    logger.error({ status: resp.status }, "Graph token request failed");
    throw new Error(`Entra ID token request failed (${resp.status})`);
  }

  const data = (await resp.json()) as { access_token: string };
  return data.access_token;
}

export async function sendRfpEmail(params: SendMailParams): Promise<SendMailResult> {
  const { tenantId, clientId, clientSecret, from } = assertGraphConfigured();

  for (const email of [...params.to, ...(params.cc ?? [])]) {
    if (!isValidEmail(email)) {
      throw new Error(`Invalid recipient email address: ${email}`);
    }
  }

  const token = await getAccessToken(tenantId, clientId, clientSecret);

  const message: Record<string, unknown> = {
    subject: params.subject,
    body: {
      contentType: "HTML",
      content: params.bodyHtml,
    },
    from: { emailAddress: { address: from } },
    toRecipients: params.to.map((addr) => ({ emailAddress: { address: addr.trim() } })),
    ccRecipients: (params.cc ?? []).map((addr) => ({ emailAddress: { address: addr.trim() } })),
  };

  if (params.attachments?.length) {
    message.attachments = params.attachments.map((a) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: a.filename,
      contentType: a.contentType,
      contentBytes: a.contentBytes,
    }));
  }

  const sendUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(from)}/sendMail`;

  const resp = await fetch(sendUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message, saveToSentItems: true }),
  });

  if (resp.status !== 202 && resp.status !== 200) {
    const errText = await resp.text();
    logger.error({ status: resp.status, snippet: errText.slice(0, 300) }, "Graph sendMail failed");
    throw new Error(`Graph API sendMail failed (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const text = await resp.text().catch(() => "");
  let msMessageId: string | undefined;
  if (text) {
    try {
      const data = JSON.parse(text) as Record<string, unknown>;
      msMessageId = typeof data.id === "string" ? data.id : undefined;
    } catch {
      /* 202 Accepted with no body is normal */
    }
  }

  return { msMessageId };
}

export function buildHtmlBody(plainText: string): string {
  const escaped = plainText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
  return `<!DOCTYPE html><html><body style="font-family:Inter,Arial,sans-serif;font-size:14px;color:#162130;line-height:1.6;">${escaped}</body></html>`;
}
