
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type SalaryComponent = {
  id: string | number;
  name: string;
  type: "Allowance" | "Deduction";
  amount: number;
  description: string;
  active: boolean;
};

function normalizeComponents(value: unknown, type: "Allowance" | "Deduction"): SalaryComponent[] {
  if (!Array.isArray(value)) return [];

  return value.map((item, index) => ({
    id: item?.id ?? `${type}-${index}`,
    name: String(item?.name ?? ""),
    type,
    amount: Number(item?.amount ?? 0),
    description: String(item?.description ?? ""),
    active: item?.active !== false,
  }));
}

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

export default function EditStaffPage() {
  const params = useParams();
  const router = useRouter();
  const staffId = String(params.id);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [schoolId, setSchoolId] = useState("");
  const [salaryId, setSalaryId] = useState("");

  const [employeeNumber, setEmployeeNumber] = useState("");
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState("");
  const [department, setDepartment] = useState("");
  const [position, setPosition] = useState("");
  const [phone, setPhone] = useState("");
  const [employmentType, setEmploymentType] = useState("Full Time");
  const [dateJoined, setDateJoined] = useState("");
  const [staffStatus, setStaffStatus] = useState("Active");

  const [basicSalary, setBasicSalary] = useState("0");
  const [bank, setBank] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [salaryStatus, setSalaryStatus] = useState("Active");
  const [allowances, setAllowances] = useState<SalaryComponent[]>([]);
  const [deductions, setDeductions] = useState<SalaryComponent[]>([]);

  const loadData = useCallback(async () => {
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

      setSchoolId(profile.school_id);

      const { data: staff, error: staffError } = await supabase
        .from("staff")
        .select(
          "id, employee_number, full_name, gender, department, position, phone, status, employment_type, date_joined"
        )
        .eq("id", staffId)
        .eq("school_id", profile.school_id)
        .single();

      if (staffError || !staff) {
        throw new Error("Mfanyakazi huyu hapatikani kwenye shule yako.");
      }

      setEmployeeNumber(staff.employee_number ?? "");
      setFullName(staff.full_name ?? "");
      setGender(staff.gender ?? "");
      setDepartment(staff.department ?? "");
      setPosition(staff.position ?? "");
      setPhone(staff.phone ?? "");
      setEmploymentType(staff.employment_type ?? "Full Time");
      setDateJoined(staff.date_joined ?? "");
      setStaffStatus(staff.status ?? "Active");

      const { data: salary, error: salaryError } = await supabase
        .from("salary_structures")
        .select(
          "id, basic_salary, allowances, deductions, bank, account_number, status"
        )
        .eq("staff_id", staffId)
        .eq("school_id", profile.school_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (salaryError) {
        throw new Error(salaryError.message);
      }

      if (salary) {
        setSalaryId(salary.id);
        setBasicSalary(String(salary.basic_salary ?? 0));
        setBank(salary.bank ?? "");
        setAccountNumber(salary.account_number ?? "");
        setSalaryStatus(salary.status ?? "Active");
        setAllowances(normalizeComponents(salary.allowances, "Allowance"));
        setDeductions(normalizeComponents(salary.deductions, "Deduction"));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia taarifa."
      );
    } finally {
      setLoading(false);
    }
  }, [staffId, router]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  function updateComponent(
    type: "Allowance" | "Deduction",
    id: string | number,
    field: keyof SalaryComponent,
    value: string | number | boolean
  ) {
    const setter = type === "Allowance" ? setAllowances : setDeductions;

    setter((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item
      )
    );
  }

  function addComponent(type: "Allowance" | "Deduction") {
    const component: SalaryComponent = {
      id: `${type}-${Date.now()}`,
      name: "",
      type,
      amount: 0,
      description: "",
      active: true,
    };

    if (type === "Allowance") {
      setAllowances((current) => [...current, component]);
    } else {
      setDeductions((current) => [...current, component]);
    }
  }

  function removeComponent(type: "Allowance" | "Deduction", id: string | number) {
    if (type === "Allowance") {
      setAllowances((current) => current.filter((item) => item.id !== id));
    } else {
      setDeductions((current) => current.filter((item) => item.id !== id));
    }
  }

  const totalAllowances = allowances.reduce(
    (sum, item) => sum + (item.active ? Number(item.amount || 0) : 0),
    0
  );

  const totalDeductions = deductions.reduce(
    (sum, item) => sum + (item.active ? Number(item.amount || 0) : 0),
    0
  );

  const grossSalary = Number(basicSalary || 0) + totalAllowances;
  const netSalary = grossSalary - totalDeductions;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!fullName.trim() || !employeeNumber.trim() || !position.trim()) {
      setError("Jaza jina, namba ya mfanyakazi na nafasi ya kazi.");
      return;
    }

    if (!Number.isFinite(Number(basicSalary)) || Number(basicSalary) < 0) {
      setError("Basic Salary si sahihi.");
      return;
    }

    if (netSalary < 0) {
      setError("Jumla ya makato haiwezi kuzidi Gross Salary.");
      return;
    }

    const invalidComponent = [...allowances, ...deductions].some(
      (item) =>
        !item.name.trim() ||
        !Number.isFinite(Number(item.amount)) ||
        Number(item.amount) < 0
    );

    if (invalidComponent) {
      setError("Hakikisha kila allowance/deduction ina jina na kiasi sahihi.");
      return;
    }

    setSaving(true);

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

      if (profileError || !profile?.school_id || profile.school_id !== schoolId) {
        throw new Error("Huna ruhusa ya kubadilisha taarifa za shule hii.");
      }

      const { data: duplicate, error: duplicateError } = await supabase
        .from("staff")
        .select("id")
        .eq("school_id", schoolId)
        .eq("employee_number", employeeNumber.trim())
        .neq("id", staffId)
        .maybeSingle();

      if (duplicateError) throw new Error(duplicateError.message);

      if (duplicate) {
        throw new Error("Employee Number hii tayari inatumiwa na mfanyakazi mwingine.");
      }

      const { error: staffUpdateError } = await supabase
        .from("staff")
        .update({
          employee_number: employeeNumber.trim(),
          full_name: fullName.trim(),
          gender: gender || null,
          department: department.trim() || null,
          position: position.trim(),
          phone: phone.trim() || null,
          employment_type: employmentType,
          date_joined: dateJoined,
          status: staffStatus,
        })
        .eq("id", staffId)
        .eq("school_id", schoolId);

      if (staffUpdateError) throw new Error(staffUpdateError.message);

      const salaryPayload = {
        school_id: schoolId,
        staff_id: staffId,
        basic_salary: Number(basicSalary || 0),
        allowances: allowances.map((item) => ({
          id: item.id,
          name: item.name.trim(),
          type: "Allowance",
          amount: Number(item.amount || 0),
          description: item.description || "",
          active: item.active,
        })),
        deductions: deductions.map((item) => ({
          id: item.id,
          name: item.name.trim(),
          type: "Deduction",
          amount: Number(item.amount || 0),
          description: item.description || "",
          active: item.active,
        })),
        bank: bank.trim(),
        account_number: accountNumber.trim(),
        status: salaryStatus,
      };

      if (salaryId) {
        const { error: salaryUpdateError } = await supabase
          .from("salary_structures")
          .update(salaryPayload)
          .eq("id", salaryId)
          .eq("school_id", schoolId)
          .eq("staff_id", staffId);

        if (salaryUpdateError) throw new Error(salaryUpdateError.message);
      } else {
        const { error: salaryInsertError } = await supabase
          .from("salary_structures")
          .insert(salaryPayload);

        if (salaryInsertError) throw new Error(salaryInsertError.message);
      }

      setSuccess("Taarifa za mfanyakazi na salary account zimehifadhiwa.");
      router.refresh();
      router.push(`/dashboard/accounts/payroll/staff/${staffId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Imeshindikana kuhifadhi taarifa."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-6 text-sm text-slate-600">Inapakia taarifa...</div>;
  }

  if (error && !schoolId) {
    return (
      <div className="space-y-4 p-6">
        <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
        <Link href="/dashboard/accounts/payroll/staff" className="text-sm font-semibold text-emerald-700">
          Back to Staff List
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <Link
          href={`/dashboard/accounts/payroll/staff/${staffId}`}
          className="text-sm font-medium text-emerald-700 hover:underline"
        >
          Ã¢â€ Â Back to Staff Details
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">Edit Staff</h1>
        <p className="mt-1 text-sm text-slate-500">
          Rekebisha taarifa za mfanyakazi na salary account yake.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold text-slate-900">Staff Information</h2>

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Field label="Employee Number">
              <input className={inputClass} value={employeeNumber} onChange={(e) => setEmployeeNumber(e.target.value)} required />
            </Field>
            <Field label="Full Name">
              <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
            <Field label="Position">
              <input className={inputClass} value={position} onChange={(e) => setPosition(e.target.value)} required />
            </Field>
            <Field label="Department">
              <input className={inputClass} value={department} onChange={(e) => setDepartment(e.target.value)} />
            </Field>
            <Field label="Gender">
              <select className={inputClass} value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </Field>
            <Field label="Phone">
              <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="Employment Type">
              <select className={inputClass} value={employmentType} onChange={(e) => setEmploymentType(e.target.value)}>
                <option>Full Time</option>
                <option>Part Time</option>
                <option>Contract</option>
                <option>Temporary</option>
              </select>
            </Field>
            <Field label="Date Joined">
              <input type="date" className={inputClass} value={dateJoined} onChange={(e) => setDateJoined(e.target.value)} required />
            </Field>
            <Field label="Staff Status">
              <select className={inputClass} value={staffStatus} onChange={(e) => setStaffStatus(e.target.value)}>
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </Field>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold text-slate-900">Salary Account</h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            <Field label="Basic Salary (TZS)">
              <input type="number" min="0" step="0.01" className={inputClass} value={basicSalary} onChange={(e) => setBasicSalary(e.target.value)} />
            </Field>
            <Field label="Bank">
              <input className={inputClass} value={bank} onChange={(e) => setBank(e.target.value)} placeholder="CRDB" />
            </Field>
            <Field label="Account Number">
              <input className={inputClass} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} />
            </Field>
            <Field label="Salary Status">
              <select className={inputClass} value={salaryStatus} onChange={(e) => setSalaryStatus(e.target.value)}>
                <option>Active</option>
                <option>Inactive</option>
              </select>
            </Field>
          </div>
        </section>

        <ComponentEditor
          title="Allowances"
          type="Allowance"
          items={allowances}
          onAdd={() => addComponent("Allowance")}
          onUpdate={(id, field, value) => updateComponent("Allowance", id, field, value)}
          onRemove={(id) => removeComponent("Allowance", id)}
        />

        <ComponentEditor
          title="Deductions"
          type="Deduction"
          items={deductions}
          onAdd={() => addComponent("Deduction")}
          onUpdate={(id, field, value) => updateComponent("Deduction", id, field, value)}
          onRemove={(id) => removeComponent("Deduction", id)}
        />

        <section className="rounded-2xl bg-slate-900 p-6 text-white shadow-sm">
          <h2 className="mb-4 text-lg font-bold">Payroll Preview</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Summary label="Basic Salary" amount={Number(basicSalary || 0)} />
            <Summary label="Allowances" amount={totalAllowances} />
            <Summary label="Gross Salary" amount={grossSalary} />
            <Summary label="Deductions" amount={totalDeductions} />
          </div>
          <div className="mt-4 rounded-xl bg-emerald-600 p-4">
            <p className="text-sm text-emerald-100">Net Salary</p>
            <p className="mt-1 text-2xl font-bold">
              TZS {netSalary.toLocaleString("en-TZ")}
            </p>
          </div>
        </section>

        <div className="flex flex-col justify-end gap-3 sm:flex-row">
          <Link
            href={`/dashboard/accounts/payroll/staff/${staffId}`}
            className="rounded-xl border border-slate-200 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-700"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      {children}
    </div>
  );
}

function Summary({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="rounded-xl bg-white/10 p-4">
      <p className="text-xs text-slate-300">{label}</p>
      <p className="mt-2 text-lg font-bold">
        TZS {amount.toLocaleString("en-TZ")}
      </p>
    </div>
  );
}

function ComponentEditor({
  title,
  type,
  items,
  onAdd,
  onUpdate,
  onRemove,
}: {
  title: string;
  type: "Allowance" | "Deduction";
  items: SalaryComponent[];
  onAdd: () => void;
  onUpdate: (
    id: string | number,
    field: keyof SalaryComponent,
    value: string | number | boolean
  ) => void;
  onRemove: (id: string | number) => void;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <button
          type="button"
          onClick={onAdd}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          + Add {type}
        </button>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Hakuna {title.toLowerCase()} zilizoongezwa.</p>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200 p-4">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Field label="Name">
                  <input
                    className={inputClass}
                    value={item.name}
                    onChange={(e) => onUpdate(item.id, "name", e.target.value)}
                    required
                  />
                </Field>
                <Field label="Amount (TZS)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    value={item.amount}
                    onChange={(e) => onUpdate(item.id, "amount", Number(e.target.value))}
                  />
                </Field>
                <Field label="Description">
                  <input
                    className={inputClass}
                    value={item.description}
                    onChange={(e) => onUpdate(item.id, "description", e.target.value)}
                  />
                </Field>
                <div className="flex items-end justify-between gap-3">
                  <label className="flex items-center gap-2 pb-3 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={item.active}
                      onChange={(e) => onUpdate(item.id, "active", e.target.checked)}
                    />
                    Active
                  </label>
                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    className="mb-2 text-sm font-semibold text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
