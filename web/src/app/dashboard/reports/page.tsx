"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/lib/language";

type SchoolReport = {
  id: string;
  name: string;
  createdAt: string;
  userCount: number;
};

type ReportData = {
  summary: {
    totalSchools: number;
    totalUsers: number;
    roleCounts: Record<string, number>;
  };
  schools: SchoolReport[];
  filter: {
    schoolId: string | null;
  };
};

const roles = [
  { key: "owner", sw: "Wamiliki wa Mfumo", en: "Platform Owners" },
  { key: "admin", sw: "Wasimamizi", en: "Administrators" },
  { key: "director", sw: "Wakurugenzi", en: "Directors" },
  { key: "accountant", sw: "Wahasibu", en: "Accountants" },
  { key: "teacher", sw: "Walimu", en: "Teachers" },
  { key: "parent", sw: "Wazazi", en: "Parents" },
];

export default function PlatformReportsPage() {
  const { language, t } = useLanguage();
  const [report, setReport] = useState<ReportData | null>(null);
  const [allSchools, setAllSchools] = useState<SchoolReport[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async (selectedSchoolId: string) => {
    setLoading(true);
    setError("");

    try {
      const query = selectedSchoolId
        ? `?schoolId=${encodeURIComponent(selectedSchoolId)}`
        : "";

      const response = await fetch(`/api/platform/reports${query}`, {
        cache: "no-store",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Imeshindikana kupakia ripoti.");
      }

      const result = data as ReportData;
      setReport(result);

      // Hifadhi orodha kamili ya shule ili kichujio kibaki na shule zote.
      if (!selectedSchoolId) {
        setAllSchools(result.schools);
      }
    } catch (err) {
      setReport(null);
      setError(
        err instanceof Error
          ? err.message
          : t("Hitilafu imetokea wakati wa kupakia ripoti.", "An error occurred while loading reports.")
      );
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadReport(schoolId));
  }, [schoolId, loadReport]);

  const formatDate = (value: string) => {
    if (!value) return "—";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat(
      language === "sw" ? "sw-TZ" : "en-GB",
      { year: "numeric", month: "short", day: "numeric" }
    ).format(date);
  };

  return (
    <main className="space-y-6 p-4 md:p-8">
      <header>
        <p className="text-sm text-gray-500">Platform Owner</p>
        <h1 className="text-2xl font-bold">
          {t("Ripoti za Mfumo", "Platform Reports")}
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          {t(
            "Angalia takwimu za shule na watumiaji wa Jamvi Shule Bora.",
            "Review school and user statistics across Jamvi Shule Bora."
          )}
        </p>
      </header>

      <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
        <label htmlFor="school-filter" className="mb-2 block text-sm font-medium">
          {t("Chuja kwa shule", "Filter by school")}
        </label>

        <select
          id="school-filter"
          value={schoolId}
          onChange={(event) => setSchoolId(event.target.value)}
          className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-white sm:max-w-md"
        >
          <option value="">{t("Shule zote", "All schools")}</option>
          {allSchools.map((school) => (
            <option key={school.id} value={school.id}>
              {school.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void loadReport(schoolId)}
          disabled={loading}
          className="mt-3 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
        >
          {loading
            ? t("Inapakia...", "Loading...")
            : t("Onyesha upya", "Refresh")}
        </button>
      </section>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          <p className="font-semibold">
            {t("Ripoti haijapakia", "Report failed to load")}
          </p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {loading && !report && (
        <p className="text-sm text-gray-500">
          {t("Inapakia taarifa kutoka kwenye mfumo...", "Loading platform data...")}
        </p>
      )}

      {report && (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            <article className="rounded-xl border border-gray-200 p-5 dark:border-gray-700">
              <p className="text-sm text-gray-500">
                {t("Jumla ya shule kwenye mfumo", "Total schools on platform")}
              </p>
              <p className="mt-2 text-3xl font-bold">
                {report.summary.totalSchools}
              </p>
            </article>

            <article className="rounded-xl border border-gray-200 p-5 dark:border-gray-700">
              <p className="text-sm text-gray-500">
                {t("Jumla ya watumiaji wenye profile", "Total users with profiles")}
              </p>
              <p className="mt-2 text-3xl font-bold">
                {report.summary.totalUsers}
              </p>
            </article>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold">
              {t("Watumiaji kwa nafasi", "Users by role")}
            </h2>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {roles.map((role) => (
                <article key={role.key} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                  <p className="text-sm text-gray-500">
                    {language === "sw" ? role.sw : role.en}
                  </p>
                  <p className="mt-1 text-2xl font-bold">
                    {report.summary.roleCounts[role.key] ?? 0}
                  </p>
                </article>
              ))}
            </div>

            {Object.entries(report.summary.roleCounts)
              .filter(([key]) => !roles.some((role) => role.key === key))
              .map(([key, count]) => (
                <article key={key} className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                  <p className="text-sm text-gray-500">{key}</p>
                  <p className="mt-1 text-2xl font-bold">{count}</p>
                </article>
              ))}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold">
              {t("Ripoti za shule", "School Report")}
            </h2>

            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
              <table className="w-full min-w-[540px] text-left text-sm">
                <thead className="bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="p-3 font-semibold">
                      {t("Jina la shule", "School name")}
                    </th>
                    <th className="p-3 font-semibold">
                      {t("Watumiaji", "Users")}
                    </th>
                    <th className="p-3 font-semibold">
                      {t("Tarehe ya kuundwa", "Date created")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.schools.map((school) => (
                    <tr key={school.id} className="border-t border-gray-200 dark:border-gray-700">
                      <td className="p-3 font-medium">{school.name}</td>
                      <td className="p-3">{school.userCount}</td>
                      <td className="p-3">{formatDate(school.createdAt)}</td>
                    </tr>
                  ))}

                  {report.schools.length === 0 && (
                    <tr>
                      <td colSpan={3} className="p-4 text-center text-gray-500">
                        {t("Hakuna shule za kuonyesha.", "No schools found.")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <p className="text-xs text-gray-500">
            {t(
              "Takwimu zinatokana na rekodi za jedwali la profiles. Akaunti zisizo na profile hazihesabiwi.",
              "Statistics are based on records in the profiles table. Accounts without profiles are not included."
            )}
          </p>
        </>
      )}
    </main>
  );
}
