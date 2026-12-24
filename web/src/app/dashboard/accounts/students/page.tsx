
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type FeeItem = {
  id: string | number;
  name: string;
  amount: number;
  required: boolean;
};

type FeeStructure = {
  id: string;
  schoolId: string;
  name: string;
  academicYear: number;
  className: string;
  description: string;
  status: "Active" | "Inactive";
  items: FeeItem[];
};

type Student = {
  id: string;
  schoolId: string;
  student: string;
  admissionNo: string;
  className: string;
  parent: string;
};

type StudentAccount = Student & {
  totalFees: number;
  paid: number;
  balance: number;
  credit: number;
  status: "Paid" | "Partial" | "Unpaid" | "Credit";
};

type PaymentRow = {
  id: string | number;
  school_id: string;
  student_id: string | null;
  student_name: string | null;
  amount: number | string | null;
  status: string | null;
};

function formatAmount(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function normalizeName(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function getLatestFeeStructures(structures: FeeStructure[]) {
  const latest = new Map<string, FeeStructure>();

  for (const structure of structures) {
    if (structure.status !== "Active") continue;

    const key = `${structure.schoolId}::${normalizeName(
      structure.className
    )}`;

    if (!normalizeName(structure.className)) continue;

    const current = latest.get(key);

    if (!current || structure.academicYear > current.academicYear) {
      latest.set(key, structure);
    }
  }

  return latest;
}

function getFeeForStudent(
  latestStructures: Map<string, FeeStructure>,
  student: Student
) {
  const key = `${student.schoolId}::${normalizeName(student.className)}`;
  const structure = latestStructures.get(key);

  if (!structure) return 0;

  return structure.items.reduce((total, item) => {
    if (item.required === false) return total;

    const amount = Number(item.amount);

    if (!Number.isFinite(amount) || amount < 0) return total;

    return total + amount;
  }, 0);
}

export default function StudentAccountsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [accounts, setAccounts] = useState<StudentAccount[]>([]);
  const [search, setSearch] = useState("");
  const [selectedAccount, setSelectedAccount] =
    useState<StudentAccount | null>(null);
  const [feeStructures, setFeeStructures] =
    useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadStudentAccounts() {
      setLoading(true);
      setLoadError("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error("Hujaingia kwenye mfumo. Tafadhali ingia tena.");
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id, role")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (!profile) {
          throw new Error("Taarifa za akaunti hazijapatikana.");
        }

        const isOwner = String(profile.role).toLowerCase() === "owner";

        if (!isOwner && !profile.school_id) {
          throw new Error("Akaunti hii haijahusishwa na shule.");
        }

        let studentsQuery = supabase
          .from("students")
          .select(
            "id, school_id, full_name, admission_number, class_name, parent_name"
          )
          .order("full_name", { ascending: true });

        let feesQuery = supabase
          .from("fee_structures")
          .select(
            "id, school_id, name, year, class_name, description, items, status"
          )
          .order("year", { ascending: false });

        let paymentsQuery = supabase
          .from("payments")
          .select(
            "id, school_id, student_id, student_name, amount, status"
          );

        if (!isOwner) {
          studentsQuery = studentsQuery.eq(
            "school_id",
            profile.school_id
          );

          feesQuery = feesQuery.eq("school_id", profile.school_id);

          paymentsQuery = paymentsQuery.eq(
            "school_id",
            profile.school_id
          );
        }

        const [studentsResult, feesResult, paymentsResult] =
          await Promise.all([
            studentsQuery,
            feesQuery,
            paymentsQuery,
          ]);

        if (studentsResult.error) throw studentsResult.error;
        if (feesResult.error) throw feesResult.error;
        if (paymentsResult.error) throw paymentsResult.error;

        if (cancelled) return;

        const structures: FeeStructure[] = (
          feesResult.data ?? []
        ).map((row) => ({
          id: String(row.id),
          schoolId: String(row.school_id),
          name: row.name ?? "",
          academicYear: Number(row.year ?? 0),
          className: row.class_name ?? "",
          description: row.description ?? "",
          status: row.status === "Inactive" ? "Inactive" : "Active",
          items: Array.isArray(row.items)
            ? row.items.map(
                (
                  item: {
                    id?: string | number;
                    name?: string;
                    amount?: number | string;
                    required?: boolean;
                  },
                  index: number
                ) => ({
                  id: item.id ?? index + 1,
                  name: item.name ?? "",
                  amount: Number(item.amount ?? 0),
                  required: item.required !== false,
                })
              )
            : [],
        }));

        setFeeStructures(structures);

        const loadedStudents: Student[] = (
          studentsResult.data ?? []
        ).map((row) => ({
          id: String(row.id),
          schoolId: String(row.school_id),
          student: row.full_name ?? "",
          admissionNo: row.admission_number ?? "",
          className: row.class_name ?? "",
          parent: row.parent_name ?? "",
        }));

        const paymentRows: PaymentRow[] = (paymentsResult.data ?? []).map(
          (row) => ({
            id: row.id,
            school_id: String(row.school_id),
            student_id: row.student_id
              ? String(row.student_id)
              : null,
            student_name: row.student_name ?? "",
            amount: row.amount ?? 0,
            status: row.status ?? "",
          })
        );

        const latestStructures = getLatestFeeStructures(structures);

        const verifiedPayments = paymentRows.filter(
          (payment) =>
            String(payment.status ?? "").toLowerCase() === "verified"
        );

        const calculatedAccounts: StudentAccount[] = loadedStudents.map(
          (student) => {
            const studentTotalFees = getFeeForStudent(
              latestStructures,
              student
            );

            const paid = verifiedPayments
              .filter((payment) => {
                if (payment.school_id !== student.schoolId) return false;

                if (payment.student_id) {
                  return payment.student_id === student.id;
                }

                return (
                  normalizeName(payment.student_name) ===
                  normalizeName(student.student)
                );
              })
              .reduce((total, payment) => {
                const amount = Number(payment.amount ?? 0);

                return Number.isFinite(amount) && amount > 0
                  ? total + amount
                  : total;
              }, 0);

            const balance = studentTotalFees - paid;
            const credit = Math.max(paid - studentTotalFees, 0);

            const status: StudentAccount["status"] =
              studentTotalFees <= 0
                ? paid > 0
                  ? "Credit"
                  : "Unpaid"
                : balance < 0
                  ? "Credit"
                  : balance === 0
                    ? "Paid"
                    : paid > 0
                      ? "Partial"
                      : "Unpaid";

            return {
              ...student,
              totalFees: studentTotalFees,
              paid,
              balance: Math.max(balance, 0),
              credit,
              status,
            };
          }
        );

        setAccounts(calculatedAccounts);
      } catch (error) {
        console.error("Failed to load student accounts:", error);

        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupakia akaunti za wanafunzi."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadStudentAccounts();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const filteredAccounts = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    if (!searchText) return accounts;

    return accounts.filter(
      (account) =>
        account.student.toLowerCase().includes(searchText) ||
        account.admissionNo.toLowerCase().includes(searchText) ||
        account.parent.toLowerCase().includes(searchText) ||
        account.className.toLowerCase().includes(searchText)
    );
  }, [accounts, search]);

  const totalFees = accounts.reduce(
    (total, account) => total + account.totalFees,
    0
  );

  const totalPaid = accounts.reduce(
    (total, account) => total + account.paid,
    0
  );

  const totalBalance = accounts.reduce(
    (total, account) => total + account.balance,
    0
  );

  const totalCredit = accounts.reduce(
    (total, account) => total + account.credit,
    0
  );

  const activeStructureCount = feeStructures.filter(
    (structure) => structure.status === "Active"
  ).length;

  const latestStructures = useMemo(
    () => getLatestFeeStructures(feeStructures),
    [feeStructures]
  );

  function getAccountFeeStructure(account: StudentAccount) {
    const key = `${account.schoolId}::${normalizeName(account.className)}`;
    return latestStructures.get(key);
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold text-emerald-600">
          Accounts &amp; Finance
        </p>

        <h1 className="mt-1 text-3xl font-black text-slate-900">
          Student Accounts
        </h1>

        <p className="mt-2 text-slate-500">
          Track school fees, verified payments and outstanding balances
          for every student.
        </p>
      </div>

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-bold text-emerald-800">
              Supabase Data Connected
            </p>

            <p className="mt-1 text-xs text-emerald-700">
              Student accounts use students, fee structures and verified
              payments from the database.
            </p>
          </div>

          <span className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">
            {activeStructureCount} Active
          </span>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Fees</p>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatAmount(totalFees)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Paid</p>
          <p className="mt-2 text-2xl font-black text-emerald-600">
            {formatAmount(totalPaid)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Outstanding Balance</p>
          <p className="mt-2 text-2xl font-black text-red-600">
            {formatAmount(totalBalance)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Student Credit</p>
          <p className="mt-2 text-2xl font-black text-blue-600">
            {formatAmount(totalCredit)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <input
          type="text"
          placeholder="Search student, admission number, parent or class..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">
            Student Fee Accounts
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Uses the newest active fee structure for each school and class.
            Only required fee items are included.
          </p>
        </div>

        {loading ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            Loading student accounts...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1150px] text-left">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Student
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Admission No.
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Class
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Parent
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Total Fees
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Paid
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Balance
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Status
                  </th>
                  <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredAccounts.map((account) => (
                  <tr key={account.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <p className="font-bold text-slate-900">
                        {account.student}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {account.admissionNo || "—"}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                        {account.className || "—"}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {account.parent || "—"}
                    </td>

                    <td className="px-5 py-4 font-semibold text-slate-800">
                      {formatAmount(account.totalFees)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-emerald-600">
                      {formatAmount(account.paid)}
                    </td>

                    <td className="px-5 py-4 font-bold text-red-600">
                      {formatAmount(account.balance)}
                      {account.credit > 0 && (
                        <p className="mt-1 text-xs font-semibold text-blue-600">
                          Credit: {formatAmount(account.credit)}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          account.status === "Paid"
                            ? "bg-emerald-100 text-emerald-700"
                            : account.status === "Partial"
                              ? "bg-amber-100 text-amber-700"
                              : account.status === "Credit"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-red-100 text-red-700"
                        }`}
                      >
                        {account.status}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <button
                        type="button"
                        onClick={() => setSelectedAccount(account)}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
                      >
                        View Account
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !loadError && filteredAccounts.length === 0 && (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            No student accounts found.
          </div>
        )}
      </div>

      {selectedAccount && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Student Fee Account
                </p>

                <h2 className="mt-1 text-xl font-black text-slate-900">
                  {selectedAccount.student}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                aria-label="Close account details"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">Student</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selectedAccount.student}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">
                    Admission Number
                  </p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selectedAccount.admissionNo || "—"}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">Class</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selectedAccount.className || "—"}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">Parent</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selectedAccount.parent || "—"}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Fee Source
                </p>

                <p className="mt-1 text-sm font-bold text-emerald-800">
                  {getAccountFeeStructure(selectedAccount)?.name ??
                    "No active fee structure"}
                </p>

                {selectedAccount.totalFees === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    Hakuna ada hai inayolingana na shule na darasa hili.
                    Thibitisha Fee Structure kabla ya kutumia salio hili.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-700">
                    Total School Fees
                  </p>
                  <p className="font-black text-slate-900">
                    {formatAmount(selectedAccount.totalFees)}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <p className="font-bold text-slate-700">Total Paid</p>
                  <p className="font-black text-emerald-600">
                    {formatAmount(selectedAccount.paid)}
                  </p>
                </div>

                <div className="my-4 border-t border-slate-200" />

                <div className="flex items-center justify-between">
                  <p className="text-lg font-bold text-slate-700">
                    Outstanding Balance
                  </p>
                  <p className="text-xl font-black text-red-600">
                    {formatAmount(selectedAccount.balance)}
                  </p>
                </div>

                {selectedAccount.credit > 0 && (
                  <div className="mt-4 flex items-center justify-between">
                    <p className="font-bold text-blue-700">
                      Student Credit
                    </p>
                    <p className="font-black text-blue-700">
                      {formatAmount(selectedAccount.credit)}
                    </p>
                  </div>
                )}

                <div className="mt-5 flex items-center justify-between">
                  <p className="font-bold text-slate-700">
                    Account Status
                  </p>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      selectedAccount.status === "Paid"
                        ? "bg-emerald-100 text-emerald-700"
                        : selectedAccount.status === "Partial"
                          ? "bg-amber-100 text-amber-700"
                          : selectedAccount.status === "Credit"
                            ? "bg-blue-100 text-blue-700"
                            : "bg-red-100 text-red-700"
                    }`}
                  >
                    {selectedAccount.status}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-sm font-bold text-slate-700">
                  Account Calculation
                </p>

                <p className="mt-2 text-xs text-slate-500">
                  Total Fees − Verified Payments = Balance
                </p>

                <p className="mt-2 text-sm font-black text-slate-900">
                  {formatAmount(selectedAccount.totalFees)} −{" "}
                  {formatAmount(selectedAccount.paid)} ={" "}
                  {formatAmount(
                    selectedAccount.totalFees - selectedAccount.paid
                  )}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-100 px-6 py-5">
              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-700"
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
