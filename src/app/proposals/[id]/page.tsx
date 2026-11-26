import React, { Suspense } from "react";
import { ProposalDetailView } from "@/components/proposals/ProposalDetailView";

async function ProposalContent({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  return <ProposalDetailView id={resolvedParams.id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-6 text-gray-500">Ачааллаж байна...</div>}>
      <ProposalContent params={params} />
    </Suspense>
  );
}
