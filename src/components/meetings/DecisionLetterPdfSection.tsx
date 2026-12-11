"use client";

import React, { useState } from "react";

interface DecisionLetterPdfSectionProps {
  isFinalized: boolean;
  pdfUrl: string | null;
  canUploadPdf: boolean;
  loading: boolean;
  onUploadPdf: (file: File) => Promise<boolean>;
}

export function DecisionLetterPdfSection({ isFinalized, pdfUrl, canUploadPdf, loading, onUploadPdf }: DecisionLetterPdfSectionProps) {
  const [file, setFile] = useState<File | null>(null);

  const handleUploadClick = async () => {
    if (!file) return;
    const success = await onUploadPdf(file);
    if (success) {
      setFile(null);
    }
  };

  return (
    <div className="border-t pt-4 mt-4">
      <label className="block text-sm font-medium text-gray-700 mb-2">Эцсийн батлагдсан хувилбар (Гарын үсэг, тамгатай PDF)</label>

      {!isFinalized ? (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm p-3 rounded">
          Хорооны дарга нооргийг хянаж <strong>&quot;Баталгаажуулж түгжих&quot;</strong> үйлдэл хийсний дараа скан PDF хуулах хэсэг
          нээгдэнэ.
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
            onClick={handleUploadClick}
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
  );
}
