import { groupRepository } from "../repositories/groupRepository";

type GroupRow = Awaited<ReturnType<typeof groupRepository.findById>>;

function serialize(g: NonNullable<GroupRow>) {
  return {
    ...g,
    memberCount: g.memberCount ?? null,
    policyNumber: g.policyNumber ?? null,
    renewalDate: g.renewalDate ?? null,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}

export const groupService = {
  async listGroups(tenantId: string) {
    const groups = await groupRepository.findAll(tenantId);
    return groups.map(serialize);
  },

  async getGroup(id: number, tenantId: string) {
    const group = await groupRepository.findById(id, tenantId);
    if (!group) return null;
    return serialize(group);
  },

  async createGroup(tenantId: string, orgId: string | null, data: Parameters<typeof groupRepository.create>[0]) {
    const group = await groupRepository.create({ ...data, brokerUserId: tenantId, orgId: orgId ?? null });
    return serialize(group);
  },

  async updateGroup(id: number, tenantId: string, data: Parameters<typeof groupRepository.update>[2]) {
    const group = await groupRepository.update(id, tenantId, data);
    if (!group) return null;
    return serialize(group);
  },

  async deleteGroup(id: number, tenantId: string) {
    const group = await groupRepository.delete(id, tenantId);
    return group ?? null;
  },
};
