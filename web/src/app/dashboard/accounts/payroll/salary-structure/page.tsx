"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type SalaryStaffRow = {
  id: string | number;
  full_name: string | null;
  position: string | null;
  department: string | null;
  status: string | null;
};

type SalaryStructureRow = {
  id: string | number;
  staff_id: string | number;
  basic_salary: number | string | null;
  allowances: unknown;
  deductions: unknown;
  bank: string | null;
  account_number: string | null;
  status: string | null;
};

type SalaryComponent = {
  id: string | number;
  name: string;
  type: "Allowance" | "Deduction";
  amount: number;
  description: string;
  active: boolean;
};

type StaffSalary = {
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
};

type StaffOption = {
  id: string;
  full_name: string;
  position: string | null;
  department: string | null;
  status: string | null;
};

type PayrollSettings = {
  nssfEmployeeRate?: number;
  nssfEmployerRate?: number;
  nhifEmployeeRate?: number;
  nhifEmployerRate?: number;
  payeEnabled?: boolean;
};

function formatTZS(amount: number) {
  return `TZS ${amount.toLocaleString("en-TZ", {
    maximumFractionDigits: 2,
  })}`;
}

function calculatePaye(taxableIncome: number) {
  if (taxableIncome <= 270000) return 0;

  if (taxableIncome <= 520000) {
    return (taxableIncome - 270000) * 0.08;
  }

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

function calculateStaff(staff: StaffSalary, settings: PayrollSettings) {
  const totalAllowances = staff.allowances
    .filter((item) => item.active)
    .reduce((total, item) => total + item.amount, 0);

  const grossSalary = staff.basicSalary + totalAllowances;

  const nssfEmployeeRate = Number(settings.nssfEmployeeRate ?? 10);
  const nssfEmployerRate = Number(settings.nssfEmployerRate ?? 10);
  const nhifEmployeeRate = Number(settings.nhifEmployeeRate ?? 3);
  const nhifEmployerRate = Number(settings.nhifEmployerRate ?? 3);

  const nssfEmployee =
    grossSalary * (Math.max(nssfEmployeeRate, 0) / 100);
  const nssfEmployer =
    grossSalary * (Math.max(nssfEmployerRate, 0) / 100);
  const nhifEmployee =
    grossSalary * (Math.max(nhifEmployeeRate, 0) / 100);
  const nhifEmployer =
    grossSalary * (Math.max(nhifEmployerRate, 0) / 100);

  const paye =
    settings.payeEnabled === false
      ? 0
      : calculatePaye(
          Math.max(grossSalary - nssfEmployee - nhifEmployee, 0)
        );

  const staffDeductions = staff.deductions
    .filter((item) => item.active)
    .reduce((total, item) => total + item.amount, 0);

  const totalDeductions =
    nssfEmployee + nhifEmployee + paye + staffDeductions;

  const netSalary = Math.max(grossSalary - totalDeductions, 0);
  const employerContributions = nssfEmployer + nhifEmployer;
  const totalEmployerCost = grossSalary + employerContributions;

  return {
    totalAllowances,
    grossSalary,
    nssfEmployee,
    nssfEmployer,
    nhifEmployee,
    nhifEmployer,
    paye,
    staffDeductions,
    totalDeductions,
    netSalary,
    employerContributions,
    totalEmployerCost,
  };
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

export default function SalaryStructurePage() {
  const supabase = useMemo(() => createClient(), []);

  const [payrollSettings, setPayrollSettings] = useState<PayrollSettings>({
    nssfEmployeeRate: 10,
    nssfEmployerRate: 10,
    nhifEmployeeRate: 3,
    nhifEmployerRate: 3,
    payeEnabled: true,
  });

  const [staff, setStaff] = useState<StaffSalary[]>([]);
  const [availableStaff, setAvailableStaff] = useState<StaffOption[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [search, setSearch] = useState("");
  const [selectedStaffState, setSelectedStaff] = useState<StaffSalary | null>(null);
  const selectedStaff = selectedStaffState
    ? staff.find((person) => person.id === selectedStaffState.id) ?? selectedStaffState
    : null;
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [position, setPosition] = useState("");
  const [department, setDepartment] = useState("");
  const [basicSalary, setBasicSalary] = useState("");
  const [bank, setBank] = useState("CRDB");
  const [accountNumber, setAccountNumber] = useState("");

  // Allowance/Deduction form state
  const [showComponentForm, setShowComponentForm] = useState(false);
  const [componentType, setComponentType] =
    useState<"Allowance" | "Deduction">("Allowance");
  const [componentName, setComponentName] = useState("");
  const [componentAmount, setComponentAmount] = useState("");
  const [componentDescription, setComponentDescription] = useState("");
  const [componentActive, setComponentActive] = useState(true);
  const [editingComponentId, setEditingComponentId] = useState<
    string | number | null
  >(null);
  const [componentSaving, setComponentSaving] = useState(false);

  const loadSalaryProfiles = useCallback(async () => {
    setLoading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData.user) {
        throw new Error("Tafadhali ingia kwenye mfumo kwanza.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", authData.user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error(
          "Akaunti hii haina school_id. Tumia akaunti ya shule yenye school_id."
        );
      }

      const [staffResult, salaryResult] = await Promise.all([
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
      ]);

      if (staffResult.error) throw staffResult.error;
      if (salaryResult.error) throw salaryResult.error;

      const staffRows = (staffResult.data ?? []) as SalaryStaffRow[];
      const salaryRows = (salaryResult.data ?? []) as SalaryStructureRow[];

      const profiles: StaffSalary[] = salaryRows.flatMap((salary) => {
        const employee = staffRows.find(
          (person) => String(person.id) === String(salary.staff_id)
        );

        if (!employee) return [];

        return [
          {
            id: String(salary.id),
            staffId: String(employee.id),
            name: employee.full_name ?? "",
            position: employee.position ?? "",
            department: employee.department ?? "",
            basicSalary: Number(salary.basic_salary ?? 0),
            allowances: asComponents(salary.allowances),
            deductions: asComponents(salary.deductions),
            bank: salary.bank ?? "CRDB",
            accountNumber: salary.account_number ?? "",
            status:
              salary.status === "Inactive" ? "Inactive" : "Active",
          },
        ];
      });

      setStaff(profiles);

      const staffWithSalary = new Set(
        salaryRows.map((salary) => String(salary.staff_id))
      );

      setAvailableStaff(
        staffRows
          .filter((person) => !staffWithSalary.has(String(person.id)))
          .map((person) => ({
            id: String(person.id),
            full_name: String(person.full_name ?? ""),
            position: person.position ?? null,
            department: person.department ?? null,
            status: person.status ?? null,
          }))
      );
    } catch (error) {
      console.error("Failed to load salary profiles:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kupakia salary profiles."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadSalaryProfiles());
  }, [loadSalaryProfiles]);

  const loadPayrollSettings = useCallback(async () => {
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData.user) return;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", authData.user.id)
        .single();

      if (profileError) throw profileError;
      if (!profile?.school_id) return;

      const { data, error } = await supabase
        .from("payroll_settings")
        .select(
          "nssf_employee_rate, nssf_employer_rate, nhif_employee_rate, nhif_employer_rate, paye_enabled"
        )
        .eq("school_id", profile.school_id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setPayrollSettings({
          nssfEmployeeRate: Number(data.nssf_employee_rate),
          nssfEmployerRate: Number(data.nssf_employer_rate),
          nhifEmployeeRate: Number(data.nhif_employee_rate),
          nhifEmployerRate: Number(data.nhif_employer_rate),
          payeEnabled: data.paye_enabled,
        });
      }
    } catch (error) {
      console.error("Imeshindwa kupakia Payroll Settings:", error);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPayrollSettings());
  }, [loadPayrollSettings]);

  

  const filteredStaff = useMemo(() => {
    const query = search.toLowerCase().trim();
    if (!query) return staff;

    return staff.filter(
      (person) =>
        person.name.toLowerCase().includes(query) ||
        person.position.toLowerCase().includes(query) ||
        person.department.toLowerCase().includes(query)
    );
  }, [staff, search]);

  const totals = useMemo(
    () =>
      staff.reduce(
        (total, person) => {
          const calculation = calculateStaff(person, payrollSettings);
          total.basic += person.basicSalary;
          total.allowances += calculation.totalAllowances;
          total.gross += calculation.grossSalary;
          total.deductions += calculation.totalDeductions;
          total.net += calculation.netSalary;
          return total;
        },
        { basic: 0, allowances: 0, gross: 0, deductions: 0, net: 0 }
      ),
    [staff, payrollSettings]
  );

  async function addStaff() {
    if (!selectedStaffId || !basicSalary.trim()) {
      alert("Tafadhali chagua mfanyakazi na ujaze Basic Salary.");
      return;
    }

    const salary = Number(basicSalary);

    if (!Number.isFinite(salary) || salary <= 0) {
      alert("Weka basic salary iliyo sahihi.");
      return;
    }

    const employee = availableStaff.find(
      (person) => person.id === selectedStaffId
    );

    if (!employee) {
      alert(
        "Mfanyakazi uliyemchagua hayupo tena kwenye orodha. Tafadhali funga form na uifungue tena."
      );
      return;
    }

    setSaving(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData.user) {
        throw new Error("Tafadhali ingia kwanza.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id")
        .eq("id", authData.user.id)
        .single();

      if (profileError) throw profileError;
      if (!profile?.school_id) {
        throw new Error("Akaunti hii haina school_id ya shule.");
      }

      const { data: existingSalary, error: existingSalaryError } =
        await supabase
          .from("salary_structures")
          .select("id")
          .eq("school_id", profile.school_id)
          .eq("staff_id", selectedStaffId)
          .maybeSingle();

      if (existingSalaryError) throw existingSalaryError;
      if (existingSalary) {
        throw new Error(
          "Mfanyakazi huyu tayari ana Salary Profile. Tafadhali refresh ukurasa."
        );
      }

      const { data: salaryProfile, error: salaryError } = await supabase
        .from("salary_structures")
        .insert({
          school_id: profile.school_id,
          staff_id: selectedStaffId,
          basic_salary: salary,
          allowances: [],
          deductions: [],
          bank,
          account_number: accountNumber.trim(),
          status: "Active",
        })
        .select(
          "id, staff_id, basic_salary, allowances, deductions, bank, account_number, status"
        )
        .single();

      if (salaryError) throw salaryError;

      const newStaff: StaffSalary = {
        id: String(salaryProfile.id),
        staffId: String(employee.id),
        name: employee.full_name ?? "",
        position: employee.position ?? "",
        department: employee.department ?? "",
        basicSalary: Number(salaryProfile.basic_salary ?? 0),
        allowances: asComponents(salaryProfile.allowances),
        deductions: asComponents(salaryProfile.deductions),
        bank: salaryProfile.bank ?? "CRDB",
        accountNumber: salaryProfile.account_number ?? "",
        status:
          salaryProfile.status === "Inactive" ? "Inactive" : "Active",
      };

      setStaff((current) => [...current, newStaff]);
      setAvailableStaff((current) =>
        current.filter((person) => person.id !== selectedStaffId)
      );
      setSelectedStaffId("");
      setPosition("");
      setDepartment("");
      setBasicSalary("");
      setBank("CRDB");
      setAccountNumber("");
      setShowAddStaff(false);
    } catch (error) {
      console.error("Failed to create salary profile:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuhifadhi salary profile."
      );
    } finally {
      setSaving(false);
    }
  }

  function resetComponentForm() {
    setComponentName("");
    setComponentAmount("");
    setComponentDescription("");
    setComponentActive(true);
    setEditingComponentId(null);
    setShowComponentForm(false);
  }

  function openNewComponentForm(type: "Allowance" | "Deduction") {
    setComponentType(type);
    setComponentName("");
    setComponentAmount("");
    setComponentDescription("");
    setComponentActive(true);
    setEditingComponentId(null);
    setShowComponentForm(true);
  }

  function editSalaryComponent(
    component: SalaryComponent,
    type: "Allowance" | "Deduction"
  ) {
    setComponentType(type);
    setComponentName(component.name);
    setComponentAmount(String(component.amount));
    setComponentDescription(component.description);
    setComponentActive(component.active);
    setEditingComponentId(component.id);
    setShowComponentForm(true);
  }

  async function saveSalaryComponent() {
    if (!selectedStaff) return;

    const name = componentName.trim();
    const amount = Number(componentAmount);

    if (!name) {
      alert("Tafadhali weka jina la component.");
      return;
    }

    if (!componentAmount.trim() || !Number.isFinite(amount) || amount <= 0) {
      alert("Tafadhali weka kiasi sahihi kinachozidi sifuri.");
      return;
    }

    const currentStaff = staff.find(
      (person) => person.id === selectedStaff.id
    );

    if (!currentStaff) {
      alert("Salary profile haijapatikana. Tafadhali refresh ukurasa.");
      return;
    }

    const column =
      componentType === "Allowance" ? "allowances" : "deductions";

    const currentComponents =
      componentType === "Allowance"
        ? currentStaff.allowances
        : currentStaff.deductions;

    const component: SalaryComponent = {
      id: editingComponentId ?? crypto.randomUUID(),
      name,
      type: componentType,
      amount,
      description: componentDescription.trim(),
      active: componentActive,
    };

    const updatedComponents = editingComponentId !== null
      ? currentComponents.map((item) =>
          String(item.id) === String(editingComponentId)
            ? component
            : item
        )
      : [...currentComponents, component];

    setComponentSaving(true);

    try {
      const { error } = await supabase
        .from("salary_structures")
        .update({ [column]: updatedComponents })
        .eq("id", currentStaff.id);

      if (error) throw error;

      const updatedStaff: StaffSalary =
        componentType === "Allowance"
          ? { ...currentStaff, allowances: updatedComponents }
          : { ...currentStaff, deductions: updatedComponents };

      setStaff((current) =>
        current.map((person) =>
          person.id === currentStaff.id ? updatedStaff : person
        )
      );
      setSelectedStaff(updatedStaff);
      resetComponentForm();

      alert(
        editingComponentId !== null
          ? "Component imehaririwa na kuhifadhiwa kikamilifu."
          : "Component imeongezwa na kuhifadhiwa kikamilifu."
      );
    } catch (error) {
      console.error("Failed to save salary component:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuhifadhi component."
      );
    } finally {
      setComponentSaving(false);
    }
  }

  async function toggleSalaryComponent(
    component: SalaryComponent,
    type: "Allowance" | "Deduction"
  ) {
    if (!selectedStaff) return;

    const currentStaff = staff.find(
      (person) => person.id === selectedStaff.id
    );
    if (!currentStaff) return;

    const column = type === "Allowance" ? "allowances" : "deductions";
    const currentComponents =
      type === "Allowance"
        ? currentStaff.allowances
        : currentStaff.deductions;

    const updatedComponents = currentComponents.map((item) =>
      String(item.id) === String(component.id)
        ? { ...item, active: !item.active }
        : item
    );

    try {
      const { error } = await supabase
        .from("salary_structures")
        .update({ [column]: updatedComponents })
        .eq("id", currentStaff.id);

      if (error) throw error;

      const updatedStaff: StaffSalary =
        type === "Allowance"
          ? { ...currentStaff, allowances: updatedComponents }
          : { ...currentStaff, deductions: updatedComponents };

      setStaff((current) =>
        current.map((person) =>
          person.id === currentStaff.id ? updatedStaff : person
        )
      );
      setSelectedStaff(updatedStaff);
    } catch (error) {
      console.error("Failed to update component status:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kubadilisha component status."
      );
    }
  }

  async function toggleStaffStatus(staffId: string) {
    const person = staff.find((item) => item.id === staffId);
    if (!person) return;

    const nextStatus: "Active" | "Inactive" =
      person.status === "Active" ? "Inactive" : "Active";

    try {
      const { error: salaryError } = await supabase
        .from("salary_structures")
        .update({ status: nextStatus })
        .eq("id", person.id);

      if (salaryError) throw salaryError;

      const { error: staffError } = await supabase
        .from("staff")
        .update({ status: nextStatus })
        .eq("id", person.staffId);

      if (staffError) {
        throw new Error(
          `Salary status imebadilika, lakini staff status haikubadilika: ${staffError.message}`
        );
      }

      setStaff((current) =>
        current.map((item) =>
          item.id === staffId ? { ...item, status: nextStatus } : item
        )
      );
    } catch (error) {
      console.error("Failed to update staff status:", error);
      alert(
        error instanceof Error
          ? error.message
          : "Imeshindikana kubadilisha status."
      );
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
            Accounts &amp; Finance
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Salary Structure
          </h1>
          <p className="mt-2 text-slate-500">
            Manage basic salaries, allowances, deductions and net salaries
            for staff.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <a
            href="/dashboard/accounts/payroll"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            â† Payroll
          </a>
          <button
            type="button"
            onClick={() => setShowAddStaff(true)}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            + Add Staff Salary
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
          Salary Calculation
        </p>
        <h2 className="mt-1 text-lg font-bold text-slate-900">
          Basic Salary + Allowances = Gross Salary
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Gross Salary âˆ’ Deductions = Net Salary
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Basic Salary", totals.basic, "text-slate-900"],
          ["Allowances", totals.allowances, "text-emerald-700"],
          ["Gross Salary", totals.gross, "text-slate-900"],
          ["Deductions", totals.deductions, "text-red-600"],
          ["Net Payroll", totals.net, "text-emerald-800"],
        ].map(([label, amount, color]) => (
          <div
            key={String(label)}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{label}</p>
            <p className={`mt-2 text-xl font-bold ${color}`}>
              {formatTZS(Number(amount))}
            </p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Staff Salary Accounts
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Salary profiles used when generating payroll.
            </p>
          </div>
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search staff..."
            className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-emerald-500 md:w-72"
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead className="bg-slate-50">
              <tr>
                {[
                  "Staff",
                  "Basic",
                  "Allowances",
                  "Gross",
                  "Deductions",
                  "Net",
                  "Bank",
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
              {filteredStaff.map((person) => {
                const calculation = calculateStaff(person, payrollSettings);

                return (
                  <tr key={person.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4">
                      <p className="font-bold text-slate-900">
                        {person.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {person.position} â€¢ {person.department}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {formatTZS(person.basicSalary)}
                    </td>
                    <td className="px-6 py-4 text-sm font-semibold text-emerald-700">
                      {formatTZS(calculation.totalAllowances)}
                    </td>
                    <td className="px-6 py-4 text-sm font-bold">
                      {formatTZS(calculation.grossSalary)}
                    </td>
                    <td className="px-6 py-4 text-sm font-semibold text-red-600">
                      {formatTZS(calculation.totalDeductions)}
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-emerald-700">
                      {formatTZS(calculation.netSalary)}
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-sm font-semibold">{person.bank}</p>
                      <p className="text-xs text-slate-400">
                        {person.accountNumber || "No account"}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          person.status === "Active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {person.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => setSelectedStaff(person)}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">
            Loading salary profiles...
          </p>
        ) : filteredStaff.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No staff salary profiles found.
          </div>
        ) : null}
      </section>

      {showAddStaff && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Add Staff Salary
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Create a salary profile for a staff member.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddStaff(false);
                  setSelectedStaffId("");
                  setPosition("");
                  setDepartment("");
                  setBasicSalary("");
                }}
                className="rounded-xl px-3 py-2 text-slate-500 hover:bg-slate-100"
              >
                âœ•
              </button>
            </div>

            <div className="space-y-5 px-6 py-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Staff Name *
                  </label>
                  <select
                    value={selectedStaffId}
                    onChange={(event) => {
                      const nextId = event.target.value;
                      const employee = availableStaff.find(
                        (person) => person.id === nextId
                      );
                      setSelectedStaffId(nextId);
                      setPosition(employee?.position ?? "");
                      setDepartment(employee?.department ?? "");
                    }}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                    required
                  >
                    <option value="">-- Chagua mfanyakazi --</option>
                    {availableStaff.map((person) => (
                      <option key={person.id} value={person.id}>
                        {person.full_name}
                      </option>
                    ))}
                  </select>
                  {availableStaff.length === 0 && (
                    <p className="mt-2 text-xs text-amber-700">
                      Hakuna mfanyakazi aliyebaki bila Salary Profile.
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Position *
                  </label>
                  <input
                    value={position}
                    readOnly
                    placeholder="Hujazwa baada ya kuchagua staff"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Department *
                  </label>
                  <input
                    value={department}
                    readOnly
                    placeholder="Hujazwa baada ya kuchagua staff"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Basic Salary *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={basicSalary}
                    onChange={(event) => setBasicSalary(event.target.value)}
                    placeholder="e.g. 800000"
                    className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Bank
                  </label>
                  <select
                    value={bank}
                    onChange={(event) => setBank(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                  >
                    <option>CRDB</option>
                    <option>NMB</option>
                    <option>NBC</option>
                    <option>Equity</option>
                    <option>Stanbic</option>
                    <option>Absa</option>
                    <option>Exim Bank</option>
                    <option>Other</option>
                  </select>
                </div>

                <div>
                  <label className="text-sm font-semibold text-slate-700">
                    Bank Account
                  </label>
                  <input
                    value={accountNumber}
                    onChange={(event) =>
                      setAccountNumber(event.target.value)
                    }
                    placeholder="Account number"
                    className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                Allowances and deductions can be configured after creating
                the salary profile.
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-slate-100 px-6 py-5">
              <button
                type="button"
                onClick={() => {
                  setShowAddStaff(false);
                  setSelectedStaffId("");
                  setPosition("");
                  setDepartment("");
                  setBasicSalary("");
                }}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={addStaff}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Create Salary Profile"}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedStaff && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-4xl rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Salary Profile
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  {selectedStaff.name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedStaff.position} â€¢ {selectedStaff.department}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedStaff(null);
                  resetComponentForm();
                }}
                className="rounded-xl px-3 py-2 text-slate-500 hover:bg-slate-100"
              >
                âœ•
              </button>
            </div>

            <div className="max-h-[70vh] space-y-6 overflow-y-auto px-6 py-6">
              {(() => {
                const calculation = calculateStaff(
                  selectedStaff,
                  payrollSettings
                );

                return (
                  <>
                    <section>
                      <h3 className="font-bold text-slate-900">
                        Salary Summary
                      </h3>
                      <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                          ["Basic Salary", selectedStaff.basicSalary],
                          ["Allowances", calculation.totalAllowances],
                          ["Gross Salary", calculation.grossSalary],
                          ["Net Salary", calculation.netSalary],
                        ].map(([label, amount]) => (
                          <div
                            key={String(label)}
                            className="rounded-2xl bg-slate-50 p-4"
                          >
                            <p className="text-xs text-slate-500">{label}</p>
                            <p className="mt-2 font-bold text-slate-900">
                              {formatTZS(Number(amount))}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="rounded-2xl border border-emerald-200 p-5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-bold text-slate-900">
                          Allowances
                        </h3>
                        <button
                          type="button"
                          onClick={() => openNewComponentForm("Allowance")}
                          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                        >
                          + Add Allowance
                        </button>
                      </div>

                      <div className="mt-3 space-y-2">
                        {selectedStaff.allowances.length === 0 ? (
                          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                            No allowances configured.
                          </p>
                        ) : (
                          selectedStaff.allowances.map((item) => (
                            <div
                              key={String(item.id)}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                            >
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {item.name}
                                </p>
                                <p className="mt-1 text-xs text-slate-400">
                                  {item.description || "No description"}
                                </p>
                                <p
                                  className={`mt-1 text-xs font-semibold ${
                                    item.active
                                      ? "text-emerald-700"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {item.active ? "Active" : "Inactive"}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <p className="mr-2 font-bold text-emerald-700">
                                  {formatTZS(item.amount)}
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    editSalaryComponent(item, "Allowance")
                                  }
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void toggleSalaryComponent(
                                      item,
                                      "Allowance"
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                                >
                                  {item.active ? "Deactivate" : "Activate"}
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </section>

                    <section>
                      <h3 className="font-bold text-slate-900">
                        Statutory Deductions
                      </h3>
                      {[
                        ["NSSF â€” Employee", calculation.nssfEmployee],
                        ["NHIF / Health Insurance", calculation.nhifEmployee],
                        ["PAYE", calculation.paye],
                      ].map(([label, amount]) => (
                        <div
                          key={String(label)}
                          className="mt-2 flex items-center justify-between rounded-xl border border-slate-200 p-4"
                        >
                          <span className="font-semibold text-slate-900">
                            {label}
                          </span>
                          <span className="font-bold text-red-600">
                            {formatTZS(Number(amount))}
                          </span>
                        </div>
                      ))}
                    </section>

                    <section className="rounded-2xl border border-red-200 p-5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-bold text-slate-900">
                          Staff Deductions
                        </h3>
                        <button
                          type="button"
                          onClick={() => openNewComponentForm("Deduction")}
                          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                        >
                          + Add Deduction
                        </button>
                      </div>

                      <div className="mt-3 space-y-2">
                        {selectedStaff.deductions.length === 0 ? (
                          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                            No staff deductions configured.
                          </p>
                        ) : (
                          selectedStaff.deductions.map((item) => (
                            <div
                              key={String(item.id)}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                            >
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {item.name}
                                </p>
                                <p className="mt-1 text-xs text-slate-400">
                                  {item.description || "No description"}
                                </p>
                                <p
                                  className={`mt-1 text-xs font-semibold ${
                                    item.active
                                      ? "text-red-600"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {item.active ? "Active" : "Inactive"}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <p className="mr-2 font-bold text-red-600">
                                  {formatTZS(item.amount)}
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    editSalaryComponent(item, "Deduction")
                                  }
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void toggleSalaryComponent(
                                      item,
                                      "Deduction"
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                                >
                                  {item.active ? "Deactivate" : "Activate"}
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </section>

                    <section className="rounded-2xl border border-red-100 bg-red-50 p-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-red-700">
                            Total Employee Deductions
                          </p>
                          <p className="mt-1 text-xs text-red-500">
                            Statutory + Staff Deductions
                          </p>
                        </div>
                        <p className="text-xl font-bold text-red-700">
                          {formatTZS(calculation.totalDeductions)}
                        </p>
                      </div>
                    </section>

                    <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-emerald-700">
                            Net Salary
                          </p>
                          <p className="mt-1 text-xs text-emerald-600">
                            Gross Salary âˆ’ Total Employee Deductions
                          </p>
                        </div>
                        <p className="text-2xl font-bold text-emerald-800">
                          {formatTZS(calculation.netSalary)}
                        </p>
                      </div>
                    </section>

                    <section>
                      <h3 className="font-bold text-slate-900">
                        Employer Contributions
                      </h3>
                      {[
                        ["NSSF â€” Employer", calculation.nssfEmployer],
                        ["NHIF â€” Employer", calculation.nhifEmployer],
                      ].map(([label, amount]) => (
                        <div
                          key={String(label)}
                          className="mt-2 flex items-center justify-between rounded-xl border border-slate-200 p-4"
                        >
                          <span className="font-semibold text-slate-900">
                            {label}
                          </span>
                          <span className="font-bold text-purple-700">
                            {formatTZS(Number(amount))}
                          </span>
                        </div>
                      ))}
                    </section>

                    <section className="rounded-2xl border border-purple-200 bg-purple-50 p-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-purple-700">
                            Total Employer Cost
                          </p>
                          <p className="mt-1 text-xs text-purple-600">
                            Gross Salary + Employer Contributions
                          </p>
                        </div>
                        <p className="text-2xl font-bold text-purple-800">
                          {formatTZS(calculation.totalEmployerCost)}
                        </p>
                      </div>
                    </section>

                    <section className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl border border-slate-200 p-4">
                        <p className="text-xs text-slate-400">Payment Bank</p>
                        <p className="mt-1 font-bold text-slate-900">
                          {selectedStaff.bank}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          {selectedStaff.accountNumber || "No account number"}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200 p-4">
                        <p className="text-xs text-slate-400">
                          Employment Status
                        </p>
                        <p className="mt-1 font-bold text-slate-900">
                          {selectedStaff.status}
                        </p>
                      </div>
                    </section>
                  </>
                );
              })()}
            </div>

            {showComponentForm && (
              <div className="border-t border-slate-100 bg-slate-50 px-6 py-5">
                <h3 className="font-bold text-slate-900">
                  {editingComponentId !== null ? "Edit" : "Add"}{" "}
                  {componentType}
                </h3>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="text-sm font-semibold text-slate-700">
                      Component Name *
                    </label>
                    <input
                      value={componentName}
                      onChange={(event) =>
                        setComponentName(event.target.value)
                      }
                      placeholder={
                        componentType === "Allowance"
                          ? "e.g. Transport Allowance"
                          : "e.g. Staff Loan"
                      }
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-semibold text-slate-700">
                      Monthly Amount (TZS) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={componentAmount}
                      onChange={(event) =>
                        setComponentAmount(event.target.value)
                      }
                      placeholder="e.g. 150000"
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-sm font-semibold text-slate-700">
                      Description
                    </label>
                    <input
                      value={componentDescription}
                      onChange={(event) =>
                        setComponentDescription(event.target.value)
                      }
                      placeholder="Optional description"
                      className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={componentActive}
                      onChange={(event) =>
                        setComponentActive(event.target.checked)
                      }
                    />
                    Active component
                  </label>
                </div>

                <div className="mt-5 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={resetComponentForm}
                    disabled={componentSaving}
                    className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={componentSaving}
                    onClick={() => void saveSalaryComponent()}
                    className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {componentSaving ? "Saving..." : "Save Component"}
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-between gap-3 border-t border-slate-100 px-6 py-5">
              <button
                type="button"
                onClick={() => void toggleStaffStatus(selectedStaff.id)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {selectedStaff.status === "Active"
                  ? "Deactivate Staff"
                  : "Activate Staff"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedStaff(null);
                  resetComponentForm();
                }}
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


