
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Staff = {
  id: string;
  employee_number: string;
  full_name: string;
  gender: string | null;
  department: string | null;
  position: string | null;
  phone: string | null;
  status: string;
  employment_type: string;
  date_joined: string;
};

type SalaryComponent = {
  id: string | number;
  name: string;
  type: "Allowance" | "Deduction";
  amount: number;
  description: string;
  active: boolean;
};

type Salary = {
  id: string;
  basic_salary: number;
  allowances: SalaryComponent[];
  deductions: SalaryComponent[];
  bank: string;
  account_number: string;
  status: string;
  created_at: string;
};

function normalizeComponents(value: unknown): SalaryComponent[] {
  if (!Array.isArray(value)) return [];

  return value.map((item, index) => ({
    id: item?.id ?? index,
    name: String(item?.name ?? ""),
    type: item?.type === "Deduction" ? "Deduction" : "Allowance",
    amount: Number(item?.amount ?? 0),
    description: String(item?.description ?? ""),
    active: item?.active !== false,
  }));
}

function totalComponents(items: SalaryComponent[]) {
  return items.reduce(
    (total, item) =>
      total + (item.active ? Number(item.amount || 0) : 0),
    0
  );
}

function formatMoney(value: number) {
  return `TZS ${Number(value || 0).toLocaleString("en-TZ")}`;
}

function formatDate(value: string) {
  if (!value) return "â€”";
  return new Date(value).toLocaleDateString("en-GB");
}

export default function StaffDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const staffId = String(params.id);

  const [staff, setStaff] = useState<Staff | null>(null);
  const [salary, setSalary] = useState<Salary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", user.id)
        .single();

      if (profileError || !profile?.school_id) {
        throw new Error("Imeshindikana kupata taarifa za shule yako.");
      }

      const { data: staffData, error: staffError } = await supabase
        .from("staff")
        .select(
          "id, employee_number, full_name, gender, department, position, phone, status, employment_type, date_joined"
        )
        .eq("id", staffId)
        .eq("school_id", profile.school_id)
        .single();

      if (staffError || !staffData) {
        throw new Error("Mfanyakazi huyu hapatikani kwenye shule yako.");
      }

      setStaff(staffData as Staff);

      const { data: salaryData, error: salaryError } = await supabase
        .from("salary_structures")
        .select(
          "id, basic_salary, allowances, deductions, bank, account_number, status, created_at"
        )
        .eq("staff_id", staffId)
        .eq("school_id", profile.school_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (salaryError) {
        throw new Error(salaryError.message);
      }

      if (salaryData) {
        setSalary({
          ...salaryData,
          basic_salary: Number(salaryData.basic_salary || 0),
          allowances: normalizeComponents(salaryData.allowances),
          deductions: normalizeComponents(salaryData.deductions),
        } as Salary);
      } else {
        setSalary(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia taarifa za mfanyakazi."
      );
    } finally {
      setLoading(false);
    }
  }, [staffId, router]);

  useEffect(() => {
    void Promise.resolve().then(() => loadStaff());
  }, [loadStaff]);

  if (loading) {
    return (
      <div className="p-6 text-sm text-slate-600">
        Inapakia taarifa za mfanyakazi...
      </div>
    );
  }

  if (error || !staff) {
    return (
      <div className="space-y-4 p-6">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error || "Mfanyakazi hapatikani."}
        </div>
        <Link
          href="/dashboard/accounts/payroll/staff"
          className="inline-block rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Staff List
        </Link>
      </div>
    );
  }

  const allowances = salary?.allowances ?? [];
  const deductions = salary?.deductions ?? [];
  const totalAllowances = totalComponents(allowances);
  const totalDeductions = totalComponents(deductions);
  const grossSalary = (salary?.basic_salary ?? 0) + totalAllowances;
  const netSalary = grossSalary - totalDeductions;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/dashboard/accounts/payroll/staff"
            className="text-sm font-medium text-emerald-700 hover:underline"
          >
            â† Back to Staff List
          </Link>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Staff Details
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Taarifa za mfanyakazi na akaunti yake ya mshahara.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/dashboard/accounts/payroll/staff/${staff.id}/edit`}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Edit Staff
          </Link>
          <Link
            href="/dashboard/accounts/payroll/salary-structure"
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Salary Structure
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {staff.full_name}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Employee No: {staff.employee_number}
            </p>
          </div>
          <span
            className={`h-fit rounded-full px-3 py-1 text-xs font-bold ${
              staff.status === "Active"
                ? "bg-emerald-100 text-emerald-700"
                : "bg-rose-100 text-rose-700"
            }`}
          >
            {staff.status}
          </span>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Info label="Position" value={staff.position} />
          <Info label="Department" value={staff.department} />
          <Info label="Gender" value={staff.gender} />
          <Info label="Phone" value={staff.phone} />
          <Info label="Employment Type" value={staff.employment_type} />
          <Info label="Date Joined" value={formatDate(staff.date_joined)} />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Salary Account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Taarifa za mshahara na malipo ya benki.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              salary
                ? salary.status === "Active"
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {salary ? salary.status : "No Salary Profile"}
          </span>
        </div>

        {salary ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SalaryCard label="Basic Salary" value={formatMoney(salary.basic_salary)} />
              <SalaryCard label="Allowances" value={formatMoney(totalAllowances)} />
              <SalaryCard label="Gross Salary" value={formatMoney(grossSalary)} />
              <SalaryCard label="Deductions" value={formatMoney(totalDeductions)} />
            </div>

            <div className="mt-4 rounded-xl bg-emerald-600 p-5 text-white">
              <p className="text-sm text-emerald-100">Net Salary</p>
              <p className="mt-1 text-2xl font-bold">
                {formatMoney(netSalary)}
              </p>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Info label="Bank" value={salary.bank} />
              <Info label="Account Number" value={salary.account_number} />
            </div>

            <div className="mt-7 grid gap-6 lg:grid-cols-2">
              <ComponentList
                title="Allowances"
                items={allowances}
                color="emerald"
              />
              <ComponentList
                title="Deductions"
                items={deductions}
                color="rose"
              />
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="font-semibold text-slate-800">
              Hakuna Salary Account
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Mfanyakazi huyu bado hana taarifa za mshahara zilizohifadhiwa.
            </p>
            <Link
              href="/dashboard/accounts/payroll/salary-structure"
              className="mt-4 inline-block rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Create Salary Structure
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-slate-800">
        {value || "â€”"}
      </p>
    </div>
  );
}

function SalaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-2 text-lg font-bold text-slate-900">{value}</p>
    </div>
  );
}

function ComponentList({
  title,
  items,
  color,
}: {
  title: string;
  items: SalaryComponent[];
  color: "emerald" | "rose";
}) {
  const activeItems = items.filter((item) => item.active);
  const headingColor =
    color === "emerald" ? "text-emerald-700" : "text-rose-700";

  return (
    <div>
      <h3 className={`mb-3 font-bold ${headingColor}`}>{title}</h3>
      {activeItems.length === 0 ? (
        <p className="text-sm text-slate-500">Hakuna taarifa.</p>
      ) : (
        <div className="space-y-2">
          {activeItems.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-3"
            >
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {item.name}
                </p>
                {item.description && (
                  <p className="mt-1 text-xs text-slate-500">
                    {item.description}
                  </p>
                )}
              </div>
              <p className="whitespace-nowrap text-sm font-semibold text-slate-800">
                {formatMoney(item.amount)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
