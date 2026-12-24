
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";
import DirectorDashboard from "@/components/DirectorDashboard";
import AdminDashboard from "@/components/AdminDashboard";
import TeacherDashboard from "@/components/TeacherDashboard";
import ParentDashboard from "@/components/ParentDashboard";
import AcademicMasterDashboard from "@/components/AcademicMasterDashboard";

type PlatformOverview = {
  schools_count: number;
  users_count: number;
  profiles_count: number;
};

export default function DashboardPage() {
  const router = useRouter();
  const { t } = useLanguage();

  const [role, setRole] = useState<string | null>(null);
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [overviewError, setOverviewError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      const supabase = createClient();

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role, school_id")
          .eq("id", authData.user.id)
          .single();

        if (profileError || !profile) {
          await supabase.auth.signOut();
          router.replace("/login");
          return;
        }

        if (
          profile.role !== "owner" &&
          !profile.school_id
        ) {
          await supabase.auth.signOut();
          router.replace("/login");
          return;
        }

        if (!active) return;

        if (String(profile.role).trim().toLowerCase() === "accountant") {
  window.location.replace("/dashboard/accounts");
  return;
}

setRole(profile.role);
        if (profile.role === "owner") {
          const { data, error } = await supabase.rpc(
            "get_platform_overview"
          );

          if (error) {
            console.error("Platform overview error:", error);
            if (active) setOverviewError(true);
          } else {
            const result = Array.isArray(data) ? data[0] : data;

            if (active && result) {
              setOverview({
                schools_count: Number(result.schools_count ?? 0),
                users_count: Number(result.users_count ?? 0),
                profiles_count: Number(result.profiles_count ?? 0),
              });
            } else if (active) {
              setOverviewError(true);
            }
          }
        }
      } catch (error) {
        console.error("Dashboard loading error:", error);

        if (active) {
          setOverviewError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };
  }, [router]);

  if (loading || !role) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <p className="text-sm font-medium text-slate-500">
          {t("Inapakia dashibodi...", "Loading dashboard...")}
        </p>
      </div>
    );
  }

  // Dashboard tofauti kulingana na role.
const normalizedRole = role.trim().toLowerCase();

if (normalizedRole === "parent") {
  return <ParentDashboard />;
}

if (normalizedRole === "teacher") {
  return <TeacherDashboard />;
}

if (normalizedRole === "academic_master") {
  return <AcademicMasterDashboard />;
}

if (normalizedRole === "admin") {
  return <AdminDashboard />;
}

