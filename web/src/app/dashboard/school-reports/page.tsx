"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

type SchoolReport = {
  schoolName: string;
  students: number;
  staff: number;
  classes: number;
};

export default function SchoolReportsPage() {
  const supabase = createClient();
  const router = useRouter();
  const { t } = useLanguage();

  const [report, setReport] = useState<SchoolReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSchoolReport() {
      setLoading(true);
      setError("");

      try {
        // 1. Hakikisha mtumiaji ameingia.
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        if (!authData.user) {
          router.replace("/login");
          return;
        }

        // 2. Pata role na school_id ya mtumiaji aliyeingia.
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role, school_id")
          .eq("id", authData.user.id)
          .single();

        if (profileError) throw profileError;

        if (!profile) {
          throw new Error("Profile ya mtumiaji haijapatikana.");
        }

        // Owner anaendelea kutumia ripoti za mfumo mzima.
        if (profile.role === "owner") {
          router.replace("/dashboard/reports");
          return;
        }

        if (!profile.school_id) {
          throw new Error(
            "Akaunti hii haina school_id ya shule."
          );
        }

        const schoolId = profile.school_id;

        // 3. Pata jina la shule na hesabu rekodi zake.
        // Kila query imefungwa kwa school_id ya mtumiaji.
        const [
          schoolResult,
          studentsResult,
          staffResult,
          classesResult,
        ] = await Promise.all([
          supabase
            .from("schools")
            .select("name")
            .eq("id", schoolId)
            .maybeSingle(),

          supabase
            .from("students")
            .select("id", { count: "exact", head: true })
            .eq("school_id", schoolId),

          supabase
            .from("staff")
            .select("id", { count: "exact", head: true })
            .eq("school_id", schoolId),

          supabase
            .from("classes")
            .select("id", { count: "exact", head: true })
            .eq("school_id", schoolId),
        ]);

        if (schoolResult.error) throw schoolResult.error;
        if (studentsResult.error) throw studentsResult.error;
        if (staffResult.error) throw staffResult.error;
        if (classesResult.error) throw classesResult.error;

        if (!schoolResult.data) {
          throw new Error("Taarifa za shule hazijapatikana.");
        }

        if (!active) return;

        setReport({
          schoolName: schoolResult.data.name,
          students: studentsResult.count ?? 0,
          staff: staffResult.count ?? 0,
          classes: classesResult.count ?? 0,
        });
      } catch (err) {
        console.error("School reports error:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Imeshindikana kupakia ripoti za shule."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadSchoolReport();

    return () => {
      active = false;
    };
  }, [router, supabase]);

  return (
    <main className="space-y-6 p-4 md:p-8">
      <header>
        <p className="text-sm font-medium text-emerald-700">
          {t("Ripoti za Shule", "School Reports")}
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
          {t("Ripoti za Shule Yangu", "My School Reports")}
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          {t(
            "Takwimu za wanafunzi, watumishi na madarasa ya shule yako.",
            "Statistics for students, staff, and classes at your school."
          )}
        </p>
      </header>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm text-slate-500">
            {t("Inapakia ripoti...", "Loading reports...")}
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          <p className="font-semibold">
            {t("Ripoti hazijapakia", "Reports failed to load")}
          </p>
          <p className="mt-2">{error}</p>
        </div>
      )}

      {!loading && !error && report && (
        <>
          <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950">
            <p className="text-sm text-emerald-800 dark:text-emerald-200">
              {t("Shule", "School")}
            </p>

            <h2 className="mt-1 text-xl font-bold text-emerald-950 dark:text-white">
              {report.schoolName}
            </h2>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm text-slate-500">
                {t("Jumla ya Wanafunzi", "Total Students")}
              </p>

              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {report.students}
              </p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm text-slate-500">
                {t("Jumla ya Watumishi", "Total Staff")}
              </p>

              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {report.staff}
              </p>
            </article>

            <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm text-slate-500">
                {t("Jumla ya Madarasa", "Total Classes")}
              </p>

              <p className="mt-3 text-3xl font-bold text-slate-900 dark:text-white">
                {report.classes}
              </p>
            </article>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              {t("Kuhusu ripoti hii", "About this report")}
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {t(
                "Takwimu zinatolewa kwenye database ya mfumo. Ukurasa huu unaomba taarifa zinazohusiana na school_id ya akaunti iliyoingia.",
                "Statistics are retrieved from the system database. This page requests records associated with the school_id of the signed-in account."
              )}
            </p>
          </section>
        </>
      )}
    </main>
  );
}