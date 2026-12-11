"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getAdminUsers, ManagedUser } from "@/services/userService";
import { getProposals } from "@/services/proposalService";
import { meetingService } from "@/services/meetingService";
import { Proposal } from "@/types/proposal";
import { Meeting } from "@/types/meeting";

const PROPOSAL_STATUS_META: { key: string; label: string; color: string }[] = [
  { key: "DRAFT", label: "Ноорог", color: "bg-gray-400" },
  { key: "SUBMITTED", label: "Илгээсэн", color: "bg-blue-500" },
  { key: "UNDER_REVIEW", label: "Шүүмжид буй", color: "bg-purple-500" },
  { key: "REVISION_REQUIRED", label: "Засвар шаардсан", color: "bg-amber-500" },
  { key: "APPROVED", label: "Батлагдсан", color: "bg-green-600" },
  { key: "REJECTED", label: "Татгалзсан", color: "bg-red-500" },
];

const ROLE_META: { key: string; label: string; badge: string }[] = [
  { key: "RESEARCHER", label: "Судлаач", badge: "bg-gray-100 text-gray-800" },
  { key: "REVIEWER", label: "Шүүмжлэгч / Гишүүн", badge: "bg-purple-100 text-purple-800" },
  { key: "SECRETARY", label: "Нарийн бичиг", badge: "bg-blue-100 text-blue-800" },
  { key: "CHAIR", label: "Хорооны Дарга", badge: "bg-amber-100 text-amber-800" },
  { key: "ADMIN", label: "Администратор", badge: "bg-red-100 text-red-800" },
];

