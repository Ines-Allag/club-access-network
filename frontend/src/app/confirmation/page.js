import { Suspense } from "react";
import Confirmation from "@/features/seances/Confirmation";

export const metadata = { title: "Confirmation – Stronger" };

export default function ConfirmationPage() {
  return (
    <Suspense fallback={null}>
      <Confirmation />
    </Suspense>
  );
}