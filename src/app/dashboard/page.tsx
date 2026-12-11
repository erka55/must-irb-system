"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { RoleGuard } from "@/components/protected/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import AdminDashboardView from "@/components/dashboard/AdminDashboardView";

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();

  const userRole = (user?.role || "").toUpperCase();
  const isAdmin = userRole === "ADMIN";
  const isResearcher = userRole === "PI" || userRole === "RESEARCHER";
  const isChairOrSecretary = userRole === "CHAIR" || userRole === "SECRETARY";
  const isReviewer = userRole === "REVIEWER";

  const displayName = user?.first_name ? `${user.first_name} ${user.last_name || ""}`.trim() : user?.username || "Хэрэглэгч";

  return (
    <RoleGuard allowedRoles={["PI", "RESEARCHER", "REVIEWER", "ADMIN", "CHAIR", "SECRETARY"]}>
      <DashboardLayout>
        {isAdmin ? (
          <AdminDashboardView adminName={displayName} />
        ) : (
          <div className="max-w-6xl mx-auto space-y-6">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h1 className="text-2xl font-bold text-gray-800">Тавтай морил, {displayName}!</h1>
              <p className="text-gray-600 mt-1 text-sm">
                Эрх: <span className="font-semibold text-blue-600">{userRole || "Тодорхойгүй"}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* 1. Төслүүд */}
              <div
                onClick={() => router.push("/proposals")}
                className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md cursor-pointer transition-shadow border-l-4 border-l-blue-500"
              >
                <h3 className="text-lg font-semibold text-gray-800">
                  {isResearcher ? "Миний төслүүд" : isReviewer ? "Шүүмжлэх төслүүд" : "Төслүүдийн жагсаалт"}
                </h3>
                <p className="text-sm text-gray-500 mt-2">
                  {isResearcher ? "Бүртгүүлсэн судалгааны төслүүд болон төлөв харах" : "Системд бүртгэгдсэн судалгааны төслүүдийг харах"}
                </p>
              </div>

              {/* 2. Зөвхөн Судлаачид харагдах карт */}
              {isResearcher && (
                <div
                  onClick={() => router.push("/proposals/new")}
                  className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md cursor-pointer transition-shadow border-l-4 border-l-green-500"
                >
                  <h3 className="text-lg font-semibold text-gray-800">+ Шинэ төсөл</h3>
                  <p className="text-sm text-gray-500 mt-2">Ёс зүйн хороонд шинэ судалгааны төсөл мэдүүлэх</p>
                </div>
              )}

              {/* 3. Хорооны хурлууд */}
              {(isChairOrSecretary || isReviewer || isResearcher) && (
                <div
                  onClick={() => router.push("/dashboard/meetings")}
                  className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md cursor-pointer transition-shadow border-l-4 border-l-indigo-500"
                >
                  <h3 className="text-lg font-semibold text-gray-800">Хорооны хурлууд</h3>
                  <p className="text-sm text-gray-500 mt-2">Товлогдсон хурлууд болон шийдвэрүүд</p>
                </div>
              )}

              {/* 4. Архив (Дарга, Нарийн бичиг) */}
              {isChairOrSecretary && (
                <div
                  onClick={() => router.push("/archive")}
                  className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm hover:shadow-md cursor-pointer transition-shadow border-l-4 border-l-slate-700"
                >
                  <h3 className="text-lg font-semibold text-gray-800">🗄️ Цахим архив</h3>
                  <p className="text-sm text-gray-500 mt-2">Шийдвэрлэгдсэн судалгааны 5 жилийн хадгалалтын сан</p>
                </div>
              )}
            </div>
          </div>
        )}
      </DashboardLayout>
    </RoleGuard>
  );
}
