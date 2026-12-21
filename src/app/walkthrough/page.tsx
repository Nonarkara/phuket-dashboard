import { Suspense } from "react";
import type { Metadata } from "next";
import WalkthroughApp from "../../components/Walkthrough/WalkthroughApp";

export const metadata: Metadata = {
  title: "Location Scout 3D · Phuket Walkthrough",
  description:
    "Artistic 3D manga & line-art neighborhood walkthrough of Phuket Old Town and Patong. Interactive gastronomy, heritage, and street discovery with comic perspective techniques.",
  alternates: { canonical: "/walkthrough" },
  openGraph: {
    title: "Location Scout 3D — Phuket Street Walkthrough",
    description:
      "Walk Phuket Old Town and Patong in 3D with manga screentone, line art shading, and neighborhood gastronomy discovery.",
    url: "/walkthrough",
  },
};

export default function WalkthroughPage() {
  return (
    <Suspense fallback={<div className="h-[calc(100dvh/var(--wall))] w-full bg-[#efede5] dark:bg-[#0d1117] animate-pulse" />}>
      <WalkthroughApp />
    </Suspense>
  );
}
