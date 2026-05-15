import { rfpRepository } from "../repositories/rfpRepository";
import { rfpEmailAuditRepository } from "../repositories/rfpEmailAuditRepository";
import {
  sendRfpEmail,
  buildHtmlBody,
  isValidEmail,
  MailAttachment,
} from "./graphMailService";
import { logger } from "../lib/logger";

export const rfpService = {
  listRfps(tenantId: string) {
    return rfpRepository.findAll(tenantId);
  },

  getRfp(id: number, tenantId: string) {
    return rfpRepository.findById(id, tenantId);
  },

  async createRfp(
    tenantId: string,
    orgId: string | null,
    data: {
      groupId: number;
      groupName: string;
      title: string;
      coverageTypes: string[];
      effectiveDate?: string;
      brokerName?: string;
      brokerageName?: string;
      requestedCommission?: string;
      emailSubject?: string;
      emailMessage?: string;
      documentNames?: string[];
      carriers: { carrierName: string; carrierEmail?: string; coverageTypes?: string[] }[];
    }
  ) {
    const rfp = await rfpRepository.create({
      brokerUserId: tenantId,
      orgId: orgId ?? null,
      brokerName: data.brokerName || null,
      brokerageName: data.brokerageName || null,
      groupId: data.groupId,
      groupName: data.groupName,
      title: data.title,
      coverageTypes: data.coverageTypes,
      effectiveDate: data.effectiveDate || null,
      requestedCommission: data.requestedCommission || null,
      emailSubject: data.emailSubject || null,
      emailMessage: data.emailMessage || null,
      documentNames: data.documentNames || [],
      status: "draft",
    });

    if (data.carriers.length > 0) {
      await rfpRepository.createCarriers(
        data.carriers.map((c) => ({
          rfpSubmissionId: rfp.id,
          carrierName: c.carrierName,
          carrierEmail: c.carrierEmail || null,
          coverageTypes: c.coverageTypes || data.coverageTypes,
          status: "pending",
        }))
      );
    }

    return rfpRepository.findById(rfp.id, tenantId);
  },

  async updateRfp(
    id: number,
    tenantId: string,
    data: {
      title?: string;
      coverageTypes?: string[];
      effectiveDate?: string;
      emailSubject?: string;
      emailMessage?: string;
      documentNames?: string[];
      status?: string;
    }
  ) {
    return rfpRepository.update(id, tenantId, data as any);
  },

  async sendRfp(
    id: number,
    tenantId: string,
    userId: string,
    attachments: MailAttachment[],
    ipAddress: string
  ) {
    const rfp = await rfpRepository.findById(id, tenantId);
    if (!rfp) return null;

    const fromAddress = process.env.RFP_FROM_EMAIL ?? "(not configured)";
    const subject = rfp.emailSubject ?? `RFP – ${rfp.groupName}`;
    const bodyText = rfp.emailMessage ?? "";
    const bodyHtml = buildHtmlBody(bodyText);
    const pendingCarriers = rfp.carriers.filter((c) => c.status === "pending");

    const carriersAttempted: string[] = [];
    const carriersSent: string[] = [];
    const carriersSkipped: string[] = [];
    const errors: string[] = [];
    let lastMsMessageId: string | undefined;

    const graphEnabled = !!(
      process.env.MS_TENANT_ID &&
      process.env.MS_CLIENT_ID &&
      process.env.MS_CLIENT_SECRET &&
      process.env.RFP_FROM_EMAIL
    );

    const now = new Date();

    for (const carrier of pendingCarriers) {
      carriersAttempted.push(carrier.carrierName);

      if (!carrier.carrierEmail || !isValidEmail(carrier.carrierEmail)) {
        carriersSkipped.push(carrier.carrierName);
        logger.info({ carrierId: carrier.id }, "Skipping carrier — no valid email address");
        await rfpRepository.updateCarrier(carrier.id, { status: "skipped" });
        continue;
      }

      let carrierStatus: "sent" | "skipped" | "failed" = "skipped";

      if (graphEnabled) {
        try {
          const result = await sendRfpEmail({
            to: [carrier.carrierEmail],
            subject,
            bodyHtml,
            attachments,
          });
          lastMsMessageId = result.msMessageId ?? lastMsMessageId;
          carriersSent.push(carrier.carrierName);
          carrierStatus = "sent";
          logger.info({ carrierId: carrier.id, carrier: carrier.carrierName }, "RFP email sent via Graph API");
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(`${carrier.carrierName}: ${msg}`);
          carriersSkipped.push(carrier.carrierName);
          carrierStatus = "failed";
          logger.error({ carrierId: carrier.id, err: msg }, "Graph API send failed for carrier");
        }
      } else {
        carriersSkipped.push(carrier.carrierName);
        logger.warn({ carrierId: carrier.id }, "Graph not configured — carrier skipped (no real email sent)");
      }

      const carrierUpdate: { status: string; sentAt?: Date } = { status: carrierStatus };
      if (carrierStatus === "sent") carrierUpdate.sentAt = now;
      await rfpRepository.updateCarrier(carrier.id, carrierUpdate);
    }

    await rfpEmailAuditRepository.insert({
      rfpId: id,
      tenantId,
      userId,
      fromAddress,
      toRecipients: carriersSent,
      ccRecipients: [],
      subject,
      attachmentFilenames: attachments.map((a) => a.filename),
      carriersAttempted,
      carriersSent,
      carriersSkipped,
      status: errors.length === 0 ? "sent" : errors.length < carriersAttempted.length ? "partial" : "failed",
      errorMessage: errors.length > 0 ? errors.join("; ") : null,
      msMessageId: lastMsMessageId ?? null,
      ipAddress,
    });

    const updated = await rfpRepository.update(id, tenantId, { status: "sent" });
    return {
      rfp: updated,
      graphEnabled,
      carriersSent,
      carriersSkipped,
      errors,
    };
  },

  async updateCarrierStatus(
    rfpId: number,
    carrierId: number,
    tenantId: string,
    status: string,
    notes?: string
  ) {
    const rfp = await rfpRepository.findById(rfpId, tenantId);
    if (!rfp) return null;
    const updates: any = { status };
    if (status === "sent" && !rfp.carriers.find((c) => c.id === carrierId)?.sentAt) {
      updates.sentAt = new Date();
    }
    if (status === "received") updates.receivedAt = new Date();
    if (notes !== undefined) updates.notes = notes;
    return rfpRepository.updateCarrier(carrierId, updates);
  },

  deleteRfp(id: number, tenantId: string) {
    return rfpRepository.delete(id, tenantId);
  },
};
