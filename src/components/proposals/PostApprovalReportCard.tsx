"use client";

import React, { useState } from "react";
import { PostApprovalReport } from "@/types/proposal";
import { reviewPostApprovalReport } from "@/services/proposalService";

interface PostApprovalReportCardProps {
  report: PostApprovalReport;
  canReview: boolean;
  onUpdate: () => void;
}

export function PostApprovalReportCard({ report, canReview, onUpdate }: PostApprovalReportCardProps) {
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [reviewComment, setReviewComment] = useState("");
  const [isReviewing, setIsReviewing] = useState(false);

  const isUrgent = report.report_type === "ADVERSE_EVENT";

  const getStatusBadge = (status: PostApprovalReport["status"]) => {
    switch (status) {
      case "ACKNOWLEDGED":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "REVISION_REQUIRED":
        return "bg-amber-100 text-amber-800 border-amber-200";
      default:
        return "bg-blue-100 text-blue-800 border-blue-200";
    }
  };

  const handleReviewAction = async (decisionStatus: "ACKNOWLEDGED" | "REVISION_REQUIRED") => {
    if (decisionStatus === "REVISION_REQUIRED" && !reviewComment.trim()) {
      alert("Тодруулга шаардах үед хорооны тайлбар/тэмдэглэл заавал бичнэ үү.");
      return;
    }

    const confirmText =
      decisionStatus === "ACKNOWLEDGED"
        ? "Энэхүү тайлан / хүсэлтийг хүлээн авч баталгаажуулах уу?"
        : "Судлаачаас нэмэлт тодруулга шаардах уу?";

    if (!confirm(confirmText)) return;

    try {
      setIsReviewing(true);
      await reviewPostApprovalReport(report.id, {
        status: decisionStatus,
        reviewer_comment: reviewComment.trim(),
      });
      alert("Хяналтын шийдвэр амжилттай хадгалагдлаа.");
      setIsReviewOpen(false);
      setReviewComment("");
      onUpdate();
    } catch (err: any) {
      console.error("Post-approval report review error:", err);
      alert(err.response?.data?.detail || "Шийдвэр хадгалахад алдаа гарлаа.");
    } finally {
      setIsReviewing(false);
    }
  };

  return (
    <div className={`p-4 bg-white rounded-md border shadow-sm space-y-2.5 ${isUrgent ? "border-red-300" : "border-emerald-100"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`text-xs font-bold px-2.5 py-0.5 rounded ${isUrgent ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-800"}`}
          >
            {report.report_type_display}
          </span>
          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadge(report.status)}`}>
            {report.status_display}
          </span>
        </div>
        <span className="text-xs text-gray-500">{new Date(report.created_at).toLocaleString()}</span>
      </div>

      <h4 className="font-semibold text-gray-900 text-sm">{report.title}</h4>

      <div className="flex flex-wrap gap-4 text-xs text-gray-600">
        <span>
          Оролцогчид: <strong className="text-gray-800">{report.participants_enrolled}</strong>
        </span>
        <span>
          Сөрөг нөлөө:{" "}
          <strong className={report.adverse_events_occurred ? "text-red-600" : "text-gray-800"}>
            {report.adverse_events_occurred ? "Илэрсэн" : "Илрээгүй"}
          </strong>
        </span>
        {report.requested_extension_date && (
          <span>
            Сунгах огноо: <strong className="text-indigo-700">{report.requested_extension_date}</strong>
          </span>
        )}
      </div>

      <p className="text-sm text-gray-800 whitespace-pre-wrap bg-gray-50 p-3 rounded border border-gray-100">{report.content}</p>

      {report.attachment_url && (
        <div>
          <a
            href={report.attachment_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
          >
            📎 Хавсралт: {report.attachment_name || "Файл татах"}
          </a>
        </div>
      )}

      {/* ХОРООНЫ ДҮГНЭЛТ / ХАРИУ */}
      {(report.reviewer_comment || report.reviewed_by_name) && (
        <div className="p-3 bg-indigo-50/70 rounded border border-indigo-100 text-xs space-y-1">
          <div className="font-semibold text-indigo-950">
            Хорооны хариу / Дүгнэлт
            {report.reviewed_by_name ? ` (${report.reviewed_by_name})` : ""}
            {report.reviewed_at ? ` • ${new Date(report.reviewed_at).toLocaleDateString()}` : ""}
          </div>
          {report.reviewer_comment && <p className="text-gray-800 whitespace-pre-wrap">{report.reviewer_comment}</p>}
        </div>
      )}

      {/* ХОРООНЫ ДАРГА, НАРИЙН БИЧИГ ХЯНАХ ҮЙЛДЭЛ */}
      {canReview && (
        <div className="pt-2 border-t border-gray-100">
          {isReviewOpen ? (
            <div className="space-y-2.5 bg-gray-50 p-3 rounded border border-gray-200">
              <label className="block text-xs font-semibold text-gray-700">Хорооны тэмдэглэл / Дүгнэлт</label>
              <textarea
                rows={2}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Тайлантай танилцсан тэмдэглэл эсвэл тодруулга хүсэх шалтгаан..."
                className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {report.report_type === "EXTENSION" && report.requested_extension_date && (
                <p className="text-xs text-indigo-700">
                  * Зөвшөөрөх товч дарвал төслийн хүчинтэй хугацаа <strong>{report.requested_extension_date}</strong> болж автоматаар
                  шинэчлэгдэнэ.
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewOpen(false);
                    setReviewComment("");
                  }}
                  disabled={isReviewing}
                  className="px-3 py-1 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-100"
                >
                  Цуцлах
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction("REVISION_REQUIRED")}
                  disabled={isReviewing}
                  className="px-3 py-1 text-xs font-semibold text-amber-900 bg-amber-200 hover:bg-amber-300 rounded disabled:opacity-50"
                >
                  ⚠️ Тодруулга шаардах
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewAction("ACKNOWLEDGED")}
                  disabled={isReviewing}
                  className="px-3.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded disabled:opacity-50"
                >
                  {isReviewing ? "Хадгалж байна..." : "✅ Хүлээн авч баталгаажуулах"}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsReviewOpen(true);
                  setReviewComment("");
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded transition-colors"
              >
                ✍️ Тайланг хянах / Шийдвэрлэх
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
