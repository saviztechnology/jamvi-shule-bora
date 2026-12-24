
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type Announcement = {
  id: string;
  title: string;
  message: string;
  audience: string;
  created_at: string;
};

export default function ParentDashboard() {
  const { t } = useLanguage();

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);
  const [announcementError, setAnnouncementError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadAnnouncements() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error("No authenticated user found.");
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (!profile?.school_id) {
          throw new Error("Your account is not linked to a school.");
        }

        const { data, error } = await supabase
          .from("school_announcements")
          .select("id, title, message, audience, created_at")
          .eq("school_id", profile.school_id)
          .order("created_at", { ascending: false });

        if (error) throw error;

        if (active) {
          setAnnouncements(data ?? []);
          setAnnouncementError("");
        }
      } catch (error) {
        console.error("Failed to load school announcements:", error);

        if (active) {
          setAnnouncementError(
            t(
              "Imeshindikana kupakia matangazo. Tafadhali jaribu tena.",
              "Unable to load announcements. Please try again."
            )
          );
        }
      } finally {
        if (active) {
          setLoadingAnnouncements(false);
        }
      }
    }

    loadAnnouncements();

    return () => {
      active = false;
    };
  }, [t]);

  const sections = [
    {
      title: t("Watoto Wangu", "My Children"),
      description: t(
        "Angalia taarifa za watoto wako waliosajiliwa shuleni.",
        "View information about your registered children."
      ),
      icon: "👨‍👩‍👧‍👦",
      href: "/dashboard/children",
      color: "bg-blue-50 text-blue-700",
    },
    {
      title: t("Mahudhurio", "Attendance"),
      description: t(
        "Fuatilia mahudhurio ya watoto wako.",
        "Track your children's attendance."
      ),
      icon: "📅",
      href: "/dashboard/attendance",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      title: t("Matokeo ya Mitihani", "Academic Results"),
      description: t(
        "Angalia matokeo na maendeleo ya masomo.",
        "View examination results and academic progress."
      ),
      icon: "📚",
      href: "/dashboard/results",
      color: "bg-purple-50 text-purple-700",
    },
    {
      title: t("Ada za Shule", "School Fees"),
      description: t(
        "Fuatilia taarifa za ada na malipo.",
        "View school fees and payment information."
      ),
      icon: "💳",
      href: "/dashboard/fees",
      color: "bg-amber-50 text-amber-700",
    },
    {
      title: t("Risiti za Malipo", "Payment Receipts"),
      description: t(
        "Angalia risiti za malipo ya ada.",
        "View school fee payment receipts."
      ),
      icon: "🧾",
      href: "/dashboard/fees/receipts",
      color: "bg-cyan-50 text-cyan-700",
    },
  ];

  return (
    <main className="space-y-6">
      {/* Welcome section */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-blue-950 via-blue-800 to-cyan-700 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-cyan-200">
          {t("ENEO LA MZAZI", "PARENT PORTAL")}
        </p>

        <h1 className="mt-3 text-2xl font-black sm:text-3xl">
          {t(
            "Karibu kwenye Dashibodi ya Mzazi",
            "Welcome to Your Parent Dashboard"
          )}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-50">
          {t(
            "Fuatilia maendeleo ya watoto wako, mahudhurio, matokeo ya mitihani na malipo ya ada kutoka sehemu moja.",
            "Follow your children's academic progress, attendance, examination results, and school fee payments in one place."
          )}
        </p>

        <Link
          href="/dashboard/children"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-900 transition hover:bg-blue-50"
        >
          {t("Angalia Watoto Wangu", "View My Children")}
          <span aria-hidden="true">→</span>
        </Link>
      </section>

      {/* Parent features */}
      <section>
        <div className="mb-4">
          <h2 className="text-xl font-bold text-slate-900">
            {t("Huduma za Mzazi", "Parent Services")}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Chagua huduma unayotaka kutumia.",
              "Choose the service you want to access."
            )}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {sections.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="group rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-1 hover:shadow-md"
            >
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-xl text-2xl ${section.color}`}
              >
                {section.icon}
              </div>

              <h3 className="mt-4 font-bold text-slate-900 transition group-hover:text-blue-700">
                {section.title}
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                {section.description}
              </p>

              <div className="mt-4 flex items-center justify-between text-sm font-semibold text-blue-700">
                <span>{t("Fungua huduma", "Open service")}</span>
                <span aria-hidden="true">→</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Live School Announcements */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex items-center gap-3">
          <span className="text-2xl" aria-hidden="true">
            📢
          </span>

          <div>
            <h2 className="font-bold text-amber-950">
              {t("Matangazo Muhimu", "Important Announcements")}
            </h2>

            <p className="text-sm text-amber-800">
              {t(
                "Taarifa rasmi kutoka shuleni.",
                "Official updates from the school."
              )}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {loadingAnnouncements ? (
            <p className="rounded-xl bg-white/70 p-4 text-sm text-slate-600">
              {t("Inapakia matangazo...", "Loading announcements...")}
            </p>
          ) : announcementError ? (
            <p className="rounded-xl border border-red-200 bg-white p-4 text-sm text-red-700">
              {announcementError}
            </p>
          ) : announcements.length === 0 ? (
            <p className="rounded-xl bg-white/70 p-4 text-sm text-slate-600">
              {t(
                "Hakuna matangazo kwa sasa.",
                "There are no announcements at the moment."
              )}
            </p>
          ) : (
            announcements.map((announcement) => (
              <article
                key={announcement.id}
                className="rounded-xl border border-amber-100 bg-white p-4 shadow-sm"
              >
                <h3 className="font-bold text-slate-900">
                  {announcement.title}
                </h3>

                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                  {announcement.message}
                </p>

                <p className="mt-3 text-xs text-slate-500">
                  {new Date(announcement.created_at).toLocaleString()}
                </p>
              </article>
            ))
          )}
        </div>
      </section>

      {/* Information notice */}
      <section className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
        <div className="flex items-start gap-3">
          <span className="text-xl" aria-hidden="true">
            ℹ️
          </span>

          <div>
            <h2 className="font-bold text-blue-950">
              {t("Taarifa kwa Mzazi", "Parent Information")}
            </h2>

            <p className="mt-2 text-sm leading-6 text-blue-900">
              {t(
                "Taarifa za watoto, mahudhurio, matokeo na ada zitaonekana kulingana na taarifa zilizounganishwa na akaunti yako.",
                "Children's information, attendance, results, and fees will appear according to the records linked to your account."
              )}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
