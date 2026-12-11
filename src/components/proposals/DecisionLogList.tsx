"use client";

import React from "react";

interface DecisionLogListProps {
  decisions?: any[];
  userRole: string;
}

export function DecisionLogList({ decisions, userRole }: DecisionLogListProps) {
  if (!decisions || decisions.length === 0) return null;

  return (
    <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-200 space-y-3 mt-6">
      <h3 className="text-base font-semibold text-indigo-900 flex items-center gap-2">⚖️ Хурлын шийдвэрүүд</h3>
      <div className="space-y-3">
        {decisions.map((decisionLog: any, index: number) => {
          let badgeColor = "bg-gray-100 text-gray-800";
          if (decisionLog.decision === "APPROVED") {
            badgeColor = "bg-green-100 text-green-800";
          } else if (decisionLog.decision === "REJECTED") {
            badgeColor = "bg-red-100 text-red-800";
          } else if (decisionLog.decision === "REVISION_REQUIRED") {
            badgeColor = "bg-yellow-100 text-yellow-800";
          }

          return (
            <div key={decisionLog.id || index} className="p-4 bg-white rounded-md border border-indigo-100 shadow-sm">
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
  );
}
