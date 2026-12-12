"use client";

import React, { useCallback, useEffect, useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { RoleGuard } from "@/components/protected/RoleGuard";
import { AuditCategory, AuditLogItem, getAuditLogs } from "@/services/userService";

const CATEGORY_CARDS: {
  key: AuditCategory;
  label: string;
  accent: string;
}[] = [
  { key: "ALL", label: "Нийт бүртгэл", accent: "border-l-slate-700" },
  { key: "AUTH", label: "Нэвтрэлт", accent: "border-l-sky-500" },
  { key: "USER", label: "Хэрэглэгч ба Эрх", accent: "border-l-purple-500" },
  { key: "PROPOSAL", label: "Төсөл ба Архив", accent: "border-l-emerald-500" },
  { key: "MEETING", label: "Хурал ба Шийдвэр", accent: "border-l-amber-500" },
];

const CATEGORY_BADGES: Record<string, string> = {
  AUTH: "bg-sky-50 text-sky-700 border-sky-200",
  USER: "bg-purple-50 text-purple-700 border-purple-200",
  PROPOSAL: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MEETING: "bg-amber-50 text-amber-800 border-amber-200",
  SYSTEM: "bg-gray-100 text-gray-700 border-gray-200",
};

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Админ",
  CHAIR: "Дарга",
  SECRETARY: "Нарийн бичиг",
  REVIEWER: "Шүүмжлэгч",
  RESEARCHER: "Судлаач",
  PI: "Судлаач",
};

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Record<AuditCategory, number>>({
    ALL: 0,
    AUTH: 0,
    USER: 0,
    PROPOSAL: 0,
    MEETING: 0,
    SYSTEM: 0,
  });

  const [category, setCategory] = useState<AuditCategory>("ALL");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAuditLogs({
        category,
        search: search.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        limit: 250,
      });
      setLogs(data.results || []);
      setTotal(data.total || 0);
      if (data.summary) {
        setSummary(data.summary);
      }
    } catch (err: any) {
      console.error("Audit log load error:", err);
      setError(err?.response?.data?.detail || "Үйлдлийн түүхийг ачаалахад алдаа гарлаа.");
    } finally {
      setLoading(false);
    }
  }, [category, search, dateFrom, dateTo]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleResetFilters = () => {
    setCategory("ALL");
    setSearch("");
    setDateFrom("");
    setDateTo("");
  };

  const handleExportCsv = () => {
    if (logs.length === 0) return;
    const headers = ["ID", "Огноо, цаг", "Ангилал", "Үйлдэл", "Хэрэглэгч", "Эрх", "Объект", "Тайлбар", "IP хаяг"];

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "").replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = logs.map((item) => [
      item.id,
      formatDateTime(item.created_at),
      item.category_display,
      item.action_display,
      item.actor_name || "Систем",
      ROLE_LABELS[item.actor_role] || item.actor_role || "-",
      item.target_label || "-",
      item.description,
      item.ip_address || "-",
    ]);

    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `must_irb_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <DashboardLayout>
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Толгой хэсэг */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Системийн үйлдлийн түүх (Audit Log)</h1>
              <p className="text-sm text-gray-600 mt-1">
                Хэрэглэгчийн нэвтрэлт, эрхийн өөрчлөлт, төсөл ба хурлын шийдвэр, архивын бүх үйлдлийн бүртгэл
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={handleExportCsv}
                disabled={logs.length === 0}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                📥 CSV татах
              </button>
              <button onClick={loadLogs} className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700">
                🔄 Шинэчлэх
              </button>
            </div>
          </div>

          {/* Ангиллын хураангуй карт */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {CATEGORY_CARDS.map((card) => {
              const isSelected = category === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setCategory(card.key)}
                  className={`text-left bg-white rounded-xl border p-4 shadow-sm border-l-4 ${card.accent} transition-all ${
                    isSelected ? "ring-2 ring-blue-500 border-blue-300 bg-blue-50/30" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <p className="text-xs font-medium text-gray-500">{card.label}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{summary[card.key] ?? 0}</p>
                </button>
              );
            })}
          </div>

          {/* Шүүлтүүрийн хэсэг */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-gray-600 mb-1">Хайлт (Хэрэглэгч, төслийн дугаар, тайлбар, IP)</label>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Жишээ: admin, IRB-2026, эрх, 127.0.0.1..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Ангилал</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AuditCategory)}
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                >
                  <option value="ALL">Бүх ангилал</option>
                  <option value="AUTH">Нэвтрэлт</option>
                  <option value="USER">Хэрэглэгч ба Эрх</option>
                  <option value="PROPOSAL">Төсөл ба Архив</option>
                  <option value="MEETING">Хурал ба Шийдвэр</option>
                  <option value="SYSTEM">Систем</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Эхлэх огноо</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Дуусах огноо</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="md:col-span-1">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                >
                  Цэвэрлэх
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
              <span>
                Шүүлтүүрт тохирсон нийт <strong className="text-gray-800">{total}</strong> бичлэгээс{" "}
                <strong className="text-gray-800">{logs.length}</strong> харуулж байна
              </span>
              <span>Бүртгэлүүд зөвхөн унших горимтой (засах/устгах боломжгүй)</span>
            </div>
          </div>

          {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">{error}</div>}

          {/* Хүснэгт */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">Үйлдлийн түүх ачаалж байна...</div>
            ) : logs.length === 0 ? (
              <div className="p-10 text-center text-sm text-gray-500">Одоогоор шүүлтүүрт тохирох үйлдлийн бүртгэл олдсонгүй.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50 text-xs font-semibold text-gray-600 uppercase">
                    <tr>
                      <th className="px-4 py-3 text-left">Огноо, цаг</th>
                      <th className="px-4 py-3 text-left">Ангилал</th>
                      <th className="px-4 py-3 text-left">Үйлдэл</th>
                      <th className="px-4 py-3 text-left">Үйлдэл хийсэн</th>
                      <th className="px-4 py-3 text-left">Объект</th>
                      <th className="px-4 py-3 text-left">Тайлбар</th>
                      <th className="px-4 py-3 text-right">Дэлгэрэнгүй</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {logs.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50/80">
                        <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-gray-600">{formatDateTime(item.created_at)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${
                              CATEGORY_BADGES[item.category] || CATEGORY_BADGES.SYSTEM
                            }`}
                          >
                            {item.category_display}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">{item.action_display}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="text-gray-900 font-medium">{item.actor_name || "Систем"}</div>
                          {item.actor_role && (
                            <div className="text-[11px] text-gray-500">{ROLE_LABELS[item.actor_role] || item.actor_role}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {item.target_label ? (
                            <span className="inline-block bg-slate-100 text-slate-700 font-mono text-xs px-2 py-0.5 rounded">
                              {item.target_label}
                            </span>
                          ) : (
                            <span className="text-gray-400 text-xs">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-700 max-w-md">
                          <p className="line-clamp-2">{item.description}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedLog(item)}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 px-2.5 py-1 rounded hover:bg-blue-50"
                          >
                            Харах
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Дэлгэрэнгүй мэдээлэл харах Modal */}
        {selectedLog && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl max-w-lg w-full shadow-xl border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-gray-900">Үйлдлийн дэлгэрэнгүй #{selectedLog.id}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{formatDateTime(selectedLog.created_at)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="text-gray-400 hover:text-gray-600 text-lg font-bold px-2"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-3 text-sm">
                <div className="grid grid-cols-3 gap-2">
                  <span className="text-gray-500">Ангилал:</span>
                  <span className="col-span-2 font-medium text-gray-900">{selectedLog.category_display}</span>

                  <span className="text-gray-500">Үйлдэл:</span>
                  <span className="col-span-2 font-medium text-gray-900">{selectedLog.action_display}</span>

                  <span className="text-gray-500">Үйлдэл хийсэн:</span>
                  <span className="col-span-2 font-medium text-gray-900">
                    {selectedLog.actor_name || "Систем"}{" "}
                    {selectedLog.actor_role ? `(${ROLE_LABELS[selectedLog.actor_role] || selectedLog.actor_role})` : ""}
                  </span>

                  <span className="text-gray-500">Объект:</span>
                  <span className="col-span-2 font-mono text-xs text-gray-800">
                    {selectedLog.target_type || "-"} / {selectedLog.target_label || "-"}
                  </span>

                  <span className="text-gray-500">IP хаяг:</span>
                  <span className="col-span-2 font-mono text-xs text-gray-800">{selectedLog.ip_address || "Бүртгэгдээгүй"}</span>
                </div>

                <div className="pt-2 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-500 mb-1">Тайлбар</p>
                  <p className="text-gray-800 bg-gray-50 p-3 rounded-lg border border-gray-200">{selectedLog.description}</p>
                </div>

                {selectedLog.details && Object.keys(selectedLog.details).length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-gray-500 mb-1">Техникийн өгөгдөл (Өмнөх / Дараах)</p>
                    <pre className="text-xs font-mono bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto">
                      {JSON.stringify(selectedLog.details, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div className="px-6 py-3 bg-gray-50 border-t border-gray-200 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-gray-800 text-white hover:bg-gray-900"
                >
                  Хаах
                </button>
              </div>
            </div>
          </div>
        )}
      </DashboardLayout>
    </RoleGuard>
  );
}
