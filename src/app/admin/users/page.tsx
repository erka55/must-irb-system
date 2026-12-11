"use client";

import React, { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { RoleGuard } from "@/components/protected/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import {
  createUser,
  deactivateUser,
  deleteUserPermanently,
  getAdminUsers,
  ManagedUser,
  resetUserPassword,
  updateUser,
  UserRole,
} from "@/services/userService";

const ROLE_OPTIONS: { value: UserRole; label: string; badge: string }[] = [
  { value: "RESEARCHER", label: "Судлаач / Багш, Оюутан", badge: "bg-gray-100 text-gray-800" },
  { value: "REVIEWER", label: "Шүүмжлэгч / Гишүүн", badge: "bg-purple-100 text-purple-800" },
  { value: "SECRETARY", label: "Нарийн бичиг", badge: "bg-blue-100 text-blue-800" },
  { value: "CHAIR", label: "Хорооны Дарга", badge: "bg-amber-100 text-amber-800" },
  { value: "ADMIN", label: "Администратор", badge: "bg-red-100 text-red-800" },
];

const SINGLE_ROLE_SET = new Set<UserRole>(["ADMIN", "CHAIR", "SECRETARY"]);

const getRoleMeta = (role?: string) => ROLE_OPTIONS.find((r) => r.value === (role || "").toUpperCase()) || ROLE_OPTIONS[0];

const extractErrorMessage = (err: any, fallback: string): string => {
  const data = err?.response?.data;
  if (!data) return fallback;
  if (typeof data === "string") return data;
  if (data.detail) return String(data.detail);
  const firstKey = Object.keys(data)[0];
  if (firstKey) {
    const val = data[firstKey];
    const msg = Array.isArray(val) ? val.join(", ") : String(val);
    if (["role", "non_field_errors", "password"].includes(firstKey)) {
      return msg;
    }
    return `${firstKey}: ${msg}`;
  }
  return fallback;
};

function PasswordToggleButton({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Нууц үг нуух" : "Нууц үг харуулах"}
      title={visible ? "Нууц үг нуух" : "Нууц үг харуулах"}
      className="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-gray-800 focus:outline-none"
    >
      {visible ? (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
          />
        </svg>
      ) : (
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
          />
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      )}
    </button>
  );
}

interface UserFormState {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  phone_number: string;
  department: string;
  password: string;
}

