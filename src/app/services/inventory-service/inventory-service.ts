import { CoreService } from "@/app/hooks/service/core-service";
import type { MedicineState } from "@/app/lib/medicine-availability";
import { Routes } from "../api-routes";

export type IntakeMedicine = MedicineState & {
  id: string;
  generic_name?: string;
  brand_name?: string;
  brand?: string;
  strength?: string;
  dosage_form?: string;
  gtin?: string;
};

export function readIntakeMedicines(data: unknown, requestedPage: number) {
  if (!data || typeof data !== "object") return null;
  const { facilityId, items, page, limit, total } = data as Record<
    string,
    unknown
  >;
  if (
    typeof facilityId !== "string" ||
    !facilityId.trim() ||
    !Array.isArray(items) ||
    page !== requestedPage ||
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    typeof total !== "number" ||
    !Number.isInteger(total) ||
    total < 0 ||
    items.length !== Math.max(0, Math.min(limit, total - (page - 1) * limit)) ||
    items.some((item) => typeof item?.id !== "string" || !item.id.trim())
  )
    return null;

  return {
    facilityId,
    items: items as IntakeMedicine[],
    hasMore: page * limit < total,
  };
}

class InventoryService extends CoreService {
  async list(params = "") {
    return await this.get(Routes.INVENTORY(params));
  }
  async listIntakeMedicines(page = 1) {
    return await this.get(Routes.INVENTORY_INTAKE_MEDICINES(page), {
      facilityOnly: true,
    });
  }
  async create(payload: unknown) {
    return await this.send(Routes.INVENTORY(), payload);
  }
  async update(id: string, payload: unknown) {
    return await super.update(Routes.INVENTORY_ITEM(id), payload);
  }
  async remove(id: string) {
    return await this.delete(Routes.INVENTORY_ITEM(id));
  }
  async nearExpiry(limit = 7, admin = false) {
    return await this.get(Routes.INVENTORY_NEAR_EXPIRY(limit), {
      admin,
      facilityOnly: !admin,
    });
  }
  async quarantine(id: string) {
    return await this.send(Routes.INVENTORY_QUARANTINE(id), {});
  }
  async dispose(id: string) {
    return await this.send(Routes.INVENTORY_DISPOSE(id), {});
  }
  async exportCsv() {
    return await this.get(Routes.INVENTORY_EXPORT);
  }
  async expiry(withinDays = 60) {
    return await this.get(Routes.EXPIRY(withinDays));
  }
}
export const INVENTORY_SERVICE = new InventoryService();
