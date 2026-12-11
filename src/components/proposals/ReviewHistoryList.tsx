"use client";

import React from "react";

interface ReviewHistoryListProps {
  reviews?: any[];
}

export function ReviewHistoryList({ reviews }: ReviewHistoryListProps) {
  if (!reviews || reviews.length === 0) return null;

  return (
    <div className="p-4 bg-amber-50 rounded-lg border border-amber-200 space-y-3">
      <h3 className="text-base font-semibold text-amber-900 flex items-center gap-2">💬 Шүүмжлэгчдийн өгсөн санал, дүгнэлтүүд</h3>
      <div className="space-y-3">
        {reviews.map((rev: any, index: number) => (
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
  );
}
