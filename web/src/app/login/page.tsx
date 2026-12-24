
"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const email = identifier.trim();

    if (!email) {
      setError("Ingiza email yako.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Ingiza email sahihi. Login kwa namba ya simu bado haijawezeshwa.");
      return;
    }

    if (!password) {
      setError("Ingiza password.");
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (loginError) {
  console.error("Supabase login error:", loginError.message);

  if (loginError.message.toLowerCase().includes("email not confirmed")) {
    setError("Email ya akaunti hii haijathibitishwa. Wasiliana na msimamizi.");
  } else if (loginError.message.toLowerCase().includes("invalid login credentials")) {
    setError("Email au password si sahihi. Hakiki taarifa zako.");
  } else {
    setError(`Imeshindikana kuingia: ${loginError.message}`);
  }

  return;
}

      if (!data.user) {
        setError("Mtumiaji hakupatikana. Jaribu tena.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("full_name, role, school_id")
        .eq("id", data.user.id)
        .single();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        setError("Wasifu wa akaunti haujapatikana. Wasiliana na msimamizi.");
        return;
      }

      const allowedRoles = [
  "owner",
  "admin",
  "director",
  "accountant",
  "teacher",
  "parent",
  "academic_master",
];

      if (!allowedRoles.includes(profile.role)) {
        await supabase.auth.signOut();
        setError("Akaunti hii haina role inayotambulika.");
        return;
      }

      if (profile.role !== "owner" && !profile.school_id) {
        await supabase.auth.signOut();
        setError("Akaunti hii bado haijaunganishwa na shule. Wasiliana na msimamizi.");
        return;
      }

      const destination =
  String(profile.role).trim().toLowerCase() === "accountant"
    ? "/dashboard/accounts"
    : "/dashboard";

router.replace(destination);
router.refresh();
    } catch {
      setError("Tatizo la muunganisho limetokea. Hakiki internet kisha jaribu tena.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 text-2xl font-bold text-white shadow-lg">
              JSB
            </div>

            <h1 className="mt-5 text-2xl font-bold text-slate-900">
              Jamvi Shule Bora
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              School Management System
            </p>
          </div>

          <div className="rounded-3xl bg-white p-7 shadow-xl ring-1 ring-slate-100">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-900">
                Welcome Back
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Sign in to access your school account.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Email Address
                </label>

                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="example@email.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="block text-sm font-semibold text-slate-700">
                    Password
                  </label>
                </div>

                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pr-20 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign In"}
              </button>
            </form>

            <div className="mt-6 rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-700">
                Secure Login
              </p>

              <p className="mt-1 text-xs leading-5 text-slate-500">
                Sign in using your registered email and password.
                Your account role is retrieved from the school database.
              </p>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            © 2026 Jamvi Shule Bora
          </p>
        </div>
      </div>
    </main>
  );
}