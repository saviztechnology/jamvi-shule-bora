"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type PayrollStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Paid";

type SalaryComponent = {
  id: number;
  name: string;
  type: "Allowance" | "Deduction";
  amount: number;
  description: string;
  active: boolean;
};

type StaffSalary = {
  id: string;
  name: string;
  position: string;
  department: string;
  basicSalary: number;
  allowances: SalaryComponent[];
  deductions: SalaryComponent[];
  bank: string;
  accountNumber: string;
  status: "Active" | "Inactive";
};

type PayrollDeduction = {
  id: number;
  staffId: string;
  staffName: string;
  staffPosition: string;
  type: "Loan" | "Salary Advance" | "Other";
  description: string;
  totalAmount: number;
  monthlyAmount: number;
  deductedAmount: number;
  remainingAmount: number;
  startMonth: string;
  periodMonths: number;
  periodsCompleted: number;
  periodsRemaining: number;
  endMonth: string;
  month: string;
  status: "Active" | "Completed" | "Stopped";
};

type PayrollSettings = {
  nssfEnabled: boolean;
  nssfEmployeeRate: number;
  nssfEmployerRate: number;
  nhifEnabled: boolean;
  nhifEmployeeRate: number;
  nhifEmployerRate: number;
  payeEnabled: boolean;
  payeBands: {
    id: number;
    from: number;
    to: number | null;
    rate: number;
  }[];
  effectiveDate: string;
};

type CalculatedStaff = {
  id: string;
  name: string;
  position: string;
  department: string;
  bank: string;
  accountNumber: string;
  basicSalary: number;
  allowances: number;
  grossSalary: number;
  nssfEmployee: number;
  nssfEmployer: number;
  nhifEmployee: number;
  nhifEmployer: number;
  paye: number;
  staffDeductions: number;
  salaryStructureDeductions: number;
  totalDeductions: number;
  netSalary: number;
  employerContributions: number;
  employerCost: number;
};

type PayrollRun = {
  id: string;
  payroll_month: string;
  status: PayrollStatus;
  totals: {
    grossSalary?: number;
    netSalary?: number;
  } | null;
  created_at: string;
  approved_at: string | null;
  paid_at: string | null;
};

const defaultSettings: PayrollSettings = {
  nssfEnabled: true,
  nssfEmployeeRate: 10,
  nssfEmployerRate: 10,
  nhifEnabled: true,
  nhifEmployeeRate: 3,
  nhifEmployerRate: 3,
  payeEnabled: true,
  payeBands: [
    { id: 1, from: 0, to: 270000, rate: 0 },
    { id: 2, from: 270001, to: 520000, rate: 8 },
    { id: 3, from: 520001, to: 760000, rate: 20 },
    { id: 4, from: 760001, to: 1000000, rate: 25 },
    { id: 5, from: 1000001, to: null, rate: 30 },
  ],
  effectiveDate: "2026-10-01",
};

function formatTZS(amount: number) {
  return `TZS ${Math.round(amount).toLocaleString("en-TZ")}`;
}

function calculatePaye(
  taxableIncome: number,
  bands: PayrollSettings["payeBands"]
) {
  if (taxableIncome <= 0 || !bands || bands.length === 0) {
    return 0;
  }

  let tax = 0;

  const sortedBands = [...bands].sort(
    (a, b) => a.from - b.from
  );

  for (const band of sortedBands) {
    const lower = Math.max(Number(band.from) || 0, 0);

    const upper =
      band.to === null
        ? Infinity
        : Number(band.to);

    const rate = (Number(band.rate) || 0) / 100;

    if (taxableIncome <= lower) {
      continue;
    }

    const taxableInBand =
      Math.min(taxableIncome, upper) - lower;

    if (taxableInBand > 0) {
      tax += taxableInBand * rate;
    }

    if (taxableIncome <= upper) {
      break;
    }
  }

  return Math.max(tax, 0);
}

// Convert "October 2026" into a comparable month number.
function getMonthKey(value: string): number | null {
  const months = [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ];

  const parts = value.trim().split(/\s+/);

  if (parts.length !== 2) return null;

  const monthIndex = months.indexOf(
    parts[0].toLowerCase()
  );

  const year = Number(parts[1]);

  if (monthIndex < 0 || !Number.isInteger(year)) {
    return null;
  }

  return year * 12 + monthIndex;
}

