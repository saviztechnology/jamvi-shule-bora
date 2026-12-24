"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type DeductionType = "Loan" | "Salary Advance" | "Other";
type DeductionStatus = "Active" | "Completed" | "Stopped";

type StaffOption = {
  id: string;
  full_name: string;
  position: string;
  employee_number: string;
};

type Deduction = {
  id: number;
  staffId: string | null;
  staffName: string;
  staffPosition: string;
  type: DeductionType;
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
  status: DeductionStatus;
};

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500";

const cardClass =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

const deductionTypes: DeductionType[] = [
  "Loan",
  "Salary Advance",
  "Other",
];

const deductionStatuses: DeductionStatus[] = [
  "Active",
  "Completed",
  "Stopped",
];

function getCurrentMonth() {
  return new Date().toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function formatTZS(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function parseMonth(value: string) {
  const parts = value.trim().split(/\s+/);

  if (parts.length !== 2) return null;

  const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const monthIndex = months.findIndex(
    (name) => name.toLowerCase() === parts[0].toLowerCase()
  );

  const year = Number(parts[1]);

  if (
    monthIndex < 0 ||
    !Number.isInteger(year) ||
    year < 1900 ||
    year > 9999
  ) {
    return null;
  }

  return { monthIndex, year };
}

function addMonths(value: string, count: number) {
  const parsed = parseMonth(value);

  if (!parsed) return value;

  const date = new Date(
    parsed.year,
    parsed.monthIndex + count,
    1
  );

  return date.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function endMonth(value: string, periods: number) {
  return periods > 0 ? addMonths(value, periods - 1) : value;
}

function mapDeduction(item: Record<string, unknown>): Deduction {
  const totalAmount = Number(item.total_amount ?? 0);
  const deductedAmount = Number(item.deducted_amount ?? 0);
  const periodMonths = Number(item.period_months ?? 0);
  const periodsCompleted = Number(item.periods_completed ?? 0);

  const remainingAmount = Number(
    item.remaining_amount ??
      Math.max(totalAmount - deductedAmount, 0)
  );

  const rawType = String(item.deduction_type ?? "Other");
  const rawStatus = String(item.status ?? "Active");

  return {
    id: Number(item.id),
    staffId: item.staff_id ? String(item.staff_id) : null,
    staffName: String(item.staff_name ?? ""),
    staffPosition: String(item.staff_position ?? ""),
    type: deductionTypes.includes(rawType as DeductionType)
      ? (rawType as DeductionType)
      : "Other",
    description: String(item.description ?? ""),
    totalAmount,
    monthlyAmount: Number(item.monthly_amount ?? 0),
    deductedAmount,
    remainingAmount,
    startMonth: String(item.start_month ?? ""),
    periodMonths,
    periodsCompleted,
    periodsRemaining: Number(
      item.periods_remaining ??
        Math.max(periodMonths - periodsCompleted, 0)
    ),
    endMonth: String(item.end_month ?? ""),
    month: String(item.month ?? ""),
    status: deductionStatuses.includes(
      rawStatus as DeductionStatus
    )
      ? (rawStatus as DeductionStatus)
      : "Active",
  };
}

export default function DeductionsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [schoolId, setSchoolId] = useState("");
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [deductions, setDeductions] = useState<Deduction[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dbError, setDbError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  const [showAdd, setShowAdd] = useState(false);
  const [selectedDeduction, setSelectedDeduction] =
    useState<Deduction | null>(null);

  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [type, setType] = useState<DeductionType>("Loan");
  const [description, setDescription] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [monthlyAmount, setMonthlyAmount] = useState("");
  const [startMonth, setStartMonth] = useState(getCurrentMonth);
  const [periodMonths, setPeriodMonths] = useState("6");
  const [month, setMonth] = useState(getCurrentMonth);

  const selectedStaff = staff.find(
    (person) => person.id === selectedStaffId
  );

  const calculatedEndMonth = useMemo(
    () => endMonth(startMonth, Number(periodMonths) || 0),
    [startMonth, periodMonths]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setDbError("");

    try {
      const {
        data: authData,
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("Tafadhali ingia kwenye mfumo kwanza.");
      }

      const {
        data: profile,
        error: profileError,
      } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", authData.user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error(
          "Akaunti hii haina school_id ya shule."
        );
      }

      const currentSchoolId = String(profile.school_id);

      setSchoolId(currentSchoolId);

      const [
        { data: staffRows, error: staffError },
        { data: deductionRows, error: deductionError },
      ] = await Promise.all([
        supabase
          .from("staff")
          .select("id, full_name, position, employee_number")
          .eq("school_id", currentSchoolId)
          .order("full_name", { ascending: true }),

        supabase
          .from("staff_deductions")
          .select("*")
          .eq("school_id", currentSchoolId)
          .order("id", { ascending: false }),
      ]);

      if (staffError) throw staffError;
      if (deductionError) throw deductionError;

      setStaff(
        (staffRows ?? []).map((person) => ({
          id: String(person.id),
          full_name: String(person.full_name ?? ""),
          position: String(person.position ?? ""),
          employee_number: String(
            person.employee_number ?? ""
          ),
        }))
      );

      setDeductions(
        (deductionRows ?? []).map((item) =>
          mapDeduction(item as Record<string, unknown>)
        )
      );
    } catch (error) {
      setDbError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kupakia taarifa kutoka Supabase."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  function resetForm() {
    setSelectedStaffId("");
    setType("Loan");
    setDescription("");
    setTotalAmount("");
    setMonthlyAmount("");
    setStartMonth(getCurrentMonth());
    setPeriodMonths("6");
    setMonth(getCurrentMonth());
  }

  async function addDeduction() {
    setDbError("");
    setSuccessMessage("");

    if (!schoolId) {
      setDbError("School ID haijapatikana.");
      return;
    }

    if (!selectedStaff) {
      setDbError("Chagua mfanyakazi kutoka kwenye orodha.");
      return;
    }

    if (!description.trim()) {
      setDbError("Weka maelezo ya kato.");
      return;
    }

    if (!parseMonth(startMonth) || !parseMonth(month)) {
      setDbError(
        "Tumia muundo wa mwezi kama October 2026."
      );
      return;
    }

    const total = Number(totalAmount);
    const monthly = Number(monthlyAmount);
    const periods = Number(periodMonths);

    if (!Number.isFinite(total) || total <= 0) {
      setDbError("Weka jumla ya kato iliyo sahihi.");
      return;
    }

    if (!Number.isFinite(monthly) || monthly <= 0) {
      setDbError(
        "Weka kiasi cha kato cha kila mwezi kilicho sahihi."
      );
      return;
    }

    if (!Number.isInteger(periods) || periods <= 0) {
      setDbError(
        "Kipindi cha makato lazima kiwe idadi kamili ya miezi."
      );
      return;
    }

    if (monthly * periods < total) {
      setDbError(
        "Kiasi cha mwezi kikizidishwa kwa miezi lazima kifunike jumla ya kato."
      );
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase
        .from("staff_deductions")
        .insert({
          school_id: schoolId,

          // Muhimu: kato linaunganishwa na ID halisi ya staff.
          staff_id: selectedStaff.id,

          // Majina haya yanahifadhiwa kwa ajili ya kuonyesha rekodi.
          staff_name: selectedStaff.full_name,
          staff_position: selectedStaff.position,

          deduction_type: type,
          description: description.trim(),
          total_amount: total,
          monthly_amount: monthly,
          deducted_amount: 0,
          remaining_amount: total,
          start_month: startMonth.trim(),
          period_months: periods,
          periods_completed: 0,
          periods_remaining: periods,
          end_month: calculatedEndMonth,
          month: month.trim(),
          status: "Active",
        })
        .select("*")
        .single();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Kato halikurudishwa baada ya kuhifadhiwa."
        );
      }

      const savedDeduction = mapDeduction(
        data as Record<string, unknown>
      );

      setDeductions((previous) => [
        savedDeduction,
        ...previous,
      ]);

      resetForm();
      setShowAdd(false);
      setSuccessMessage(
        `Kato limehifadhiwa na kuunganishwa na ${selectedStaff.full_name}.`
      );

      window.dispatchEvent(
        new Event("jamvi-deductions-updated")
      );
    } catch (error) {
      setDbError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuhifadhi kato."
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(
    deduction: Deduction,
    newStatus: DeductionStatus
  ) {
    setDbError("");
    setSuccessMessage("");
    setSaving(true);

    try {
      const { data, error } = await supabase
        .from("staff_deductions")
        .update({
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("id", deduction.id)
        .eq("school_id", schoolId)
        .select("*")
        .single();

      if (error) throw error;

      if (!data) {
        throw new Error(
          "Rekodi haikupatikana au haikuruhusiwa kubadilishwa."
        );
      }

      const updatedDeduction = mapDeduction(
        data as Record<string, unknown>
      );

      setDeductions((previous) =>
        previous.map((item) =>
          item.id === deduction.id
            ? updatedDeduction
            : item
        )
      );

      setSelectedDeduction(updatedDeduction);
      setSuccessMessage(
        `Status ya kato la ${deduction.staffName} imebadilishwa kuwa ${newStatus}.`
      );

      window.dispatchEvent(
        new Event("jamvi-deductions-updated")
      );
    } catch (error) {
      setDbError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kubadilisha status."
      );
    } finally {
      setSaving(false);
    }
  }

  const filteredDeductions = useMemo(() => {
    const query = search.trim().toLowerCase();

    return deductions.filter((item) => {
      const matchesSearch =
        !query ||
        item.staffName.toLowerCase().includes(query) ||
        item.staffPosition.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" ||
        item.status === statusFilter;

      const matchesType =
        typeFilter === "All" ||
        item.type === typeFilter;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesType
      );
    });
  }, [deductions, search, statusFilter, typeFilter]);

  const activeDeductions = deductions.filter(
    (item) => item.status === "Active"
  );

  const summary = {
    activeCount: activeDeductions.length,

    totalAmount: activeDeductions.reduce(
      (sum, item) => sum + item.monthlyAmount,
      0
    ),

    loanAmount: activeDeductions
      .filter((item) => item.type === "Loan")
      .reduce(
        (sum, item) => sum + item.monthlyAmount,
        0
      ),

    advanceAmount: activeDeductions
      .filter((item) => item.type === "Salary Advance")
      .reduce(
        (sum, item) => sum + item.monthlyAmount,
        0
      ),
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
            Accounts &amp; Finance
          </p>

          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Payroll Deductions
          </h1>

          <p className="mt-2 text-slate-500">
            Manage individual staff loans, salary advances and other deductions.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <a
            href="/dashboard/accounts/payroll"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            â† Payroll
          </a>

          <button
            type="button"
            onClick={() => {
              setDbError("");
              setSuccessMessage("");
              setShowAdd(true);
            }}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            + Add Deduction
          </button>
        </div>
      </div>

      {dbError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {dbError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          {successMessage}
        </div>
      )}

      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
          Payroll Calculation
        </p>

        <h2 className="mt-1 text-lg font-bold text-slate-900">
          Gross Salary âˆ’ Total Deductions = Net Salary
        </h2>

        <p className="mt-1 text-sm text-slate-600">
          Kila kato jipya linaunganishwa na mfanyakazi kwa kutumia
          staff_id yake. Payroll inahitaji kusoma makato ya staff_id
          husika ili kuyajumuisha kwenye net salary.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className={cardClass}>
          <p className="text-sm text-slate-500">
            Active Deductions
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {summary.activeCount}
          </p>
        </div>

        <div className={cardClass}>
          <p className="text-sm text-red-600">
            Monthly Deductions
          </p>
          <p className="mt-2 text-2xl font-bold text-red-700">
            {formatTZS(summary.totalAmount)}
          </p>
        </div>

        <div className={cardClass}>
          <p className="text-sm text-orange-600">
            Loan Deductions
          </p>
          <p className="mt-2 text-2xl font-bold text-orange-700">
            {formatTZS(summary.loanAmount)}
          </p>
        </div>

        <div className={cardClass}>
          <p className="text-sm text-blue-600">
            Salary Advances
          </p>
          <p className="mt-2 text-2xl font-bold text-blue-700">
            {formatTZS(summary.advanceAmount)}
          </p>
        </div>
      </section>

      <section className={cardClass}>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="text-sm font-semibold text-slate-700">
              Search
            </label>

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search staff or deduction..."
              className={inputClass}
            />
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-700">
              Deduction Type
            </label>

            <select
              value={typeFilter}
              onChange={(event) =>
                setTypeFilter(event.target.value)
              }
              className={inputClass}
            >
              <option value="All">All</option>
              <option value="Loan">Loan</option>
              <option value="Salary Advance">
                Salary Advance
              </option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-700">
              Status
            </label>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
              className={inputClass}
            >
              <option value="All">All</option>
              <option value="Active">Active</option>
              <option value="Completed">Completed</option>
              <option value="Stopped">Stopped</option>
            </select>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900">
            Deduction Records
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Rekodi zinaonyesha mfanyakazi, kiasi cha kato na salio
            lililobaki.
          </p>
        </div>

        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">
            Inapakia taarifa...
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "Staff",
                    "Type",
                    "Monthly",
                    "Remaining",
                    "Period",
                    "Status",
                    "Action",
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
                {filteredDeductions.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50"
                  >
                    <td className="px-6 py-4">
                      <p className="font-bold text-slate-900">
                        {item.staffName}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {item.staffPosition}
                      </p>

                      {!item.staffId && (
                        <p className="mt-1 text-xs text-amber-600">
                          Rekodi ya zamani: staff_id haipo
                        </p>
                      )}
                    </td>

                    <td className="px-6 py-4 text-sm">
                      {item.type}
                    </td>

                    <td className="px-6 py-4 text-sm font-bold text-red-600">
                      {formatTZS(item.monthlyAmount)}
                    </td>

                    <td className="px-6 py-4 text-sm">
                      {formatTZS(item.remainingAmount)}
                      <p className="mt-1 text-xs text-slate-400">
                        {item.periodsRemaining} month(s) left
                      </p>
                    </td>

                    <td className="px-6 py-4 text-sm">
                      {item.startMonth}
                      <p className="mt-1 text-xs text-slate-400">
                        to {item.endMonth}
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          item.status === "Active"
                            ? "bg-emerald-50 text-emerald-700"
                            : item.status === "Completed"
                              ? "bg-blue-50 text-blue-700"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDeduction(item)
                        }
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredDeductions.length === 0 && (
              <p className="p-10 text-center text-sm text-slate-500">
                Hakuna rekodi za makato zilizopatikana.
              </p>
            )}
          </div>
        )}
      </section>

      {showAdd && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-3xl rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Payroll
                </p>

                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  Add Deduction
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Chagua mfanyakazi kutoka kwenye database ya shule hii.
                </p>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => setShowAdd(false)}
                className="rounded-xl px-3 py-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              >
                âœ•
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-6">
              <div>
                <label className="text-sm font-semibold text-slate-700">
                  Staff *
                </label>

                <select
                  value={selectedStaffId}
                  onChange={(event) =>
                    setSelectedStaffId(event.target.value)
                  }
                  className={inputClass}
                  required
                >
                  <option value="">
                    -- Select staff --
                  </option>

                  {staff.map((person) => (
                    <option
                      key={person.id}
                      value={person.id}
                    >
                      {person.full_name}
                      {person.employee_number
                        ? ` (${person.employee_number})`
                        : ""}
                      {person.position
                        ? ` â€” ${person.position}`
                        : ""}
                    </option>
                  ))}
                </select>

                {staff.length === 0 && (
                  <p className="mt-2 text-sm text-amber-700">
                    Hakuna wafanyakazi waliopatikana. Hakikisha
                    staff table ina rekodi za shule hii.
                  </p>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Deduction Type *
                  </label>

                  <select
                    value={type}
                    onChange={(event) =>
                      setType(
                        event.target.value as DeductionType
                      )
                    }
                    className={inputClass}
                  >
                    <option value="Loan">Loan</option>
                    <option value="Salary Advance">
                      Salary Advance
                    </option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Total Deduction Amount *
                  </label>

                  <input
                    type="number"
                    min="1"
                    value={totalAmount}
                    onChange={(event) =>
                      setTotalAmount(event.target.value)
                    }
                    placeholder="e.g. 600000"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Monthly Deduction *
                  </label>

                  <input
                    type="number"
                    min="1"
                    value={monthlyAmount}
                    onChange={(event) =>
                      setMonthlyAmount(event.target.value)
                    }
                    placeholder="e.g. 100000"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Deduction Period (Months) *
                  </label>

                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={periodMonths}
                    onChange={(event) =>
                      setPeriodMonths(event.target.value)
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Start Month *
                  </label>

                  <input
                    value={startMonth}
                    onChange={(event) =>
                      setStartMonth(event.target.value)
                    }
                    placeholder="October 2026"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Payroll Month *
                  </label>

                  <input
                    value={month}
                    onChange={(event) =>
                      setMonth(event.target.value)
                    }
                    placeholder="October 2026"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                  Deduction Schedule
                </p>

                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      Total
                    </p>
                    <p className="mt-1 font-bold">
                      {formatTZS(Number(totalAmount) || 0)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      Monthly
                    </p>
                    <p className="mt-1 font-bold text-red-600">
                      {formatTZS(Number(monthlyAmount) || 0)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">
                      End Month
                    </p>
                    <p className="mt-1 font-bold">
                      {calculatedEndMonth}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-sm font-semibold text-slate-700">
                  Description *
                </label>

                <textarea
                  value={description}
                  onChange={(event) =>
                    setDescription(event.target.value)
                  }
                  rows={3}
                  placeholder="Describe the deduction..."
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-5">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowAdd(false)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={saving || staff.length === 0}
                onClick={() => void addDeduction()}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Deduction"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedDeduction && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Deduction Record
                </p>

                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  {selectedDeduction.staffName}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {selectedDeduction.staffPosition}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDeduction(null)}
                className="rounded-xl px-3 py-2 text-slate-500 hover:bg-slate-100"
              >
                âœ•
              </button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto px-6 py-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-red-50 p-4">
                  <p className="text-xs text-red-500">
                    Monthly Deduction
                  </p>

                  <p className="mt-1 text-xl font-bold text-red-700">
                    {formatTZS(
                      selectedDeduction.monthlyAmount
                    )}
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs text-emerald-600">
                    Remaining Balance
                  </p>

                  <p className="mt-1 text-xl font-bold text-emerald-700">
                    {formatTZS(
                      selectedDeduction.remainingAmount
                    )}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ["Type", selectedDeduction.type],
                  [
                    "Total Amount",
                    formatTZS(selectedDeduction.totalAmount),
                  ],
                  [
                    "Deducted So Far",
                    formatTZS(
                      selectedDeduction.deductedAmount
                    ),
                  ],
                  ["Status", selectedDeduction.status],
                  ["Start Month", selectedDeduction.startMonth],
                  ["End Month", selectedDeduction.endMonth],
                  [
                    "Period Remaining",
                    `${selectedDeduction.periodsRemaining} month(s)`,
                  ],
                  ["Payroll Month", selectedDeduction.month],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl bg-slate-50 p-4"
                  >
                    <p className="text-xs text-slate-400">
                      {label}
                    </p>

                    <p className="mt-1 font-bold text-slate-900">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-400">
                  Description
                </p>

                <p className="mt-2 text-sm text-slate-700">
                  {selectedDeduction.description}
                </p>
              </div>

              {!selectedDeduction.staffId && (
                <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
                  Rekodi hii ya zamani haina staff_id. Rekodi hii
                  inahitaji kuhusishwa na mfanyakazi sahihi kabla
                  ya kutumiwa na payroll inayotegemea ID.
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-between gap-3 border-t border-slate-100 px-6 py-5">
              <div className="flex flex-wrap gap-2">
                {selectedDeduction.status === "Active" && (
                  <>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void changeStatus(
                          selectedDeduction,
                          "Completed"
                        )
                      }
                      className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 disabled:opacity-50"
                    >
                      Mark Completed
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void changeStatus(
                          selectedDeduction,
                          "Stopped"
                        )
                      }
                      className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-50"
                    >
                      Stop Deduction
                    </button>
                  </>
                )}

                {selectedDeduction.status === "Stopped" && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void changeStatus(
                        selectedDeduction,
                        "Active"
                      )
                    }
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 disabled:opacity-50"
                  >
                    Reactivate
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedDeduction(null)}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
