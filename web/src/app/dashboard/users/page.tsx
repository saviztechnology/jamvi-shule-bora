"use client";

import { useEffect, useMemo, useState } from "react";

type User = {
  id: string;
  full_name: string | null;
  role: string;
  created_at: string;
  canChangeRole: boolean;
};

const roleLabels: Record<string, string> = {
  academic_master: "Academic Master",
  accountant: "Accountant",
  teacher: "Teacher",
  parent: "Parent",
  admin: "Administrator",
  director: "School Director",
  owner: "Platform Owner",
};

const allowedRoles = [
  { value: "academic_master", label: "Academic Master" },
  { value: "accountant", label: "Accountant" },
  { value: "teacher", label: "Teacher" },
  { value: "parent", label: "Parent" },
];

export default function UserManagementPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadUsers() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "GET",
        cache: "no-store",
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Imeshindwa kupata watumiaji.");
      }

      setUsers(result.users ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imejitokeza."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadUsers());
  }, []);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter((user) =>
      (user.full_name ?? "").toLowerCase().includes(term)
    );
  }, [users, search]);

  async function changeRole(user: User, newRole: string) {
    if (!allowedRoles.some((role) => role.value === newRole)) return;
    if (newRole === user.role) return;

    const confirmed = window.confirm(
      `Una uhakika unataka kubadilisha role ya ${user.full_name ?? "mtumiaji"} kutoka ${roleLabels[user.role] ?? user.role} kwenda ${roleLabels[newRole]}?`
    );

    if (!confirmed) return;

    setUpdatingId(user.id);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: user.id,
          newRole,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Imeshindwa kubadilisha role.");
      }

      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, role: newRole } : item
        )
      );

      setSuccess(
        `Role ya ${user.full_name ?? "mtumiaji"} imebadilishwa kuwa ${roleLabels[newRole]}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Hitilafu imejitokeza."
      );
    } finally {
      setUpdatingId("");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          User Management
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Simamia watumiaji wa shule yako na majukumu yao kwenye mfumo.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Jumla ya watumiaji</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {users.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Wanaoweza kubadilishiwa role</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {users.filter((user) => user.canChangeRole).length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Roles zinazopatikana</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">4</p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Watumiaji wa shule
            </h2>
            <p className="text-sm text-slate-500">
              Badilisha majukumu ya watumiaji wanaoruhusiwa tu.
            </p>
          </div>

          <button
            type="button"
            onClick={loadUsers}
            disabled={loading}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? "Inapakia..." : "Refresh"}
          </button>
        </div>

        <div className="mb-5">
          <label
            htmlFor="user-search"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Tafuta mtumiaji
          </label>
          <input
            id="user-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Andika jina la mtumiaji..."
            className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Inapakia watumiaji...
          </p>
        ) : filteredUsers.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Hakuna mtumiaji aliyepatikana.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="px-4 py-3 font-semibold">Jina la mtumiaji</th>
                  <th className="px-4 py-3 font-semibold">Role ya sasa</th>
                  <th className="px-4 py-3 font-semibold">Badilisha role</th>
                  <th className="px-4 py-3 font-semibold">Hali</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="border-b border-slate-100">
                    <td className="px-4 py-4 font-medium text-slate-900">
                      {user.full_name || "Bila jina"}
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {roleLabels[user.role] ?? user.role}
                    </td>
                    <td className="px-4 py-4">
                      {user.canChangeRole ? (
                        <select
                          value={user.role}
                          disabled={updatingId === user.id}
                          onChange={(event) =>
                            changeRole(user, event.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
                        >
                          {!allowedRoles.some(
                            (role) => role.value === user.role
                          ) && (
                            <option value={user.role}>
                              {roleLabels[user.role] ?? user.role}
                            </option>
                          )}
                          {allowedRoles.map((role) => (
                            <option key={role.value} value={role.value}>
                              {role.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Hairuhusiwi kubadilishwa
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      {updatingId === user.id ? (
                        <span className="text-xs text-blue-600">
                          Inasasisha...
                        </span>
                      ) : user.canChangeRole ? (
                        <span className="text-xs text-green-700">Inaruhusiwa</span>
                      ) : (
                        <span className="text-xs text-slate-500">Imelindwa</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
        Admin anaweza kugawa roles za Academic Master, Accountant, Teacher na
        Parent pekee. Akaunti za Owner, Director na Admin zinalindwa.
      </div>
    </div>
  );
}
