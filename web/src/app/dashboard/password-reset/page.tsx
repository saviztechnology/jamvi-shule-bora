
"use client";

import { useEffect, useMemo, useState, FormEvent } from "react";

type User = {
  id: string;
  full_name: string | null;
  role: string;
};

const roleLabels: Record<string, string> = {
  director: "Director",
  academic_master: "Academic Master",
  accountant: "Accountant",
  teacher: "Teacher",
  parent: "Parent",
};

export default function PasswordResetPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    let active = true;

    async function loadUsers() {
      try {
        const response = await fetch("/api/password-reset", {
          method: "GET",
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Imeshindwa kupata watumiaji.");
        }

        if (active) {
          setUsers(result.users ?? []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Hitilafu wakati wa kupata watumiaji."
          );
        }
      } finally {
        if (active) setLoadingUsers(false);
      }
    }

    loadUsers();

    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return users;

    return users.filter((user) =>
      (user.full_name ?? "").toLowerCase().includes(term)
    );
  }, [users, search]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedUserId) {
      setError("Tafadhali chagua mtumiaji.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password lazima iwe na herufi angalau 8.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Password mpya na uthibitisho wake havifanani.");
      return;
    }

    const selectedUser = users.find((user) => user.id === selectedUserId);

    const confirmed = window.confirm(
      `Una uhakika unataka kubadilisha password ya ${selectedUser?.full_name ?? "mtumiaji huyu"}?`
    );

    if (!confirmed) return;

    setSubmitting(true);

    try {
      const response = await fetch("/api/password-reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          targetUserId: selectedUserId,
          newPassword,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Imeshindwa kubadilisha password.");
      }

      setSuccess(
        `${result.message} Mpe mtumiaji password yake mpya kwa njia salama.`
      );

      setNewPassword("");
      setConfirmPassword("");
      setSelectedUserId("");
      setSearch("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Hitilafu imetokea wakati wa kubadilisha password."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Password Reset
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Tafuta mtumiaji kwa jina na umuwekee password mpya.
          Email yake haihitajiki.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Tumia huduma hii pale mtumiaji anaposahau password.
        Mpe password mpya kwa njia salama na usimshirikishe mtu mwingine.
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div>
          <label
            htmlFor="userSearch"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Tafuta mtumiaji kwa jina
          </label>

          <input
            id="userSearch"
            type="text"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setSelectedUserId("");
            }}
            placeholder="Andika jina la mtumiaji..."
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <div>
          <label
            htmlFor="targetUser"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Chagua mtumiaji
          </label>

          <select
            id="targetUser"
            value={selectedUserId}
            onChange={(event) => setSelectedUserId(event.target.value)}
            disabled={loadingUsers || filteredUsers.length === 0}
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-600 disabled:bg-slate-100"
          >
            <option value="">
              {loadingUsers
                ? "Inapakia watumiaji..."
                : filteredUsers.length === 0
                  ? "Hakuna mtumiaji aliyepatikana"
                  : "Chagua jina"}
            </option>

            {filteredUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {user.full_name || "Jina halipo"} —{" "}
                {roleLabels[user.role] || user.role}
              </option>
            ))}
          </select>

          {!loadingUsers && (
            <p className="mt-2 text-xs text-slate-500">
              Watumiaji waliopatikana: {filteredUsers.length}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="newPassword"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Password mpya
          </label>

          <input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            minLength={8}
            maxLength={128}
            placeholder="Weka password mpya"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="mb-2 block text-sm font-semibold text-slate-700"
          >
            Thibitisha password mpya
          </label>

          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={8}
            maxLength={128}
            placeholder="Rudia password mpya"
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {success}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || loadingUsers || users.length === 0}
          className="w-full rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Inabadilisha password..." : "Badilisha Password"}
        </button>
      </form>
    </div>
  );
}
