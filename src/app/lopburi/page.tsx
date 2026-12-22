import { Suspense } from "react";
import type { Metadata } from "next";
import LopburiApp from "../../components/Lopburi/LopburiApp";

export const metadata: Metadata = {
  title: "Lopburi Dashboard",
  description:
    "Water levels and rain from ThaiWater, Pa Sak Jolasid Dam storage, news about the province, planned camera sites and satellite layers for Lopburi.",
  alternates: { canonical: "/lopburi" },
  openGraph: {
    title: "Lopburi Operations War Room",
    description:
      "Water levels, rain, dam storage and news for Lopburi province on one map.",
    url: "/lopburi",
  },
};

export default function LopburiPage() {
  return (
    <Suspense fallback={null}>
      <LopburiApp />
    </Suspense>
  );
}
