"use client";

import React from "react";

interface DecisionLetterDraftEditorProps {
  draftText: string;
  onDraftTextChange: (value: string) => void;
  isFinalized: boolean;
  letterId: number | null;
  canFinalize: boolean;
  approvedByName: string;
  approvedAt: string | null;
  loading: boolean;
  onSaveDraft: () => void;
  onFinalize: () => void;
}

export function DecisionLetterDraftEditor({
  draftText,
  onDraftTextChange,
  isFinalized,
  letterId,
  canFinalize,
  approvedByName,
  approvedAt,
  loading,
  onSaveDraft,
  onFinalize,
}: DecisionLetterDraftEditorProps) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-2">Албан бичгийн агуулга</label>
      <textarea
        value={draftText}
        onChange={(e) => onDraftTextChange(e.target.value)}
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
            onClick={onSaveDraft}
            disabled={loading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded text-sm transition disabled:opacity-50"
          >
            {loading ? "Хадгалж байна..." : "Ноорог хадгалах"}
          </button>

          {letterId && canFinalize && (
            <button
              onClick={onFinalize}
              disabled={loading}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded text-sm font-medium transition disabled:opacity-50"
            >
              Баталгаажуулж түгжих
            </button>
          )}
        </div>
      )}
    </div>
  );
}
