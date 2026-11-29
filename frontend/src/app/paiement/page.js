import { Suspense } from "react";
import Paiement from "@/features/paiement/Paiement";

export const metadata = { title: "Paiement – Stronger" };

export default function PaiementPage() {
  return (
    <Suspense>
      <Paiement />
    </Suspense>
  );
}