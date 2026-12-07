import { CoreService } from "@/app/hooks/service/core-service";
import { Routes } from "../api-routes";

class InvoiceService extends CoreService {
  async find(reference: string) {
    return await this.get(Routes.INVOICE(reference), { auth: false });
  }
  async findForBuyer(reference: string) {
    return await this.get(Routes.INVOICE(reference), { facilityOnly: true });
  }
  async create(payload: unknown) {
    return await this.send(Routes.INVOICES, payload);
  }
  createPatientLink(reference: string) {
    return this.send(
      `/api/marketplace/invoices/${encodeURIComponent(reference)}/patient-link`,
      {},
      { facilityOnly: true, timeoutMs: 15000 },
    );
  }
  revokePatientLink(reference: string) {
    return this.delete(
      `/api/marketplace/invoices/${encodeURIComponent(reference)}/patient-link`,
      undefined,
      { facilityOnly: true, timeoutMs: 15000 },
    );
  }
  openPatientLink(token: string, code: string) {
    return this.send(
      "/api/marketplace/patient-checkout",
      { token, code },
      { auth: false, timeoutMs: 20000 },
    );
  }
}
export const INVOICE_SERVICE = new InvoiceService();
