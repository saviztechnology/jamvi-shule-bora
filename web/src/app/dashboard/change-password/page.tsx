"use client";

import { useState, FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!currentPassword) {
      setError("Weka password yako ya sasa.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password mpya lazima iwe na herufi angalau 8.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Password mpya na uthibitisho wake havifanani.");
      return;
    }

    if (currentPassword === newPassword) {
      setError("Password mpya lazima iwe tofauti na ya sasa.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user?.email) {
        throw new Error("Imeshindikana kuthibitisha akaunti yako. Ingia tena.");
      }

      // Hakiki password ya sasa kwa akaunti iliyoingia.
      const { error: verifyError } =
        await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });

      if (verifyError) {
        throw new Error("Password ya sasa si sahihi.");
      }

      // Badilisha password ya akaunti hii pekee.
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        throw new Error(updateError.message);
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage("Password yako imebadilishwa kikamilifu.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Hitilafu imetokea wakati wa kubadilisha password."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

  return (
    <main className="mx-auto max-w-xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">
          Change Password
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Thibitisha password yako ya sasa kabla ya kuweka password mpya.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <label className="block space-y-2 text-sm font-semibold text-slate-700">
          Password ya sasa
          <input
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className={inputClass}
            placeholder="Weka password ya sasa"
          />
        </label>

        <label className="block space-y-2 text-sm font-semibold text-slate-700">
          Password mpya
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className={inputClass}
            placeholder="Weka password mpya"
          />
        </label>

        <label className="block space-y-2 text-sm font-semibold text-slate-700">
          Thibitisha password mpya
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className={inputClass}
            placeholder="Rudia password mpya"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Inabadilisha password..." : "Badilisha Password"}
        </button>
      </form>
    </main>
  );
}
