
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type StudentAccount = {
  id: string;
  student: string;
  admissionNo: string;
  className: string;
  parent: string;
  totalFees: number;
  paid: number;
  balance: number;
  status: "Paid" | "Partial" | "Unpaid";
};

type StudentRow = {
  id: string;
  school_id: string;
  full_name: string;
  admission_number: string | null;
  class_name: string | null;
  parent_name: string | null;
};

type FeeItem = {
  id?: string | number;
  name?: string;
  amount?: number | string;
  required?: boolean;
};

type FeeStructureRow = {
  id: string;
  school_id: string;
  class_name: string;
  year: number | string;
  items: FeeItem[] | null;
  status: string;
};

type PaymentRow = {
  id: string;
  student_id: string | null;
  student_name: string | null;
  amount: number | string;
  status: string;
};

function formatAmount(amount: number) {
  return `TZS ${amount.toLocaleString("en-TZ")}`;
}

function getTotalFees(items: FeeItem[] | null) {
  if (!Array.isArray(items)) return 0;

  return items.reduce((total, item) => {
    if (item.required === false) return total;
    return total + Number(item.amount || 0);
  }, 0);
}

function getAccountStatus(
  paid: number,
  balance: number
): StudentAccount["status"] {
  if (balance <= 0) return "Paid";
  if (paid > 0) return "Partial";
  return "Unpaid";
}