// Calculate active loans/advances and fixed Salary Structure deductions separately.
function getStaffDeductions(
  staff: StaffSalary,
  deductions: PayrollDeduction[],
  payrollMonth: string
): {
  loanDeductions: number;
  salaryStructureDeductions: number;
} {
  const targetMonth = getMonthKey(payrollMonth);

  const loanDeductions =
    targetMonth === null
      ? 0
      : deductions
          .filter((deduction) => {
            const startMonth = getMonthKey(deduction.startMonth);
            const endMonth = getMonthKey(deduction.endMonth);

            return (
              deduction.staffId === staff.id &&
              deduction.status === "Active" &&
              Number(deduction.monthlyAmount) > 0 &&
              Number(deduction.remainingAmount) > 0 &&
              startMonth !== null &&
              endMonth !== null &&
              targetMonth >= startMonth &&
              targetMonth <= endMonth
            );
          })
          .reduce((total, deduction) => {
            const monthly = Number(deduction.monthlyAmount) || 0;
            const remaining = Number(deduction.remainingAmount) || 0;
            return total + Math.min(monthly, remaining);
          }, 0);

  const salaryStructureDeductions = (staff.deductions || [])
    .filter(
      (item) =>
        item.active === true &&
        item.type === "Deduction"
    )
    .reduce(
      (total, item) => total + Math.max(Number(item.amount) || 0, 0),
      0
    );

  return {
    loanDeductions,
    salaryStructureDeductions,
  };
}

function calculateStaff(
  staff: StaffSalary,
  deductions: PayrollDeduction[],
  settings: PayrollSettings,
  payrollMonth: string
): CalculatedStaff {
  const totalAllowances = (staff.allowances || [])
    .filter((item) => item.active)
    .reduce(
      (total, item) =>
        total + (Number(item.amount) || 0),
      0
    );

  const grossSalary =
    (Number(staff.basicSalary) || 0) +
    totalAllowances;

  const nssfEmployeeRate = settings.nssfEnabled
    ? Number(settings.nssfEmployeeRate) || 0
    : 0;

  const nssfEmployerRate = settings.nssfEnabled
    ? Number(settings.nssfEmployerRate) || 0
    : 0;

  const nhifEmployeeRate = settings.nhifEnabled
    ? Number(settings.nhifEmployeeRate) || 0
    : 0;

  const nhifEmployerRate = settings.nhifEnabled
    ? Number(settings.nhifEmployerRate) || 0
    : 0;

  const nssfEmployee =
    grossSalary * (nssfEmployeeRate / 100);

  const nssfEmployer =
    grossSalary * (nssfEmployerRate / 100);

  const nhifEmployee =
    grossSalary * (nhifEmployeeRate / 100);

  const nhifEmployer =
    grossSalary * (nhifEmployerRate / 100);

  const taxableIncome = Math.max(
    grossSalary - nssfEmployee - nhifEmployee,
    0
  );

  const paye = settings.payeEnabled
    ? calculatePaye(
        taxableIncome,
        settings.payeBands
      )
    : 0;

  const {
    loanDeductions: staffDeductions,
    salaryStructureDeductions,
  } = getStaffDeductions(staff, deductions, payrollMonth);

  const totalDeductions =
    nssfEmployee +
    nhifEmployee +
    paye +
    staffDeductions +
    salaryStructureDeductions;

  const netSalary = Math.max(
    grossSalary - totalDeductions,
    0
  );

  const employerContributions =
    nssfEmployer + nhifEmployer;

  const employerCost =
    grossSalary + employerContributions;

  return {
    id: staff.id,
    name: staff.name,
    position: staff.position,
    department: staff.department,
    bank: staff.bank,
    accountNumber: staff.accountNumber,
    basicSalary: Number(staff.basicSalary) || 0,
    allowances: totalAllowances,
    grossSalary,
    nssfEmployee,
    nssfEmployer,
    nhifEmployee,
    nhifEmployer,
    paye,
    staffDeductions,
    salaryStructureDeductions,
    totalDeductions,
    netSalary,
    employerContributions,
    employerCost,
  };
}

