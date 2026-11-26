"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { RoleGuard } from "@/components/protected/RoleGuard";
import {
  getProposalById,
  submitProposal,
  deleteProposal,
  updateProposal,
  archiveProposal,
  unarchiveProposal,
  updateArchiveMetadata,
  downloadProposalArchiveZip,
} from "@/services/proposalService";
import { Proposal } from "@/types/proposal";
import { useAuth } from "@/context/AuthContext";
import ReviewerManagement from "./ReviewerManagement";
import ReviewEvaluation from "./ReviewEvaluation";
import { DocumentsList } from "./DocumentsList";
import DecisionLetterManager from "../meetings/DecisionLetterManager";

export function ProposalDetailView({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Засварлах горимын төлөвүүд
  const [isEditing, setIsEditing] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");

  // Архивлах үйлдлийн төлөвүүд
  const [isArchiving, setIsArchiving] = useState(false);
  const [showArchiveForm, setShowArchiveForm] = useState(false);
  const [archiveNotes, setArchiveNotes] = useState("");

  const fetchProposal = async () => {
    try {
      const data = await getProposalById(id);
      setProposal(data);
    } catch (err: any) {
      console.error("Error fetching proposal detail:", err);
      setError("Төслийн мэдээллийг татахад алдаа гарлаа.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) fetchProposal();
  }, [id]);

  // Засах горимыг асаах
  const handleEditClick = () => {
    if (proposal) {
      setEditTitle(proposal.title);
      setEditSummary(proposal.summary || "");
      setIsEditing(true);
    }
  };

  // Өөрчлөлтийг хадгалах
  const handleSaveEdit = async () => {
    if (!editTitle.trim() || !editSummary.trim()) {
      alert("Гарчиг болон хураангуй хоосон байж болохгүй.");
      return;
    }

    try {
      setIsUpdating(true);
      await updateProposal(id, { title: editTitle, summary: editSummary });
      alert("Төслийн мэдээлэл амжилттай шинэчлэгдлээ.");
      setIsEditing(false);
      fetchProposal();
    } catch (err: any) {
      console.error("Update error:", err);
      alert("Төслийг шинэчлэх үед алдаа гарлаа.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSubmitProposal = async () => {
    const isRevision = proposal?.status === "REVISION_REQUIRED";
    const confirmMessage = isRevision
      ? "Зассан төслийг албан ёсоор буцаан илгээх үү? Шүүмжлэгчид дахин хянаж эхэлнэ."
      : "Төслийг албан ёсоор илгээх үү? Илгээсний дараа баримт бичигт өөрчлөлт оруулах боломжгүй болно.";

    if (!confirm(confirmMessage)) return;

    try {
      setIsSubmitting(true);
      await submitProposal(id);
      alert(isRevision ? "Зассан төсөл амжилттай дахин илгээгдлээ!" : "Төсөл амжилттай илгээгдлээ!");
      fetchProposal();
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.detail || "Төслийг илгээхэд алдаа гарлаа.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteProposal = async () => {
    if (!confirm("Энэхүү ноорог төслийг бүрмөсөн устгахдаа итгэлтэй байна уу?")) return;

    try {
      setIsDeleting(true);
      await deleteProposal(id);
      alert("Төсөл амжилттай устгагдлаа.");
      router.push("/proposals");
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.error || "Төслийг устгахад алдаа гарлаа.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Архивт шилжүүлэх
  const handleArchiveProposal = async () => {
    if (!confirm("Энэ төслийг архивт шилжүүлэх үү? Архивлагдсаны дараа 5 жилийн хадгалалтын бүртгэлд орж, бүх мэдээлэл түгжигдэнэ.")) {
      return;
    }

    try {
      setIsArchiving(true);
      const updated = await archiveProposal(id, archiveNotes);
      alert(`Төсөл амжилттай архивлагдлаа. Архивын дугаар: ${updated.archive_number}`);
      setShowArchiveForm(false);
      setArchiveNotes("");
      fetchProposal();
    } catch (err: any) {
      console.error("Archive error:", err);
      alert(err.response?.data?.detail || "Төслийг архивлахад алдаа гарлаа.");
    } finally {
      setIsArchiving(false);
    }
  };

  // Архиваас сэргээх (Дарга)
  const handleUnarchiveProposal = async () => {
    if (!confirm("Энэ төслийг архиваас сэргээхдээ итгэлтэй байна уу?")) return;

    try {
      setIsArchiving(true);
      await unarchiveProposal(id);
      alert("Төсөл архиваас амжилттай сэргээгдлээ.");
      fetchProposal();
    } catch (err: any) {
      console.error("Unarchive error:", err);
      alert(err.response?.data?.detail || "Архиваас сэргээхэд алдаа гарлаа.");
    } finally {
      setIsArchiving(false);
    }
  };

  // Архивын дугаар/тэмдэглэл засах болон ZIP татах төлөвүүд
  const [isEditingArchive, setIsEditingArchive] = useState(false);
  const [editArchiveNo, setEditArchiveNo] = useState("");
  const [editArchiveNotes, setEditArchiveNotes] = useState("");
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);

  const handleStartEditArchive = () => {
    if (!proposal) return;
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
      await updateArchiveMetadata(id, {
        archive_number: editArchiveNo.trim(),
        archive_notes: editArchiveNotes,
      });
      alert("Архивын бүртгэлийн мэдээлэл шинэчлэгдлээ.");
      setIsEditingArchive(false);
      fetchProposal();
    } catch (err: any) {
      console.error("Archive update error:", err);
      alert(err.response?.data?.detail || "Архивын мэдээлэл засахад алдаа гарлаа.");
    } finally {
      setIsArchiving(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!proposal) return;
    try {
      setIsDownloadingZip(true);
      const hint = proposal.archive_number || proposal.application_no || `proposal_${proposal.id}`;
      await downloadProposalArchiveZip(id, hint);
    } catch (err: any) {
      console.error("ZIP download error:", err);
      alert("Архивын ZIP багц татахад алдаа гарлаа.");
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const userRole = (user?.role || "").toUpperCase();
  const canEdit = !proposal?.is_archived && (proposal?.status === "DRAFT" || proposal?.status === "REVISION_REQUIRED");
  const canArchiveRole = ["CHAIR", "SECRETARY"].includes(userRole);
  const isFinalDecisionMade = ["APPROVED", "REJECTED"].includes(proposal?.status || "");
  const hasSignedLetter = Boolean(proposal?.final_decisions?.some((d: any) => d.letter && Boolean(d.letter.scanned_pdf)));

  return (
    <RoleGuard allowedRoles={["RESEARCHER", "REVIEWER", "CHAIR", "SECRETARY", "ADMIN"]}>
      <DashboardLayout>
        <div className="p-6 max-w-5xl mx-auto">
          {loading && <p className="text-gray-500 text-center py-8">Ачаалж байна...</p>}
          {error && <div className="p-3 mb-4 text-red-700 bg-red-100 rounded border border-red-200">{error}</div>}

          {!loading && !error && !proposal && <p className="text-gray-500 text-center py-8">Төсөл олдсонгүй.</p>}

          {!loading && !error && proposal && (
            <div className="bg-white rounded-lg shadow p-6 space-y-6">
              {/* АРХИВЛАГДСАН ТӨСЛИЙН МЭДЭЭЛЛИЙН САМБАР */}
              {proposal.is_archived && (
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

                    {/* УДИРДЛАГЫН ТОВЧНУУД (Дарга, Нарийн бичиг) */}
                    {canArchiveRole && !isEditingArchive && (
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

                  {/* АРХИВЫН ДУГААР, БАЙРШИЛ ЗАСАХ ФОРМ */}
                  {canArchiveRole && isEditingArchive && (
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
              )}

              <div className="border-b pb-4">
                <button
                  onClick={() => router.back()}
                  className="mb-3 text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium"
                >
                  ← Буцах
                </button>

                <div className="flex justify-between items-start gap-4">
                  <div className="flex-1 mr-4">
                    {proposal.application_no && (
                      <span className="text-xs font-mono font-semibold text-gray-500 block mb-1">{proposal.application_no}</span>
                    )}

                    {/* ГАРЧИГ ЗАСАХ ХЭСЭГ */}
                    {isEditing ? (
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full text-2xl font-bold border border-blue-400 rounded px-2 py-1 mb-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    ) : (
                      <h1 className="text-2xl font-bold text-gray-900">{proposal.title}</h1>
                    )}

                    <p className="text-sm text-gray-500 mt-1">
                      Үүсгэсэн огноо: {proposal.created_at ? new Date(proposal.created_at).toLocaleDateString() : "-"}
                    </p>
                    {proposal.researcher_name && (
                      <p className="text-sm text-gray-600 mt-1">
                        Судлаач: <span className="font-semibold">{proposal.researcher_name}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    {/* СТАТУС БАДЖ */}
                    <span className="px-3 py-1 text-sm font-semibold rounded-full bg-blue-100 text-blue-800">
                      {proposal.status_display || proposal.status}
                    </span>

                    <div className="flex gap-2 mt-2">
                      {user?.id === proposal.researcher && canEdit && !isEditing && (
                        <button
                          onClick={handleSubmitProposal}
                          disabled={isSubmitting || isDeleting}
                          className="bg-green-600 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-green-700 disabled:opacity-50 transition-colors shadow-sm"
                        >
                          {isSubmitting
                            ? "Илгээж байна..."
                            : proposal.status === "REVISION_REQUIRED"
                              ? "Зассан төслийг дахин илгээх"
                              : "Төслийг илгээх (Submit)"}
                        </button>
                      )}

                      {user?.id === proposal.researcher && canEdit && (
                        <>
                          {isEditing ? (
                            <>
                              <button
                                onClick={handleSaveEdit}
                                disabled={isUpdating}
                                className="bg-blue-600 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-sm"
                              >
                                {isUpdating ? "Хадгалж байна..." : "Хадгалах"}
                              </button>
                              <button
                                onClick={() => setIsEditing(false)}
                                disabled={isUpdating}
                                className="bg-gray-500 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-gray-600 disabled:opacity-50 transition-colors shadow-sm"
                              >
                                Цуцлах
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={handleEditClick}
                                disabled={isSubmitting || isDeleting}
                                className="bg-yellow-500 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-yellow-600 disabled:opacity-50 transition-colors shadow-sm"
                              >
                                Засах
                              </button>
                              {proposal.status === "DRAFT" && (
                                <button
                                  onClick={handleDeleteProposal}
                                  disabled={isSubmitting || isDeleting}
                                  className="bg-red-600 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-red-700 disabled:opacity-50 transition-colors shadow-sm"
                                >
                                  {isDeleting ? "Устгаж байна..." : "Устгах"}
                                </button>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">Товч агуулга / Хураангуй</h3>
                  {isEditing ? (
                    <textarea
                      rows={5}
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      className="w-full p-3 border border-blue-400 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-800"
                    />
                  ) : (
                    <div className="p-4 bg-gray-50 rounded-md border border-gray-200 text-gray-800 whitespace-pre-wrap leading-relaxed">
                      {proposal.summary || "Хураангуй мэдээлэл одоогоор бичигдээгүй байна."}
                    </div>
                  )}
                </div>

                {/* ШҮҮМЖЛЭГЧИЙН УДИРДЛАГА */}
                {proposal.status !== "DRAFT" && (
                  <ReviewerManagement
                    proposalId={id}
                    currentReviewers={proposal.reviewers || []}
                    userRole={user?.role}
                    onUpdate={fetchProposal}
                    reviewProgress={proposal.review_progress}
                    canManageReviewers={
                      !proposal.is_archived &&
                      ["SUBMITTED", "UNDER_REVIEW"].includes(proposal.status) &&
                      !(proposal.final_decisions && proposal.final_decisions.length > 0)
                    }
                  />
                )}

                {/* ӨМНӨ НЬ ӨГСӨН БҮХ ШҮҮМЖ, САНАЛ ДҮГНЭЛТҮҮДИЙГ ХАРУУЛАХ ХЭСЭГ */}
                {proposal.reviews && proposal.reviews.length > 0 && (
                  <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 space-y-3">
                    <h3 className="text-base font-semibold text-amber-900 flex items-center gap-2">
                      💬 Шүүмжлэгчдийн өгсөн санал, дүгнэлтүүд
                    </h3>
                    <div className="space-y-3">
                      {proposal.reviews.map((rev: any, index: number) => (
                        <div key={rev.id || index} className="p-3 bg-white rounded border border-amber-100 shadow-sm">
                          <div className="flex justify-between items-center mb-1 text-xs text-gray-500">
                            <span className="font-semibold text-gray-700">
                              Шүүмжлэгч #{index + 1} {rev.reviewer_name ? `(${rev.reviewer_name})` : ""}
                            </span>
                            <span>{rev.updated_at ? new Date(rev.updated_at).toLocaleDateString() : ""}</span>
                          </div>
                          <div className="mb-2">
                            <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-800">
                              Шийдвэр: {rev.decision_display || rev.decision || "Хянагдаж байна"}
                            </span>
                          </div>
                          <p className="text-sm text-gray-800 whitespace-pre-wrap bg-gray-50 p-2 rounded border border-gray-100">
                            {rev.comments || "Тусгай сэтгэгдэл бичигдээгүй байна."}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ХУРЛЫН ЭЦСИЙН ШИЙДВЭРҮҮД (DECISION LOGS) */}
                {proposal.final_decisions && proposal.final_decisions.length > 0 && (
                  <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-200 space-y-3 mt-6">
                    <h3 className="text-base font-semibold text-indigo-900 flex items-center gap-2">⚖️ Хурлын шийдвэрүүд</h3>
                    <div className="space-y-3">
                      {proposal.final_decisions.map((decisionLog: any, index: number) => {
                        let badgeColor = "bg-gray-100 text-gray-800";
                        if (decisionLog.decision === "APPROVED") badgeColor = "bg-green-100 text-green-800";
                        if (decisionLog.decision === "REJECTED") badgeColor = "bg-red-100 text-red-800";
                        if (decisionLog.decision === "REVISION_REQUIRED") badgeColor = "bg-yellow-100 text-yellow-800";

                        return (
                          <div key={index} className="p-4 bg-white rounded-md border border-indigo-100 shadow-sm">
                            <div className="flex justify-between items-center mb-3">
                              <span className={`inline-block text-xs font-bold px-3 py-1 rounded-full ${badgeColor}`}>
                                Шийдвэр: {decisionLog.decision_display || decisionLog.decision}
                              </span>
                              <span className="text-xs text-gray-500 font-medium">
                                {decisionLog.created_at ? new Date(decisionLog.created_at).toLocaleString() : ""}
                              </span>
                            </div>

                            {decisionLog.meeting_minutes && (
                              <div className="text-sm text-gray-800 whitespace-pre-wrap bg-gray-50 p-3 rounded border border-gray-200 mt-2 leading-relaxed">
                                <span className="font-semibold text-gray-700 block mb-1">Хурлын тэмдэглэл / Протокол:</span>
                                {decisionLog.meeting_minutes}
                              </div>
                            )}

                            {decisionLog.protocol_file && (
                              <div className="mt-3 pt-3 border-t border-gray-100">
                                <a
                                  href={decisionLog.protocol_file}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sm text-blue-600 hover:text-blue-800 hover:underline flex items-center gap-1 font-medium"
                                >
                                  📎 Хавсаргасан протокол файл татах
                                </a>
                              </div>
                            )}

                            {/* БҮХ ЭРХТЭЙ ХЭРЭГЛЭГЧДЭД ЗОРИУЛСАН АЛБАН БИЧИГ ТАТАХ ТОВЧ */}
                            {decisionLog.letter && decisionLog.letter.scanned_pdf && (
                              <div className="mt-4 pt-3 border-t border-indigo-100 flex items-center justify-between bg-indigo-50/50 p-3 rounded">
                                <div className="flex flex-col">
                                  <span className="font-semibold text-indigo-900 text-sm">Албан ёсны шийдвэрийн хуудас</span>
                                  <span className="text-xs text-indigo-600">
                                    {userRole === "RESEARCHER"
                                      ? "Та энэхүү албан бичгийг татан авч хадгална уу."
                                      : "Хорооны эцсийн шийдвэрийн албан бичиг."}
                                  </span>
                                </div>
                                <a
                                  href={decisionLog.letter.scanned_pdf}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="bg-indigo-600 text-white px-4 py-2 rounded-md font-semibold text-sm hover:bg-indigo-700 transition-colors shadow-sm flex items-center gap-2"
                                >
                                  📄 Албан бичиг татах (PDF)
                                </a>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ШҮҮМЖЛЭГЧИЙН ДҮГНЭЛТ ОРУУЛАХ ХЭСЭГ */}
                {(() => {
                  const isAuthorizedRole = ["REVIEWER", "CHAIR", "SECRETARY"].includes(userRole);
                  const isAssignedReviewer = proposal.reviewers?.some((reviewer: any) => String(reviewer.id) === String(user?.id));
                  const isUnderReview = proposal.status === "UNDER_REVIEW";

                  const userReviews = proposal.reviews?.filter((review: any) => String(review.reviewer) === String(user?.id)) || [];
                  const currentUserReview = userReviews.sort((a: any, b: any) => b.id - a.id)[0];

                  return !proposal.is_archived && isAuthorizedRole && isAssignedReviewer && isUnderReview ? (
                    <ReviewEvaluation proposalId={id} existingReview={currentUserReview} onUpdate={fetchProposal} />
                  ) : null;
                })()}

                {/* БАРИМТ БИЧГИЙН МОДУЛЬ */}
                <DocumentsList proposalId={id} status={proposal.status} isEditing={isEditing} />

                {/* АЛБАН БИЧГИЙН УДИРДЛАГА (Архивлагдаагүй үед л харагдана) */}
                {!proposal.is_archived &&
                  ((proposal as any).decision_log_id || (proposal.final_decisions && proposal.final_decisions.length > 0)) &&
                  userRole !== "RESEARCHER" &&
                  userRole !== "REVIEWER" && (
                    <div className="mt-8 pt-6 border-t border-gray-200">
                      <DecisionLetterManager
                        decisionLogId={(proposal as any).decision_log_id || proposal.final_decisions[0].id}
                        proposalNo={proposal.application_no || `ID: #${proposal.id}`}
                        userRole={user?.role}
                      />
                    </div>
                  )}

                {/* АРХИВТ ШИЛЖҮҮЛЭХ ХЭСЭГ (Зөвхөн Дарга, Нарийн бичиг) */}
                {!proposal.is_archived && canArchiveRole && isFinalDecisionMade && (
                  <div className="mt-6 p-4 bg-slate-50 rounded-lg border border-slate-300 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                          📦 Архивын бүртгэл (5 жилийн хадгалалт)
                        </h3>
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
                )}
              </div>
            </div>
          )}
        </div>
      </DashboardLayout>
    </RoleGuard>
  );
}
