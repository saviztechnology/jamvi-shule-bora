"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import AnnouncementsTicker from "@/components/AnnouncementsTicker";
import { useLanguage } from "@/lib/language";
import {
  canAccessRouteWithPermissions,
  type Role,
} from "@/lib/permissions";

type MenuItem = {
  href: string;
  icon: string;
  label: string;
};

const validRoles: Role[] = [
  "owner",
  "parent",
  "teacher",
  "accountant",
  "director",
  "admin",
  "academic_master",
];

const menusByRole: Record<Role, MenuItem[]> = {
  owner: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard", icon: "🏠", label: "Dashboard" },
    { href: "/dashboard/schools", icon: "🏫", label: "Schools" },
    { href: "/dashboard/reports", icon: "📊", label: "Platform Reports" },
    { href: "/dashboard/notifications", icon: "🔔", label: "Notifications" },
    { href: "/dashboard/messages", icon: "💬", label: "Messages" },
    { href: "/dashboard/settings", icon: "⚙️", label: "Platform Settings" },
  ],

  parent: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard", icon: "🏠", label: "Dashboard" },
    { href: "/dashboard/children", icon: "👨‍👩‍👧", label: "My Children" },
    { href: "/dashboard/attendance", icon: "📅", label: "Attendance" },
    { href: "/dashboard/results", icon: "📊", label: "Results" },
    { href: "/dashboard/fees", icon: "💰", label: "Fees & Payments" },
  ],

  teacher: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard", icon: "🏠", label: "Dashboard" },
    { href: "/dashboard/classes", icon: "🏫", label: "My Classes" },
    { href: "/dashboard/students", icon: "🎓", label: "Students" },
    { href: "/dashboard/attendance", icon: "📅", label: "Attendance" },
    { href: "/dashboard/results", icon: "📊", label: "Tests & Exams" },
    { href: "/dashboard/exams", icon: "📝", label: "Exam Management" },
        { href: "/dashboard/timetable", icon: "🗓️", label: "Timetable" },
    { href: "/dashboard/messages", icon: "💬", label: "Messages" },
    { href: "/dashboard/settings", icon: "⚙️", label: "Settings" },
  ],

  accountant: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard/accounts", icon: "💰", label: "Finance Dashboard" },
    { href: "/dashboard/announcements", icon: "📢", label: "Announcements" },
    { href: "/dashboard/accounts/students", icon: "🎓", label: "Student Accounts" },
    { href: "/dashboard/accounts/fees", icon: "💰", label: "Fee Structure" },
    { href: "/dashboard/accounts/payments", icon: "💳", label: "Payments" },
    { href: "/dashboard/accounts/outstanding", icon: "⚠️", label: "Outstanding Fees" },
    { href: "/dashboard/accounts/receipts", icon: "🧾", label: "Receipts" },
    { href: "/dashboard/accounts/payroll", icon: "💼", label: "Payroll" },
    { href: "/dashboard/accounts/expenses", icon: "💸", label: "Expenses" },
    { href: "/dashboard/accounts/income", icon: "📥", label: "Income" },
{ href: "/dashboard/accounts/journal", icon: "📒", label: "Journal" },
{ href: "/dashboard/accounts/reports", icon: "📈", label: "Financial Reports" },
    { href: "/dashboard/accounts/settings", icon: "⚙️", label: "Finance Settings" },
    { href: "/dashboard/notifications", icon: "🔔", label: "Notifications" },
  ],

    academic_master: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard", icon: "🏠", label: "Dashboard" },
    { href: "/dashboard/students", icon: "🎓", label: "Students" },
    { href: "/dashboard/parents", icon: "👨‍👩‍👧", label: "Parents" },
    { href: "/dashboard/teachers", icon: "👩‍🏫", label: "Teachers" },
    { href: "/dashboard/classes", icon: "🏫", label: "Classes" },
    { href: "/dashboard/subjects", icon: "📚", label: "Subjects" },
    { href: "/dashboard/attendance", icon: "📅", label: "Attendance" },
    { href: "/dashboard/results", icon: "📊", label: "Results" },
    { href: "/dashboard/academic-results", icon: "📊", label: "Academic Results" },
    { href: "/dashboard/timetable", icon: "🗓️", label: "Timetable" },
    { href: "/dashboard/exams", icon: "📝", label: "Exam Management" },
    { href: "/dashboard/announcements", icon: "📢", label: "Announcements" },
    { href: "/dashboard/messages", icon: "💬", label: "Messages" },
    { href: "/dashboard/notifications", icon: "🔔", label: "Notifications" },
    { href: "/dashboard/settings", icon: "⚙️", label: "Settings" },
  ],

    director: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard", icon: "🏠", label: "Dashboard" },
    { href: "/dashboard/students", icon: "🎓", label: "Students" },
    { href: "/dashboard/parents", icon: "👨‍👩‍👧", label: "Parents" },
    { href: "/dashboard/staff", icon: "👥", label: "Staff" },
    { href: "/dashboard/users", icon: "👥", label: "User Management" },
    { href: "/dashboard/classes", icon: "🏫", label: "Classes" },
    { href: "/dashboard/attendance", icon: "📅", label: "Attendance" },
    { href: "/dashboard/results", icon: "📊", label: "Results" },
    { href: "/dashboard/academic-results", icon: "📊", label: "Academic Results" },
    { href: "/dashboard/exams", icon: "📝", label: "Exam Management" },
    { href: "/dashboard/accounts", icon: "💰", label: "Finance" },
    { href: "/dashboard/school-reports", icon: "📈", label: "Reports" },
    { href: "/dashboard/notifications", icon: "🔔", label: "Notifications" },
    { href: "/dashboard/settings", icon: "⚙️", label: "Settings" },
  ],
  admin: [
    { href: "/dashboard/account-information", icon: "👤", label: "Account Information" },
    { href: "/dashboard", icon: "🏠", label: "Dashboard" },
    { href: "/dashboard/students", icon: "🎓", label: "Students" },
    { href: "/dashboard/parents", icon: "👨‍👩‍👧", label: "Parents" },
    { href: "/dashboard/staff", icon: "👥", label: "Staff" },
    { href: "/dashboard/users", icon: "👥", label: "User Management" },
    { href: "/dashboard/password-reset", icon: "🔑", label: "Password Reset" },
    { href: "/dashboard/classes", icon: "🏫", label: "Classes" },
    { href: "/dashboard/attendance", icon: "📅", label: "Attendance" },
    { href: "/dashboard/results", icon: "📊", label: "Results" },
    { href: "/dashboard/exams", icon: "📝", label: "Exam Management" },
    { href: "/dashboard/accounts", icon: "💰", label: "Finance" },
    { href: "/dashboard/notifications", icon: "🔔", label: "Notifications" },
    { href: "/dashboard/messages", icon: "💬", label: "Messages" },
    { href: "/dashboard/school-reports", icon: "📈", label: "Reports" },
    { href: "/dashboard/settings", icon: "⚙️", label: "Settings" },
  ],
};