export default function GeneratePayrollPage() {
  const supabase = useMemo(() => createClient(), []);

  const [payrollMonth, setPayrollMonth] =
    useState("October 2026");

  const [status, setStatus] =
    useState<PayrollStatus>("Draft");

  const [generated, setGenerated] =
    useState(false);

  const [staff, setStaff] =
    useState<StaffSalary[]>([]);

  const [deductions, setDeductions] =
    useState<PayrollDeduction[]>([]);

  const [settings, setSettings] =
    useState<PayrollSettings>(defaultSettings);

  const [schoolId, setSchoolId] =
    useState<string | null>(null);

  const [userRole, setUserRole] =
    useState("");

  const [payrollRuns, setPayrollRuns] =
    useState<PayrollRun[]>([]);

  const [payrollRunsLoading, setPayrollRunsLoading] =
    useState(false);

  const [payingId, setPayingId] =
    useState<string | null>(null);

  const [loaded, setLoaded] =
    useState(false);

  const [saving, setSaving] =
    useState(false);

  const [loadError, setLoadError] =
    useState("");

  // LOAD PAYROLL RECORDS
  async function loadPayrollRuns(currentSchoolId?: string) {
    try {
      setPayrollRunsLoading(true);

      let query = supabase
        .from("payroll_runs")
        .select(
          "id, payroll_month, status, totals, created_at, approved_at, paid_at"
        )
        .order("created_at", { ascending: false });

      if (currentSchoolId) {
        query = query.eq("school_id", currentSchoolId);
      }

      const { data, error } = await query;

      if (error) throw error;

      setPayrollRuns((data || []) as PayrollRun[]);
    } catch (error) {
      console.error("Payroll runs loading error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kupakia payroll records."
      );
    } finally {
      setPayrollRunsLoading(false);
    }
  }

  // LOAD PAYROLL DATA FROM SUPABASE
  useEffect(() => {
    let mounted = true;

    async function loadPayrollData() {
      try {
        setLoaded(false);
        setLoadError("");

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error("Hujalogin kwenye mfumo.");
        }

        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("school_id, role")
            .eq("id", user.id)
            .single();

        if (profileError) throw profileError;

        if (!profile?.school_id) {
          throw new Error(
            "Akaunti yako haijaunganishwa na shule."
          );
        }

        const currentSchoolId = profile.school_id;

        if (!mounted) return;

        setSchoolId(currentSchoolId);
        setUserRole(profile.role || "");

        const [
          staffResult,
          salaryResult,
          deductionsResult,
          settingsResult,
          payrollRunsResult,
        ] = await Promise.all([
          supabase
            .from("staff")
            .select(
              "id, full_name, position, department, status"
            )
            .eq("school_id", currentSchoolId),

          supabase
            .from("salary_structures")
            .select(
              "staff_id, basic_salary, allowances, deductions, bank, account_number, status"
            )
            .eq("school_id", currentSchoolId),

          supabase
            .from("staff_deductions")
            .select(
              "id, staff_id, staff_name, staff_position, deduction_type, description, total_amount, monthly_amount, deducted_amount, remaining_amount, start_month, period_months, periods_completed, periods_remaining, end_month, month, status"
            )
            .eq("school_id", currentSchoolId),

          supabase
            .from("payroll_settings")
            .select(
              "nssf_employee_rate, nssf_employer_rate, nhif_employee_rate, nhif_employer_rate, paye_enabled"
            )
            .eq("school_id", currentSchoolId)
            .maybeSingle(),

          supabase
            .from("payroll_runs")
            .select(
              "id, payroll_month, status, totals, created_at, approved_at, paid_at"
            )
            .eq("school_id", currentSchoolId)
            .order("created_at", { ascending: false }),
        ]);

        if (staffResult.error) throw staffResult.error;
        if (salaryResult.error) throw salaryResult.error;
        if (deductionsResult.error) throw deductionsResult.error;
        if (settingsResult.error) throw settingsResult.error;
        if (payrollRunsResult.error) throw payrollRunsResult.error;

        const salaryByStaffId = new Map(
          (salaryResult.data || []).map((salary) => [
            salary.staff_id,
            salary,
          ])
        );

        const mappedStaff: StaffSalary[] = (
          staffResult.data || []
        )
          .map((person) => {
            const salary = salaryByStaffId.get(person.id);

            if (!salary) return null;

            const allowances = Array.isArray(salary.allowances)
              ? (salary.allowances as SalaryComponent[])
              : [];

            const staffComponents = Array.isArray(salary.deductions)
              ? (salary.deductions as SalaryComponent[])
              : [];

            return {
              id: person.id,
              name: person.full_name || "",
              position: person.position || "",
              department: person.department || "",
              basicSalary: Number(salary.basic_salary) || 0,
              allowances,
              deductions: staffComponents,
              bank: salary.bank || "",
              accountNumber: salary.account_number || "",
              status:
                person.status === "Active" &&
                salary.status === "Active"
                  ? "Active"
                  : "Inactive",
            };
          })
          .filter(
            (person): person is StaffSalary =>
              person !== null
          );

        const mappedDeductions: PayrollDeduction[] = (
          deductionsResult.data || []
        ).map((item) => ({
          id: Number(item.id),
          staffId: item.staff_id,
          staffName: item.staff_name || "",
          staffPosition: item.staff_position || "",
          type:
            item.deduction_type === "Loan" ||
            item.deduction_type === "Salary Advance"
              ? item.deduction_type
              : "Other",
          description: item.description || "",
          totalAmount: Number(item.total_amount) || 0,
          monthlyAmount: Number(item.monthly_amount) || 0,
          deductedAmount: Number(item.deducted_amount) || 0,
          remainingAmount: Number(item.remaining_amount) || 0,
          startMonth: item.start_month || "",
          periodMonths: Number(item.period_months) || 0,
          periodsCompleted: Number(item.periods_completed) || 0,
          periodsRemaining: Number(item.periods_remaining) || 0,
          endMonth: item.end_month || "",
          month: item.month || "",
          status: item.status as
            | "Active"
            | "Completed"
            | "Stopped",
        }));

        const dbSettings = settingsResult.data;

        const mappedSettings: PayrollSettings = dbSettings
          ? {
              ...defaultSettings,
              nssfEmployeeRate:
                Number(dbSettings.nssf_employee_rate) || 0,
              nssfEmployerRate:
                Number(dbSettings.nssf_employer_rate) || 0,
              nhifEmployeeRate:
                Number(dbSettings.nhif_employee_rate) || 0,
              nhifEmployerRate:
                Number(dbSettings.nhif_employer_rate) || 0,
              payeEnabled: dbSettings.paye_enabled,
            }
          : defaultSettings;

        if (!mounted) return;

        setStaff(mappedStaff);
        setDeductions(mappedDeductions);
        setSettings(mappedSettings);
        setPayrollRuns(
          (payrollRunsResult.data || []) as PayrollRun[]
        );
      } catch (error) {
        console.error("Payroll loading error:", error);

        if (mounted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupakia taarifa za payroll."
          );
        }
      } finally {
        if (mounted) {
          setLoaded(true);
        }
      }
    }

    loadPayrollData();

    return () => {
      mounted = false;
    };
  }, [supabase]);

  // CALCULATE PAYROLL FOR SELECTED MONTH
  const calculatedStaff = useMemo(() => {
    return staff
      .filter((item) => item.status === "Active")
      .map((item) =>
        calculateStaff(
          item,
          deductions,
          settings,
          payrollMonth
        )
      );
  }, [
    staff,
    deductions,
    settings,
    payrollMonth,
  ]);

  // CALCULATE PAYROLL TOTALS
  const totals = useMemo(() => {
    return calculatedStaff.reduce(
      (total, item) => ({
        basicSalary:
          total.basicSalary + item.basicSalary,

        allowances:
          total.allowances + item.allowances,

        grossSalary:
          total.grossSalary + item.grossSalary,

        nssfEmployee:
          total.nssfEmployee + item.nssfEmployee,

        nssfEmployer:
          total.nssfEmployer + item.nssfEmployer,

        nhifEmployee:
          total.nhifEmployee + item.nhifEmployee,

        nhifEmployer:
          total.nhifEmployer + item.nhifEmployer,

        paye:
          total.paye + item.paye,

        staffDeductions:
          total.staffDeductions + item.staffDeductions,

        salaryStructureDeductions:
          total.salaryStructureDeductions +
          item.salaryStructureDeductions,

        totalDeductions:
          total.totalDeductions + item.totalDeductions,

        netSalary:
          total.netSalary + item.netSalary,

        employerContributions:
          total.employerContributions +
          item.employerContributions,

        employerCost:
          total.employerCost + item.employerCost,
      }),
      {
        basicSalary: 0,
        allowances: 0,
        grossSalary: 0,
        nssfEmployee: 0,
        nssfEmployer: 0,
        nhifEmployee: 0,
        nhifEmployer: 0,
        paye: 0,
        staffDeductions: 0,
        salaryStructureDeductions: 0,
        totalDeductions: 0,
        netSalary: 0,
        employerContributions: 0,
        employerCost: 0,
      }
    );
  }, [calculatedStaff]);

  // MARK APPROVED PAYROLL AS PAID
  async function markPayrollAsPaid(payrollId: string) {
    const confirmed = window.confirm(
      "Umethibitisha kuwa malipo ya payroll hii yamefanyika?"
    );

    if (!confirmed) return;

    try {
      setPayingId(payrollId);

      const { error } = await supabase.rpc(
        "mark_payroll_paid",
        {
          p_payroll_id: payrollId,
        }
      );

      if (error) throw error;

      await loadPayrollRuns(schoolId || undefined);

      alert("Payroll imebadilishwa kuwa Paid.");
    } catch (error) {
      console.error("Mark payroll paid error:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kubadilisha payroll kuwa Paid."
      );
    } finally {
      setPayingId(null);
    }
  }

  // SAVE PAYROLL TO SUPABASE
  async function savePayrollRecord(
    payrollStatus: PayrollStatus
  ) {
    if (!schoolId) {
      alert(
        "Taarifa za shule hazijapatikana. Tafadhali refresh ukurasa."
      );
      return;
    }

    if (!loaded) {
      alert("Subiri taarifa za payroll zipakie kwanza.");
      return;
    }

    if (calculatedStaff.length === 0) {
      alert(
        "Hakuna staff mwenye Salary Structure hai."
      );
      return;
    }

    try {
      setSaving(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Hujalogin kwenye mfumo.");
      }

      // Drafts may be duplicated while no payroll is Approved/Paid.
      // Only one payroll may be Pending Approval/Approved/Paid.
      const {
        data: existingPayrolls,
        error: checkError,
      } = await supabase
        .from("payroll_runs")
        .select("id, status")
        .eq("school_id", schoolId)
        .eq("payroll_month", payrollMonth)
        .in("status", [
          "Pending Approval",
          "Approved",
          "Paid",
        ]);

      if (checkError) {
        throw checkError;
      }

      const existingApprovedOrPaid = (existingPayrolls || []).find(
        (run) => run.status === "Approved" || run.status === "Paid"
      );

      const existingPending = (existingPayrolls || []).find(
        (run) => run.status === "Pending Approval"
      );

      if (existingApprovedOrPaid) {
        throw new Error(
          `Payroll ya ${payrollMonth} tayari iko ${existingApprovedOrPaid.status}. Hairuhusiwi kuunda payroll nyingine kwa mwezi huu.`
        );
      }

      if (
        payrollStatus === "Pending Approval" &&
        existingPending
      ) {
        throw new Error(
          `Payroll ya ${payrollMonth} tayari ipo Pending Approval. Unaweza kuhifadhi Draft nyingine, lakini huwezi kuwasilisha payroll nyingine.`
        );
      }

      const { error } = await supabase
        .from("payroll_runs")
        .insert({
          school_id: schoolId,
          payroll_month: payrollMonth,
          status: payrollStatus,
          staff: calculatedStaff,
          totals,
          generated_by: user.id,
        });

      if (error) {
        if (error.code === "23505") {
          throw new Error(
            `Payroll ya ${payrollMonth} tayari imewasilishwa au kuidhinishwa.`
          );
        }

        throw error;
      }

      setGenerated(true);
      setStatus(payrollStatus);

      await loadPayrollRuns(schoolId);

      alert(
        payrollStatus === "Draft"
          ? `Payroll ya ${payrollMonth} imehifadhiwa kama Draft.`
          : `Payroll ya ${payrollMonth} imetengenezwa na iko Pending Approval.`
      );
    } catch (error: unknown) {
      // Supabase errors are often plain objects, not JavaScript Error instances.
      // Extract their fields so the real database/RLS error is visible.
      const payrollError = error as {
        message?: string;
        details?: string;
        hint?: string;
        code?: string;
        status?: number | string;
      };

      const errorParts = [
        payrollError?.message,
        payrollError?.details,
        payrollError?.hint,
        payrollError?.code ? `Code: ${payrollError.code}` : "",
        payrollError?.status ? `Status: ${payrollError.status}` : "",
      ].filter(Boolean);

      console.error("Payroll saving error (raw):", error);
      console.error(
        "Payroll saving error (details):",
        JSON.stringify(
          {
            message: payrollError?.message,
            details: payrollError?.details,
            hint: payrollError?.hint,
            code: payrollError?.code,
            status: payrollError?.status,
            keys:
              error && typeof error === "object"
                ? Object.keys(error as Record<string, unknown>)
                : [],
          },
          null,
          2
        )
      );

      alert(
        errorParts.length > 0
          ? errorParts.join("\\n\\n")
          : error instanceof Error
            ? error.message
            : "Imeshindikana kuhifadhi payroll. Fungua browser Console (F12) uangalie Payroll saving error (details)."
      );
    } finally {
      setSaving(false);
    }
  }

  function generatePayroll() {
    return savePayrollRecord("Pending Approval");
  }

  function saveDraft() {
    return savePayrollRecord("Draft");
  }

  function getStatusStyle(payrollStatus: PayrollStatus) {
    switch (payrollStatus) {
      case "Paid":
        return "bg-emerald-100 text-emerald-700";
      case "Approved":
        return "bg-blue-100 text-blue-700";
      case "Pending Approval":
        return "bg-amber-100 text-amber-700";
      default:
        return "bg-slate-100 text-slate-700";
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* HEADER */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-1 text-sm font-medium text-emerald-600">
              Accounts & Finance / Payroll / Generate Payroll
            </div>

            <h1 className="text-3xl font-bold text-slate-900">
              Generate Payroll
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Payroll is calculated automatically from Salary
              Structure, approved deductions and Finance Settings.
            </p>
          </div>

          <Link
            href="/dashboard/accounts/payroll"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            ← Back to Payroll
          </Link>
        </div>

        {/* CONNECTION STATUS */}
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-bold text-emerald-900">
                Payroll Data Connected
              </h2>

              <p className="mt-1 text-sm text-emerald-800">
                Staff, Salary Structure, Payroll Deductions and
                Finance Settings are loaded from Supabase.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-white px-3 py-1.5 text-slate-700">
                👨‍💼 {calculatedStaff.length} Active Staff
              </span>

              <span className="rounded-full bg-white px-3 py-1.5 text-slate-700">
                📋{" "}
                {
                  deductions.filter(
                    (item) => item.status === "Active"
                  ).length
                }{" "}
                Active Deductions
              </span>

              <span className="rounded-full bg-white px-3 py-1.5 text-slate-700">
                ⚙️ Settings Connected
              </span>
            </div>
          </div>
        </section>

        {/* LOADING */}
        {!loaded && (
          <section className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Inapakia taarifa za wafanyakazi na mishahara kutoka
            Supabase...
          </section>
        )}

        {/* ERROR */}
        {loadError && (
          <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <strong>Payroll loading error:</strong> {loadError}
          </section>
        )}

        {/* EMPTY STAFF */}
        {loaded &&
          !loadError &&
          calculatedStaff.length === 0 && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
              <h2 className="font-bold text-amber-900">
                No Active Staff Found
              </h2>

              <p className="mt-1 text-sm text-amber-800">
                Hakuna staff mwenye Salary Structure hai.
                Hakikisha wafanyakazi na salary profiles zao
                wamehifadhiwa na wako Active.
              </p>

              <Link
                href="/dashboard/accounts/payroll/salary-structure"
                className="mt-4 inline-flex rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
              >
                Open Salary Structure
              </Link>
            </section>
          )}

        {/* PAYROLL PERIOD */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid gap-5 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Payroll Month
              </label>

              <select
                value={payrollMonth}
                onChange={(e) => {
                  setPayrollMonth(e.target.value);
                  setGenerated(false);
                  setStatus("Draft");
                }}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-emerald-500"
              >
                <option>October 2026</option>
                <option>November 2026</option>
                <option>December 2026</option>
                <option>January 2027</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Staff
              </label>

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
                {calculatedStaff.length} Active Staff
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Payroll Status
              </label>

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyle(status)}`}
                >
                  {status}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* PAYROLL PAYMENT STATUS */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Payroll Payment Status
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Angalia payroll zilizoidhinishwa na kurekodi malipo.
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadPayrollRuns(schoolId || undefined)}
              disabled={payrollRunsLoading}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {payrollRunsLoading ? "Loading..." : "Refresh Status"}
            </button>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Payroll Month</th>
                  <th className="px-4 py-3">Net Payroll</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment Date</th>
                  <th className="px-4 py-3">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {payrollRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="px-4 py-4 font-semibold text-slate-900">
                      {run.payroll_month}
                    </td>

                    <td className="px-4 py-4 text-slate-700">
                      {formatTZS(
                        Number(run.totals?.netSalary) || 0
                      )}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyle(run.status)}`}
                      >
                        {run.status}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-slate-600">
                      {run.paid_at
                        ? new Date(run.paid_at).toLocaleString("en-TZ")
                        : "—"}
                    </td>

                    <td className="px-4 py-4">
                      {userRole === "accountant" &&
                        run.status === "Approved" && (
                          <button
                            type="button"
                            onClick={() =>
                              markPayrollAsPaid(run.id)
                            }
                            disabled={payingId === run.id}
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {payingId === run.id
                              ? "Processing..."
                              : "Mark as Paid"}
                          </button>
                        )}

                      {run.status === "Paid" && (
                        <span className="text-xs font-semibold text-emerald-700">
                          Payment Completed
                        </span>
                      )}

                      {run.status === "Pending Approval" && (
                        <span className="text-xs text-amber-700">
                          Awaiting Director
                        </span>
                      )}

                      {run.status === "Draft" && (
                        <span className="text-xs text-slate-500">
                          Draft
                        </span>
                      )}

                      {run.status === "Approved" &&
                        userRole !== "accountant" && (
                          <span className="text-xs text-blue-700">
                            Approved
                          </span>
                        )}
                    </td>
                  </tr>
                ))}

                {payrollRuns.length === 0 &&
                  !payrollRunsLoading && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        Hakuna payroll records zilizopatikana.
                      </td>
                    </tr>
                  )}
              </tbody>
            </table>
          </div>
        </section>

        {/* SUMMARY */}
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Gross Salary
            </p>

            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatTZS(totals.grossSalary)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              NSSF Employee
            </p>

            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatTZS(totals.nssfEmployee)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              NHIF / Health
            </p>

            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatTZS(totals.nhifEmployee)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              PAYE
            </p>

            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatTZS(totals.paye)}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
            <p className="text-sm text-emerald-700">
              Net Payroll
            </p>

            <p className="mt-2 text-2xl font-bold text-emerald-800">
              {formatTZS(totals.netSalary)}
            </p>
          </div>
        </section>

        {/* STAFF PAYROLL */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900">
              {payrollMonth} Payroll
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Each staff member is calculated from the connected
              salary and deduction records.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-4">Staff</th>
                  <th className="px-6 py-4">Basic</th>
                  <th className="px-6 py-4">Allowances</th>
                  <th className="px-6 py-4">Gross</th>
                  <th className="px-6 py-4">NSSF</th>
                  <th className="px-6 py-4">NHIF</th>
                  <th className="px-6 py-4">PAYE</th>
                  <th className="px-6 py-4">Loans / Advances</th>
                  <th className="px-6 py-4">Salary Structure Deduction</th>
                  <th className="px-6 py-4">Net Salary</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {calculatedStaff.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">
                        {item.name}
                      </div>

                      <div className="text-xs text-slate-500">
                        {item.position} · {item.department}
                      </div>
                    </td>

                    <td className="px-6 py-4 font-medium text-slate-700">
                      {formatTZS(item.basicSalary)}
                    </td>

                    <td className="px-6 py-4 font-medium text-slate-700">
                      {formatTZS(item.allowances)}
                    </td>

                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {formatTZS(item.grossSalary)}
                    </td>

                    <td className="px-6 py-4 font-medium text-slate-700">
                      {formatTZS(item.nssfEmployee)}
                    </td>

                    <td className="px-6 py-4 font-medium text-slate-700">
                      {formatTZS(item.nhifEmployee)}
                    </td>

                    <td className="px-6 py-4 font-medium text-slate-700">
                      {formatTZS(item.paye)}
                    </td>

                    <td className="px-6 py-4 font-medium text-amber-700">
                      {formatTZS(item.staffDeductions)}
                    </td>

                    <td className="px-6 py-4 font-medium text-amber-700">
                      {formatTZS(item.salaryStructureDeductions)}
                    </td>

                    <td className="px-6 py-4 font-bold text-emerald-700">
                      {formatTZS(item.netSalary)}
                    </td>
                  </tr>
                ))}

                {calculatedStaff.length === 0 && loaded && (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-6 py-8 text-center text-slate-500"
                    >
                      Hakuna staff wa kuonyesha.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* DEDUCTION BREAKDOWN */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Employee Deductions
            </h2>

            <div className="mt-5 space-y-3">
              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">
                  NSSF
                </span>

                <span className="font-semibold text-slate-900">
                  {formatTZS(totals.nssfEmployee)}
                </span>
              </div>

              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">
                  NHIF / Health Insurance
                </span>

                <span className="font-semibold text-slate-900">
                  {formatTZS(totals.nhifEmployee)}
                </span>
              </div>

              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">
                  PAYE
                </span>

                <span className="font-semibold text-slate-900">
                  {formatTZS(totals.paye)}
                </span>
              </div>

              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">
                  Staff Loans / Advances / Other
                </span>

                <span className="font-semibold text-amber-700">
                  {formatTZS(totals.staffDeductions)}
                </span>
              </div>

              <div className="flex justify-between border-b border-slate-100 pb-3">
                <span className="text-sm text-slate-600">
                  Salary Structure Deductions
                </span>

                <span className="font-semibold text-amber-700">
                  {formatTZS(totals.salaryStructureDeductions)}
                </span>
              </div>

              <div className="flex justify-between pt-2">
                <span className="font-bold text-slate-900">
                  Total Employee Deductions
                </span>

                <span className="font-bold text-red-600">
                  {formatTZS(totals.totalDeductions)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
            <h2 className="text-lg font-bold text-emerald-900">
              Employer Cost
            </h2>

            <div className="mt-5 space-y-3">
              <div className="flex justify-between border-b border-emerald-100 pb-3">
                <span className="text-sm text-emerald-800">
                  Gross Payroll
                </span>

                <span className="font-semibold text-emerald-900">
                  {formatTZS(totals.grossSalary)}
                </span>
              </div>

              <div className="flex justify-between border-b border-emerald-100 pb-3">
                <span className="text-sm text-emerald-800">
                  Employer NSSF
                </span>

                <span className="font-semibold text-emerald-900">
                  {formatTZS(totals.nssfEmployer)}
                </span>
              </div>

              <div className="flex justify-between border-b border-emerald-100 pb-3">
                <span className="text-sm text-emerald-800">
                  Employer NHIF / Health
                </span>

                <span className="font-semibold text-emerald-900">
                  {formatTZS(totals.nhifEmployer)}
                </span>
              </div>

              <div className="flex justify-between pt-2">
                <span className="font-bold text-emerald-900">
                  Total Employer Cost
                </span>

                <span className="font-bold text-emerald-700">
                  {formatTZS(totals.employerCost)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* WORKFLOW */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Payroll Workflow
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Payroll must be reviewed and approved before payment.
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-5">
            {[
              ["1", "Draft"],
              ["2", "Calculated"],
              ["3", "Reviewed"],
              ["4", "Approved"],
              ["5", "Paid"],
            ].map(([number, label], index) => (
              <div
                key={label}
                className={`rounded-2xl border p-4 ${
                  index === 0
                    ? "border-emerald-200 bg-emerald-50"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-slate-700 shadow-sm">
                    {number}
                  </div>

                  <span className="text-sm font-semibold text-slate-800">
                    {label}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ACTIONS */}
        <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="font-bold text-slate-900">
              Ready to process {payrollMonth} payroll?
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Generate payroll to move it to Pending Approval.
              The Director reviews and approves it. The Accountant
              then records payment after funds have been paid.
            </p>

            {generated && (
              <p className="mt-2 text-sm font-semibold text-emerald-600">
                ✓ Payroll prepared successfully. Status: {status}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={saveDraft}
              disabled={saving || !loaded || !!loadError}
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Draft"}
            </button>

            <button
              type="button"
              onClick={generatePayroll}
              disabled={saving || !loaded || !!loadError}
              className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : "Generate Payroll"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}