"use client";

import React, { useState } from "react";
import { Proposal } from "@/types/proposal";
import { archiveProposal } from "@/services/proposalService";

interface ArchiveActionBoxProps {
  proposal: Proposal;
  userRole: string;
  onUpdate: () => void;
}

export function ArchiveActionBox({ proposal, userRole, onUpdate }: ArchiveActionBoxProps) {
  const [isArchiving, setIsArchiving] = useState(false);
  const [showArchiveForm, setShowArchiveForm] = useState(false);
  const [archiveNotes, setArchiveNotes] = useState("");

  const canArchiveRole = ["CHAIR", "SECRETARY"].includes(userRole);
  const isFinalDecisionMade = ["APPROVED", "REJECTED"].includes(proposal.status || "");

  if (proposal.is_archived || !canArchiveRole || !isFinalDecisionMade) {
    return null;
  }

  const hasSignedLetter = Boolean(proposal.final_decisions?.some((d: any) => d.letter && Boolean(d.letter.scanned_pdf)));

  const handleArchiveProposal = async () => {
    if (!confirm("Энэ төслийг архивт шилжүүлэх үү? Архивлагдсаны дараа 5 жилийн хадгалалтын бүртгэлд орж, бүх мэдээлэл түгжигдэнэ.")) {
      return;
    }

    try {
      setIsArchiving(true);
      const updated = await archiveProposal(String(proposal.id), archiveNotes);
      alert(`Төсөл амжилттай архивлагдлаа. Архивын дугаар: ${updated.archive_number}`);
      setShowArchiveForm(false);
      setArchiveNotes("");
      onUpdate();
    } catch (err: any) {
      console.error("Archive error:", err);
      alert(err.response?.data?.detail || "Төслийг архивлахад алдаа гарлаа.");
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <div className="mt-6 p-4 bg-slate-50 rounded-lg border border-slate-300 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">📦 Архивын бүртгэл (5 жилийн хадгалалт)</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {hasSignedLetter
              ? "Гарын үсэг, тамгатай албан бичиг орсон тул төслийн бүх баримтыг архивт шилжүүлэх боломжтой."
              : "Архивт шилжүүлэхийн өмнө дээрх хэсэгт гарын үсэг, тамгатай эцсийн албан бичгийн PDF файлыг оруулна уу."}
          </p>
        </div>

        {hasSignedLetter && !showArchiveForm && (
          <button
            onClick={() => setShowArchiveForm(true)}
            className="bg-slate-800 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-slate-900 transition-colors shadow-sm shrink-0"
          >
            📦 Архивт шилжүүлэх
          </button>
        )}
      </div>

      {hasSignedLetter && showArchiveForm && (
        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Архивын тэмдэглэл (заавал биш — цаасан хавтасны дугаар, шүүгээний байршил г.м)
            </label>
            <input
              type="text"
              value={archiveNotes}
              onChange={(e) => setArchiveNotes(e.target.value)}
              placeholder="Жишээ: Шүүгээ №2, Хавтас 2026-04"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-500 bg-white"
            />
          </div>
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => {
                setShowArchiveForm(false);
                setArchiveNotes("");
              }}
              disabled={isArchiving}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
            >
              Цуцлах
            </button>
            <button
              onClick={handleArchiveProposal}
              disabled={isArchiving}
              className="px-4 py-1.5 text-sm font-semibold text-white bg-slate-800 rounded-md hover:bg-slate-900 disabled:opacity-50"
            >
              {isArchiving ? "Архивлаж байна..." : "Баталгаажуулж архивлах"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
