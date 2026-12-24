
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type SalaryComponent = {
  id: string | number;
  name: string;
  type: "Allowance" | "Deduction";
  amount: number;
  description: string;
  active: boolean;
};

type PayrollStaffRecord = {
  id: string | number;
  full_name: string | null;
  position: string | null;
  department: string | null;
  status: string | null;
};

type PayrollSalaryRecord = {
  id: string | number;
  staff_id: string | number;
  basic_salary: number | string | null;
  allowances: unknown;
  deductions: unknown;
  bank: string | null;
  account_number: string | null;
  status: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type StaffPayrollRow = {
  id: string;
  staffId: string;
  name: string;
  position: string;
  department: string;
  basicSalary: number;
  allowances: SalaryComponent[];
  deductions: SalaryComponent[];
  bank: string;
  accountNumber: string;
  status: "Active" | "Inactive";
  totalAllowances: number;
  grossSalary: number;
  nssfEmployee: number;
  nhifEmployee: number;
  paye: number;
  staffDeductions: number;
  totalDeductions: number;
  netSalary: number;
};

type PayrollSettings = {
  nssfEmployeeRate: number;
  nhifEmployeeRate: number;
  payeEnabled: boolean;
};

type PayrollDataStatus = {
  staff: number;
  salaryRecords: number;
  payrollRecords: number;
};

function formatTZS(amount: number) {
  return `TZS ${amount.toLocaleString("en-TZ", {
    maximumFractionDigits: 2,
  })}`;
}

function asComponents(value: unknown): SalaryComponent[] {
  if (!Array.isArray(value)) return [];

  return value.filter(isRecord).map((item, index) => ({
    id:
      typeof item.id === "string" || typeof item.id === "number"
        ? item.id
        : `component-${index}`,
    name: String(item.name ?? item.type ?? "Component"),
    type: item.type === "Deduction" ? "Deduction" : "Allowance",
    amount: Number(item.amount ?? item.monthlyAmount ?? 0),
    description: String(item.description ?? ""),
    active: item.active !== false && item.status !== "Inactive",
  }));
}

function calculatePaye(taxableIncome: number) {
  if (taxableIncome <= 270000) return 0;
  if (taxableIncome <= 520000) return (taxableIncome - 270000) * 0.08;

  if (taxableIncome <= 760000) {
    return 250000 * 0.08 + (taxableIncome - 520000) * 0.2;
  }

  if (taxableIncome <= 1000000) {
    return (
      250000 * 0.08 +
      240000 * 0.2 +
      (taxableIncome - 760000) * 0.25
    );
  }

  return (
    250000 * 0.08 +
    240000 * 0.2 +
    240000 * 0.25 +
    (taxableIncome - 1000000) * 0.3
  );
}

export default function PayrollDashboardPage() {
  const { t } = useLanguage();
  const supabase = useMemo(() => createClient(), []);

  const [staff, setStaff] = useState<StaffPayrollRow[]>([]);
  const [userRole, setUserRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [dataStatus, setDataStatus] = useState<PayrollDataStatus>({
    staff: 0,
    salaryRecords: 0,
    payrollRecords: 0,
  });

  const loadPayroll = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("Tafadhali ingia kwenye mfumo kwanza.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", authData.user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error("Akaunti hii haina school_id ya shule.");
      }

      const role = String(profile.role ?? "");
      setUserRole(role);

      const [staffResult, salaryResult, settingsResult] = await Promise.all([
        supabase
          .from("staff")
          .select("id, full_name, position, department, status")
          .eq("school_id", profile.school_id),

        supabase
          .from("salary_structures")
          .select(
            "id, school_id, staff_id, basic_salary, allowances, deductions, bank, account_number, status"
          )
          .eq("school_id", profile.school_id),

        supabase
          .from("payroll_settings")
          .select("nssf_employee_rate, nhif_employee_rate, paye_enabled")
          .eq("school_id", profile.school_id)
          .maybeSingle(),
      ]);

      if (staffResult.error) throw staffResult.error;
      if (salaryResult.error) throw salaryResult.error;
      if (settingsResult.error) throw settingsResult.error;

      const settings: PayrollSettings = {
        nssfEmployeeRate: Number(
          settingsResult.data?.nssf_employee_rate ?? 10
        ),
        nhifEmployeeRate: Number(
          settingsResult.data?.nhif_employee_rate ?? 3
        ),
        payeEnabled: settingsResult.data?.paye_enabled ?? true,
      };

      const staffRows = (staffResult.data ?? []) as PayrollStaffRecord[];
      const salaryRows = (salaryResult.data ?? []) as PayrollSalaryRecord[];

      const payrollRows: StaffPayrollRow[] = salaryRows.flatMap(
        (salary) => {
          const employee = staffRows.find(
            (person) =>
              String(person.id) === String(salary.staff_id)
          );

          if (!employee) return [];

          const allowances = asComponents(salary.allowances);
          const deductions = asComponents(salary.deductions);

          const basicSalary = Number(salary.basic_salary ?? 0);

          const totalAllowances = allowances
            .filter(
              (item) =>
                item.active && item.type === "Allowance"
            )
            .reduce((sum, item) => sum + item.amount, 0);

          const grossSalary = basicSalary + totalAllowances;

          const nssfEmployee =
            grossSalary *
            (Math.max(settings.nssfEmployeeRate, 0) / 100);

          const nhifEmployee =
            grossSalary *
            (Math.max(settings.nhifEmployeeRate, 0) / 100);

          const paye = settings.payeEnabled
            ? calculatePaye(
                Math.max(
                  grossSalary - nssfEmployee - nhifEmployee,
                  0
                )
              )
            : 0;

          const staffDeductions = deductions
            .filter((item) => item.active)
            .reduce((sum, item) => sum + item.amount, 0);

          const totalDeductions =
            nssfEmployee +
            nhifEmployee +
            paye +
            staffDeductions;

          return [
            {
              id: String(salary.id),
              staffId: String(employee.id),
              name: employee.full_name ?? "",
              position: employee.position ?? "",
              department: employee.department ?? "",
              basicSalary,
              allowances,
              deductions,
              bank: salary.bank ?? "â€”",
              accountNumber: salary.account_number ?? "",

              status:
                salary.status === "Inactive" ||
                employee.status === "Inactive"
                  ? "Inactive"
                  : "Active",

              totalAllowances,
              grossSalary,
              nssfEmployee,
              nhifEmployee,
              paye,
              staffDeductions,
              totalDeductions,
              netSalary: Math.max(
                grossSalary - totalDeductions,
                0
              ),
            },
          ];
        }
      );

      setStaff(payrollRows);

      setDataStatus({
        staff: staffRows.length,
        salaryRecords: salaryRows.length,
        payrollRecords: payrollRows.length,
      });
    } catch (error) {
      console.error("Failed to load payroll dashboard:", error);

      setLoadError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kupakia taarifa za mishahara."
      );

      setStaff([]);

      setDataStatus({
        staff: 0,
        salaryRecords: 0,
        payrollRecords: 0,
      });
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPayroll());
  }, [loadPayroll]);

  const activeStaff = useMemo(
    () => staff.filter((person) => person.status === "Active"),
    [staff]
  );

  const totals = useMemo(
    () =>
      activeStaff.reduce(
        (sum, person) => ({
          basic: sum.basic + person.basicSalary,
          gross: sum.gross + person.grossSalary,
          deductions: sum.deductions + person.totalDeductions,
          net: sum.net + person.netSalary,
        }),
        {
          basic: 0,
          gross: 0,
          deductions: 0,
          net: 0,
        }
      ),
    [activeStaff]
  );

  const summary = [
    {
      title: t("Jumla ya Wafanyakazi", "Total Staff"),
      value: String(activeStaff.length),
      description: t(
        "Wafanyakazi walio kazini",
        "Active employees"
      ),
      icon: "ðŸ‘¥",
    },
    {
      title: t(
        "Jumla ya Mshahara Kabla ya Makato",
        "Gross Payroll"
      ),
      value: formatTZS(totals.gross),
      description: t("Kabla ya makato", "Before deductions"),
      icon: "ðŸ’°",
    },
    {
      title: t("Makato", "Deductions"),
      value: formatTZS(totals.deductions),
      description: t("Jumla ya makato", "Total deductions"),
      icon: "âž–",
    },
    {
      title: t("Mishahara Halisi", "Net Payroll"),
      value: formatTZS(totals.net),
      description: t("Kiasi cha kulipwa", "Amount to be paid"),
      icon: "ðŸ§¾",
    },
  ];

  const workflow = [
    [
      "1",
      t("Rasimu", "Draft"),
      t("Tengeneza orodha ya mishahara", "Create payroll"),
    ],
    [
      "2",
      t("Imehesabiwa", "Calculated"),
      t("Hesabu mishahara", "Calculate salaries"),
    ],
    [
      "3",
      t("Imekaguliwa", "Reviewed"),
      t("Ukaguzi wa mhasibu", "Accountant review"),
    ],
    [
      "4",
      t("Imeidhinishwa", "Approved"),
      t("Idhini ya mkurugenzi", "Director approval"),
    ],
    [
      "5",
      t("Imelipwa", "Paid"),
      t("Malipo kupitia benki", "Bank payment"),
    ],
  ];

  const payrollActions = [
    {
      href: "/dashboard/accounts/payroll/staff",
      icon: "ðŸ‘¥",
      title: t("Taarifa za Wafanyakazi", "Staff Accounts"),
      description: t(
        "Simamia taarifa za mishahara",
        "Manage salary profiles"
      ),
    },
    {
      href: "/dashboard/accounts/payroll/salary-structure",
      icon: "ðŸ’°",
      title: t("Muundo wa Mishahara", "Salary Structure"),
      description: t(
        "Mishahara ya msingi na posho",
        "Basic salary and allowances"
      ),
    },
    {
      href: "/dashboard/accounts/payroll/deductions",
      icon: "âž–",
      title: t("Makato", "Deductions"),
      description: t(
        "Mikopo, malipo ya awali na makato",
        "Loans, advances and deductions"
      ),
    },
    {
      href: "/dashboard/accounts/payroll/payslips",
      icon: "ðŸ§¾",
      title: t("Hati za Mshahara", "Payslips"),
      description: t(
        "Tengeneza na simamia hati za mishahara",
        "Generate and manage payslips"
      ),
    },
  ];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
            {t("Uhasibu na Fedha", "Accounts & Finance")}
          </p>

          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            {t("Mishahara", "Payroll")}
          </h1>

          <p className="mt-2 text-slate-500">
            {t(
              "Simamia mishahara ya wafanyakazi, posho, makato, idhini na malipo.",
              "Manage staff salaries, allowances, deductions, approvals and payments."
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/accounts"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            {t("â† Rudi kwenye Uhasibu", "â† Back to Accounts")}
          </Link>

          {userRole === "accountant" && (
            <Link
              href="/dashboard/accounts/payroll/generate"
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              {t("Tengeneza Mishahara", "Generate Payroll")} â†’
            </Link>
          )}

          {userRole === "director" && (
            <Link
              href="/dashboard/accounts/payroll/review"
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              {t(
                "Kagua na Kuidhinisha Mishahara",
                "Review & Approve Payroll"
              )} â†’
            </Link>
          )}
        </div>
      </div>

      {/* Loading Error */}
      {loadError ? (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <p className="font-semibold">
            {t(
              "Imeshindikana kupakia taarifa za Payroll.",
              "Could not load payroll data."
            )}
          </p>

          <p className="mt-1">{loadError}</p>

          <button
            type="button"
            onClick={() => void loadPayroll()}
            className="mt-3 rounded-lg bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800"
          >
            {t("Jaribu tena", "Retry")}
          </button>
        </section>
      ) : null}

      {/* Payroll Data Status */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t(
                "Hali ya Taarifa za Payroll",
                "Payroll Data Status"
              )}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Taarifa zilizopatikana kutoka kwenye database ya shule.",
                "Records retrieved from the school's database."
              )}
            </p>
          </div>

          <span
            className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${
              loading
                ? "bg-amber-100 text-amber-700"
                : loadError
                  ? "bg-red-100 text-red-700"
                  : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {loading
              ? t("Inapakia...", "Loading...")
              : loadError
                ? t("Kuna tatizo", "Load issue")
                : t("Imeunganishwa", "Connected")}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              label: t("Wafanyakazi", "Staff"),
              value: dataStatus.staff,
              icon: "ðŸ‘¥",
            },
            {
              label: t("Salary Records", "Salary Records"),
              value: dataStatus.salaryRecords,
              icon: "ðŸ’°",
            },
            {
              label: t("Payroll Records", "Payroll Records"),
              value: dataStatus.payrollRecords,
              icon: "ðŸ§¾",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center gap-4 rounded-xl border border-slate-100 bg-slate-50 p-4"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-xl shadow-sm">
                {item.icon}
              </div>

              <div>
                <p className="text-sm text-slate-500">{item.label}</p>
                <p className="text-2xl font-bold text-slate-900">
                  {loading ? "â€¦" : item.value}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Payroll Summary */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Muhtasari wa Mishahara", "Payroll Summary")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Muhtasari wa fedha za mishahara ya sasa",
              "Financial summary for the current payroll"
            )}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summary.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {item.title}
                  </p>

                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {loading ? "â€¦" : item.value}
                  </p>

                  <p className="mt-2 text-xs text-slate-400">
                    {item.description}
                  </p>
                </div>

                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-xl">
                  {item.icon}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Payroll Workflow */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            {t("Mtiririko wa Mishahara", "Payroll Workflow")}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Mishahara hupitia hatua hizi kabla wafanyakazi hawajalipwa.",
              "Payroll moves through these stages before staff are paid."
            )}
          </p>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-5">
          {workflow.map(([number, title, description], index) => (
            <div key={number} className="relative">
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
                  {number}
                </div>

                <h3 className="mt-3 font-bold text-slate-900">
                  {title}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {description}
                </p>
              </div>

              {index < 4 && (
                <div className="absolute right-[-14px] top-1/2 hidden text-slate-300 md:block">
                  â†’
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Staff Payroll Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-6 md:flex-row md:items-center">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {t("Mishahara ya Wafanyakazi", "Staff Payroll")}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Taarifa halisi za mishahara kutoka kwenye mfumo",
                "Live salary information from the system"
              )}
            </p>
          </div>

          {userRole === "accountant" && (
            <Link
              href="/dashboard/accounts/payroll/staff"
              className="text-sm font-semibold text-emerald-600 hover:text-emerald-700"
            >
              {t(
                "Simamia Taarifa za Wafanyakazi",
                "Manage Staff Accounts"
              )} â†’
            </Link>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead className="bg-slate-50">
              <tr>
                {[
                  t("Mfanyakazi", "Staff"),
                  t("Cheo", "Position"),
                  t("Mshahara wa Msingi", "Basic Salary"),
                  t("Jumla Kabla ya Makato", "Gross"),
                  t("Makato", "Deductions"),
                  t("Mshahara Halisi", "Net Salary"),
                  t("Benki", "Bank"),
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-6 py-4 text-xs font-bold uppercase tracking-wide text-slate-500"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {staff.map((person) => (
                <tr key={person.id} className="hover:bg-slate-50">
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-slate-900">
                      {person.name}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {person.department}
                    </p>
                  </td>

                  <td className="px-6 py-4 text-sm text-slate-600">
                    {person.position}
                  </td>

                  <td className="px-6 py-4 text-sm text-slate-700">
                    {formatTZS(person.basicSalary)}
                  </td>

                  <td className="px-6 py-4 text-sm font-semibold text-slate-900">
                    {formatTZS(person.grossSalary)}
                  </td>

                  <td className="px-6 py-4 text-sm text-red-600">
                    {formatTZS(person.totalDeductions)}
                  </td>

                  <td className="px-6 py-4 text-sm font-bold text-emerald-700">
                    {formatTZS(person.netSalary)}
                  </td>

                  <td className="px-6 py-4 text-sm font-semibold text-slate-700">
                    {person.bank}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {t(
                "Inapakia taarifa za mishaharaâ€¦",
                "Loading payroll dataâ€¦"
              )}
            </p>
          ) : !loadError && staff.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">
              {t(
                "Hakuna salary profiles zilizopatikana. Ongeza taarifa kwenye Salary Structure.",
                "No salary profiles found. Add records in Salary Structure."
              )}
            </p>
          ) : null}
        </div>
      </section>

      {/* Payroll Actions: Accountant only */}
      {userRole === "accountant" && (
        <section>
          <div className="mb-4">
            <h2 className="text-lg font-bold text-slate-900">
              {t("Vitendo vya Mishahara", "Payroll Actions")}
            </h2>

            <p className="text-sm text-slate-500">
              {t(
                "Simamia hatua mbalimbali za mishahara",
                "Manage the payroll process"
              )}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {payrollActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
              >
                <div className="text-2xl">{action.icon}</div>

                <h3 className="mt-3 font-bold text-slate-900">
                  {action.title}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {action.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

