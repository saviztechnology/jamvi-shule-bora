"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PayrollStatus = "Draft" | "Pending Approval" | "Approved" | "Paid" | string;

type PayrollStaff = {
  id?: string;
  name?: string;
  position?: string;
  department?: string;
  bank?: string;
  accountNumber?: string;
  basicSalary?: number | string;
  allowances?: number | string;
  grossSalary?: number | string;
  nssfEmployee?: number | string;
  nhifEmployee?: number | string;
  paye?: number | string;
  staffDeductions?: number | string;
  totalDeductions?: number | string;
  netSalary?: number | string;
};

type PayrollRun = {
  id: string;
  payroll_month: string;
  status: PayrollStatus;
  staff: PayrollStaff[] | null;
  totals: Record<string, unknown> | null;
  created_at?: string;
  approved_at?: string | null;
  paid_at?: string | null;
};

type PayslipRow = {
  key: string;
  payrollId: string;
  payrollMonth: string;
  status: string;
  staff: PayrollStaff;
};

const money = (value: unknown) => {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const amount = (value: unknown) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });

export default function PayslipsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<PayslipRow[]>([]);
  const [months, setMonths] = useState<string[]>([]);
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadPayslips() {
      setLoading(true);
      setError("");
      setMessage("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) {
          throw new Error("Tafadhali ingia kwenye mfumo ili kuona payslips.");
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;
        if (!profile?.school_id) {
          throw new Error("Akaunti hii haijaunganishwa na shule. Wasiliana na msimamizi.");
        }

        const { data: payrollRuns, error: payrollError } = await supabase
          .from("payroll_runs")
          .select(
            "id, payroll_month, status, staff, totals, created_at, approved_at, paid_at"
          )
          .eq("school_id", profile.school_id)
          .in("status", ["Approved", "Paid"])
          .order("created_at", { ascending: false });

        if (payrollError) throw payrollError;

        const nextRows: PayslipRow[] = [];

        (payrollRuns as PayrollRun[] | null)?.forEach((run) => {
          const staffList = Array.isArray(run.staff) ? run.staff : [];

          staffList.forEach((staff, index) => {
            nextRows.push({
              key: `${run.id}-${staff.id ?? index}`,
              payrollId: run.id,
              payrollMonth: run.payroll_month,
              status: run.status,
              staff,
            });
          });
        });

        const uniqueMonths = Array.from(
          new Set(nextRows.map((row) => row.payrollMonth))
        );

        if (active) {
          setRows(nextRows);
          setMonths(uniqueMonths);
          setSelectedMonth((current) =>
            current !== "all" && uniqueMonths.includes(current) ? current : "all"
          );

          if (nextRows.length === 0) {
            setMessage(
              "Hakuna payslip zilizopo bado. Payslips huonekana baada ya payroll kuidhinishwa (Approved) au kulipwa (Paid)."
            );
          }
        }
      } catch (caught) {
        const err = caught as {
          message?: string;
          details?: string;
          hint?: string;
        };
        if (active) {
          setError(
            [err.message, err.details, err.hint].filter(Boolean).join(" — ") ||
              "Imeshindikana kupakia payslips."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPayslips();

    return () => {
      active = false;
    };
  }, [supabase]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();

    return rows.filter((row) => {
      const matchesMonth =
        selectedMonth === "all" || row.payrollMonth === selectedMonth;
      const matchesSearch =
        !term ||
        String(row.staff.name ?? "").toLowerCase().includes(term) ||
        String(row.staff.id ?? "").toLowerCase().includes(term) ||
        String(row.staff.position ?? "").toLowerCase().includes(term) ||
        String(row.staff.department ?? "").toLowerCase().includes(term);

      return matchesMonth && matchesSearch;
    });
  }, [rows, selectedMonth, search]);

  const totalNet = useMemo(
    () => filteredRows.reduce((sum, row) => sum + amount(row.staff.netSalary), 0),
    [filteredRows]
  );

  function printPayslip(row: PayslipRow) {
    const staff = row.staff;
    const gross = amount(staff.grossSalary);
    const totalDeductions = amount(staff.totalDeductions);
    const net = amount(staff.netSalary);
    const printWindow = window.open("", "_blank");

    if (!printWindow) {
      setMessage("Ruhusu pop-up kwenye browser ili kuchapisha payslip.");
      return;
    }

    const deductionRows = [
      ["NSSF (Employee)", staff.nssfEmployee],
      ["NHIF (Employee)", staff.nhifEmployee],
      ["PAYE", staff.paye],
      ["Staff loans / other deductions", staff.staffDeductions],
    ]
      .filter(([, value]) => amount(value) > 0)
      .map(
        ([label, value]) =>
          `<tr><td>${escapeHtml(label)}</td><td>${money(value)}</td></tr>`
      )
      .join("");

    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Payslip - ${escapeHtml(staff.name)}</title>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; padding: 32px; color: #111827; }
            h1 { color: #047857; margin-bottom: 4px; }
            .muted { color: #64748b; }
            table { width: 100%; border-collapse: collapse; margin-top: 24px; }
            td, th { padding: 12px; border: 1px solid #d1d5db; text-align: left; }
            td:last-child, th:last-child { text-align: right; }
            .net { font-size: 21px; font-weight: bold; margin-top: 24px; }
            .status { display: inline-block; padding: 5px 10px; border: 1px solid #94a3b8; border-radius: 6px; }
          </style>
        </head>
        <body>
          <h1>Jamvi Shule Bora</h1>
          <h2>Employee Payslip</h2>
          <p><strong>Employee:</strong> ${escapeHtml(staff.name)}</p>
          <p><strong>Staff ID:</strong> ${escapeHtml(staff.id)}</p>
          <p><strong>Position:</strong> ${escapeHtml(staff.position)}</p>
          <p><strong>Department:</strong> ${escapeHtml(staff.department)}</p>
          <p><strong>Pay month:</strong> ${escapeHtml(row.payrollMonth)}</p>
          <p><strong>Payroll status:</strong> <span class="status">${escapeHtml(row.status)}</span></p>
          <table>
            <tr><th>Description</th><th>Amount (TZS)</th></tr>
            <tr><td>Basic salary</td><td>${money(staff.basicSalary)}</td></tr>
            <tr><td>Allowances</td><td>${money(staff.allowances)}</td></tr>
            <tr><td>Gross salary</td><td>${money(gross)}</td></tr>
            ${deductionRows}
            <tr><td><strong>Total deductions</strong></td><td><strong>${money(totalDeductions)}</strong></td></tr>
          </table>
          <p class="net">Net salary: ${money(net)}</p>
          <p class="muted">Generated from the approved payroll record in Jamvi Shule Bora.</p>
          <script>window.onload = () => window.print();<\/script>
        </body>
      </html>
    `);

    printWindow.document.close();
  }

  return (
    <main className="space-y-6 p-4 md:p-8">
      <div>
        <a
          href="/dashboard/accounts/payroll"
          className="text-sm font-semibold text-emerald-700 hover:underline"
        >
          ← Back to Payroll
        </a>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">Payslips</h1>
        <p className="mt-2 text-slate-600">
          Payslips zinazotokana na payroll halisi iliyoidhinishwa au kulipwa.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5">
          <p className="text-sm text-slate-500">Payslips listed</p>
          <p className="mt-2 text-2xl font-bold">{filteredRows.length}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5">
          <p className="text-sm text-slate-500">Net payroll total</p>
          <p className="mt-2 text-xl font-bold">{money(totalNet)}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5">
          <p className="text-sm text-slate-500">Selected month</p>
          <p className="mt-2 text-2xl font-bold">
            {selectedMonth === "all" ? "All months" : selectedMonth}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border bg-white p-5 md:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium">
            Chagua mwezi wa payroll
            <select
              className="rounded-lg border p-3"
              value={selectedMonth}
              onChange={(event) => setSelectedMonth(event.target.value)}
            >
              <option value="all">Miezi yote</option>
              {months.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-2 text-sm font-medium">
            Tafuta mfanyakazi
            <input
              className="rounded-lg border p-3"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Jina, staff ID, nafasi au idara"
            />
          </label>
        </div>
      </section>

      {loading && (
        <div className="rounded-xl border bg-white p-5 text-sm text-slate-600">
          Inapakia payslips kutoka Supabase...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {message && !loading && (
        <div className="rounded-xl border bg-slate-50 p-4 text-sm text-slate-700">
          {message}
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="border-b p-5">
          <h2 className="text-xl font-bold">Payslip records</h2>
          <p className="mt-1 text-sm text-slate-500">
            Data hizi zinasomwa moja kwa moja kutoka payroll_runs; hakuna sample
            records wala payslip za kuingiza kwa mkono.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-4">Employee</th>
                <th className="p-4">Month</th>
                <th className="p-4">Status</th>
                <th className="p-4">Basic salary</th>
                <th className="p-4">Gross salary</th>
                <th className="p-4">Deductions</th>
                <th className="p-4">Net salary</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {!loading && filteredRows.length === 0 ? (
                <tr>
                  <td className="p-6 text-center text-slate-500" colSpan={8}>
                    Hakuna payslip inayolingana na utafutaji huu.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.key} className="border-t">
                    <td className="p-4">
                      <p className="font-semibold">
                        {row.staff.name || "Jina halipo"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {row.staff.id || "Staff ID haipo"}
                      </p>
                    </td>
                    <td className="p-4">{row.payrollMonth}</td>
                    <td className="p-4">
                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-800">
                        {row.status}
                      </span>
                    </td>
                    <td className="p-4">{money(row.staff.basicSalary)}</td>
                    <td className="p-4">{money(row.staff.grossSalary)}</td>
                    <td className="p-4">{money(row.staff.totalDeductions)}</td>
                    <td className="p-4 font-semibold">
                      {money(row.staff.netSalary)}
                    </td>
                    <td className="p-4">
                      <button
                        type="button"
                        onClick={() => printPayslip(row)}
                        className="rounded-lg border border-emerald-700 px-3 py-2 font-semibold text-emerald-800 hover:bg-emerald-50"
                      >
                        Print
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
