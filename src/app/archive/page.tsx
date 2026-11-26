"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { RoleGuard } from "@/components/protected/RoleGuard";
import { getProposals, downloadProposalArchiveZip } from "@/services/proposalService";
import { Proposal } from "@/types/proposal";
import ProposalStatusBadge from "@/components/proposals/ProposalStatusBadge";

export default function ArchivePage() {
  const router = useRouter();
  const [archivedProposals, setArchivedProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Хайлт ба шүүлтүүрийн төлөвүүд
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [yearFilter, setYearFilter] = useState<string>("ALL");

  // ZIP татах төлөв
  const [downloadingId, setDownloadingId] = useState<number | string | null>(null);

  useEffect(() => {
    const fetchArchive = async () => {
      try {
        const data = await getProposals(true);
        setArchivedProposals(data);
      } catch (err: any) {
        console.error("Error fetching archive:", err);
        setError("Архивын мэдээллийг татахад алдаа гарлаа.");
      } finally {
        setLoading(false);
      }
    };

    fetchArchive();
  }, []);

  const handleDownloadZip = async (item: Proposal) => {
    try {
      setDownloadingId(item.id);
      const hint = item.archive_number || item.application_no || `proposal_${item.id}`;
      await downloadProposalArchiveZip(item.id, hint);
    } catch (err) {
      console.error("ZIP download error:", err);
      alert("Архивын ZIP багц татахад алдаа гарлаа.");
    } finally {
      setDownloadingId(null);
    }
  };

  // Архивлагдсан онуудын жагсаалтыг динамикаар гаргах
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    archivedProposals.forEach((p) => {
      if (p.archived_at) {
        years.add(String(new Date(p.archived_at).getFullYear()));
      }
    });
    return Array.from(years).sort((a, b) => Number(b) - Number(a));
  }, [archivedProposals]);

  // Хайлт ба шүүлтүүрээр шүүгдсэн жагсаалт
  const filteredProposals = useMemo(() => {
    return archivedProposals.filter((item) => {
      const matchesStatus = statusFilter === "ALL" || item.status === statusFilter;

      const itemYear = item.archived_at ? String(new Date(item.archived_at).getFullYear()) : "";
      const matchesYear = yearFilter === "ALL" || itemYear === yearFilter;

      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        (item.archive_number || "").toLowerCase().includes(q) ||
        (item.application_no || "").toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.researcher_name || "").toLowerCase().includes(q) ||
        (item.archive_notes || "").toLowerCase().includes(q);

      return matchesStatus && matchesYear && matchesQuery;
    });
  }, [archivedProposals, searchQuery, statusFilter, yearFilter]);

  const approvedCount = archivedProposals.filter((p) => p.status === "APPROVED").length;
  const rejectedCount = archivedProposals.filter((p) => p.status === "REJECTED").length;

  return (
    <RoleGuard allowedRoles={["CHAIR", "SECRETARY", "ADMIN"]}>
      <DashboardLayout>
        <div className="p-6 max-w-7xl mx-auto space-y-6">
          {/* Толгой хэсэг ба Статистик */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">🗄️ Ёс зүйн хорооны цахим архив</h1>
              <p className="text-sm text-gray-600 mt-1">
                ШУТИС-ийн IRB журмын дагуу шийдвэрлэгдсэн судалгааны материалыг 5-аас доошгүй жил хадгална.
              </p>
            </div>

            <div className="flex gap-3 shrink-0">
              <div className="bg-white px-4 py-2.5 rounded-lg border border-gray-200 shadow-sm text-center">
                <span className="text-xs text-gray-500 block">Нийт архив</span>
                <span className="text-lg font-bold text-slate-900">{archivedProposals.length}</span>
              </div>
              <div className="bg-white px-4 py-2.5 rounded-lg border border-green-200 shadow-sm text-center">
                <span className="text-xs text-green-700 block">Батлагдсан</span>
                <span className="text-lg font-bold text-green-700">{approvedCount}</span>
              </div>
              <div className="bg-white px-4 py-2.5 rounded-lg border border-red-200 shadow-sm text-center">
                <span className="text-xs text-red-700 block">Татгалзсан</span>
                <span className="text-lg font-bold text-red-700">{rejectedCount}</span>
              </div>
            </div>
          </div>

          {/* Хайлт ба шүүлтүүрийн самбар */}
          <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Архивын дугаар (ARC-...), хүсэлтийн дугаар, сэдэв, судлаачаар хайх..."
                className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-500"
              />
            </div>

            <div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-500 bg-white"
              >
                <option value="ALL">Бүх шийдвэр</option>
                <option value="APPROVED">Батлагдсан (APPROVED)</option>
                <option value="REJECTED">Татгалзсан (REJECTED)</option>
              </select>
            </div>

            <div>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-500 bg-white"
              >
                <option value="ALL">Бүх он</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr} он
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <div className="p-3 text-red-700 bg-red-100 rounded border border-red-200 text-sm">{error}</div>}

          {/* Архивын жагсаалт */}
          {loading ? (
            <p className="text-gray-500 text-center py-10">Архивын мэдээлэл ачаалж байна...</p>
          ) : filteredProposals.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-10 text-center text-gray-500">
              {archivedProposals.length === 0
                ? "Одоогоор архивт шилжүүлсэн төсөл байхгүй байна."
                : "Хайлтын нөхцөлд тохирох архивын материал олдсонгүй."}
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow overflow-x-auto border border-gray-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider">
                    <th className="p-3.5">Архивын №</th>
                    <th className="p-3.5">Судалгааны сэдэв / Судлаач</th>
                    <th className="p-3.5">Шийдвэр</th>
                    <th className="p-3.5">Архивласан огноо</th>
                    <th className="p-3.5">Хадгалах хугацаа (5 жил)</th>
                    <th className="p-3.5 text-right">Баримт / Үйлдэл</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 text-sm">
                  {filteredProposals.map((item) => {
                    const decisionWithLetter = item.final_decisions?.find((d: any) => d.letter && d.letter.scanned_pdf);
                    const signedLetterUrl = decisionWithLetter?.letter?.scanned_pdf;

                    const isRetentionExpired = item.retention_until && new Date(item.retention_until) <= new Date();

                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3.5 align-top whitespace-nowrap">
                          <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded border border-slate-300 text-xs block w-max">
                            {item.archive_number || `ARC-${item.id}`}
                          </span>
                          {item.application_no && (
                            <span className="text-[11px] font-mono text-gray-500 mt-1 block">{item.application_no}</span>
                          )}
                        </td>

                        <td className="p-3.5 align-top max-w-md">
                          <p className="font-semibold text-gray-900 leading-snug">{item.title}</p>
                          <p className="text-xs text-gray-600 mt-1">
                            Судлаач: <span className="font-medium">{item.researcher_name || "-"}</span>
                          </p>
                          {item.archive_notes && (
                            <p className="text-xs text-slate-600 bg-slate-100 px-2 py-1 rounded mt-1.5">📁 {item.archive_notes}</p>
                          )}
                        </td>

                        <td className="p-3.5 align-top whitespace-nowrap">
                          <ProposalStatusBadge status={item.status} statusDisplay={item.status_display} />
                        </td>

                        <td className="p-3.5 align-top whitespace-nowrap text-xs text-gray-600">
                          <span className="font-medium text-gray-800 block">
                            {item.archived_at ? new Date(item.archived_at).toLocaleDateString() : "-"}
                          </span>
                          {item.archived_by_name && <span className="text-gray-500 block mt-0.5">{item.archived_by_name}</span>}
                        </td>

                        <td className="p-3.5 align-top whitespace-nowrap text-xs">
                          <span
                            className={`px-2 py-1 rounded font-semibold inline-block ${
                              isRetentionExpired
                                ? "bg-amber-100 text-amber-800 border border-amber-300"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {item.retention_until || "-"} хүртэл
                          </span>
                          {isRetentionExpired && (
                            <span className="text-[11px] text-amber-700 block mt-1">Хугацаа дууссан (Устгах эсэхийг хянах)</span>
                          )}
                        </td>

                        <td className="p-3.5 align-top text-right whitespace-nowrap">
                          <div className="flex flex-col items-end gap-1.5">
                            <button
                              onClick={() => router.push(`/proposals/${item.id}`)}
                              className="px-3 py-1.5 bg-slate-800 text-white text-xs font-medium rounded hover:bg-slate-900 transition-colors"
                            >
                              Хавтас нээх
                            </button>
                            <button
                              onClick={() => handleDownloadZip(item)}
                              disabled={downloadingId === item.id}
                              className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium rounded hover:bg-emerald-100 transition-colors disabled:opacity-50"
                            >
                              {downloadingId === item.id ? "Татаж байна..." : "🗜️ Бүх баримт (ZIP)"}
                            </button>
                            {signedLetterUrl && (
                              <a
                                href={signedLetterUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-medium rounded hover:bg-indigo-100 transition-colors"
                              >
                                📄 Албан бичиг (PDF)
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </DashboardLayout>
    </RoleGuard>
  );
}
