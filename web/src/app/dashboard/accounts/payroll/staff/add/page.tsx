"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type ComponentValues = {
  transport: string;
  housing: string;
  medical: string;
  overtime: string;
  other: string;
};

type SalaryComponent = {
  id: string;
  name: string;
  type: "Allowance" | "Deduction";
  amount: number;
  description: string;
  active: boolean;
};

const inputClass =
  "w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

const selectClass =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

function makeComponents(
  values: ComponentValues,
  labels: Record<keyof ComponentValues, string>,
  type: "Allowance" | "Deduction"
): SalaryComponent[] {
  return (Object.keys(values) as Array<keyof ComponentValues>)
    .filter((key) => Number(values[key] || 0) > 0)
    .map((key) => ({
      id: crypto.randomUUID(),
      name: labels[key],
      type,
      amount: Number(values[key]),
      description: labels[key],
      active: true,
    }));
}

export default function AddStaffSalaryAccountPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [staffName, setStaffName] = useState("");
  const [employeeNumber, setEmployeeNumber] = useState("");
  const [position, setPosition] = useState("");
  const [department, setDepartment] = useState("Academic");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [dateJoined, setDateJoined] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [employmentType, setEmploymentType] = useState("Full Time");
  const [bank, setBank] = useState("CRDB");
  const [accountNumber, setAccountNumber] = useState("");
  const [status, setStatus] = useState("Active");
  const [basicSalary, setBasicSalary] = useState("");

  const [allowances, setAllowances] = useState<ComponentValues>({
    transport: "",
    housing: "",
    medical: "",
    overtime: "",
    other: "",
  });

  const [deductions, setDeductions] = useState<ComponentValues>({
    transport: "",
    housing: "",
    medical: "",
    overtime: "",
    other: "",
  });

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const allowanceLabels: Record<keyof ComponentValues, string> = {
    transport: "Transport Allowance",
    housing: "Housing Allowance",
    medical: "Medical Allowance",
    overtime: "Overtime",
    other: "Other Allowance",
  };

  const deductionLabels: Record<keyof ComponentValues, string> = {
    transport: "Tax",
    housing: "Loan",
    medical: "Salary Advance",
    overtime: "Absence",
    other: "Other Deduction",
  };

  const totalAllowances = Object.values(allowances).reduce(
    (sum, value) => sum + Number(value || 0),
    0
  );

  const totalDeductions = Object.values(deductions).reduce(
    (sum, value) => sum + Number(value || 0),
    0
  );

  const netSalary =
    Number(basicSalary || 0) + totalAllowances - totalDeductions;

  const updateAmount = (
    type: "allowance" | "deduction",
    key: keyof ComponentValues,
    value: string
  ) => {
    if (type === "allowance") {
      setAllowances((current) => ({ ...current, [key]: value }));
    } else {
      setDeductions((current) => ({ ...current, [key]: value }));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!staffName.trim() || !employeeNumber.trim() || !position.trim()) {
      setErrorMessage(
        "Jaza Staff Name, Staff ID na Position kabla ya kuhifadhi."
      );
      return;
    }

    const basic = Number(basicSalary);

    if (!Number.isFinite(basic) || basic < 0) {
      setErrorMessage("Weka Basic Salary sahihi.");
      return;
    }

    if (netSalary < 0) {
      setErrorMessage(
        "Jumla ya deductions haiwezi kuzidi basic salary pamoja na allowances."
      );
      return;
    }

    setSaving(true);

    let insertedStaffId: string | null = null;

    try {
      // 1. Get the currently authenticated user.
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error("Hujaingia kwenye mfumo. Tafadhali login tena.");
      }

      // 2. Get the school assigned to this user.
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", authData.user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error(
          "Akaunti yako haijaunganishwa na shule. Wasiliana na administrator."
        );
      }

      // 3. Prevent duplicate employee numbers in the same school.
      const { data: existingStaff, error: duplicateError } = await supabase
        .from("staff")
        .select("id")
        .eq("school_id", profile.school_id)
        .eq("employee_number", employeeNumber.trim())
        .maybeSingle();

      if (duplicateError) throw duplicateError;

      if (existingStaff) {
        throw new Error(
          `Staff ID "${employeeNumber.trim()}" tayari inatumika katika shule hii.`
        );
      }

      // 4. Prepare allowance and deduction JSONB arrays.
      const allowanceItems = makeComponents(
        allowances,
        allowanceLabels,
        "Allowance"
      );

      const deductionItems = makeComponents(
        deductions,
        deductionLabels,
        "Deduction"
      );

      // 5. Save staff information.
      const { data: newStaff, error: staffError } = await supabase
        .from("staff")
        .insert({
          school_id: profile.school_id,
          employee_number: employeeNumber.trim(),
          full_name: staffName.trim(),
          gender: gender || null,
          department: department || null,
          position: position.trim(),
          phone: phone.trim() || null,
          status,
          employment_type: employmentType,
          date_joined: dateJoined,
          user_id: null,
        })
        .select("id")
        .single();

      if (staffError) throw staffError;

      insertedStaffId = newStaff.id;

      // 6. Save the salary account linked to the new staff record.
      const { error: salaryError } = await supabase
        .from("salary_structures")
        .insert({
          school_id: profile.school_id,
          staff_id: newStaff.id,
          basic_salary: basic,
          allowances: allowanceItems,
          deductions: deductionItems,
          bank,
          account_number: accountNumber.trim(),
          status,
        });

      if (salaryError) {
        // Avoid leaving a staff record without its salary profile.
        const { error: cleanupError } = await supabase
          .from("staff")
          .delete()
          .eq("id", newStaff.id)
          .eq("school_id", profile.school_id);

        if (cleanupError) {
          throw new Error(
            `Salary profile haijahifadhiwa: ${salaryError.message}. Pia mfumo haukuweza kufuta staff record iliyoundwa: ${cleanupError.message}. Staff ID: ${newStaff.id}`
          );
        }

        insertedStaffId = null;
        throw new Error(
          `Taarifa za mfanyakazi hazijahifadhiwa kikamilifu. Salary profile: ${salaryError.message}`
        );
      }

      setSuccessMessage("Mfanyakazi na salary account vimehifadhiwa kikamilifu.");
      router.push("/dashboard/accounts/payroll/staff");
      router.refresh();
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Hitilafu isiyojulikana imetokea wakati wa kuhifadhi.";

      setErrorMessage(
        insertedStaffId
          ? `${message} Staff record ID: ${insertedStaffId}`
          : message
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            Payroll / Staff Salary Accounts
          </p>

          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Add Staff Salary Account
          </h1>

          <p className="mt-2 text-slate-500">
            Weka taarifa za mfanyakazi, mshahara, bank account, allowances na
            deductions.
          </p>
        </div>

        <Link
          href="/dashboard/accounts/payroll/staff"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          ← Back to Staff Accounts
        </Link>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
        >
          {errorMessage}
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

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Staff Information */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Staff Information
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Taarifa za msingi za mfanyakazi.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Staff Name *
              </label>
              <input
                type="text"
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Mfano: John Mwangi"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Staff ID / Employee Number *
              </label>
              <input
                type="text"
                value={employeeNumber}
                onChange={(e) => setEmployeeNumber(e.target.value)}
                placeholder="Mfano: JSB-STF-001"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Position *
              </label>
              <input
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Mfano: Mathematics Teacher"
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={selectClass}
              >
                <option>Academic</option>
                <option>Finance</option>
                <option>Administration</option>
                <option>ICT</option>
                <option>Human Resources</option>
                <option>Maintenance</option>
                <option>Other</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className={selectClass}
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mfano: 07XXXXXXXX"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Employment Type
              </label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
                className={selectClass}
              >
                <option>Full Time</option>
                <option>Part Time</option>
                <option>Contract</option>
                <option>Temporary</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Date Joined
              </label>
              <input
                type="date"
                value={dateJoined}
                onChange={(e) => setDateJoined(e.target.value)}
                required
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Salary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Salary Structure
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Weka basic salary ya mfanyakazi.
            </p>
          </div>

          <div className="max-w-md">
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Basic Salary (TZS) *
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={basicSalary}
              onChange={(e) => setBasicSalary(e.target.value)}
              placeholder="Mfano: 800000"
              required
              className={inputClass}
            />
          </div>
        </section>

        {/* Bank Information */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Bank Payment Information
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Taarifa hizi zitatumika wakati wa kuandaa bank payment schedule.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Bank
              </label>
              <select
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                className={selectClass}
              >
                <option>CRDB</option>
                <option>NMB</option>
                <option>NBC</option>
                <option>Absa</option>
                <option>Stanbic</option>
                <option>Exim Bank</option>
                <option>Equity Bank</option>
                <option>Other</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Account Number
              </label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Mfano: 0152345678900"
                className={inputClass}
              />
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Account Name na Branch hazijahifadhiwa kwa sasa kwa sababu database
            haina columns hizo.
          </p>
        </section>

        {/* Allowances */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">Allowances</h2>
            <p className="mt-1 text-sm text-slate-500">
              Allowances za mwezi za mfanyakazi.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(allowanceLabels) as Array<keyof ComponentValues>).map(
              (key) => (
                <div key={key}>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    {allowanceLabels[key]} (TZS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={allowances[key]}
                    onChange={(e) =>
                      updateAmount("allowance", key, e.target.value)
                    }
                    placeholder="0"
                    className={inputClass}
                  />
                </div>
              )
            )}
          </div>

          <div className="mt-5 rounded-xl bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-800">
              Total Allowances
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              TZS {totalAllowances.toLocaleString()}
            </p>
          </div>
        </section>

        {/* Deductions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">Deductions</h2>
            <p className="mt-1 text-sm text-slate-500">
              Makato ya mshahara ya mwezi.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(deductionLabels) as Array<keyof ComponentValues>).map(
              (key) => (
                <div key={key}>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    {deductionLabels[key]} (TZS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={deductions[key]}
                    onChange={(e) =>
                      updateAmount("deduction", key, e.target.value)
                    }
                    placeholder="0"
                    className={inputClass}
                  />
                </div>
              )
            )}
          </div>

          <div className="mt-5 rounded-xl bg-rose-50 p-4">
            <p className="text-sm font-semibold text-rose-800">
              Total Deductions
            </p>
            <p className="mt-1 text-2xl font-bold text-rose-700">
              TZS {totalDeductions.toLocaleString()}
            </p>
          </div>
        </section>

        {/* Payroll Preview */}
        <section className="rounded-2xl border border-slate-200 bg-slate-900 p-6 text-white shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold">Payroll Preview</h2>
            <p className="mt-1 text-sm text-slate-400">
              Hii ni preview ya mshahara kabla ya kuhifadhi.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-xl bg-white/10 p-4">
              <p className="text-xs text-slate-400">Basic Salary</p>
              <p className="mt-1 text-lg font-bold">
                TZS {Number(basicSalary || 0).toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-white/10 p-4">
              <p className="text-xs text-slate-400">Allowances</p>
              <p className="mt-1 text-lg font-bold">
                TZS {totalAllowances.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-white/10 p-4">
              <p className="text-xs text-slate-400">Deductions</p>
              <p className="mt-1 text-lg font-bold">
                TZS {totalDeductions.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-500 p-4">
              <p className="text-xs text-emerald-100">Estimated Net Salary</p>
              <p className="mt-1 text-xl font-bold">
                TZS {netSalary.toLocaleString()}
              </p>
            </div>
          </div>
        </section>

        {/* Status */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Payroll Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={selectClass}
              >
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-col justify-end gap-3 sm:flex-row">
          <Link
            href="/dashboard/accounts/payroll/staff"
            className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Staff Salary Account"}
          </button>
        </div>
      </form>
    </div>
  );
}