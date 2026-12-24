
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type PayrollStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Paid";

type PayrollStaff = {
  id: number;
  name: string;
  position?: string;
  department?: string;
  bank?: string;
  accountNumber?: string;
  basicSalary?: number;
  allowances?: number;
  grossSalary?: number;
  nssfEmployee?: number;
  nhifEmployee?: number;
  paye?: number;
  staffDeductions?: number;
  totalDeductions?: number;
  netSalary?: number;
};

type PayrollTotals = {
  staffCount?: number;
  basicSalary?: number;
  allowances?: number;
  grossSalary?: number;
  nssfEmployee?: number;
  nssfEmployer?: number;
  nhifEmployee?: number;
  nhifEmployer?: number;
  paye?: number;
  staffDeductions?: number;
  totalDeductions?: number;
  netSalary?: number;
  employerContributions?: number;
  employerCost?: number;
};

type PayrollRun = {
  id: string;
  school_id: string;
  payroll_month: string;
  status: PayrollStatus;
  staff: PayrollStaff[];
  totals: PayrollTotals;
  generated_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  paid_by: string | null;
  paid_at: string | null;
  created_at: string;
};

type AuditLog = {
  id: string;
  school_id: string;
  record_table: string;
  record_id: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  amendment_reason: string | null;
  changed_by: string | null;
  changed_at: string;
};

type ProfileName = {
  id: string;
  full_name: string | null;
};

