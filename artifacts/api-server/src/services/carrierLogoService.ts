import { carrierLogoRepository } from "../repositories/carrierLogoRepository";

export const carrierLogoService = {
  listLogos() {
    return carrierLogoRepository.findAll();
  },

  async upsertLogo(carrierName: string, logoDataUrl: string) {
    if (!carrierName?.trim() || !logoDataUrl) {
      throw new Error("carrierName and logoDataUrl are required");
    }
    const existing = await carrierLogoRepository.findByNameInsensitive(carrierName);
    if (existing) {
      return carrierLogoRepository.update(existing.id, carrierName, logoDataUrl);
    }
    return carrierLogoRepository.create(carrierName, logoDataUrl);
  },

  deleteLogo(id: number) {
    return carrierLogoRepository.delete(id);
  },
};
