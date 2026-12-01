import type { Metadata } from "next";
import { Pledge } from "@/components/pledge";
import { PublicShell } from "@/components/public-shell";
import { PageTitle } from "@/components/ui";
import { OPEN_TO_SEARCH } from "@/lib/search";

export const metadata: Metadata = { title: "Hytteløftet", robots: OPEN_TO_SEARCH };

export default function PledgePage() {
  return (
    <PublicShell memberNav>
      <PageTitle title="Hytteløftet" />
      <Pledge />
    </PublicShell>
  );
}
