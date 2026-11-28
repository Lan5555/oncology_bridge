import { CoreService } from "@/app/hooks/service/core-service";
import type { BulkMedicine } from "@/app/lib/bulk-medicines";
import { MEDICINE_CATALOGUE_CHANGED } from "@/app/lib/medicine-availability";
import { Routes } from "../api-routes";

export type MedicinePayload = {
  generic_name: string;
  brand_name: string;
  manufacturer: string;
  dosage_form: string;
  storage_temperature: string;
  strength?: string | null;
  gtin?: string | null;
};

export type MedicineUpdatePayload = Partial<Omit<MedicinePayload, "gtin">> & {
  gtin?: string;
  prescription_required?: boolean;
};

class MedicineService extends CoreService {
  async list(params = "", admin = false) {
    return await this.get(`${Routes.MEDICINES}${params ? `?${params}` : ""}`, {
      admin,
    });
  }
  async findByGtin(gtin: string) {
    return await this.get(Routes.MEDICINE_BY_GTIN(gtin));
  }
  async create(payload: MedicinePayload, admin = false) {
    return await this.send(Routes.MEDICINES, payload, { admin });
  }
  async createBulk(medicines: BulkMedicine[], admin = false) {
    return await this.send(Routes.MEDICINES_BULK, { medicines }, { admin });
  }
  async update(
    id: string,
    payload: MedicineUpdatePayload,
    options: { admin?: boolean } = {},
  ) {
    return await super.update(Routes.MEDICINE_ITEM(id), payload, options);
  }
  async remove(id: string, admin = false) {
    const response = await this.delete(Routes.MEDICINE_ITEM(id), undefined, {
      admin,
    });
    if (response.success && typeof window !== "undefined") {
      window.dispatchEvent(new Event(MEDICINE_CATALOGUE_CHANGED));
    }
    return response;
  }
}

export const MEDICINE_SERVICE = new MedicineService();
