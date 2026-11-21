"use client";
import React, { useState, useEffect, useSyncExternalStore } from "react";
import { meetingService } from "@/services/meetingService";

interface DecisionLetterManagerProps {
  decisionLogId: number;
  proposalNo: string;
  userRole?: string; // Эцэг компонентоос дамжуулж болно
}

const emptySubscribe = () => () => {};

const getStoredRole = () => {
  try {
    const raw = localStorage.getItem("user_data") || localStorage.getItem("user_info") || localStorage.getItem("user");

    if (raw) {
      const parsed = JSON.parse(raw);
      return String(parsed.role || (parsed.is_staff ? "ADMIN" : ""));
    }
  } catch (e) {
    console.error("Хэрэглэгчийн мэдээлэл уншихад алдаа гарлаа:", e);
  }
  return "";
};

export default function DecisionLetterManager({ decisionLogId, proposalNo, userRole }: DecisionLetterManagerProps) {
  const [letterId, setLetterId] = useState<number | null>(null);
  const [status, setStatus] = useState<"DRAFT" | "FINALIZED">("DRAFT");
  const [approvedByName, setApprovedByName] = useState<string>("");
  const [approvedAt, setApprovedAt] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const storedRole = useSyncExternalStore(emptySubscribe, getStoredRole, () => "");
  const currentRole = (userRole || storedRole).toUpperCase();

  // Анх ачааллах үед тухайн шийдвэрт албан бичиг үүссэн эсэхийг шалгах
  useEffect(() => {
    const fetchLetter = async () => {
      try {
        const letters = await meetingService.getDecisionLetters();
        const existingLetter = letters.find((l: any) => l.decision_log === decisionLogId);

        if (existingLetter) {
          setLetterId(existingLetter.id);
          setStatus(existingLetter.status || "DRAFT");
          setApprovedByName(existingLetter.approved_by_name || "");
          setApprovedAt(existingLetter.approved_at || null);
          setDraftText(existingLetter.draft_text || "");
          setPdfUrl(existingLetter.scanned_pdf || null);
        }
      } catch (error) {
        console.error("Албан бичиг татахад алдаа гарлаа:", error);
      }
    };
    fetchLetter();
  }, [decisionLogId]);

  const isFinalized = status === "FINALIZED";
  const canFinalize = currentRole === "CHAIR" || currentRole === "ADMIN";
  const canUploadPdf = currentRole === "CHAIR" || currentRole === "SECRETARY" || currentRole === "ADMIN";

  // Ноорог хадгалах
  const handleSaveDraft = async () => {
    if (isFinalized) return;
    setLoading(true);
    setMessage(null);
    try {
      if (letterId) {
        await meetingService.updateDecisionLetter(letterId, { draft_text: draftText });
        setMessage({ text: "Ноорог амжилттай шинэчлэгдлээ.", type: "success" });
      } else {
        const newLetter = await meetingService.createDecisionLetter({
          decision_log: decisionLogId,
          draft_text: draftText,
        });
        setLetterId(newLetter.id);
        setStatus(newLetter.status || "DRAFT");
        setMessage({ text: "Ноорог амжилттай үүслээ.", type: "success" });
      }
    } catch (error: any) {
      const errMsg = error?.response?.data?.detail || "Хадгалахад алдаа гарлаа.";
      setMessage({ text: errMsg, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // Дарга албан бичгийг баталгаажуулж түгжих
  const handleFinalize = async () => {
    if (!letterId) {
      setMessage({ text: "Эхлээд нооргоо хадгална уу.", type: "error" });
      return;
    }

    const confirmed = window.confirm("Албан бичгийг баталгаажуулсны дараа текстэд дахин засвар оруулах боломжгүй болно. Үргэлжлүүлэх үү?");
    if (!confirmed) return;

    setLoading(true);
    setMessage(null);
    try {
      const updated = await meetingService.finalizeDecisionLetter(letterId, draftText);
      setStatus(updated.status);
      setApprovedByName(updated.approved_by_name || "");
      setApprovedAt(updated.approved_at || null);
      setMessage({
        text: "Албан бичиг амжилттай баталгаажиж түгжигдлээ. Одоо скан PDF хуулах боломжтой.",
        type: "success",
      });
    } catch (error: any) {
      const errMsg = error?.response?.data?.detail || "Баталгаажуулахад алдаа гарлаа.";
      setMessage({ text: errMsg, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  // Сканнердсан PDF оруулах
  const handleFileUpload = async () => {
    if (!file || !letterId) {
      setMessage({ text: "Файл сонгогдоогүй байна.", type: "error" });
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      const response = await meetingService.uploadDecisionLetterPdf(letterId, file);
      setPdfUrl(response.pdf_url);
      setMessage({ text: "Гарын үсэг, тамгатай PDF амжилттай хадгалагдлаа.", type: "success" });
      setFile(null);
    } catch (error: any) {
      console.error("PDF хуулах алдаа:", error);
      const errMsg = error?.response?.data?.detail || "Файл хуулахад алдаа гарлаа.";
      setMessage({ text: errMsg, type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm mt-6">
      <div className="flex items-center justify-between border-b pb-3 mb-4">
        <h3 className="text-lg font-bold text-gray-800">Албан бичиг: {proposalNo}</h3>
        <span
          className={`px-3 py-1 rounded-full text-xs font-semibold ${
            isFinalized ? "bg-green-100 text-green-800 border border-green-200" : "bg-yellow-100 text-yellow-800 border border-yellow-200"
          }`}
        >
          {isFinalized ? "Баталгаажсан (Түгжигдсэн)" : "Ноорог"}
        </span>
      </div>

      {message && (
        <div
          className={`p-3 mb-4 rounded text-sm ${
            message.type === "success"
              ? "bg-green-50 text-green-700 border border-green-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="space-y-4">
        {/* Ноорог текст засварлах хэсэг */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Албан бичгийн агуулга</label>
          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            disabled={isFinalized}
            rows={6}
            className={`w-full border rounded-md p-3 text-sm outline-none resize-y ${
              isFinalized
                ? "bg-gray-50 border-gray-200 text-gray-600 cursor-not-allowed"
                : "border-gray-300 focus:ring-blue-500 focus:border-blue-500"
            }`}
            placeholder="Албан бичгийн текстийг энд оруулж засна уу..."
          />

          {isFinalized ? (
            <p className="text-xs text-gray-500 mt-2">
              Баталгаажуулсан: <strong>{approvedByName || "Хорооны дарга"}</strong>
              {approvedAt && ` (${new Date(approvedAt).toLocaleString("mn-MN")})`} — Засвар оруулах боломжгүй.
            </p>
          ) : (
            <div className="flex justify-end gap-3 mt-3">
              <button
                onClick={handleSaveDraft}
                disabled={loading}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm transition disabled:opacity-50"
              >
                {loading ? "Хадгалж байна..." : "Ноорог хадгалах"}
              </button>

              {letterId && canFinalize && (
                <button
                  onClick={handleFinalize}
                  disabled={loading}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded text-sm font-medium transition disabled:opacity-50"
                >
                  Баталгаажуулж түгжих
                </button>
              )}
            </div>
          )}
        </div>

        {/* PDF файл оруулах болон харах хэсэг */}
        {letterId && (
          <div className="border-t pt-4 mt-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">Эцсийн батлагдсан хувилбар (Гарын үсэг, тамгатай PDF)</label>

            {!isFinalized ? (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm p-3 rounded">
                Хорооны дарга нооргийг хянаж <strong>"Баталгаажуулж түгжих"</strong> үйлдэл хийсний дараа скан PDF хуулах хэсэг нээгдэнэ.
              </div>
            ) : pdfUrl ? (
              <div className="bg-green-50 p-3 rounded flex items-center justify-between border border-green-200">
                <span className="text-sm text-green-800 font-medium">Эцсийн батлагдсан PDF файл системд орсон (Түгжигдсэн).</span>
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 hover:text-indigo-800 text-sm font-medium underline"
                >
                  PDF татаж авах / Харах
                </a>
              </div>
            ) : canUploadPdf ? (
              <div className="flex items-center gap-4">
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
                  className="border border-gray-300 rounded p-1.5 text-sm w-full md:w-auto file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:bg-gray-100"
                />
                <button
                  onClick={handleFileUpload}
                  disabled={!file || loading}
                  className="bg-gray-800 hover:bg-black text-white px-4 py-2 rounded text-sm transition disabled:opacity-50"
                >
                  PDF хуулах
                </button>
              </div>
            ) : (
              <p className="text-sm text-gray-500">Эцсийн PDF файл хараахан ороогүй байна.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
