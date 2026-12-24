
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ReceiptStatus = "Issued";

type Receipt = {
  id: string;
  receiptNo: string;
  student: string;
  parent: string;
  amount: number;
  method: string;
  reference: string;
  date: string;
  status: ReceiptStatus;
};

type PaymentRow = {
  id: string;
  school_id: string;
  student_id: string | null;
  student_name: string | null;
  parent_name: string | null;
  amount: number | string;
  method: string | null;
  reference: string | null;
  payment_date: string;
  status: string;
};

function formatAmount(amount: number) {
  return `TZS ${amount.toLocaleString("en-TZ")}`;
}

function formatDate(date: string) {
  if (!date) return "-";

  const parsedDate = new Date(`${date}T00:00:00`);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function generateReceiptNumber(payment: PaymentRow) {
  const year = payment.payment_date
    ? payment.payment_date.slice(0, 4)
    : new Date().getFullYear().toString();

  const uniquePart = payment.id
    .replace(/-/g, "")
    .slice(0, 10)
    .toUpperCase();

  return `RCT-${year}-${uniquePart}`;
}

export default function ReceiptsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [search, setSearch] = useState("");
  const [selectedReceipt, setSelectedReceipt] =
    useState<Receipt | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadReceipts() {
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
          throw new Error(
            "Tafadhali ingia kwenye akaunti yako."
          );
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
          throw new Error(
            "Profile ya mtumiaji haijapatikana."
          );
        }

        const isOwner = profile.role === "owner";
        const schoolId = profile.school_id;

        if (!isOwner && !schoolId) {
          throw new Error(
            "Akaunti hii haijaunganishwa na shule yoyote."
          );
        }

        // 3. Load verified payments
        let paymentsQuery = supabase
          .from("payments")
          .select(
            "id, school_id, student_id, student_name, parent_name, amount, method, reference, payment_date, status"
          )
          .eq("status", "Verified")
          .order("payment_date", { ascending: false });

        if (!isOwner) {
          paymentsQuery = paymentsQuery.eq(
            "school_id",
            schoolId
          );
        }

        const {
          data: paymentsData,
          error: paymentsError,
        } = await paymentsQuery;

        if (paymentsError) throw paymentsError;

        const payments = (paymentsData || []) as PaymentRow[];

        // 4. Convert verified payments into receipts
        const generatedReceipts: Receipt[] = payments.map(
          (payment) => ({
            id: payment.id,
            receiptNo: generateReceiptNumber(payment),
            student: payment.student_name || "-",
            parent: payment.parent_name || "-",
            amount: Number(payment.amount || 0),
            method: payment.method || "-",
            reference: payment.reference || "-",
            date: formatDate(payment.payment_date),
            status: "Issued",
          })
        );

        if (!cancelled) {
          setReceipts(generatedReceipts);
        }
      } catch (error) {
        console.error("Failed to load receipts:", error);

        if (!cancelled) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupata taarifa za risiti."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadReceipts();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const filteredReceipts = useMemo(() => {
    const searchText = search.toLowerCase();

    return receipts.filter((receipt) => {
      return (
        receipt.receiptNo.toLowerCase().includes(searchText) ||
        receipt.student.toLowerCase().includes(searchText) ||
        receipt.parent.toLowerCase().includes(searchText) ||
        receipt.reference.toLowerCase().includes(searchText)
      );
    });
  }, [receipts, search]);

  const totalCollected = receipts.reduce(
    (total, receipt) => total + receipt.amount,
    0
  );

  const issuedReceipts = receipts.filter(
    (receipt) => receipt.status === "Issued"
  ).length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <p className="text-sm font-semibold text-emerald-600">
          Accounts & Finance
        </p>

        <h1 className="mt-1 text-3xl font-black text-slate-900">
          Receipts
        </h1>

        <p className="mt-2 text-slate-500">
          View and manage official receipts issued for verified payments.
        </p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Loading receipts from database...
        </div>
      )}

      {/* Error */}
      {!loading && errorMessage && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
          <p className="font-bold text-red-700">
            Failed to load receipts
          </p>

          <p className="mt-1 text-sm text-red-600">
            {errorMessage}
          </p>
        </div>
      )}

      {!loading && !errorMessage && (
        <>
          {/* Summary */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Total Receipts
              </p>

              <p className="mt-2 text-2xl font-black text-slate-900">
                {receipts.length}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Total Collected
              </p>

              <p className="mt-2 text-2xl font-black text-emerald-600">
                {formatAmount(totalCollected)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                Issued Receipts
              </p>

              <p className="mt-2 text-2xl font-black text-slate-900">
                {issuedReceipts}
              </p>
            </div>
          </div>

          {/* Search */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <input
              type="text"
              placeholder="Search receipt, student, parent or reference..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {/* Receipts Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-bold text-slate-900">
                Official Receipts
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Receipt No.
                    </th>

                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Student
                    </th>

                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Parent
                    </th>

                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Amount
                    </th>

                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Method
                    </th>

                    <th className="px-5 py-4 text-xs font-bold uppercase text-slate-400">
                      Date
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
                  {filteredReceipts.map((receipt) => (
                    <tr
                      key={receipt.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-900">
                          {receipt.receiptNo}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-semibold text-slate-800">
                        {receipt.student}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600">
                        {receipt.parent}
                      </td>

                      <td className="px-5 py-4 font-bold text-slate-900">
                        {formatAmount(receipt.amount)}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600">
                        {receipt.method}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600">
                        {receipt.date}
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                          {receipt.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedReceipt(receipt)
                          }
                          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredReceipts.length === 0 && (
              <div className="px-5 py-12 text-center text-sm text-slate-500">
                No receipts found.
              </div>
            )}
          </div>
        </>
      )}

      {/* Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-3xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Official Receipt
                </p>

                <h2 className="mt-1 text-xl font-black text-slate-900">
                  {selectedReceipt.receiptNo}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            {/* Receipt */}
            <div className="space-y-5 px-6 py-6">
              <div className="rounded-2xl border-2 border-slate-200 p-6">
                <div className="text-center">
                  <h3 className="text-2xl font-black text-slate-900">
                    JAMVI SHULE BORA
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    Official School Payment Receipt
                  </p>
                </div>

                <div className="my-6 border-t border-dashed border-slate-300" />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-400">
                      Receipt Number
                    </p>

                    <p className="font-bold text-slate-900">
                      {selectedReceipt.receiptNo}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">
                      Date
                    </p>

                    <p className="font-bold text-slate-900">
                      {selectedReceipt.date}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">
                      Student
                    </p>

                    <p className="font-bold text-slate-900">
                      {selectedReceipt.student}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">
                      Parent
                    </p>

                    <p className="font-bold text-slate-900">
                      {selectedReceipt.parent}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">
                      Payment Method
                    </p>

                    <p className="font-bold text-slate-900">
                      {selectedReceipt.method}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-400">
                      Reference
                    </p>

                    <p className="font-bold text-slate-900">
                      {selectedReceipt.reference}
                    </p>
                  </div>
                </div>

                <div className="my-6 border-t border-slate-200" />

                <div className="flex items-center justify-between">
                  <p className="text-lg font-bold text-slate-700">
                    Amount Paid
                  </p>

                  <p className="text-2xl font-black text-emerald-600">
                    {formatAmount(selectedReceipt.amount)}
                  </p>
                </div>

                <div className="mt-6 rounded-xl bg-emerald-50 p-4 text-center">
                  <p className="text-sm font-bold text-emerald-700">
                    ✓ Payment Verified
                  </p>

                  <p className="mt-1 text-xs text-emerald-600">
                    This receipt was issued after payment verification.
                  </p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700"
              >
                🖨️ Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