const menuTranslations: Record<string, string> = {
  Dashboard: "Dashibodi",
  "Account Information": "Taarifa za Akaunti",
  "My Children": "Watoto Wangu",
  Attendance: "Mahudhurio",
  Results: "Matokeo",
  "Fees & Payments": "Ada na Malipo",
  Notifications: "Arifa",
  Messages: "Ujumbe",
  Settings: "Mipangilio",
  "My Classes": "Madarasa Yangu",
  Students: "Wanafunzi",
  "Tests & Exams": "Majaribio na Mitihani",
  "Finance Dashboard": "Dashibodi ya Fedha",
  "Student Accounts": "Akaunti za Wanafunzi",
  "Fee Structure": "Muundo wa Ada",
  Payments: "Malipo",
  "Outstanding Fees": "Ada Zinazodaiwa",
  Receipts: "Risiti",
  Payroll: "Mishahara",
  Expenses: "Matumizi",
  Income: "Mapato",
  Journal: "Daftari la Hesabu",
  "Financial Reports": "Ripoti za Fedha",
  "Finance Settings": "Mipangilio ya Fedha",
  Staff: "Watumishi",
  Classes: "Madarasa",
  Finance: "Fedha",
  Reports: "Ripoti",
  Parents: "Wazazi",
  Schools: "Shule",
  "Platform Reports": "Ripoti za Mfumo",
  "Platform Settings": "Mipangilio ya Mfumo",
    "Academic Results": "Matokeo ya Taaluma",
  "Timetable": "Ratiba ya Masomo",
  "Exam Management": "Usimamizi wa Mitihani",
  "Password Reset": "Badilisha Nywila",
  "User Management": "Usimamizi wa Watumiaji",
};

