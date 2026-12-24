
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type StaffRow = {
  id: string;
  employee_number: string;
  full_name: string;
  position: string | null;
  department: string | null;
  employment_type: string | null;
  status: string | null;
};

type SalaryRow = {
  id: string;
  staff_id: string;
  basic_salary: number | string | null;
  allowances: unknown;
  deductions: unknown;
  bank: string | null;
  account_number: string | null;
  status: string | null;
  created_at?: string;
};

type StaffSalaryView = {
  id: string;
  staffId: string;
  employeeNumber: string;
  name: string;
  position: string;
  department: string;
  employment: string;
  basic: number;
  bank: string;
  account: string;
  allowances: number;
  deductions: number;
  net: number;
  status: "Active" | "Inactive";
  hasSalaryProfile: boolean;
};

function totalComponents(value: unknown): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (Array.isArray(value)) {
    return value.reduce<number>((total, item: unknown) => {
      if (!item || typeof item !== "object") return total;

      const component = item as Record<string, unknown>;

      if (
        component.active === false ||
        component.status === "Inactive"
      ) {
        return total;
      }

      const amount = Number(
        component.amount ?? component.monthlyAmount ?? 0
      );

      return total + (Number.isFinite(amount) ? amount : 0);
    }, 0);
  }

  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).reduce<number>(
      (total, item) => {
        if (typeof item === "number" || typeof item === "string") {
          const amount = Number(item);
          return total + (Number.isFinite(amount) ? amount : 0);
        }

        if (item && typeof item === "object") {
          const component = item as Record<string, unknown>;

          if (
            component.active === false ||
            component.status === "Inactive"
          ) {
            return total;
          }

          const amount = Number(
            component.amount ?? component.monthlyAmount ?? 0
          );

          return total + (Number.isFinite(amount) ? amount : 0);
        }

        return total;
      },
      0
    );
  }

  return 0;
}

function formatMoney(amount: number) {
  return `TZS ${amount.toLocaleString("en-TZ", {
    maximumFractionDigits: 2,
  })}`;
}

