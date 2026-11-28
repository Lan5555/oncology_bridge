import { CoreService } from "@/app/hooks/service/core-service";
import {
  DEFAULT_PAYMENT_PROVIDER,
  type PaymentProvider,
} from "@/app/lib/marketplace-payment";
import type { MedicineState } from "@/app/lib/medicine-availability";

export interface DrugListing {
  medicine?: (MedicineState & { id?: string }) | null;
  medicineId?: string;
  medicine_id?: string;
  drug_id?: string;
  medicine_deleted?: boolean;
  medicine_active?: boolean;
  id: string;
  inventoryItemId: string;
  name: string;
  brand: string;
  strength: string;
  category: string;
  description: string;
  unit: string;
  unitPriceNaira: number;
  availableQuantity: number;
  batchNumber: string;
  expiresOn: string;
  storage: string;
  prescriptionRequired: boolean;
  images: { id: string; url: string; alt: string }[];
  seller: { id: string; name: string; city: string; verified: boolean };
}

export type SellerListing = Pick<
  DrugListing,
  | "id"
  | "inventoryItemId"
  | "name"
  | "category"
  | "description"
  | "unit"
  | "unitPriceNaira"
  | "availableQuantity"
  | "batchNumber"
  | "expiresOn"
  | "storage"
  | "prescriptionRequired"
  | "images"
> & {
  maxAvailableQuantity: number;
  clinicalPrescriptionRequired: boolean;
  status: "PUBLISHED" | "PENDING_REVIEW" | "SUSPENDED";
  canEdit: boolean;
  revision: string;
};

class MarketplaceService extends CoreService {
  list(params: URLSearchParams) {
    return this.get(`/api/marketplace/listings?${params}`);
  }
  createListing(payload: FormData) {
    return this.send("/api/marketplace/listings", payload);
  }
  sellerListings(page = 1) {
    const params = new URLSearchParams({ page: String(page), limit: "12" });
    return this.get(`/api/marketplace/listings/mine?${params}`, {
      facilityOnly: true,
    });
  }
  updateListing(id: string, payload: FormData) {
    return this.update(
      `/api/marketplace/listings/${encodeURIComponent(id)}`,
      payload,
      { facilityOnly: true },
    );
  }
  checkout(
    listingId: string,
    quantity: number,
    prescriptionId: string,
    key: string,
    paymentProvider: PaymentProvider = DEFAULT_PAYMENT_PROVIDER,
    expectedUnitPriceKobo?: number,
  ) {
    return this.send(
      "/api/marketplace/checkout",
      {
        listingId,
        quantity,
        prescriptionId: prescriptionId || undefined,
        paymentProvider,
        ...(expectedUnitPriceKobo === undefined
          ? {}
          : { expectedUnitPriceKobo }),
      },
      { facilityOnly: true, headers: { "Idempotency-Key": key } },
    );
  }
}

export const MARKETPLACE_SERVICE = new MarketplaceService();
