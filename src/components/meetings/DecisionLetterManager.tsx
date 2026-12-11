"use client";

import React, { useState, useEffect, useSyncExternalStore } from "react";
import { meetingService } from "@/services/meetingService";
import { DecisionLetterDraftEditor } from "./DecisionLetterDraftEditor";
import { DecisionLetterPdfSection } from "./DecisionLetterPdfSection";

interface DecisionLetterManagerProps {
  decisionLogId: number;
  proposalNo: string;
  userRole?: string;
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
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const storedRole = useSyncExternalStore(emptySubscribe, getStoredRole, () => "");
  const currentRole = (userRole || storedRole).toUpperCase();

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

  const handleSaveDraft = async () => {
    if (isFinalized) return;
    setLoading(true);
    setMessage(null);
    try {
      if (letterId) {
        await meetingService.updateDecisionLetter(letterId, {
          draft_text: draftText,
        });
        setMessage({
          text: "Ноорог амжилттай шинэчлэгдлээ.",
          type: "success",
        });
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

  const handleFileUpload = async (selectedFile: File): Promise<boolean> => {
    if (!selectedFile || !letterId) {
      setMessage({ text: "Файл сонгогдоогүй байна.", type: "error" });
      return false;
    }

    setLoading(true);
    setMessage(null);
    try {
      const response = await meetingService.uploadDecisionLetterPdf(letterId, selectedFile);
      setPdfUrl(response.pdf_url);
      setMessage({
        text: "Гарын үсэг, тамгатай PDF амжилттай хадгалагдлаа.",
        type: "success",
      });
      return true;
    } catch (error: any) {
      console.error("PDF хуулах алдаа:", error);
      const errMsg = error?.response?.data?.detail || "Файл хуулахад алдаа гарлаа.";
      setMessage({ text: errMsg, type: "error" });
      return false;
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
        <DecisionLetterDraftEditor
          draftText={draftText}
          onDraftTextChange={setDraftText}
          isFinalized={isFinalized}
          letterId={letterId}
          canFinalize={canFinalize}
          approvedByName={approvedByName}
          approvedAt={approvedAt}
          loading={loading}
          onSaveDraft={handleSaveDraft}
          onFinalize={handleFinalize}
        />

        {letterId && (
          <DecisionLetterPdfSection
            isFinalized={isFinalized}
            pdfUrl={pdfUrl}
            canUploadPdf={canUploadPdf}
            loading={loading}
            onUploadPdf={handleFileUpload}
          />
        )}
      </div>
    </div>
  );
}