function formatTZS(amount: number | undefined | null) {
  return `TZS ${(Number(amount) || 0).toLocaleString("en-TZ")}`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return "Haijawekwa";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Haijulikani";
  return date.toLocaleString("en-TZ");
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    Draft: "bg-slate-100 text-slate-700",
    "Pending Approval": "bg-amber-100 text-amber-700",
    Approved: "bg-emerald-100 text-emerald-700",
    Paid: "bg-blue-100 text-blue-700",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
        styles[status] || "bg-slate-100 text-slate-700"
      }`}
    >
      {status}
    </span>
  );
}

function auditValue(value: unknown): string {
  if (value === null || value === undefined) return "â€”";

  if (Array.isArray(value)) {
    return `${value.length} records`;
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

function changedFields(log: AuditLog) {
  const oldData = log.old_data || {};
  const newData = log.new_data || {};

  const keys = Array.from(
    new Set([...Object.keys(oldData), ...Object.keys(newData)])
  );

  return keys
    .filter((key) => {
      if (key === "updated_at") return false;

      return (
        JSON.stringify(oldData[key] ?? null) !==
        JSON.stringify(newData[key] ?? null)
      );
    })
    .map((key) => ({
      key,
      oldValue: auditValue(oldData[key]),
      newValue: auditValue(newData[key]),
    }));
}

export default function PayrollReviewPage() {
  const supabase = createClient();

  const [payrolls, setPayrolls] = useState<PayrollRun[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState("");

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [profileNames, setProfileNames] = useState<
    Record<string, string>
  >({});
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");

  const loadPayrolls = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Tafadhali ingia tena kwenye mfumo.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        throw new Error("Profile ya mtumiaji haijapatikana.");
      }

      setRole(profile.role);

      if (
        !["director", "admin", "accountant"].includes(profile.role) ||
        !profile.school_id
      ) {
        setPayrolls([]);
        throw new Error(
          "Huna ruhusa ya kuona Payroll za shule hii."
        );
      }

      const { data, error: payrollError } = await supabase
        .from("payroll_runs")
        .select(
          "id, school_id, payroll_month, status, staff, totals, generated_by, approved_by, approved_at, paid_by, paid_at, created_at"
        )
        .eq("school_id", profile.school_id)
        .order("created_at", { ascending: false });

      if (payrollError) {
        throw payrollError;
      }

      const records = (data || []) as unknown as PayrollRun[];
      setPayrolls(records);

      setSelectedId((current) => {
        if (current && records.some((item) => item.id === current)) {
          return current;
        }
        return records[0]?.id || null;
      });
    } catch (err) {
      console.error("Payroll review loading error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia taarifa za Payroll."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPayrolls());
  }, [loadPayrolls]);

  const selectedPayroll =
    payrolls.find((item) => item.id === selectedId) || null;

  const canApprove =
    role === "director" &&
    selectedPayroll?.status === "Pending Approval";

  const loadAuditHistory = useCallback(async () => {
    if (!selectedPayroll) {
      setAuditLogs([]);
      setProfileNames({});
      return;
    }

    setAuditLoading(true);
    setAuditError("");

    try {
      const { data, error: auditQueryError } = await supabase
        .from("finance_audit_logs")
        .select(
          "id, school_id, record_table, record_id, action, old_data, new_data, amendment_reason, changed_by, changed_at"
        )
        .eq("school_id", selectedPayroll.school_id)
        .eq("record_table", "payroll_runs")
        .eq("record_id", selectedPayroll.id)
        .order("changed_at", { ascending: false });

      if (auditQueryError) {
        throw auditQueryError;
      }

      const logs = (data || []) as AuditLog[];
      setAuditLogs(logs);

      const actorIds = Array.from(
        new Set(
          [
            selectedPayroll.generated_by,
            selectedPayroll.approved_by,
            selectedPayroll.paid_by,
            ...logs.map((log) => log.changed_by),
          ].filter((id): id is string => Boolean(id))
        )
      );

      if (actorIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("school_id", selectedPayroll.school_id)
          .in("id", actorIds);

        if (profilesError) {
          throw profilesError;
        }

        const names: Record<string, string> = {};

        ((profiles || []) as ProfileName[]).forEach((profile) => {
          names[profile.id] = profile.full_name || "Mtumiaji";
        });

        setProfileNames(names);
      } else {
        setProfileNames({});
      }
    } catch (err) {
      console.error("Payroll audit loading error:", err);
      setAuditError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia historia ya Payroll."
      );
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  }, [selectedPayroll, supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAuditHistory());
  }, [loadAuditHistory]);

  function actorName(id: string | null) {
    if (!id) return "Haijawekwa";
    return profileNames[id] || "Mtumiaji";
  }

  async function approvePayroll() {
    if (!selectedPayroll || !canApprove || approving) return;

    const confirmed = window.confirm(
      `Unathibitisha kuidhinisha Payroll ya ${selectedPayroll.payroll_month}?`
    );

    if (!confirmed) return;

    setApproving(true);
    setError("");

    try {
      const { error: approvalError } = await supabase.rpc(
        "approve_payroll",
        {
          p_payroll_id: selectedPayroll.id,
        }
      );

      if (approvalError) {
        throw approvalError;
      }

      alert(
        `Payroll ya ${selectedPayroll.payroll_month} imeidhinishwa kikamilifu.`
      );

      await loadPayrolls();
    } catch (err) {
      console.error("Payroll approval error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kuidhinisha Payroll."
      );
    } finally {
      setApproving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="rounded-2xl bg-white px-6 py-5 shadow-sm">
          Inapakia taarifa za Payroll...
        </div>
      </div>
    );
  }

  if (error && payrolls.length === 0) {
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-4xl rounded-2xl bg-white p-8 shadow-sm">
          <Link
            href="/dashboard/accounts/payroll"
            className="text-sm font-semibold text-emerald-700"
          >
            â† Back to Payroll
          </Link>

          <h1 className="mt-6 text-2xl font-bold text-slate-900">
            Payroll Review
          </h1>

          <p className="mt-3 text-sm text-red-600">{error}</p>

          <button
            type="button"
            onClick={() => void loadPayrolls()}
            className="mt-5 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white"
          >
            Jaribu tena
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <Link
              href="/dashboard/accounts/payroll"
              className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
            >
              â† Back to Payroll
            </Link>

            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Payroll Review
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Payroll za shule yako. Unaweza kuona taarifa na historia ya kila Payroll.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadPayrolls()}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </header>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {payrolls.length === 0 ? (
          <section className="rounded-3xl bg-white p-10 text-center shadow-sm">
            <div className="text-5xl">ðŸ“­</div>
            <h2 className="mt-4 text-2xl font-bold text-slate-900">
              No Payroll Found
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Hakuna Payroll iliyotengenezwa kwa sasa.
            </p>
          </section>
        ) : (
          <>
            <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="border-b border-slate-100 p-5">
                <h2 className="font-bold text-slate-900">
                  Payroll Records ({payrolls.length})
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-left">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">
                        Payroll Month
                      </th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">
                        Staff
                      </th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">
                        Net Payroll
                      </th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">
                        Status
                      </th>
                      <th className="px-5 py-4 text-xs font-bold uppercase text-slate-500">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {payrolls.map((item) => (
                      <tr
                        key={item.id}
                        className={
                          selectedId === item.id
                            ? "bg-emerald-50"
                            : "hover:bg-slate-50"
                        }
                      >
                        <td className="px-5 py-4 font-semibold text-slate-900">
                          {item.payroll_month}
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-700">
                          {item.totals?.staffCount ?? item.staff?.length ?? 0}
                        </td>
                        <td className="px-5 py-4 text-sm font-semibold text-slate-900">
                          {formatTZS(item.totals?.netSalary)}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => setSelectedId(item.id)}
                            className="text-sm font-bold text-emerald-700 hover:text-emerald-900"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {selectedPayroll && (
              <>
                <section className="rounded-3xl bg-white p-6 shadow-sm">
                  <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                        Selected Payroll
                      </p>
                      <h2 className="mt-1 text-2xl font-bold text-slate-900">
                        {selectedPayroll.payroll_month}
                      </h2>
                      <p className="mt-2 text-sm text-slate-500">
                        Imetengenezwa: {formatDate(selectedPayroll.created_at)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <StatusBadge status={selectedPayroll.status} />

                      {canApprove && (
                        <button
                          type="button"
                          onClick={approvePayroll}
                          disabled={approving}
                          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {approving ? "Approving..." : "âœ“ Approve Payroll"}
                        </button>
                      )}
                    </div>
                  </div>

                  {role === "admin" && (
                    <p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">
                      Admin access: View only. Huna ruhusa ya kuidhinisha Payroll.
                    </p>
                  )}

                  {role === "accountant" && (
                    <p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">
                      Accountant access: Unaweza kuona taarifa na historia ya Payroll.
                    </p>
                  )}

                  {selectedPayroll.status === "Approved" && (
                    <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
                      âœ“ Payroll imeidhinishwa.
                      {selectedPayroll.approved_at
                        ? ` Tarehe: ${formatDate(selectedPayroll.approved_at)}`
                        : ""}
                    </p>
                  )}

                  {selectedPayroll.status === "Pending Approval" &&
                    role === "director" && (
                      <p className="mt-4 text-sm text-amber-700">
                        Tafadhali kagua taarifa zote kabla ya kuidhinisha.
                      </p>
                    )}
                </section>

                <section className="rounded-3xl bg-white p-6 shadow-sm">
                  <h2 className="text-lg font-bold text-slate-900">
                    Payroll Approval & Payment History
                  </h2>

                  <div className="mt-5 grid gap-4 md:grid-cols-3">
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <p className="text-xs font-bold uppercase text-slate-500">
                        Generated By
                      </p>
                      <p className="mt-2 font-semibold text-slate-900">
                        {actorName(selectedPayroll.generated_by)}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDate(selectedPayroll.created_at)}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-slate-50 p-4">
                      <p className="text-xs font-bold uppercase text-slate-500">
                        Approved By
                      </p>
                      <p className="mt-2 font-semibold text-slate-900">
                        {actorName(selectedPayroll.approved_by)}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDate(selectedPayroll.approved_at)}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-slate-50 p-4">
                      <p className="text-xs font-bold uppercase text-slate-500">
                        Paid By
                      </p>
                      <p className="mt-2 font-semibold text-slate-900">
                        {actorName(selectedPayroll.paid_by)}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {formatDate(selectedPayroll.paid_at)}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="rounded-3xl bg-white p-6 shadow-sm">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Audit Trail
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        Historia ya mabadiliko ya Payroll hii.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void loadAuditHistory()}
                      disabled={auditLoading}
                      className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {auditLoading ? "Inapakia..." : "Refresh History"}
                    </button>
                  </div>

                  {auditError && (
                    <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                      {auditError}
                    </p>
                  )}

                  {auditLoading ? (
                    <p className="mt-5 text-sm text-slate-500">
                      Inapakia audit history...
                    </p>
                  ) : auditLogs.length === 0 ? (
                    <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                      Hakuna audit history iliyopatikana kwa Payroll hii.
                    </p>
                  ) : (
                    <div className="mt-5 space-y-4">
                      {auditLogs.map((log) => {
                        const fields = changedFields(log);

                        return (
                          <article
                            key={log.id}
                            className="rounded-2xl border border-slate-200 p-4"
                          >
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                              <div>
                                <span className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                                  {log.action}
                                </span>
                                <p className="mt-2 text-sm font-semibold text-slate-900">
                                  {actorName(log.changed_by)}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {formatDate(log.changed_at)}
                                </p>
                              </div>
                            </div>

                            {log.amendment_reason && (
                              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                                Sababu: {log.amendment_reason}
                              </p>
                            )}

                            {log.action === "UPDATE" && fields.length > 0 && (
                              <div className="mt-4 overflow-x-auto">
                                <table className="w-full min-w-[450px] text-left">
                                  <thead>
                                    <tr className="border-b border-slate-200">
                                      <th className="px-3 py-2 text-xs font-bold text-slate-500">
                                        Field
                                      </th>
                                      <th className="px-3 py-2 text-xs font-bold text-slate-500">
                                        Old Value
                                      </th>
                                      <th className="px-3 py-2 text-xs font-bold text-slate-500">
                                        New Value
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {fields.map((field) => (
                                      <tr
                                        key={field.key}
                                        className="border-b border-slate-100"
                                      >
                                        <td className="px-3 py-2 text-sm font-semibold text-slate-700">
                                          {field.key}
                                        </td>
                                        <td className="break-all px-3 py-2 text-sm text-slate-600">
                                          {field.oldValue}
                                        </td>
                                        <td className="break-all px-3 py-2 text-sm text-slate-900">
                                          {field.newValue}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {log.action === "INSERT" && (
                              <p className="mt-3 text-sm text-slate-600">
                                Payroll iliundwa na kuingizwa kwenye mfumo.
                              </p>
                            )}

                            {log.action === "DELETE" && (
                              <p className="mt-3 text-sm text-red-600">
                                Payroll hii ilifutwa.
                              </p>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                  {[
                    ["Basic Salary", selectedPayroll.totals?.basicSalary],
                    ["Allowances", selectedPayroll.totals?.allowances],
                    ["Gross Payroll", selectedPayroll.totals?.grossSalary],
                    ["Total Deductions", selectedPayroll.totals?.totalDeductions],
                    ["Net Payroll", selectedPayroll.totals?.netSalary],
                  ].map(([label, amount], index) => (
                    <div
                      key={String(label)}
                      className={`rounded-2xl p-5 shadow-sm ${
                        index === 4
                          ? "bg-emerald-600 text-white"
                          : "bg-white text-slate-900"
                      }`}
                    >
                      <p
                        className={`text-sm ${
                          index === 4
                            ? "text-emerald-100"
                            : "text-slate-500"
                        }`}
                      >
                        {label}
                      </p>
                      <p className="mt-2 text-lg font-bold">
                        {formatTZS(Number(amount))}
                      </p>
                    </div>
                  ))}
                </section>

                <section className="grid gap-6 lg:grid-cols-2">
                  <div className="rounded-3xl bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900">
                      Employee Deductions
                    </h2>

                    <div className="mt-5 space-y-3">
                      {[
                        ["NSSF Employee", selectedPayroll.totals?.nssfEmployee],
                        ["NHIF / Health Insurance", selectedPayroll.totals?.nhifEmployee],
                        ["PAYE", selectedPayroll.totals?.paye],
                        ["Staff Deductions", selectedPayroll.totals?.staffDeductions],
                        ["Total Deductions", selectedPayroll.totals?.totalDeductions],
                      ].map(([label, amount]) => (
                        <div
                          key={String(label)}
                          className="flex justify-between gap-3 rounded-xl bg-slate-50 p-4"
                        >
                          <span className="text-sm font-medium text-slate-700">
                            {label}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {formatTZS(Number(amount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-3xl bg-white p-6 shadow-sm">
                    <h2 className="text-lg font-bold text-slate-900">
                      Employer Cost
                    </h2>

                    <div className="mt-5 space-y-3">
                      {[
                        ["Gross Payroll", selectedPayroll.totals?.grossSalary],
                        ["NSSF Employer", selectedPayroll.totals?.nssfEmployer],
                        ["NHIF Employer", selectedPayroll.totals?.nhifEmployer],
                        ["Employer Contributions", selectedPayroll.totals?.employerContributions],
                        ["Total Employer Cost", selectedPayroll.totals?.employerCost],
                      ].map(([label, amount]) => (
                        <div
                          key={String(label)}
                          className="flex justify-between gap-3 rounded-xl bg-slate-50 p-4"
                        >
                          <span className="text-sm font-medium text-slate-700">
                            {label}
                          </span>
                          <span className="text-sm font-bold text-slate-900">
                            {formatTZS(Number(amount))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                <section className="overflow-hidden rounded-3xl bg-white shadow-sm">
                  <div className="border-b border-slate-100 p-6">
                    <h2 className="text-lg font-bold text-slate-900">
                      Staff Payroll Details
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Taarifa za mishahara ya kila mfanyakazi.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-[1150px] w-full text-left">
                      <thead className="bg-slate-50">
                        <tr>
                          {[
                            "Staff",
                            "Basic",
                            "Allowances",
                            "Gross",
                            "NSSF",
                            "NHIF",
                            "PAYE",
                            "Staff Ded.",
                            "Net",
                            "Bank",
                          ].map((heading) => (
                            <th
                              key={heading}
                              className="px-5 py-4 text-xs font-bold uppercase text-slate-500"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {(selectedPayroll.staff || []).map((staff, index) => (
                          <tr
                            key={`${staff.id}-${index}`}
                            className="hover:bg-slate-50"
                          >
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-900">
                                {staff.name || "â€”"}
                              </p>
                              <p className="text-xs text-slate-500">
                                {staff.position || "â€”"} Â· {staff.department || "â€”"}
                              </p>
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {formatTZS(staff.basicSalary)}
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {formatTZS(staff.allowances)}
                            </td>
                            <td className="px-5 py-4 text-sm font-semibold">
                              {formatTZS(staff.grossSalary)}
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {formatTZS(staff.nssfEmployee)}
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {formatTZS(staff.nhifEmployee)}
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {formatTZS(staff.paye)}
                            </td>
                            <td className="px-5 py-4 text-sm">
                              {formatTZS(staff.staffDeductions)}
                            </td>
                            <td className="px-5 py-4 text-sm font-bold text-emerald-700">
                              {formatTZS(staff.netSalary)}
                            </td>
                            <td className="px-5 py-4">
                              <p className="text-sm font-semibold text-slate-700">
                                {staff.bank || "â€”"}
                              </p>
                              <p className="text-xs text-slate-400">
                                {staff.accountNumber || "â€”"}
                              </p>
                            </td>
                          </tr>
                        ))}

                        {(!selectedPayroll.staff ||
                          selectedPayroll.staff.length === 0) && (
                          <tr>
                            <td
                              colSpan={10}
                              className="px-5 py-8 text-center text-sm text-slate-500"
                            >
                              Hakuna taarifa za wafanyakazi kwenye Payroll hii.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