const roleLabels: Record<Role, string> = {
  owner: "Platform Owner",
  parent: "Parent",
  teacher: "Teacher",
  accountant: "Accountant",
  academic_master: "Academic Master",
  director: "Director",
  admin: "Administrator",
};

const roleTranslations: Record<Role, string> = {
  owner: "Mmiliki wa Mfumo",
  parent: "Mzazi",
  teacher: "Mwalimu",
  accountant: "Mhasibu",
  academic_master: "Mwalimu Mkuu wa Taaluma",
  director: "Mkurugenzi",
  admin: "Msimamizi wa Mfumo",
};

const roleDepartments: Record<Role, string> = {
  owner: "Platform Management",
  parent: "Parent Portal",
  teacher: "Academic Department",
  accountant: "Finance Department",
  academic_master: "Academic Administration",
  director: "School Management",
  admin: "System Administration",
};

const departmentTranslations: Record<Role, string> = {
  owner: "Usimamizi wa Mfumo Mkuu",
  parent: "Eneo la Mzazi",
  teacher: "Idara ya Taaluma",
  accountant: "Idara ya Fedha",
  academic_master: "Usimamizi wa Taaluma",
  director: "Uongozi wa Shule",
  admin: "Usimamizi wa Mfumo",
};

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const router = useRouter();
  const pathname = usePathname();
  const { language, t } = useLanguage();

  const [role, setRole] = useState<Role | null>(null);
  const [permissionKeys, setPermissionKeys] = useState<string[] | null>(null);
  const [userName, setUserName] = useState("User");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // Hali ya menyu ya simu.
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Idadi ya notifications ambazo hazijasomwa.
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  async function handleLogout() {
    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error);
      return;
    }

    setAccountMenuOpen(false);
    router.replace("/login");
    router.refresh();
  }

  // Soma theme ya mtumiaji kutoka Supabase.
  useEffect(() => {
    let active = true;

    async function loadTheme() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) return;

        const { data, error } = await supabase
          .from("user_settings")
          .select("theme")
          .eq("user_id", user.id)
          .maybeSingle();

        if (!active) return;

        if (!error && data?.theme) {
          setTheme(data.theme === "dark" ? "dark" : "light");
        } else if (!data) {
          setTheme("light");
        }
      } catch (error) {
        console.error("Imeshindwa kusoma theme:", error);
      }
    }

    loadTheme();

    return () => {
      active = false;
    };
  }, []);

  // Hesabu notifications ambazo hazijasomwa na kusasisha kupitia Realtime.
  useEffect(() => {
    let active = true;

    const supabase = createClient();
    let notificationChannel: ReturnType<typeof supabase.channel> | null = null;

    async function loadUnreadNotifications(userId: string) {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .eq("is_read", false);

      if (!active) return;

      if (error) {
        console.error("Imeshindwa kuhesabu notifications:", error);
        return;
      }

      setUnreadNotificationCount(count ?? 0);
    }

    async function setupNotifications() {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (!active || error || !user) return;

      await loadUnreadNotifications(user.id);

      if (!active) return;

      notificationChannel = supabase
        .channel(`sidebar-notifications-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `recipient_id=eq.${user.id}`,
          },
          () => {
            void loadUnreadNotifications(user.id);
          }
        )
        .subscribe();
    }

    void setupNotifications();

    return () => {
      active = false;

      if (notificationChannel) {
        void supabase.removeChannel(notificationChannel);
      }
    };
  }, []);

  // Tumia rangi za theme iliyochaguliwa.
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  // Kagua session, profile, role na permissions.
  useEffect(() => {
    let active = true;

    async function checkSession() {
      const supabase = createClient();

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          if (active) router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name, role, school_id")
          .eq("id", authData.user.id)
          .single();

        if (profileError || !profile) {
          await supabase.auth.signOut();
          if (active) router.replace("/login");
          return;
        }

        const profileRole = profile.role as Role;

        if (!validRoles.includes(profileRole)) {
          await supabase.auth.signOut();
          if (active) router.replace("/login");
          return;
        }

        if (profileRole !== "owner" && !profile.school_id) {
          await supabase.auth.signOut();
          if (active) router.replace("/login");
          return;
        }

        if (!active) return;

        // Pakia picha ya profile kutoka Supabase.
        const { data: avatarData, error: avatarError } = await supabase
          .from("profile_avatars")
          .select("avatar_url")
          .eq("user_id", authData.user.id)
          .maybeSingle();

        if (avatarError) {
          console.error("Imeshindwa kupakia picha ya profile:", avatarError);
        }

        if (!active) return;

        setAvatarUrl(avatarData?.avatar_url || null);

        // Pakia ruhusa za mtumiaji kutoka API.
        let loadedPermissions: string[] = [];

        try {
          const response = await fetch("/api/permissions/me", {
            cache: "no-store",
          });

          if (!response.ok) {
            throw new Error("Imeshindwa kupakia permissions.");
          }

          const result: { permissions?: unknown } = await response.json();

          if (!Array.isArray(result.permissions)) {
            throw new Error("Muundo wa permissions si sahihi.");
          }

          loadedPermissions = result.permissions.filter(
            (permission): permission is string =>
              typeof permission === "string"
          );
        } catch (error) {
          console.error("Hitilafu ya kupakia permissions:", error);
        }

        if (!active) return;

        setPermissionKeys(loadedPermissions);
        setRole(profileRole);
        setUserName(
          profile.full_name?.trim() || authData.user.email || "User"
        );
        setMounted(true);
      } catch (error) {
        console.error("Hitilafu ya kukagua session:", error);
        if (active) router.replace("/login");
      }
    }

    checkSession();

    return () => {
      active = false;
    };
  }, [router]);

  // Funga menyu ya simu mtumiaji akibadilisha ukurasa.
  useEffect(() => {
    void Promise.resolve().then(() => setMobileMenuOpen(false));
  }, [pathname]);

  // Funga menyu kwa kitufe cha Escape.
  useEffect(() => {
    if (!mobileMenuOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileMenuOpen]);

  // Kagua ruhusa za ukurasa unaofunguliwa.
  useEffect(() => {
    if (!mounted || !role || permissionKeys === null) return;

    if (
      !canAccessRouteWithPermissions(role, pathname, permissionKeys)
    ) {
      router.replace("/dashboard");
    }
  }, [mounted, role, permissionKeys, pathname, router]);

  const isDark = theme === "dark";

  if (!mounted || !role || permissionKeys === null) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center ${
          isDark
            ? "bg-slate-950 text-slate-100"
            : "bg-slate-50 text-slate-900"
        }`}
      >
        <div
          className={`text-sm font-medium ${
            isDark ? "text-slate-300" : "text-slate-500"
          }`}
        >
          {t("Inapakia Jamvi Shule Bora...", "Loading Jamvi Shule Bora...")}
        </div>
      </div>
    );
  }

  if (!canAccessRouteWithPermissions(role, pathname, permissionKeys)) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center ${
          isDark
            ? "bg-slate-950 text-slate-100"
            : "bg-slate-50 text-slate-900"
        }`}
      >
        <div
          className={`text-sm font-medium ${
            isDark ? "text-slate-300" : "text-slate-500"
          }`}
        >
          {t("Inakagua ruhusa...", "Checking permissions...")}
        </div>
      </div>
    );
  }

  const menu = menusByRole[role];

  const roleLabel =
    language === "sw" ? roleTranslations[role] : roleLabels[role];

  const department =
    language === "sw"
      ? departmentTranslations[role]
      : roleDepartments[role];

  const translateMenu = (label: string) =>
    language === "sw" ? menuTranslations[label] || label : label;

  // Menyu zinazopatikana kwa role na permissions za mtumiaji.
  const accessibleMenu = menu.filter((item) =>
    canAccessRouteWithPermissions(role, item.href, permissionKeys)
  );

  // Kiungo cha menyu kinachotumika kwenye simu na desktop.
  const renderMenuItems = (mobile = false) =>
    accessibleMenu.map((item) => {
      const isActive =
        pathname === item.href ||
        (item.href !== "/dashboard" &&
          pathname.startsWith(`${item.href}/`));

      const isNotifications = item.href === "/dashboard/notifications";

      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={mobile ? () => setMobileMenuOpen(false) : undefined}
          aria-current={isActive ? "page" : undefined}
          className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition ${
            isActive
              ? "bg-emerald-100 text-emerald-800"
              : isDark
                ? "text-slate-300 hover:bg-slate-800 hover:text-emerald-400"
                : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
          }`}
        >
          <span className="text-lg">{item.icon}</span>

          <span className="flex-1">
            {translateMenu(item.label)}
          </span>

          {isNotifications && unreadNotificationCount > 0 && (
            <span
              className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-2 text-xs font-bold text-white shadow-sm"
              aria-label={`${unreadNotificationCount} unread notifications`}
            >
              {unreadNotificationCount > 99
                ? "99+"
                : unreadNotificationCount}
            </span>
          )}
        </Link>
      );
    });

  return (
    <div
      className={`min-h-screen transition-colors ${
        isDark
          ? "dark bg-slate-950 text-slate-100"
          : "bg-slate-50 text-slate-900"
      }`}
    >
      {/* Mstari wa kijani juu ya ukurasa. */}
      <div className="fixed left-0 right-0 top-0 z-[60] h-1.5 bg-gradient-to-r from-green-500 via-emerald-400 to-lime-400 shadow-[0_0_14px_rgba(34,197,94,0.8)]" />

      {/* Mobile menu overlay na drawer. */}
      {mobileMenuOpen && (
        <div className="lg:hidden">
          <button
            type="button"
            aria-label={t("Funga menyu", "Close menu")}
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-black/50 backdrop-blur-[2px]"
          />

          <aside
            id="mobile-dashboard-menu"
            aria-label={t("Menyu kuu", "Main navigation")}
            className={`fixed bottom-0 left-0 top-1.5 z-50 flex w-72 max-w-[85vw] flex-col border-r shadow-2xl ${
              isDark
                ? "border-slate-700 bg-slate-900 text-slate-100"
                : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            {/* Logo na kitufe cha kufunga. */}
            <div
              className={`flex items-center justify-between border-b px-5 py-5 ${
                isDark ? "border-slate-700" : "border-slate-100"
              }`}
            >
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-0"
              >
                <div className="text-lg font-black">
                  Jamvi <span className="text-emerald-600">Shule Bora</span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {t(
                    "Mfumo wa Usimamizi wa Shule",
                    "School Management System"
                  )}
                </p>
              </Link>

              <button
                type="button"
                aria-label={t("Funga menyu", "Close menu")}
                onClick={() => setMobileMenuOpen(false)}
                className={`ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-2xl transition ${
                  isDark
                    ? "hover:bg-slate-800"
                    : "hover:bg-slate-100"
                }`}
              >
                Ã—
              </button>
            </div>

            {/* Role ya mtumiaji. */}
            <div className="px-4 pt-4">
              <div
                className={`rounded-2xl p-4 ${
                  isDark ? "bg-emerald-950" : "bg-emerald-50"
                }`}
              >
                <p className="text-xs font-medium uppercase tracking-wide text-emerald-600">
                  {t("Umeingia kama", "Logged in as")}
                </p>
                <p
                  className={`mt-1 font-bold ${
                    isDark ? "text-white" : "text-slate-900"
                  }`}
                >
                  {roleLabel}
                </p>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {userName}
                </p>
              </div>
            </div>

            {/* Menyu ya simu inayofuata permissions za sasa. */}
            <nav className="flex-1 overflow-y-auto px-4 py-5">
              <p className="mb-3 px-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                {t("Menyu Kuu", "Main Menu")}
              </p>

              <div className="space-y-1">{renderMenuItems(true)}</div>
            </nav>

            <div
              className={`border-t p-4 ${
                isDark ? "border-slate-700" : "border-slate-100"
              }`}
            >
              <p className="text-xs text-slate-400">
                {t("Aina ya mtumiaji", "Current role")}
              </p>
              <p
                className={`mt-1 text-sm font-bold ${
                  isDark ? "text-white" : "text-slate-800"
                }`}
              >
                {roleLabel}
              </p>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-h-screen">
        {/* Sidebar ya desktop: inabaki kama ilivyokuwa. */}
        <aside
          className={`fixed bottom-0 left-0 top-0 z-40 hidden w-72 border-r lg:flex lg:flex-col ${
            isDark
              ? "border-slate-700 bg-slate-900"
              : "border-slate-200 bg-white"
          }`}
        >
          <div
            className={`border-b px-6 py-6 ${
              isDark ? "border-slate-700" : "border-slate-100"
            }`}
          >
            <Link href="/dashboard" className="block">
              <div
                className={`text-xl font-black ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                Jamvi <span className="text-emerald-600">Shule Bora</span>
              </div>
              <div className="mt-1 text-xs font-medium text-slate-400">
                {t(
                  "Mfumo wa Usimamizi wa Shule",
                  "School Management System"
                )}
              </div>
            </Link>
          </div>

          <div className="px-5 pt-5">
            <div
              className={`rounded-2xl p-4 ${
                isDark ? "bg-emerald-950" : "bg-emerald-50"
              }`}
            >
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-600">
                {t("Umeingia kama", "Logged in as")}
              </p>
              <p
                className={`mt-1 font-bold ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                {roleLabel}
              </p>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto px-4 py-5">
            <p className="mb-3 px-3 text-xs font-bold uppercase tracking-wider text-slate-400">
              {t("Menyu Kuu", "Main Menu")}
            </p>

            <div className="space-y-1">{renderMenuItems()}</div>
          </nav>

          <div
            className={`border-t p-4 ${
              isDark ? "border-slate-700" : "border-slate-100"
            }`}
          >
            <div
              className={`rounded-2xl p-4 ${
                isDark ? "bg-slate-800" : "bg-slate-50"
              }`}
            >
              <p className="text-xs text-slate-400">
                {t("Aina ya mtumiaji", "Current role")}
              </p>
              <p
                className={`mt-1 text-sm font-bold ${
                  isDark ? "text-white" : "text-slate-800"
                }`}
              >
                {roleLabel}
              </p>
            </div>
          </div>
        </aside>

        {/* Eneo kuu la dashboard. */}
        <div className="flex min-w-0 flex-1 flex-col lg:pl-72">
          <header
            className={`sticky top-1.5 z-30 border-b backdrop-blur ${
              isDark
                ? "border-slate-700 bg-slate-900/95"
                : "border-slate-200 bg-white/95"
            }`}
          >
            <div className="flex min-h-20 items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                {/* Hamburger inaonekana kwenye simu pekee. */}
                <button
                  type="button"
                  aria-label={t("Fungua menyu", "Open menu")}
                  aria-controls="mobile-dashboard-menu"
                  aria-expanded={mobileMenuOpen}
                  onClick={() => setMobileMenuOpen(true)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-2xl transition lg:hidden ${
                    isDark
                      ? "border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
                      : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  â˜°
                </button>

                <div className="min-w-0">
                  <p className="truncate text-xs text-slate-500 sm:text-sm">
                    {department}
                  </p>
                  <p
                    className={`truncate font-bold ${
                      isDark ? "text-white" : "text-slate-900"
                    }`}
                  >
                    {t(`Eneo la ${roleLabel}`, `${roleLabel} Portal`)}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <LanguageSwitcher />

                {role !== "parent" && (
                  <button
                    type="button"
                    className={`relative flex h-11 w-11 items-center justify-center rounded-xl border text-lg shadow-sm ${
                      isDark
                        ? "border-slate-700 bg-slate-800 hover:bg-slate-700"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                    title={t("Arifa", "Notifications")}
                    aria-label={t("Arifa", "Notifications")}
                  >
                    🔔
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    className={`flex max-w-[155px] items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition sm:max-w-none sm:gap-3 sm:px-3 ${
                      isDark
                        ? "border-slate-700 hover:bg-slate-800"
                        : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-100 font-bold text-emerald-700">
  {avatarUrl ? (
    <Image
      src={avatarUrl}
      alt="Profile picture"
      width={36}
      height={36}
      unoptimized
      className="h-full w-full object-cover"
    />
  ) : (
    userName.charAt(0).toUpperCase()
  )}
</span>

                    <span className="min-w-0">
                      <span
                        className={`block max-w-[90px] truncate text-xs font-bold sm:max-w-[150px] sm:text-sm ${
                          isDark ? "text-white" : "text-slate-900"
                        }`}
                      >
                        {userName}
                      </span>
                      <span className="hidden text-xs text-slate-400 sm:block">
                        {department}
                      </span>
                    </span>

                    <span className="text-xs" aria-hidden="true">
                      {accountMenuOpen ? "▲" : "▼"}
                    </span>
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className={`absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border py-2 shadow-xl ${
                        isDark
                          ? "border-slate-700 bg-slate-900"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <Link
                        href="/dashboard/account-information"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className={`block px-4 py-3 text-sm ${
                          isDark
                            ? "text-slate-100 hover:bg-slate-800"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {t("Taarifa za Akaunti", "Account Information")}
                      </Link>

                      <Link
                        href="/dashboard/change-password"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className={`block px-4 py-3 text-sm ${
                          isDark
                            ? "text-slate-100 hover:bg-slate-800"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {t("Badilisha Password", "Change Password")}
                      </Link>

                      <div
                        className={`mx-3 border-t ${
                          isDark ? "border-slate-700" : "border-slate-200"
                        }`}
                      />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className={`block w-full px-4 py-3 text-left text-sm ${
                          isDark
                            ? "text-red-400 hover:bg-slate-800"
                            : "text-red-600 hover:bg-red-50"
                        }`}
                      >
                        {t("Toka kwenye mfumo", "Logout")}
                      </button>
                    </div>
                  )}
                </div>
            </div>
              </div>
          </header>

          <main className="min-w-0 flex-1 p-4 pt-8 sm:p-6 lg:p-8">
            <AnnouncementsTicker />
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}







