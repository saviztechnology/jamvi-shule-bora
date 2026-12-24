
"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

type School = {
  id: string;
  name: string;
  created_at: string;
};

export default function SchoolsPage() {
  const { t } = useLanguage();

  const [schools, setSchools] = useState<School[]>([]);
  const [schoolName, setSchoolName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  
  const [directorName, setDirectorName] = useState("");
  const [directorEmail, setDirectorEmail] = useState("");
  const [directorPassword, setDirectorPassword] = useState("");
  const [directorSchoolId, setDirectorSchoolId] = useState("");
  const [directorSaving, setDirectorSaving] = useState(false);
  const [directorError, setDirectorError] = useState("");
  const [directorSuccess, setDirectorSuccess] = useState("");

  const loadSchools = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setError(t("Tafadhali ingia tena.", "Please sign in again."));
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .single();

      if (profileError || profile?.role !== "owner") {
        setError(
          t(
            "Huna ruhusa ya kusimamia shule za platform.",
            "You are not authorized to manage platform schools."
          )
        );
        return;
      }

      const { data, error: fetchError } = await supabase.rpc(
        "get_platform_schools"
      );

      if (fetchError) throw fetchError;

      setSchools((data ?? []) as School[]);
    } catch (err) {
      console.error("Failed to load schools:", err);
      setError(
        t(
          "Imeshindikana kupakia shule. Jaribu tena.",
          "Unable to load schools. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadSchools());
  }, [loadSchools]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const name = schoolName.trim();

    if (name.length < 2 || name.length > 150) {
      setError(
        t(
          "Jina la shule liwe na herufi 2 hadi 150.",
          "School name must be between 2 and 150 characters."
        )
      );
      return;
    }

    setSaving(true);

    try {
      const supabase = createClient();

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        throw new Error("AUTH_REQUIRED");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", authData.user.id)
        .single();

      if (profileError || profile?.role !== "owner") {
        throw new Error("NOT_AUTHORIZED");
      }

      const { data, error: createError } = await supabase.rpc(
        "create_platform_school",
        { school_name: name }
      );

      if (createError) throw createError;

      const createdSchool = Array.isArray(data) ? data[0] : data;

      if (!createdSchool) {
        throw new Error("CREATE_FAILED");
      }

      setSchools((current) => [
        createdSchool as School,
        ...current,
      ]);
      setSchoolName("");
      setSuccess(
        t(
          "Shule imesajiliwa kikamilifu.",
          "School registered successfully."
        )
      );
    } catch (err) {
      console.error("Failed to create school:", err);

      const message =
        err instanceof Error ? err.message : "";

      if (message === "AUTH_REQUIRED") {
        setError(t("Ingia tena ili kuendelea.", "Please sign in again."));
      } else if (message === "NOT_AUTHORIZED") {
        setError(t("Huna ruhusa ya kusajili shule.", "You are not authorized to register schools."));
      } else {
        setError(
          t(
            "Imeshindikana kusajili shule. Hakiki muunganisho kisha jaribu tena.",
            "Could not register the school. Check the connection and try again."
          )
        );
      }
    } finally {
      setSaving(false);
    }
  }

  
  async function handleDirectorSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setDirectorError("");
    setDirectorSuccess("");

    if (!directorSchoolId) {
      setDirectorError(
        t("Chagua shule kwanza.", "Please select a school first.")
      );
      return;
    }

    setDirectorSaving(true);

    try {
      const response = await fetch("/api/schools/director", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: directorName.trim(),
          email: directorEmail.trim(),
          password: directorPassword,
          schoolId: directorSchoolId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error ||
            t(
              "Imeshindikana kutengeneza akaunti.",
              "Could not create the account."
            )
        );
      }

      setDirectorSuccess(
        result.message ||
          t(
            "Akaunti ya mkurugenzi imetengenezwa.",
            "Director account created successfully."
          )
      );

      setDirectorName("");
      setDirectorEmail("");
      setDirectorPassword("");
      setDirectorSchoolId("");
    } catch (err) {
      setDirectorError(
        err instanceof Error
          ? err.message
          : t("Hitilafu imetokea.", "An unexpected error occurred.")
      );
    } finally {
      setDirectorSaving(false);
    }
  }

  function formatDate(value: string) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "â€”";

    return new Intl.DateTimeFormat(
      "en-TZ",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    ).format(date);
  }

  return (
    <main className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-slate-950 via-emerald-950 to-emerald-800 p-6 text-white sm:p-8">
        <p className="text-sm font-semibold text-emerald-300">
          {t("USIMAMIZI WA PLATFORM", "PLATFORM MANAGEMENT")}
        </p>
        <h1 className="mt-2 text-2xl font-black sm:text-3xl">
          {t("Usimamizi wa Shule", "Schools Management")}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50">
          {t(
            "Sajili shule mpya na angalia shule zote zilizosajiliwa kwenye Jamvi Shule Bora.",
            "Register new schools and view schools registered on Jamvi Shule Bora."
          )}
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Jumla ya Shule", "Total Schools")}
          </p>
          <p className="mt-2 text-3xl font-black text-slate-900">
            {loading ? "â€”" : schools.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Hali ya Mfumo", "System Status")}
          </p>
          <p className="mt-2 text-lg font-bold text-emerald-700">
            {loading
              ? t("Inapakia...", "Loading...")
              : error
                ? t("Inahitaji ukaguzi", "Needs attention")
                : t("Imeunganishwa", "Connected")}
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Sajili Shule Mpya", "Register a New School")}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Ingiza jina rasmi la shule unayotaka kujiunga na platform.",
            "Enter the official name of the school you want to add to the platform."
          )}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="schoolName"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Jina la Shule", "School Name")}
            </label>
            <input
              id="schoolName"
              name="schoolName"
              value={schoolName}
              onChange={(event) => setSchoolName(event.target.value)}
              minLength={2}
              maxLength={150}
              required
              placeholder={t(
                "Mfano: Shule ya Sekondari ya Jamvi",
                "Example: Jamvi Secondary School"
              )}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              {success}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || loading}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving
              ? t("Inasajili...", "Registering...")
              : t("Sajili Shule", "Register School")}
          </button>
        </form>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t("Shule Zilizosajiliwa", "Registered Schools")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Orodha hii inatoka moja kwa moja Supabase.",
                "This list is retrieved from Supabase."
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadSchools()}
            disabled={loading}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {t("Onyesha Upya", "Refresh")}
          </button>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-slate-500">
            {t("Inapakia orodha ya shule...", "Loading schools...")}
          </p>
        ) : error && schools.length === 0 ? (
          <div className="p-6">
            <p className="text-sm text-slate-600">
              {t(
                "Orodha haipatikani kwa sasa.",
                "The school list is currently unavailable."
              )}
            </p>
          </div>
        ) : schools.length === 0 ? (
          <div className="p-10 text-center">
            <div className="text-4xl">ðŸ«</div>
            <p className="mt-3 font-semibold text-slate-800">
              {t("Bado hakuna shule", "No schools yet")}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Sajili shule ya kwanza kwa kutumia fomu iliyo juu.",
                "Register the first school using the form above."
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-4">{t("Jina la Shule", "School Name")}</th>
                  <th className="px-6 py-4">{t("Tarehe ya Usajili", "Registration Date")}</th>
                  <th className="px-6 py-4">{t("Hali", "Status")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schools.map((school) => (
                  <tr key={school.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-slate-900">
                        {school.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        ID: {school.id}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {formatDate(school.created_at)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald
-700">
                        {t("Imesajiliwa", "Registered")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      
      </section>

      {/* Director Registration Form */}
      <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Sajili Mkurugenzi", "Register a Director")}
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Tengeneza akaunti ya mkurugenzi na uiunganishe na shule husika.",
            "Create a director account and assign it to a school."
          )}
        </p>

        <form onSubmit={handleDirectorSubmit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("Jina kamili", "Full name")}
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={directorName}
              onChange={(e) => setDirectorName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-500"
              placeholder={t("Jina la mkurugenzi", "Director's full name")}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              type="email"
              required
              value={directorEmail}
              onChange={(e) => setDirectorEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-500"
              placeholder="director@example.com"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("Password ya muda wa kwanza", "Temporary password")}
            </label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={directorPassword}
              onChange={(e) => setDirectorPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-emerald-500"
              placeholder={t("Angalau herufi 8", "At least 8 characters")}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t("Chagua shule", "Select school")}
            </label>
            <select
              required
              value={directorSchoolId}
              onChange={(e) => setDirectorSchoolId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-emerald-500"
            >
              <option value="">
                {t("Chagua shule husika", "Choose a school")}
              </option>
              {schools.map((school) => (
                <option key={school.id} value={school.id}>
                  {school.name}
                </option>
              ))}
            </select>
          </div>

          {directorError && (
            <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {directorError}
            </p>
          )}

          {directorSuccess && (
            <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
              {directorSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={directorSaving || schools.length === 0}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {directorSaving
              ? t("Inatengeneza akaunti...", "Creating account...")
              : t("Sajili Mkurugenzi", "Register Director")}
          </button>

          {schools.length === 0 && (
            <p className="text-sm text-amber-700">
              {t(
                "Sajili shule kwanza kabla ya kuongeza mkurugenzi.",
                "Register a school before adding a director."
              )}
            </p>
          )}
        </form>
      </section>
    </main>
  );
}
