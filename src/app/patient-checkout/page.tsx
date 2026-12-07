import type { Metadata } from "next";
import PatientCheckout from "@/app/components/PatientCheckout";

export const metadata: Metadata = {
  title: "Patient checkout | Oncosourz",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function PatientCheckoutPage() {
  return <PatientCheckout />;
}
