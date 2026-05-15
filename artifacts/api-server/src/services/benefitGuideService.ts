import { benefitGuideRepository } from "../repositories/benefitGuideRepository";

export const benefitGuideService = {
  listGuides(tenantId: string) {
    return benefitGuideRepository.findAll(tenantId);
  },

  async getGuide(id: number, tenantId: string) {
    const guide = await benefitGuideRepository.findById(id, tenantId);
    return guide ?? null;
  },

  async createGuide(tenantId: string, orgId: string | null, body: Record<string, unknown>) {
    return benefitGuideRepository.create({ ...body, brokerUserId: tenantId, orgId: orgId ?? null } as any);
  },

  async updateGuide(id: number, tenantId: string, body: Record<string, unknown>) {
    const { id: _id, brokerUserId: _uid, createdAt: _ca, ...rest } = body;
    const guide = await benefitGuideRepository.update(id, tenantId, rest as any);
    return guide ?? null;
  },

  async deleteGuide(id: number, tenantId: string) {
    return benefitGuideRepository.delete(id, tenantId);
  },
};
