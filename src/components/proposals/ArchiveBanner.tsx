"use client";

import React, { useState } from "react";
import { Proposal } from "@/types/proposal";
import { unarchiveProposal, updateArchiveMetadata, downloadProposalArchiveZip } from "@/services/proposalService";

interface ArchiveBannerProps {
  proposal: Proposal;
  userRole: string;
  onUpdate: () => void;
}

export function ArchiveBanner({ proposal, userRole, onUpdate }: ArchiveBannerProps) {
  const [isArchiving, setIsArchiving] = useState(false);
  const [isEditingArchive, setIsEditingArchive] = useState(false);
  const [editArchiveNo, setEditArchiveNo] = useState("");
  const [editArchiveNotes, setEditArchiveNotes] = useState("");
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);

  if (!proposal.is_archived) return null;

  const canManageArchive = ["CHAIR", "SECRETARY"].includes(userRole);
  const proposalId = String(proposal.id);

  const handleUnarchiveProposal = async () => {
    if (!confirm("Энэ төслийг архиваас сэргээхдээ итгэлтэй байна уу?")) return;

    try {
      setIsArchiving(true);
      await unarchiveProposal(proposalId);
      alert("Төсөл архиваас амжилттай сэргээгдлээ.");
      onUpdate();
    } catch (err: any) {
      console.error("Unarchive error:", err);
      alert(err.response?.data?.detail || "Архиваас сэргээхэд алдаа гарлаа.");
    } finally {
      setIsArchiving(false);
    }
  };

  const handleStartEditArchive = () => {
    setEditArchiveNo(proposal.archive_number || "");
    setEditArchiveNotes(proposal.archive_notes || "");
    setIsEditingArchive(true);
  };

  const handleSaveArchiveMetadata = async () => {
    if (!editArchiveNo.trim()) {
      alert("Архивын бүртгэлийн дугаар хоосон байж болохгүй.");
      return;
    }
    try {
      setIsArchiving(true);
      await updateArchiveMetadata(proposalId, {
        archive_number: editArchiveNo.trim(),
        archive_notes: editArchiveNotes,
      });
      alert("Архивын бүртгэлийн мэдээлэл шинэчлэгдлээ.");
      setIsEditingArchive(false);
      onUpdate();
    } catch (err: any) {
      console.error("Archive update error:", err);
      alert(err.response?.data?.detail || "Архивын мэдээлэл засахад алдаа гарлаа.");
    } finally {
      setIsArchiving(false);
    }
  };

  const handleDownloadZip = async () => {
    try {
      setIsDownloadingZip(true);
      const hint = proposal.archive_number || proposal.application_no || `proposal_${proposal.id}`;
      await downloadProposalArchiveZip(proposalId, hint);
    } catch (err: any) {
      console.error("ZIP download error:", err);
      alert("Архивын ZIP багц татахад алдаа гарлаа.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  return (
    <div className="p-4 bg-slate-800 text-white rounded-lg border border-slate-700 space-y-3">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider bg-amber-500 text-slate-900 rounded">
              🗄️ Архивлагдсан
            </span>
            {!isEditingArchive && <span className="font-mono font-bold text-amber-300 text-sm">{proposal.archive_number}</span>}
          </div>

          <p className="text-xs text-slate-300">
            Архивласан огноо:{" "}
            <span className="font-semibold text-white">
              {proposal.archived_at ? new Date(proposal.archived_at).toLocaleDateString() : "-"}
            </span>
            {proposal.archived_by_name && ` • Бүртгэсэн: ${proposal.archived_by_name}`}
          </p>
          <p className="text-xs text-slate-300">
            Журмын дагуу хадгалах хугацаа (5 жил):{" "}
            <span className="font-semibold text-emerald-300">{proposal.retention_until || "-"} хүртэл</span>
          </p>

          {!isEditingArchive && proposal.archive_notes && (
            <p className="text-xs text-slate-200 bg-slate-700/70 px-2.5 py-1.5 rounded mt-1">
              Байршил / Тэмдэглэл: {proposal.archive_notes}
            </p>
          )}
        </div>

        {canManageArchive && !isEditingArchive && (
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={handleDownloadZip}
              disabled={isDownloadingZip}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3.5 py-2 rounded transition-colors disabled:opacity-50"
            >
              {isDownloadingZip ? "Бэлтгэж байна..." : "🗜️ Бүх баримтыг ZIP татах"}
            </button>
            <button
              onClick={handleStartEditArchive}
              className="bg-slate-600 hover:bg-slate-500 text-white text-xs font-semibold px-3 py-2 rounded border border-slate-500 transition-colors"
            >
              ✏️ Мэдээлэл засах
            </button>
            {userRole === "CHAIR" && (
              <button
                onClick={handleUnarchiveProposal}
                disabled={isArchiving}
                className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold px-3 py-2 rounded border border-slate-500 transition-colors disabled:opacity-50"
              >
                {isArchiving ? "Боловсруулж байна..." : "🔓 Сэргээх"}
              </button>
            )}
          </div>
        )}
      </div>

      {canManageArchive && isEditingArchive && (
        <div className="pt-3 border-t border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-300 mb-1">Архивын бүртгэлийн дугаар</label>
            <input
              type="text"
              value={editArchiveNo}
              onChange={(e) => setEditArchiveNo(e.target.value)}
              className="w-full px-3 py-1.5 text-sm text-gray-900 bg-white rounded border border-slate-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Байршил / Тэмдэглэл (шүүгээ, хавтас)</label>
            <input
              type="text"
              value={editArchiveNotes}
              onChange={(e) => setEditArchiveNotes(e.target.value)}
              placeholder="Жишээ: Шүүгээ №2, Хавтас 2026-04"
              className="w-full px-3 py-1.5 text-sm text-gray-900 bg-white rounded border border-slate-400 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <button
              onClick={() => setIsEditingArchive(false)}
              disabled={isArchiving}
              className="px-3 py-1.5 text-xs font-medium bg-slate-600 hover:bg-slate-500 text-white rounded"
            >
              Цуцлах
            </button>
            <button
              onClick={handleSaveArchiveMetadata}
              disabled={isArchiving}
              className="px-4 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-900 rounded disabled:opacity-50"
            >
              {isArchiving ? "Хадгалж байна..." : "Хадгалах"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
