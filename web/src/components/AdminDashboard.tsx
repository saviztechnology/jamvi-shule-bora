"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/language";

const adminModules = [
  { title: "User Management", sw: "Usimamizi wa Watumiaji", href: "/dashboard/users", icon: "👥", description: "Simamia akaunti na roles za watumiaji." },
  { title: "Staff", sw: "Watumishi", href: "/dashboard/staff", icon: "🧑‍💼", description: "Angalia na simamia taarifa za watumishi." },
  { title: "Students", sw: "Wanafunzi", href: "/dashboard/students", icon: "🎓", description: "Simamia taarifa za wanafunzi." },
  { title: "Parents", sw: "Wazazi", href: "/dashboard/parents", icon: "👨‍👩‍👧", description: "Angalia taarifa za wazazi." },
  { title: "Classes", sw: "Madarasa", href: "/dashboard/classes", icon: "🏫", description: "Simamia madarasa ya shule." },
  { title: "Attendance", sw: "Mahudhurio", href: "/dashboard/attendance", icon: "📅", description: "Angalia taarifa za mahudhurio." },
  { title: "Results", sw: "Matokeo", href: "/dashboard/results", icon: "📊", description: "Angalia matokeo ya wanafunzi." },
  { title: "Exam Management", sw: "Usimamizi wa Mitihani", href: "/dashboard/exams", icon: "📝", description: "Simamia taarifa za mitihani." },
  { title: "Finance", sw: "Fedha", href: "/dashboard/accounts", icon: "💰", description: "Fungua sehemu ya usimamizi wa fedha." },
  { title: "Reports", sw: "Ripoti", href: "/dashboard/school-reports", icon: "📈", description: "Angalia ripoti za shule." },
  { title: "Notifications", sw: "Arifa", href: "/dashboard/notifications", icon: "🔔", description: "Angalia arifa za mfumo." },
  { title: "Settings", sw: "Mipangilio", href: "/dashboard/settings", icon: "⚙️", description: "Mipangilio ya mfumo." },
];

export default function AdminDashboard() {
  const { language, t } = useLanguage();

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-slate-900 to-blue-900 p-6 text-white shadow-lg sm:p-8">
        <p className="text-sm font-semibold text-blue-200">
          {t("USIMAMIZI WA MFUMO", "SYSTEM ADMINISTRATION")}
        </p>
        <h1 className="mt-2 text-2xl font-black sm:text-3xl">
          {t("Karibu kwenye Dashboard ya Administrator", "Welcome to the Administrator Dashboard")}
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100">
          {t(
            "Simamia watumiaji, taarifa na huduma za mfumo wa shule kutoka sehemu moja.",
            "Manage school system users, information and services from one place."
          )}
        </p>
        <div className="mt-5 inline-flex rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold">
          🛡️ Administrator
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          {t("Huduma za Usimamizi", "Administration Modules")}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {adminModules.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-2xl">
                  {item.icon}
                </span>
                <div>
                  <h3 className="font-bold text-slate-900 group-hover:text-blue-700">
                    {language === "sw" ? item.sw : item.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.description}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