const EMPTY_FORM: UserFormState = {
  username: "",
  email: "",
  first_name: "",
  last_name: "",
  role: "RESEARCHER",
  phone_number: "",
  department: "",
  password: "",
};

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Шүүлтүүрүүд
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [showInactive, setShowInactive] = useState(true);

  // Хэрэглэгч нэмэх / засах Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [saving, setSaving] = useState(false);

  // Нууц үг шинэчлэх Modal
  const [passwordTarget, setPasswordTarget] = useState<ManagedUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAdminUsers({ include_inactive: true });
      setUsers(data);
    } catch (err: any) {
      setError(extractErrorMessage(err, "Хэрэглэгчдийн жагсаалтыг татахад алдаа гарлаа."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const flashSuccess = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(""), 4000);
  };

  // Одоо идэвхтэй байгаа Дарга болон Нарийн бичгийг олох
  const activeRoleHolders = useMemo(() => {
    const holders: Partial<Record<UserRole, ManagedUser>> = {};
    users.forEach((u) => {
      if (u.is_active === false) return;
      const role = (u.role || "").toUpperCase() as UserRole;
      if (SINGLE_ROLE_SET.has(role) && !holders[role]) {
        holders[role] = u;
      }
    });
    return holders;
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (!showInactive && u.is_active === false) return false;
      if (roleFilter !== "ALL" && (u.role || "").toUpperCase() !== roleFilter) return false;
      if (!q) return true;
      const haystack = [u.username, u.first_name, u.last_name, u.email, u.department, u.phone_number]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [users, search, roleFilter, showInactive]);

  const stats = useMemo(() => {
    const active = users.filter((u) => u.is_active !== false);
    const committee = active.filter((u) => ["REVIEWER", "SECRETARY", "CHAIR"].includes((u.role || "").toUpperCase()));
    const inactive = users.filter((u) => u.is_active === false);
    return {
      total: users.length,
      active: active.length,
      committee: committee.length,
      inactive: inactive.length,
    };
  }, [users]);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setShowCreatePassword(false);
    setModalError("");
    setError("");
    setIsFormOpen(true);
  };

  const openEditModal = (target: ManagedUser) => {
    setEditingUser(target);
    setForm({
      username: target.username || "",
      email: target.email || "",
      first_name: target.first_name || "",
      last_name: target.last_name || "",
      role: (target.role || "RESEARCHER").toUpperCase() as UserRole,
      phone_number: target.phone_number || "",
      department: target.department || "",
      password: "",
    });
    setShowCreatePassword(false);
    setModalError("");
    setError("");
    setIsFormOpen(true);
  };

  const openPasswordModal = (target: ManagedUser) => {
    setPasswordTarget(target);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setModalError("");
    setError("");
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError("");
    setError("");
    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          username: form.username.trim(),
          email: form.email.trim(),
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          role: form.role,
          phone_number: form.phone_number.trim(),
          department: form.department.trim(),
        });
        flashSuccess(`${form.username} хэрэглэгчийн мэдээлэл шинэчлэгдлээ.`);
      } else {
        await createUser({
          username: form.username.trim(),
          email: form.email.trim(),
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          role: form.role,
          phone_number: form.phone_number.trim(),
          department: form.department.trim(),
          password: form.password,
        });
        flashSuccess(`${form.username} шинэ хэрэглэгч амжилттай бүртгэгдлээ.`);
      }
      setIsFormOpen(false);
      await fetchUsers();
    } catch (err: any) {
      setModalError(extractErrorMessage(err, "Хэрэглэгчийг хадгалахад алдаа гарлаа."));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (target: ManagedUser) => {
    setError("");
    const currentlyActive = target.is_active !== false;
    const actionLabel = currentlyActive ? "идэвхгүй болгох" : "дахин идэвхжүүлэх";
    if (!window.confirm(`"${target.username}" хэрэглэгчийг ${actionLabel}д итгэлтэй байна уу?`)) {
      return;
    }

    try {
      if (currentlyActive) {
        await deactivateUser(target.id);
        flashSuccess(`${target.username} хэрэглэгчийг идэвхгүй болголоо.`);
      } else {
        await updateUser(target.id, { is_active: true });
        flashSuccess(`${target.username} хэрэглэгчийг дахин идэвхжүүллээ.`);
      }
      await fetchUsers();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Хэрэглэгчийн төлөв өөрчлөхөд алдаа гарлаа."));
    }
  };

  const handlePermanentDelete = async (target: ManagedUser) => {
    setError("");
    const confirmed = window.confirm(
      `АНХААР! "${target.username}" хэрэглэгчийг системээс БҮРМӨСӨН устгах уу?\n\nЭнэ үйлдлийг буцаах боломжгүй. (Хэрэв уг хэрэглэгчид төсөл эсвэл шүүмж бүртгэлтэй бол систем устгахыг хориглоно.)`,
    );
    if (!confirmed) return;

    try {
      await deleteUserPermanently(target.id);
      flashSuccess(`${target.username} хэрэглэгчийг системээс бүрмөсөн устгалаа.`);
      await fetchUsers();
    } catch (err: any) {
      setError(extractErrorMessage(err, "Хэрэглэгчийг устгахад алдаа гарлаа."));
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (newPassword.length < 8) {
      setModalError("Нууц үг хамгийн багадаа 8 тэмдэгттэй байх ёстой.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setModalError("Давтан оруулсан нууц үг таарахгүй байна.");
      return;
    }

    setResettingPassword(true);
    setModalError("");
    try {
      const res = await resetUserPassword(passwordTarget.id, newPassword);
      flashSuccess(res.detail || "Нууц үг амжилттай шинэчлэгдлээ.");
      setPasswordTarget(null);
      setNewPassword("");
      setConfirmPassword("");
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } catch (err: any) {
      setModalError(extractErrorMessage(err, "Нууц үг шинэчлэхэд алдаа гарлаа."));
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <DashboardLayout>
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Толгой хэсэг */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Хэрэглэгч ба Эрхийн удирдлага</h1>
              <p className="text-sm text-gray-500 mt-1">
                MUST IRB системийн хэрэглэгчид болон Ёс зүйн хорооны бүрэлдэхүүнийг удирдах самбар
              </p>
            </div>
            <button
              onClick={openCreateModal}
              className="px-4 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
            >
              + Шинэ хэрэглэгч нэмэх
            </button>
          </div>

          {/* Статистик картууд */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-xs text-gray-500 uppercase font-medium">Нийт хэрэглэгч</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-xs text-gray-500 uppercase font-medium">Идэвхтэй</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{stats.active}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-xs text-gray-500 uppercase font-medium">Хорооны бүрэлдэхүүн</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{stats.committee}</p>
            </div>
            <div className="bg-white rounded-lg border border-gray-200 p-4">
              <p className="text-xs text-gray-500 uppercase font-medium">Идэвхгүй</p>
              <p className="text-2xl font-bold text-gray-500 mt-1">{stats.inactive}</p>
            </div>
          </div>

          {/* Мэдэгдэл */}
          {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}
          {successMsg && <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg">{successMsg}</div>}

          {/* Хайлт ба шүүлтүүр */}
          <div className="bg-white rounded-lg border border-gray-200 p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Нэр, нэвтрэх нэр, имэйл эсвэл салбараар хайх..."
              className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="ALL">Бүх үүрэг (Role)</option>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Идэвхгүйг харуулах
              </label>
            </div>
          </div>

          {/* Хэрэглэгчдийн хүснэгт */}
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
            {loading ? (
              <p className="p-8 text-center text-sm text-gray-500">Ачааллаж байна...</p>
            ) : filteredUsers.length === 0 ? (
              <p className="p-8 text-center text-sm text-gray-500">Хэрэглэгч олдсонгүй.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Хэрэглэгч</th>
                      <th className="px-4 py-3">Холбоо барих</th>
                      <th className="px-4 py-3">Сургууль / Тэнхим</th>
                      <th className="px-4 py-3">Эрх (Role)</th>
                      <th className="px-4 py-3">Төлөв</th>
                      <th className="px-4 py-3 text-right">Үйлдэл</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredUsers.map((u) => {
                      const roleMeta = getRoleMeta(u.role);
                      const isSelf = currentUser?.id === u.id;
                      const isActive = u.is_active !== false;
                      return (
                        <tr key={u.id} className={!isActive ? "bg-gray-50 opacity-75" : "hover:bg-gray-50"}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-gray-900">
                              {u.first_name || u.last_name ? `${u.first_name || ""} ${u.last_name || ""}`.trim() : u.username}
                              {isSelf && <span className="ml-2 text-xs text-blue-600 font-normal">(Та)</span>}
                            </p>
                            <p className="text-xs text-gray-500">@{u.username}</p>
                          </td>
                          <td className="px-4 py-3 text-gray-700">
                            <p>{u.email || "—"}</p>
                            {u.phone_number && <p className="text-xs text-gray-500">{u.phone_number}</p>}
                          </td>
                          <td className="px-4 py-3 text-gray-700">{u.department || "—"}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${roleMeta.badge}`}>
                              {roleMeta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                                isActive ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-700"
                              }`}
                            >
                              {isActive ? "Идэвхтэй" : "Идэвхгүй"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={() => openEditModal(u)}
                              className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 rounded hover:bg-blue-100 border border-blue-200"
                            >
                              Засах
                            </button>
                            <button
                              onClick={() => openPasswordModal(u)}
                              className="px-2.5 py-1 text-xs font-medium text-amber-700 bg-amber-50 rounded hover:bg-amber-100 border border-amber-200"
                            >
                              Нууц үг
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  onClick={() => handleToggleActive(u)}
                                  className={`px-2.5 py-1 text-xs font-medium rounded border ${
                                    isActive
                                      ? "text-gray-700 bg-gray-100 hover:bg-gray-200 border-gray-300"
                                      : "text-green-700 bg-green-50 hover:bg-green-100 border-green-200"
                                  }`}
                                >
                                  {isActive ? "Идэвхгүй болгох" : "Сэргээх"}
                                </button>
                                <button
                                  onClick={() => handlePermanentDelete(u)}
                                  className="px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 rounded hover:bg-red-100 border border-red-200"
                                >
                                  Устгах
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal 1: Хэрэглэгч нэмэх / засах */}
        {isFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <h2 className="text-lg font-bold text-gray-900">
                  {editingUser ? "Хэрэглэгчийн мэдээлэл засах" : "Шинэ хэрэглэгч бүртгэх"}
                </h2>
                <button onClick={() => setIsFormOpen(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">
                  ×
                </button>
              </div>

              {modalError && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">{modalError}</div>}

              <form onSubmit={handleFormSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Нэвтрэх нэр (Username) *</label>
                    <input
                      type="text"
                      required
                      value={form.username}
                      onChange={(e) => setForm({ ...form, username: e.target.value })}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Эрх (Role) *</label>
                    <select
                      value={form.role}
                      disabled={editingUser?.id === currentUser?.id}
                      onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none disabled:bg-gray-100 disabled:text-gray-500"
                    >
                      {ROLE_OPTIONS.map((r) => {
                        const holder = activeRoleHolders[r.value];
                        const isOccupiedByOther =
                          SINGLE_ROLE_SET.has(r.value) &&
                          Boolean(holder) &&
                          holder?.id !== editingUser?.id &&
                          (editingUser ? editingUser.is_active !== false : true);

                        return (
                          <option key={r.value} value={r.value} disabled={isOccupiedByOther}>
                            {isOccupiedByOther ? `${r.label} (Бүртгэлтэй: @${holder?.username})` : r.label}
                          </option>
                        );
                      })}
                    </select>
                    {editingUser?.id === currentUser?.id && (
                      <p className="text-[11px] text-gray-500 mt-1">Өөрийн админ эрхийг эндээс өөрчлөх боломжгүй.</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Нэр</label>
                    <input
                      type="text"
                      value={form.first_name}
                      onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Овог</label>
                    <input
                      type="text"
                      value={form.last_name}
                      onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Имэйл</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Утас</label>
                    <input
                      type="text"
                      value={form.phone_number}
                      onChange={(e) => setForm({ ...form, phone_number: e.target.value })}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Сургууль / Тэнхим / Салбар</label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    placeholder="Жнь: МХТС, Програм хангамжийн салбар"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {!editingUser && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Анхны нууц үг (8+ тэмдэгт) *</label>
                    <div className="relative">
                      <input
                        type={showCreatePassword ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        className="w-full rounded-md border border-gray-300 pl-3 pr-10 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                      />
                      <PasswordToggleButton visible={showCreatePassword} onToggle={() => setShowCreatePassword((v) => !v)} />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200"
                  >
                    Болих
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50"
                  >
                    {saving ? "Хадгалж байна..." : "Хадгалах"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal 2: Нууц үг шинэчлэх */}
        {passwordTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
              <div className="flex justify-between items-center border-b pb-3">
                <h2 className="text-lg font-bold text-gray-900">Нууц үг шинэчлэх (@{passwordTarget.username})</h2>
                <button onClick={() => setPasswordTarget(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">
                  ×
                </button>
              </div>

              {modalError && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">{modalError}</div>}

              <form onSubmit={handlePasswordReset} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Шинэ нууц үг (8+ тэмдэгт)</label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full rounded-md border border-gray-300 pl-3 pr-10 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                    <PasswordToggleButton visible={showNewPassword} onToggle={() => setShowNewPassword((v) => !v)} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Шинэ нууц үг давтах</label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full rounded-md border border-gray-300 pl-3 pr-10 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
                    />
                    <PasswordToggleButton visible={showConfirmPassword} onToggle={() => setShowConfirmPassword((v) => !v)} />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t">
                  <button
                    type="button"
                    onClick={() => setPasswordTarget(null)}
                    className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200"
                  >
                    Болих
                  </button>
                  <button
                    type="submit"
                    disabled={resettingPassword}
                    className="px-4 py-2 text-sm font-medium text-white bg-amber-600 rounded-md hover:bg-amber-700 disabled:opacity-50"
                  >
                    {resettingPassword ? "Шинэчилж байна..." : "Шинэчлэх"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </DashboardLayout>
    </RoleGuard>
  );
}