export default function OutstandingFeesPage() {
  const supabase = createClient();

  const [accounts, setAccounts] = useState<StudentAccount[]>([]);
  const [search, setSearch] = useState("");
  const [selectedAccount, setSelectedAccount] =
    useState<StudentAccount | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadOutstandingFees() {
      setLoading(true);
      setErrorMessage("");

      try {
        // 1. Get logged-in user
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) {
          throw new Error("Tafadhali ingia kwenye akaunti yako.");
        }

        // 2. Get user's school and role
        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("school_id, role")
            .eq("id", user.id)
            .single();

        if (profileError) throw profileError;
        if (!profile) {
          throw new Error("Profile ya mtumiaji haijapatikana.");
        }

        const isOwner = profile.role === "owner";
        const schoolId = profile.school_id;

        if (!isOwner && !schoolId) {
          throw new Error(
            "Akaunti hii haijaunganishwa na shule yoyote."
          );
        }

        // 3. Load students
        let studentsQuery = supabase
          .from("students")
          .select(
            "id, school_id, full_name, admission_number, class_name, parent_name"
          );

        if (!isOwner) {
          studentsQuery = studentsQuery.eq("school_id", schoolId);
        }

        const {
          data: studentsData,
          error: studentsError,
        } = await studentsQuery;

        if (studentsError) throw studentsError;

        const students = (studentsData || []) as StudentRow[];

        // 4. Load fee structures
        let feeQuery = supabase
          .from("fee_structures")
          .select("id, school_id, class_name, year, items, status")
          .eq("status", "Active");

        if (!isOwner) {
          feeQuery = feeQuery.eq("school_id", schoolId);
        }

        const {
          data: feeData,
          error: feeError,
        } = await feeQuery;

        if (feeError) throw feeError;

        const feeStructures = (feeData || []) as FeeStructureRow[];

        // 5. Load payments
        let paymentsQuery = supabase
          .from("payments")
          .select("id, student_id, student_name, amount, status")
          .eq("status", "Verified");

        if (!isOwner) {
          paymentsQuery = paymentsQuery.eq("school_id", schoolId);
        }

        const {
          data: paymentsData,
          error: paymentsError,
        } = await paymentsQuery;

        if (paymentsError) throw paymentsError;

        const verifiedPayments = (paymentsData || []) as PaymentRow[];

        // 6. Select the latest active fee structure
        //    for each school and class
        const latestFees = new Map<string, number>();

        const sortedFeeStructures = [...feeStructures].sort(
          (a, b) => Number(b.year) - Number(a.year)
        );

        for (const structure of sortedFeeStructures) {
          const key = `${structure.school_id}::${structure.class_name}`;

          if (!latestFees.has(key)) {
            latestFees.set(
              key,
              getTotalFees(structure.items)
            );
          }
        }

        // 7. Calculate each student's verified payments
        const calculatedAccounts: StudentAccount[] =
          students.map((student) => {
            const feeKey =
              `${student.school_id}::${student.class_name || ""}`;

            const totalFees = latestFees.get(feeKey) || 0;

            const studentPayments = verifiedPayments.filter(
              (payment) => {
                if (payment.student_id) {
                  return payment.student_id === student.id;
                }

                return (
                  payment.student_name?.trim().toLowerCase() ===
                  student.full_name.trim().toLowerCase()
                );
              }
            );

            const paid = studentPayments.reduce(
              (total, payment) =>
                total + Number(payment.amount || 0),
              0
            );

            const balance = Math.max(totalFees - paid, 0);

            return {
              id: student.id,
              student: student.full_name,
              admissionNo: student.admission_number || "-",
              className: student.class_name || "-",
              parent: student.parent_name || "-",
              totalFees,
              paid,
              balance,
              status: getAccountStatus(paid, balance),
            };
          });

        if (!cancelled) {
          setAccounts(calculatedAccounts);
        }
      } catch (error) {
        console.error("Failed to load outstanding fees:", error);

        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupata taarifa za ada."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadOutstandingFees();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const outstandingAccounts = useMemo(() => {
    return accounts.filter((account) => account.balance > 0);
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    const searchText = search.toLowerCase();

    return outstandingAccounts.filter(
      (account) =>
        account.student.toLowerCase().includes(searchText) ||
        account.admissionNo.toLowerCase().includes(searchText) ||
        account.parent.toLowerCase().includes(searchText) ||
        account.className.toLowerCase().includes(searchText)
    );
  }, [outstandingAccounts, search]);

  const totalOutstanding = outstandingAccounts.reduce(
    (total, account) => total + account.balance,
    0
  );

  const totalPaid = outstandingAccounts.reduce(
    (total, account) => total + account.paid,
    0
  );

  const studentsWithDebt = outstandingAccounts.length;
  const totalStudents = accounts.length;

  const collectionRate =
    totalPaid + totalOutstanding > 0
      ? Math.round(
          (totalPaid / (totalPaid + totalOutstanding)) * 100
        )
      : 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <p className="text-sm font-semibold text-emerald-600">
          Accounts & Finance
        </p>

        <h1 className="mt-1 text-3xl font-black text-slate-900">
          Outstanding Fees
        </h1>

        <p className="mt-2 text-slate-500">
          Track students with unpaid school fees and
          outstanding balances.
        </p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Loading outstanding fees from database...
        </div>
      )}

      {/* Error */}
      {!loading && errorMessage && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
          <p className="font-bold text-red-700">
            Failed to load outstanding fees
          </p>
          <p className="mt-1 text-sm text-red-600">
            {errorMessage}
          </p>
        </div>
      )}

      {!loading && !errorMessage && (
        <>
          {/* Summary Cards */}
          <div className="grid gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Students With Debt
              </p>
              <p className="mt-2 text-3xl font-black text-red-600">
                {studentsWithDebt}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Out of {totalStudents} students
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Total Outstanding
              </p>
              <p className="mt-2 text-2xl font-black text-red-600">
                {formatAmount(totalOutstanding)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Paid By Debtors
              </p>
              <p className="mt-2 text-2xl font-black text-emerald-600">
                {formatAmount(totalPaid)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Collection Rate
              </p>
              <p className="mt-2 text-3xl font-black text-slate-900">
                {collectionRate}%
              </p>
            </div>
          </div>

          {/* Search */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <input
              type="text"
              placeholder="Search student, admission number, parent or class..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {/* Outstanding Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-slate-900">
                    Students With Outstanding Fees
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Students with a remaining fee balance
                  </p>
                </div>

                <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                  {filteredAccounts.length} Accounts
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-left">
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
                      Outstanding
                    </th>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Progress
                    </th>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredAccounts.map((account) => {
                    const paymentPercentage =
                      account.totalFees > 0
                        ? Math.min(
                            100,
                            Math.round(
                              (account.paid / account.totalFees) * 100
                            )
                          )
                        : 0;

                    return (
                      <tr
                        key={account.id}
                        className="hover:bg-slate-50"
                      >
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">
                            {account.student}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-600">
                          {account.admissionNo}
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-600">
                          {account.className}
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-600">
                          {account.parent}
                        </td>

                        <td className="px-5 py-4 font-semibold text-slate-800">
                          {formatAmount(account.totalFees)}
                        </td>

                        <td className="px-5 py-4 font-semibold text-emerald-600">
                          {formatAmount(account.paid)}
                        </td>

                        <td className="px-5 py-4 font-black text-red-600">
                          {formatAmount(account.balance)}
                        </td>

                        <td className="px-5 py-4">
                          <div className="w-32">
                            <div className="mb-1 flex justify-between text-xs">
                              <span className="font-bold text-slate-500">
                                {paymentPercentage}%
                              </span>
                            </div>

                            <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{
                                  width: `${paymentPercentage}%`,
                                }}
                              />
                            </div>
                          </div>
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
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filteredAccounts.length === 0 && (
              <div className="px-5 py-12 text-center">
                <div className="text-4xl">🎉</div>
                <p className="mt-3 font-bold text-slate-900">
                  No outstanding fees found
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  All students matching your search are fully paid.
                </p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Account Modal */}
      {selectedAccount && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-3xl bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-red-600">
                  Outstanding Fee Account
                </p>
                <h2 className="mt-1 text-xl font-black text-slate-900">
                  {selectedAccount.student}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAccount(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="space-y-5 px-6 py-6">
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
                    {selectedAccount.admissionNo}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">Class</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selectedAccount.className}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">Parent</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {selectedAccount.parent}
                  </p>
                </div>
              </div>

              {/* Financial Summary */}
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
                  <p className="font-bold text-slate-700">
                    Total Paid
                  </p>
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
              </div>

              {/* Warning */}
              <div className="rounded-xl bg-red-50 p-4">
                <p className="text-sm font-bold text-red-700">
                  Outstanding Fees
                </p>
                <p className="mt-1 text-xs text-red-600">
                  This student still has an outstanding school fee
                  balance. Verified payments are automatically
                  reflected here.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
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