export default function AdminDashboardView({ adminName }: { adminName: string }) {
  const router = useRouter();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [warning, setWarning] = useState("");

  useEffect(() => {
    const loadSystemOverview = async () => {
      setLoading(true);
      setWarning("");
      const [usersRes, proposalsRes, meetingsRes] = await Promise.allSettled([
        getAdminUsers({ include_inactive: true }),
        getProposals(),
        meetingService.getMeetings(),
      ]);

      const failedParts: string[] = [];

      if (usersRes.status === "fulfilled") {
        setUsers(usersRes.value);
      } else {
        failedParts.push("хэрэглэгчид");
      }

      if (proposalsRes.status === "fulfilled") {
        setProposals(proposalsRes.value);
      } else {
        failedParts.push("төслүүд");
      }

      if (meetingsRes.status === "fulfilled") {
        setMeetings(meetingsRes.value);
      } else {
        failedParts.push("хурлууд");
      }

      if (failedParts.length > 0) {
        setWarning(`Зарим өгөгдлийг ачаалж чадсангүй (${failedParts.join(", ")}).`);
      }
      setLoading(false);
    };

    loadSystemOverview();
  }, []);

  const metrics = useMemo(() => {
    const activeUsers = users.filter((u) => u.is_active !== false);
    const inactiveUsers = users.filter((u) => u.is_active === false);

    const roleCounts: Record<string, number> = {};
    activeUsers.forEach((u) => {
      const r = (u.role || "RESEARCHER").toUpperCase();
      roleCounts[r] = (roleCounts[r] || 0) + 1;
    });

    const chairCount = roleCounts["CHAIR"] || 0;
    const secretaryCount = roleCounts["SECRETARY"] || 0;
    const reviewerCount = roleCounts["REVIEWER"] || 0;

    const statusCounts: Record<string, number> = {};
    proposals.forEach((p) => {
      const s = (p.status || "DRAFT").toUpperCase();
      statusCounts[s] = (statusCounts[s] || 0) + 1;
    });

    const activeProposals = proposals.filter((p) => !p.is_archived);
    const archivedProposals = proposals.filter((p) => p.is_archived);
    const expiredArchiveCount = archivedProposals.filter((p) => p.retention_until && new Date(p.retention_until) <= new Date()).length;

    const scheduledMeetings = meetings.filter((m) => m.status === "SCHEDULED" || m.status === "IN_PROGRESS").length;
    const completedMeetings = meetings.filter((m) => m.status === "COMPLETED").length;

    return {
      totalUsers: users.length,
      activeUsersCount: activeUsers.length,
      inactiveUsersCount: inactiveUsers.length,
      roleCounts,
      chairCount,
      secretaryCount,
      reviewerCount,
      statusCounts,
      totalProposals: proposals.length,
      activeProposalsCount: activeProposals.length,
      archivedCount: archivedProposals.length,
      expiredArchiveCount,
      totalMeetings: meetings.length,
      scheduledMeetings,
      completedMeetings,
    };
  }, [users, proposals, meetings]);

  const recentUsers = useMemo(() => {
    return [...users].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 5);
  }, [users]);

  const recentProposals = useMemo(() => {
    return [...proposals].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 5);
  }, [proposals]);

  const backendAdminUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api").replace(/\/api\/?$/, "/admin/");

  if (loading) {
    return <div className="max-w-7xl mx-auto py-12 text-center text-sm text-gray-500">Системийн нэгдсэн мэдээллийг ачаалж байна...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Толгой хэсэг ба түргэн товчнууд */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
            Системийн Администратор
          </span>
          <h1 className="text-2xl font-bold text-gray-900 mt-2">Сайн байна уу, {adminName}</h1>
          <p className="text-sm text-gray-500 mt-1">
            MUST IRB системийн хэрэглэгчид, хорооны бүрэлдэхүүн, төслийн урсгал болон архивын нэгдсэн хяналт
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => router.push("/admin/users")}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
          >
            👥 Хэрэглэгч удирдах
          </button>
          <button
            onClick={() => router.push("/archive")}
            className="px-4 py-2 bg-slate-800 text-white text-sm font-medium rounded-lg hover:bg-slate-900 transition-colors"
          >
            🗄️ Цахим архив
          </button>
          <a
            href={backendAdminUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-gray-100 text-gray-800 border border-gray-300 text-sm font-medium rounded-lg hover:bg-gray-200 transition-colors"
          >
            ⚙️ Django Admin ↗
          </a>
        </div>
      </div>

      {warning && <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg">{warning}</div>}

      {/* 1. Гол үзүүлэлтүүдийн картууд (KPI) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => router.push("/admin/users")}
          className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-blue-600"
        >
          <p className="text-xs font-semibold uppercase text-gray-500">Нийт хэрэглэгч</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.totalUsers}</p>
          <p className="text-xs text-gray-600 mt-2">
            <span className="text-green-600 font-semibold">{metrics.activeUsersCount} идэвхтэй</span>
            {metrics.inactiveUsersCount > 0 && ` • ${metrics.inactiveUsersCount} идэвхгүй`}
          </p>
        </div>

        <div
          onClick={() => router.push("/proposals")}
          className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-indigo-600"
        >
          <p className="text-xs font-semibold uppercase text-gray-500">Судалгааны төслүүд</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.totalProposals}</p>
          <p className="text-xs text-gray-600 mt-2">
            <span className="text-indigo-600 font-semibold">{metrics.activeProposalsCount} идэвхтэй</span>
            {` • ${metrics.statusCounts["APPROVED"] || 0} батлагдсан`}
          </p>
        </div>

        <div
          onClick={() => router.push("/dashboard/meetings")}
          className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-purple-600"
        >
          <p className="text-xs font-semibold uppercase text-gray-500">Хорооны хурлууд</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.totalMeetings}</p>
          <p className="text-xs text-gray-600 mt-2">
            <span className="text-purple-600 font-semibold">{metrics.scheduledMeetings} товлогдсон</span>
            {` • ${metrics.completedMeetings} өндөрлөсөн`}
          </p>
        </div>

        <div
          onClick={() => router.push("/archive")}
          className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-emerald-600"
        >
          <p className="text-xs font-semibold uppercase text-gray-500">Цахим архив (5 жил)</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.archivedCount}</p>
          <p className="text-xs mt-2">
            {metrics.expiredArchiveCount > 0 ? (
              <span className="text-amber-700 font-semibold">⚠️ {metrics.expiredArchiveCount} хавтасны хугацаа дууссан</span>
            ) : (
              <span className="text-emerald-700 font-medium">Хадгалалтын хугацаа хэвийн</span>
            )}
          </p>
        </div>
      </div>

      {/* 2. Хорооны бүрэлдэхүүн & Төслийн төлөвийн задаргаа */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Хорооны бүрэлдэхүүний шалгалт */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Хэрэглэгчийн бүтэц ба Хорооны бүрэлдэхүүн</h2>
            <button onClick={() => router.push("/admin/users")} className="text-xs font-medium text-blue-600 hover:underline">
              Бүгдийг харах →
            </button>
          </div>

          <div className="space-y-3">
            {ROLE_META.map((role) => {
              const count = metrics.roleCounts[role.key] || 0;
              const pct = metrics.activeUsersCount > 0 ? Math.round((count / metrics.activeUsersCount) * 100) : 0;
              return (
                <div key={role.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-gray-700">{role.label}</span>
                    <span className="font-semibold text-gray-900">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* ШУТИС IRB журмын 3.1-р заалтын нийцлийн анхааруулга */}
          <div className="pt-3 border-t border-gray-100 text-xs space-y-1.5">
            <p className="font-semibold text-gray-700">Журмын 3.1-р заалтын бүрэлдэхүүний шалгалт:</p>
            <div className="flex flex-wrap gap-2">
              <span
                className={`px-2 py-1 rounded border ${
                  metrics.chairCount === 1 ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"
                }`}
              >
                Дарга: {metrics.chairCount}/1
              </span>
              <span
                className={`px-2 py-1 rounded border ${
                  metrics.secretaryCount === 1 ? "bg-green-50 text-green-700 border-green-200" : "bg-red-50 text-red-700 border-red-200"
                }`}
              >
                Нарийн бичиг: {metrics.secretaryCount}/1
              </span>
              <span
                className={`px-2 py-1 rounded border ${
                  metrics.reviewerCount >= 7 && metrics.reviewerCount <= 9
                    ? "bg-green-50 text-green-700 border-green-200"
                    : "bg-amber-50 text-amber-800 border-amber-200"
                }`}
              >
                Шүүмжлэгч гишүүд: {metrics.reviewerCount} (Журамд 7–9)
              </span>
            </div>
          </div>
        </div>

        {/* Төслүүдийн төлөвийн задаргаа */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Төслүүдийн төлөвийн задаргаа</h2>
            <button onClick={() => router.push("/proposals")} className="text-xs font-medium text-blue-600 hover:underline">
              Төслүүд рүү очих →
            </button>
          </div>

          <div className="space-y-3">
            {PROPOSAL_STATUS_META.map((st) => {
              const count = metrics.statusCounts[st.key] || 0;
              const pct = metrics.totalProposals > 0 ? Math.round((count / metrics.totalProposals) * 100) : 0;
              return (
                <div key={st.key} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-gray-700">{st.label}</span>
                    <span className="font-semibold text-gray-900">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${st.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Сүүлд бүртгэгдсэн хэрэглэгчид ба сүүлийн төслүүд */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Сүүлийн 5 хэрэглэгч */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Сүүлд бүртгэгдсэн хэрэглэгчид</h2>
            <button onClick={() => router.push("/admin/users")} className="text-xs font-medium text-blue-600 hover:underline">
              Удирдах
            </button>
          </div>
          {recentUsers.length === 0 ? (
            <p className="p-6 text-sm text-gray-500 text-center">Хэрэглэгч бүртгэгдээгүй байна.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentUsers.map((u) => {
                const roleInfo = ROLE_META.find((r) => r.key === (u.role || "").toUpperCase()) || ROLE_META[0];
                return (
                  <div key={u.id} className="px-6 py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-gray-900">
                        {u.first_name || u.last_name ? `${u.first_name || ""} ${u.last_name || ""}`.trim() : u.username}
                      </p>
                      <p className="text-xs text-gray-500">
                        @{u.username} {u.department ? `• ${u.department}` : ""}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${roleInfo.badge}`}>{roleInfo.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Сүүлийн 5 төсөл */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Сүүлийн судалгааны төслүүд</h2>
            <button onClick={() => router.push("/proposals")} className="text-xs font-medium text-blue-600 hover:underline">
              Бүх төсөл
            </button>
          </div>
          {recentProposals.length === 0 ? (
            <p className="p-6 text-sm text-gray-500 text-center">Төсөл бүртгэгдээгүй байна.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentProposals.map((p) => (
                <div
                  key={p.id}
                  onClick={() => router.push(`/proposals/${p.id}`)}
                  className="px-6 py-3 flex items-center justify-between gap-3 text-sm hover:bg-gray-50 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 truncate">{p.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {p.application_no ? `${p.application_no} • ` : ""}
                      {p.researcher_name || "Судлаач"}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-xs font-medium shrink-0">
                    {p.status_display || p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