export default function StaffSalaryAccountsPage() {
  const { t } = useLanguage();
  const supabase = useMemo(() => createClient(), []);

  const [staff, setStaff] = useState<StaffSalaryView[]>([]);
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All Departments");
  const [status, setStatus] = useState("All Status");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error(
          t(
            "Hujaingia kwenye mfumo. Ingia tena.",
            "Please sign in again."
          )
        );
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error(
          t(
            "Akaunti hii haina shule iliyounganishwa. Hakikisha umeingia kwa akaunti ya shule.",
            "This account is not assigned to a school. Please sign in with a school account."
          )
        );
      }

      const [staffResult, salaryResult] = await Promise.all([
        supabase
          .from("staff")
          .select(
            "id, employee_number, full_name, position, department, employment_type, status"
          )
          .eq("school_id", profile.school_id)
          .order("full_name", { ascending: true }),

        supabase
          .from("salary_structures")
          .select(
            "id, staff_id, basic_salary, allowances, deductions, bank, account_number, status, created_at"
          )
          .eq("school_id", profile.school_id)
          .order("created_at", { ascending: false }),
      ]);

      if (staffResult.error) throw staffResult.error;
      if (salaryResult.error) throw salaryResult.error;

      const staffRows = (staffResult.data ?? []) as StaffRow[];
      const salaryRows = (salaryResult.data ?? []) as SalaryRow[];

      const mapped: StaffSalaryView[] = staffRows.map((person) => {
        // Salary rows are ordered newest first.
        const salary = salaryRows.find(
          (row) => String(row.staff_id) === String(person.id)
        );

        const basic = Number(salary?.basic_salary ?? 0);
        const allowances = totalComponents(salary?.allowances);
        const deductions = totalComponents(salary?.deductions);

        const active =
          person.status?.toLowerCase() !== "inactive" &&
          salary?.status?.toLowerCase() !== "inactive";

        return {
          id: salary?.id ?? person.id,
          staffId: person.id,
          employeeNumber: person.employee_number ?? "",
          name: person.full_name ?? "",
          position: person.position ?? "",
          department: person.department ?? "",
          employment: person.employment_type ?? "",
          basic: Number.isFinite(basic) ? basic : 0,
          bank: salary?.bank ?? "",
          account: salary?.account_number ?? "",
          allowances,
          deductions,
          net: basic + allowances - deductions,
          status: active ? "Active" : "Inactive",
          hasSalaryProfile: Boolean(salary),
        };
      });

      setStaff(mapped);
    } catch (error) {
      console.error("Failed to load staff salary accounts:", error);

      setLoadError(
        error instanceof Error
          ? error.message
          : t(
              "Imeshindikana kupakia taarifa za wafanyakazi.",
              "Failed to load staff information."
            )
      );

      setStaff([]);
    } finally {
      setLoading(false);
    }
  }, [supabase, t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadStaff());
  }, [loadStaff]);

  const departmentLabels: Record<string, string> = {
    Academic: t("Taaluma", "Academic"),
    Finance: t("Fedha", "Finance"),
    Administration: t("Utawala", "Administration"),
    ICT: t("TEHAMA", "ICT"),
    "Human Resources": t("Rasilimali Watu", "Human Resources"),
  };

  const filteredStaff = staff.filter((person) => {
    const query = search.toLowerCase().trim();

    const matchesSearch =
      person.name.toLowerCase().includes(query) ||
      person.employeeNumber.toLowerCase().includes(query) ||
      person.position.toLowerCase().includes(query) ||
      person.department.toLowerCase().includes(query);

    const matchesDepartment =
      department === "All Departments" ||
      person.department === department;

    const matchesStatus =
      status === "All Status" || person.status === status;

    return matchesSearch && matchesDepartment && matchesStatus;
  });

  const activeCount = staff.filter(
    (person) => person.status === "Active"
  ).length;

  const bankCount = staff.filter(
    (person) =>
      Boolean(person.bank.trim()) &&
      Boolean(person.account.trim())
  ).length;

  const missingCount = staff.filter(
    (person) =>
      !person.hasSalaryProfile ||
      person.basic <= 0 ||
      !person.bank.trim() ||
      !person.account.trim()
  ).length;

  const positionLabel = (position: string) => {
    if (position === "Teacher") return t("Mwalimu", "Teacher");
    if (position === "Accountant") return t("Mhasibu", "Accountant");
    if (position === "Secretary") return t("Katibu", "Secretary");

    return position || t("Haijawekwa", "Not set");
  };

  const cards = [
    {
      title: t("Jumla ya Wafanyakazi", "Total Staff"),
      value: loading ? "â€”" : String(staff.length),
      description: t(
        "Wafanyakazi waliopo kwenye mfumo",
        "Staff records in the system"
      ),
      color: "text-slate-900",
    },
    {
      title: t("Walio Kazini", "Active"),
      value: loading ? "â€”" : String(activeCount),
      description: t("Wafanyakazi walio hai", "Active staff"),
      color: "text-emerald-600",
    },
    {
      title: t("Wenye Taarifa za Benki", "With Bank Details"),
      value: loading ? "â€”" : String(bankCount),
      description: t(
        "Wenye benki na namba ya akaunti",
        "Bank and account number available"
      ),
      color: "text-blue-600",
    },
    {
      title: t("Taarifa Zilizokosekana", "Missing Details"),
      value: loading ? "â€”" : String(missingCount),
      description: t(
        "Zinahitaji kukamilishwa",
        "Need to be completed"
      ),
      color: "text-amber-600",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            {t("Mishahara", "Payroll")}
          </p>

          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            {t(
              "Taarifa za Mishahara ya Wafanyakazi",
              "Staff Salary Accounts"
            )}
          </h1>

          <p className="mt-2 text-slate-500">
            {t(
              "Simamia taarifa za mishahara, akaunti za benki, posho na makato ya wafanyakazi.",
              "Manage staff salary information, bank details, allowances and deductions."
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadStaff()}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading
              ? t("Inapakia...", "Loading...")
              : t("Onyesha Upya", "Refresh")}
          </button>

          <Link
            href="/dashboard/accounts/payroll/staff/add"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            + {t("Ongeza Mfanyakazi", "Add Staff")}
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-semibold">
            {t("Imeshindikana kupakia data.", "Could not load data.")}
          </p>

          <p className="mt-1 break-words">{loadError}</p>

          <button
            type="button"
            onClick={() => void loadStaff()}
            className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 font-semibold hover:bg-red-100"
          >
            {t("Jaribu tena", "Try again")}
          </button>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm font-medium text-slate-500">
              {item.title}
            </p>

            <p className={`mt-2 text-3xl font-bold ${item.color}`}>
              {item.value}
            </p>

            <p className="mt-1 text-xs text-slate-400">
              {item.description}
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              {t("Tafuta Mfanyakazi", "Search Staff")}
            </label>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t(
                "Tafuta jina, namba au cheo...",
                "Search name, employee number or position..."
              )}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              {t("Idara", "Department")}
            </label>

            <select
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="All Departments">
                {t("Idara Zote", "All Departments")}
              </option>
              <option value="Academic">{t("Taaluma", "Academic")}</option>
              <option value="Finance">{t("Fedha", "Finance")}</option>
              <option value="Administration">
                {t("Utawala", "Administration")}
              </option>
              <option value="ICT">{t("TEHAMA", "ICT")}</option>
              <option value="Human Resources">
                {t("Rasilimali Watu", "Human Resources")}
              </option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              {t("Hali ya Ajira", "Status")}
            </label>

            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="All Status">
                {t("Hali Zote", "All Status")}
              </option>
              <option value="Active">{t("Yupo Kazini", "Active")}</option>
              <option value="Inactive">
                {t("Hayupo Kazini", "Inactive")}
              </option>
            </select>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-5">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Akaunti za Mishahara", "Salary Accounts")}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Taarifa hizi zinasomwa moja kwa moja kutoka kwenye hifadhidata ya shule.",
              "These records are loaded directly from the school's database."
            )}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            {t("Wafanyakazi walioonyeshwa:", "Staff displayed:")}{" "}
            {filteredStaff.length}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50">
              <tr>
                {[
                  t("Mfanyakazi", "Staff"),
                  t("Cheo / Idara", "Position / Department"),
                  t("Mshahara wa Msingi", "Basic Salary"),
                  t("Benki", "Bank"),
                  t("Posho", "Allowances"),
                  t("Makato", "Deductions"),
                  t("Mshahara Halisi", "Net Salary"),
                  t("Hali", "Status"),
                  t("Vitendo", "Actions"),
                ].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap px-5 py-4 font-bold text-slate-700"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredStaff.map((person) => (
                <tr
                  key={person.staffId}
                  className="transition hover:bg-slate-50"
                >
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-900">
                      {person.name}
                    </p>

                    <p className="text-xs text-slate-400">
                      {t("Namba:", "Employee No:")}{" "}
                      {person.employeeNumber || "â€”"}
                    </p>
                  </td>

                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-700">
                      {positionLabel(person.position)}
                    </p>

                    <p className="text-xs text-slate-400">
                      {departmentLabels[person.department] ??
                        (person.department ||
                          t("Haijawekwa", "Not set"))}
                    </p>
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 font-semibold text-slate-700">
                    {formatMoney(person.basic)}
                  </td>

                  <td className="px-5 py-4">
                    <p className="font-semibold text-slate-700">
                      {person.bank || "â€”"}
                    </p>

                    <p className="text-xs text-slate-400">
                      {person.account ||
                        t("Hakuna akaunti", "No account")}
                    </p>
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-emerald-600">
                    + {formatMoney(person.allowances)}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-rose-600">
                    - {formatMoney(person.deductions)}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 font-bold text-slate-900">
                    {formatMoney(person.net)}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${
                        person.status === "Active"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {person.status === "Active"
                        ? t("Yupo Kazini", "Active")
                        : t("Hayupo Kazini", "Inactive")}
                    </span>

                    {!person.hasSalaryProfile && (
                      <p className="mt-1 text-xs text-amber-600">
                        {t(
                          "Bado hana salary profile",
                          "No salary profile"
                        )}
                      </p>
                    )}
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/dashboard/accounts/payroll/staff/${person.staffId}`}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                      >
                        {t("Angalia", "View")}
                      </Link>

                      <Link
                        href={`/dashboard/accounts/payroll/staff/${person.staffId}/edit`}
                        className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700"
                      >
                        {t("Hariri", "Edit")}
                      </Link>
                    </div>

                    {!person.hasSalaryProfile && (
                      <Link
                        href="/dashboard/accounts/payroll/salary-structure"
                        className="mt-2 inline-block text-xs font-semibold text-amber-700 hover:underline"
                      >
                        {t("Weka mshahara", "Set salary")}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}

              {!loading && filteredStaff.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    {loadError
                      ? t(
                          "Data hazijapakiwa. Angalia ujumbe wa kosa hapo juu.",
                          "Data did not load. Check the error above."
                        )
                      : t(
                          "Hakuna mfanyakazi aliyepatikana.",
                          "No staff found."
                        )}
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    {t(
                      "Inapakia taarifa za wafanyakazi...",
                      "Loading staff records..."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-6">
        <h2 className="text-lg font-bold text-emerald-900">
          {t(
            "Taarifa za Malipo ya Benki",
            "Bank Payment Information"
          )}
        </h2>

        <p className="mt-2 max-w-3xl text-sm leading-6 text-emerald-800">
          {t(
            "Taarifa za akaunti za benki zitatumika kuandaa orodha ya malipo ya mishahara ya kila mwezi. Mhasibu ataweza kupakua au kutoa taarifa hizo na kuziingiza mwenyewe kwenye mfumo wa benki wa shule kupitia intaneti.",
            "Bank account details stored here will be used to prepare the monthly payroll bank payment schedule. The accountant can export the payment information and upload it manually through the school's internet banking system."
          )}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            {t("Mshahara wa Msingi", "Basic Salary")}
          </p>
          <p className="mt-2 text-xl font-bold text-slate-900">
            {t("Mshahara Mkuu", "Main Salary")}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Mshahara wa msingi wa kila mwezi",
              "Base monthly salary"
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            {t("Posho", "Allowances")}
          </p>
          <p className="mt-2 text-xl font-bold text-emerald-600">
            {t("+ Nyongeza", "+ Additions")}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Usafiri, nyumba, saa za ziada na nyinginezo",
              "Transport, housing, overtime and others"
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold text-slate-500">
            {t("Makato", "Deductions")}
          </p>
          <p className="mt-2 text-xl font-bold text-rose-600">
            {t("- Punguzo", "- Reductions")}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {t(
              "Kodi, mikopo, malipo ya awali na mengineyo",
              "Tax, loans, advances and others"
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
