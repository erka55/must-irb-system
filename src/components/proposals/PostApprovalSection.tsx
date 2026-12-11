"use client";

import React, { useState } from "react";
import { Proposal, PostApprovalReport } from "@/types/proposal";
import { PostApprovalReportForm } from "./PostApprovalReportForm";
import { PostApprovalReportCard } from "./PostApprovalReportCard";

interface PostApprovalSectionProps {
  proposal: Proposal;
  currentUserId?: number | string;
  userRole: string;
  onUpdate: () => void;
}

export function PostApprovalSection({ proposal, currentUserId, userRole, onUpdate }: PostApprovalSectionProps) {
  const [showForm, setShowForm] = useState(false);

  const reports: PostApprovalReport[] = proposal.post_approval_reports || [];

  if (proposal.status !== "APPROVED" && reports.length === 0) {
    return null;
  }

  const isResearcher = String(currentUserId) === String(proposal.researcher);
  const canReviewRole = ["CHAIR", "SECRETARY", "ADMIN"].includes(userRole);
  const canSubmitNew = isResearcher && proposal.status === "APPROVED" && !proposal.is_archived;

  const getExpiryInfo = () => {
    if (!proposal.approval_expires_at) return null;
    const expiry = new Date(proposal.approval_expires_at);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return { expiryDateStr: proposal.approval_expires_at, diffDays };
  };

  const expiryInfo = getExpiryInfo();

  return (
    <div className="mt-6 p-5 bg-emerald-50/60 rounded-lg border border-emerald-200 space-y-5">
      {/* ТОЛГОЙ ХЭСЭГ */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-emerald-200 pb-4">
        <div>
          <h3 className="text-base font-bold text-emerald-950 flex items-center gap-2">
            📋 Зөвшөөрлийн дараах хяналт ба Тайлан (Post-Approval)
          </h3>
          <p className="text-xs text-emerald-800 mt-1">
            Журмын дагуу судлаач 6 сар тутам явцын тайлан, судалгаа дуусмагц эцсийн тайлан, сөрөг нөлөө гарвал 48 цагийн дотор яаралтай
            мэдэгдэл илгээнэ.
          </p>
        </div>

        {canSubmitNew && !showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold px-4 py-2 rounded-md shadow-sm transition-colors shrink-0"
          >
            + Тайлан / Хүсэлт илгээх
          </button>
        )}
      </div>

      {/* ЗӨВШӨӨРЛИЙН ХҮЧИНТЭЙ ХУГАЦАА */}
      {proposal.status === "APPROVED" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3.5 rounded-md border border-emerald-100 text-sm">
          <div>
            <span className="text-xs text-gray-500 block">Зөвшөөрөл батлагдсан огноо</span>
            <span className="font-semibold text-gray-900">
              {proposal.approved_at ? new Date(proposal.approved_at).toLocaleDateString() : "-"}
            </span>
          </div>
          <div>
            <span className="text-xs text-gray-500 block">Зөвшөөрлийн хүчинтэй хугацаа</span>
            {expiryInfo ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-gray-900">{expiryInfo.expiryDateStr} хүртэл</span>
                {expiryInfo.diffDays < 0 ? (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-red-100 text-red-700">
                    Хугацаа дууссан ({Math.abs(expiryInfo.diffDays)} өдөр)
                  </span>
                ) : expiryInfo.diffDays <= 30 ? (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                    Дуусахад {expiryInfo.diffDays} хоног үлдлээ
                  </span>
                ) : (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    Хүчинтэй ({expiryInfo.diffDays} хоног)
                  </span>
                )}
              </div>
            ) : (
              <span className="font-semibold text-gray-700">-</span>
            )}
          </div>
        </div>
      )}

      {/* ШИНЭ ТАЙЛАН ИЛГЭЭХ ФОРМ */}
      {canSubmitNew && showForm && (
        <PostApprovalReportForm
          proposalId={proposal.id}
          onCancel={() => setShowForm(false)}
          onSuccess={() => {
            setShowForm(false);
            onUpdate();
          }}
        />
      )}

      {/* ИЛГЭЭСЭН ТАЙЛАНГУУДЫН ЖАГСААЛТ */}
      {reports.length === 0 ? (
        <p className="text-sm text-gray-600 bg-white/80 p-4 rounded border border-emerald-100 text-center">
          Одоогоор зөвшөөрлийн дараах тайлан, хүсэлт бүртгэгдээгүй байна.
        </p>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <PostApprovalReportCard
              key={rep.id}
              report={rep}
              canReview={canReviewRole && !proposal.is_archived && rep.status === "SUBMITTED"}
              onUpdate={onUpdate}
            />
          ))}
        </div>
      )}
    </div>
  );
}
