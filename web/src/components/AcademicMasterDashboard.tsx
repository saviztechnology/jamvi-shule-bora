"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

type Teacher = {
  id: string;
  full_name: string;
};

type DashboardStats = {
  students: number;
  parents: number;
  classes: number;
};

export default function AcademicMasterDashboard() {
  const { t } = useLanguage();

  const [stats, setStats] = useState<DashboardStats>({
    students: 0,
    parents: 0,
    classes: 0,
  });
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        throw new Error("Session haijapatikana. Tafadhali ingia tena.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", authData.user.id)
        .single();

      if (profileError || !profile?.school_id) {
        throw new Error("Taarifa za shule hazijapatikana.");
      }

      if (profile.role !== "academic_master") {
        throw new Error("Huna ruhusa ya kuona dashibodi hii.");
      }

      const schoolId = profile.school_id;

      const [
        studentsResult,
        parentsResult,
        classesResult,
        teachersResult,
      ] = await Promise.all([
        supabase
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("school_id", schoolId),

        supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("school_id", schoolId)
          .eq("role", "parent"),

        supabase
          .from("classes")
          .select("id", { count: "exact", head: true })
          .eq("school_id", schoolId),

        supabase
          .from("profiles")
          .select("id, full_name")
          .eq("school_id", schoolId)
          .eq("role", "teacher")
          .order("full_name", { ascending: true }),
      ]);

      const queryError =
        studentsResult.error ||
        parentsResult.error ||
        classesResult.error ||
        teachersResult.error;

      if (queryError) {
        throw new Error(queryError.message);
      }

      setStats({
        students: studentsResult.count ?? 0,
        parents: parentsResult.count ?? 0,
        classes: classesResult.count ?? 0,
      });

      setTeachers((teachersResult.data ?? []) as Teacher[]);
    } catch (err) {
      console.error("Academic Master dashboard error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia taarifa za shule."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadDashboard());
  }, [loadDashboard]);

  const summaryCards = [
    {
      title: t("Wanafunzi", "Students"),
      value: stats.students,
      icon: "🎓",
      description: t("Jumla ya wanafunzi wa shule", "Total students in this school"),
      color: "bg-blue-50 text-blue-700",
    },
    {
      title: t("Wazazi", "Parents"),
      value: stats.parents,
      icon: "👨‍👩‍👧",
      description: t("Akaunti za wazazi zilizosajiliwa", "Registered parent accounts"),
      color: "bg-purple-50 text-purple-700",
    },
    {
      title: t("Madarasa", "Classes"),
      value: stats.classes,
      icon: "🏫",
      description: t("Madarasa yaliyosajiliwa", "Registered classes"),
      color: "bg-emerald-50 text-emerald-700",
    },
  ];

  return (
    <main className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-blue-950 to-indigo-800 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-semibold tracking-wider text-blue-200">
          {t("USIMAMIZI WA TAALUMA", "ACADEMIC ADMINISTRATION")}
        </p>

        <h1 className="mt-3 text-2xl font-black sm:text-3xl">
          {t("Karibu, Academic Master", "Welcome, Academic Master")}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100">
          {t(
            "Simamia wanafunzi, madarasa, walimu na shughuli za taaluma za shule yako.",
            "Manage students, classes, teachers and academic activities in your school."
          )}
        </p>
      </section>

      {error && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">{error}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="mt-3 rounded-lg bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800"
          >
            {t("Jaribu tena", "Try again")}
          </button>
        </section>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t("Muhtasari wa Shule", "School Overview")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t("Takwimu halisi kutoka database.", "Live database statistics.")}
            </p>
          </div>

          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? t("Inapakia...", "Loading...") : t("Refresh", "Refresh")}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {summaryCards.map((card) => (
            <article
              key={card.title}
              className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">
                  {card.title}
                </p>
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${card.color}`}>
                  {card.icon}
                </span>
              </div>

              <p className="mt-4 text-3xl font-black text-slate-900">
                {loading ? "—" : card.value.toLocaleString()}
              </p>

              <p className="mt-2 text-xs text-slate-500">
                {card.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          {t("Vitendo vya Haraka", "Quick Actions")}
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/dashboard/classes"
            className="group rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-2xl">
              🏫
            </span>
            <h3 className="mt-4 font-bold text-slate-900">
              {t("Simamia Madarasa", "Manage Classes")}
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {t(
                "Ongeza, hariri na simamia madarasa ya shule.",
                "Create, edit and manage school classes."
              )}
            </p>
            <p className="mt-4 text-sm font-semibold text-emerald-700">
              {t("Fungua Madarasa →", "Open Classes →")}
            </p>
          </Link>

          <Link
            href="/dashboard/announcements"
            className="group rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-2xl">
              📢
            </span>
            <h3 className="mt-4 font-bold text-slate-900">
              {t("Matangazo ya Shule", "School Announcements")}
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {t(
                "Andika na sambaza matangazo kwa walimu, wazazi na shule nzima.",
                "Create and publish announcements for teachers, parents and the whole school."
              )}
            </p>
            <p className="mt-4 text-sm font-semibold text-blue-700">
              {t("Fungua Matangazo →", "Open Announcements →")}
            </p>
          </Link>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t("Walimu wa Shule", "School Teachers")}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {t("Walimu wote wenye akaunti kwenye shule hii.", "All teacher accounts in this school.")}
            </p>
          </div>

          <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700">
            {loading ? "—" : teachers.length}
          </span>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">
            {t("Inapakia walimu...", "Loading teachers...")}
          </p>
        ) : teachers.length === 0 ? (
          <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
            {t("Hakuna walimu waliosajiliwa kwenye shule hii.", "No teachers registered in this school.")}
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {teachers.map((teacher) => (
              <div
                key={teacher.id}
                className="flex items-center gap-3 py-3"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 font-bold text-blue-700">
                  {(teacher.full_name || "T").trim().charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {teacher.full_name || t("Jina halijatajwa", "Name not provided")}
                  </p>
                  <p className="text-xs text-slate-500">
                    {t("Mwalimu", "Teacher")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
