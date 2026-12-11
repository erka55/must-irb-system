"use client";

import React, { useState } from "react";
import { PostApprovalReport } from "@/types/proposal";
import { submitPostApprovalReport } from "@/services/proposalService";

interface PostApprovalReportFormProps {
  proposalId: number | string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function PostApprovalReportForm({ proposalId, onSuccess, onCancel }: PostApprovalReportFormProps) {
  const [reportType, setReportType] = useState<PostApprovalReport["report_type"]>("PROGRESS");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [participantsEnrolled, setParticipantsEnrolled] = useState<number>(0);
  const [adverseEvents, setAdverseEvents] = useState(false);
  const [extensionDate, setExtensionDate] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      alert("Тайлангийн гарчиг болон дэлгэрэнгүй агуулгыг заавал оруулна уу.");
      return;
    }
    if (reportType === "EXTENSION" && !extensionDate) {
      alert("Хугацаа сунгахыг хүссэн огноог заавал сонгоно уу.");
      return;
    }

    try {
      setIsSubmitting(true);
      const formData = new FormData();
      formData.append("report_type", reportType);
      formData.append("title", title.trim());
      formData.append("content", content.trim());
      formData.append("participants_enrolled", String(Math.max(0, participantsEnrolled || 0)));
      formData.append("adverse_events_occurred", String(reportType === "ADVERSE_EVENT" ? true : adverseEvents));
      if (reportType === "EXTENSION" && extensionDate) {
        formData.append("requested_extension_date", extensionDate);
      }
      if (attachment) {
        formData.append("attachment", attachment);
      }

      await submitPostApprovalReport(proposalId, formData);
      alert("Тайлан / хүсэлт амжилттай илгээгдлээ.");
      onSuccess();
    } catch (err: any) {
      console.error("Post-approval report submit error:", err);
      const detail = err.response?.data?.detail || err.response?.data?.requested_extension_date?.[0] || "Тайлан илгээхэд алдаа гарлаа.";
      alert(detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmitReport} className="bg-white p-4 rounded-md border border-emerald-300 shadow-sm space-y-4">
      <div className="flex justify-between items-center border-b pb-2">
        <h4 className="font-semibold text-gray-900 text-sm">Шинэ тайлан / хүсэлт бүртгэх</h4>
        <button type="button" onClick={onCancel} className="text-xs text-gray-500 hover:text-gray-700">
          ✕ Хаах
        </button>
      </div>

      {reportType === "ADVERSE_EVENT" && (
        <div className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-800 font-medium">
          🚨 Анхааруулга: Судалгааны явцад оролцогчид сөрөг нөлөө, эрсдэл эсвэл ёс зүйн зөрчил илэрсэн тохиолдолд 48 цагийн дотор хороонд
          заавал мэдэгдэх үүрэгтэй.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Тайлан / Хүсэлтийн төрөл *</label>
          <select
            value={reportType}
            onChange={(e) => {
              const val = e.target.value as PostApprovalReport["report_type"];
              setReportType(val);
              if (val === "ADVERSE_EVENT") setAdverseEvents(true);
            }}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="PROGRESS">Явцын тайлан (6 сар тутам)</option>
            <option value="FINAL">Эцсийн тайлан</option>
            <option value="ADVERSE_EVENT">Яаралтай мэдэгдэл (48 цагийн дотор)</option>
            <option value="EXTENSION">Хугацаа сунгах хүсэлт</option>
            <option value="AMENDMENT">Судалгаанд өөрчлөлт оруулах хүсэлт</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Гарчиг / Товч утга *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Жишээ: 2026 оны хагас жилийн явцын тайлан"
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Хамрагдсан оролцогчдын тоо</label>
          <input
            type="number"
            min={0}
            value={participantsEnrolled}
            onChange={(e) => setParticipantsEnrolled(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {reportType === "EXTENSION" ? (
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Сунгахыг хүссэн огноо *</label>
            <input
              type="date"
              required
              value={extensionDate}
              onChange={(e) => setExtensionDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        ) : (
          <div className="flex items-center pt-5">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={reportType === "ADVERSE_EVENT" ? true : adverseEvents}
                disabled={reportType === "ADVERSE_EVENT"}
                onChange={(e) => setAdverseEvents(e.target.checked)}
                className="rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>Сөрөг нөлөө / Зөрчил илэрсэн</span>
            </label>
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Дэлгэрэнгүй тайлан / Үндэслэл *</label>
        <textarea
          rows={4}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Судалгааны явц, үр дүн, хугацаа сунгах эсвэл өөрчлөлт оруулах үндэслэлээ дэлгэрэнгүй бичнэ үү..."
          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Хавсралт баримт (заавал биш — PDF, DOCX)</label>
        <input
          type="file"
          accept=".pdf,.doc,.docx"
          onChange={(e) => setAttachment(e.target.files?.[0] || null)}
          className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
        />
      </div>

      <div className="flex justify-end gap-2 pt-2 border-t">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-3.5 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          Цуцлах
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-1.5 text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50"
        >
          {isSubmitting ? "Илгээж байна..." : "Тайлан илгээх"}
        </button>
      </div>
    </form>
  );
}