if (normalizedRole === "accountant") {
  return (
    <div className="flex min-h-64 items-center justify-center">
      <p className="text-sm font-medium text-slate-500">
        Inafungua Finance Dashboard...
      </p>
    </div>
  );
} 
if (normalizedRole !== "owner") {
  return <DirectorDashboard />;
}

  const platformFeatures = [
    {
      icon: "ðŸ«",
      title: t("Usimamizi wa Shule", "School Management"),
      description: t(
        "Sajili shule mpya na simamia shule zilizojiunga na platform.",
        "Register new schools and manage schools on the platform."
      ),
      status: t("Inapangwa", "Planned"),
    },
    {
      icon: "ðŸ‘¥",
      title: t("Watumiaji na Ruhusa", "Users & Roles"),
      description: t(
        "Simamia akaunti, majukumu na ruhusa za watumiaji.",
        "Manage user accounts, roles and permissions."
      ),
      status: t("Inapangwa", "Planned"),
    },
    {
      icon: "ðŸ’³",
      title: t("Usajili na Mipango", "Subscriptions & Plans"),
      description: t(
        "Simamia vifurushi na usajili wa shule.",
        "Manage school plans and subscriptions."
      ),
      status: t("Inapangwa", "Planned"),
    },
    {
      icon: "ðŸ“ˆ",
      title: t("Mapato ya Platform", "Platform Revenue"),
      description: t(
        "Fuatilia malipo ya usajili na ripoti za mapato.",
        "Track subscription payments and revenue reports."
      ),
      status: t("Inapangwa", "Planned"),
    },
    {
      icon: "ðŸ›¡ï¸",
      title: t("Usalama na Ukaguzi", "Security & Audit"),
      description: t(
        "Panga ukaguzi wa matukio na usalama wa platform.",
        "Plan platform security and audit monitoring."
      ),
      status: t("Inapangwa", "Planned"),
    },
    {
      icon: "âš™ï¸",
      title: t("Mipangilio ya Platform", "Platform Settings"),
      description: t(
        "Mipangilio ya jumla ya Jamvi Shule Bora.",
        "Global Jamvi Shule Bora platform settings."
      ),
      status: t("Inapangwa", "Planned"),
    },
  ];

  return (
    <main className="space-y-6">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-emerald-950 to-emerald-800 p-6 text-white shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-emerald-300">
          {t("USIMAMIZI WA PLATFORM", "PLATFORM MANAGEMENT")}
        </p>

        <h1 className="mt-2 text-2xl font-black sm:text-3xl">
          {t(
            "Karibu kwenye Dashibodi ya Owner",
            "Welcome to the Platform Owner Dashboard"
          )}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50">
          {t(
            "Simamia ukuaji, shule zilizojiunga, akaunti za watumiaji na huduma za Jamvi Shule Bora kutoka sehemu moja.",
            "Manage platform growth, registered schools, user accounts and Jamvi Shule Bora services from one place."
          )}
        </p>

        <div className="mt-5 inline-flex rounded-full border border-emerald-400/30 bg-white/10 px-4 py-2 text-sm font-semibold">
          ðŸ›¡ï¸ {t("Mmiliki wa Platform", "Platform Owner")}
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Muhtasari wa Platform", "Platform Overview")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Takwimu zinazosomwa kutoka Supabase.",
              "Statistics retrieved from Supabase."
            )}
          </p>
        </div>

        {overviewError ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="font-semibold text-amber-900">
              {t(
                "Takwimu hazijaweza kupakiwa.",
                "Platform statistics could not be loaded."
              )}
            </p>
            <p className="mt-1 text-sm text-amber-800">
              {t(
                "Kagua function ya Supabase na ruhusa za akaunti yako. Sehemu nyingine za dashboard bado zinaweza kuonekana.",
                "Check the Supabase function and your account permissions. Other dashboard sections may still be available."
              )}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-3 rounded-xl bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
            >
              {t("Jaribu tena", "Try again")}
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">
                  {t("Shule Zilizosajiliwa", "Registered Schools")}
                </p>
                <span className="text-2xl">ðŸ«</span>
              </div>
              <p className="mt-3 text-3xl font-black text-slate-900">
                {overview?.schools_count ?? "â€”"}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {t("Jumla ya shule kwenye platform", "Total schools on the platform")}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">
                  {t("Akaunti za Auth", "Auth Accounts")}
                </p>
                <span className="text-2xl">ðŸ‘¤</span>
              </div>
              <p className="mt-3 text-3xl font-black text-slate-900">
                {overview?.users_count ?? "â€”"}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {t("Akaunti zilizopo kwenye Supabase Auth", "Accounts in Supabase Auth")}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">
                  {t("Wasifu wa Watumiaji", "User Profiles")}
                </p>
                <span className="text-2xl">ðŸ“‹</span>
              </div>
              <p className="mt-3 text-3xl font-black text-slate-900">
                {overview?.profiles_count ?? "â€”"}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {t("Wasifu uliopo kwenye database", "Profiles stored in the database")}
              </p>
            </div>
          </div>
        )}
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Zana za Usimamizi", "Platform Management Tools")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Sehemu za platform zitajengwa na kuunganishwa hatua kwa hatua.",
              "Platform modules will be built and connected step by step."
            )}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {platformFeatures.map((feature) => (
            <article
              key={feature.title}
              className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-2xl">
                  {feature.icon}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  {feature.status}
                </span>
              </div>

              <h3 className="mt-4 font-bold text-slate-900">
                {feature.title}
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-500">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-blue-100 bg-blue-50 p-5">
        <h2 className="font-bold text-blue-950">
          {t("Hatua inayofuata", "Next Step")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-blue-900">
          {t(
            "Tutaanza kujenga sehemu ya Schools ili uweze kusajili na kusimamia shule nyingi kwa mfumo mmoja. Kwa sasa, kadi za zana ni mpango wa kazi, si kurasa zinazofanya kazi tayari.",
            "We will start building the Schools module so you can register and manage multiple schools from one platform. For now, the tool cards are planned modules, not functioning pages yet."
          )}
        </p>
      </section>
    </main>
  );
}

