
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Payment = {
  id: string;
  studentId: string | null;
  student: string;
  parent: string;
  amount: number;
  method: string;
  status: "Pending" | "Verified" | "Rejected";
  reference: string;
  date: string;
  proof: string;
  rejectionReason: string;
};

type FeeItem = {
  id: string | number;
  name: string;
  amount: number;
  required: boolean;
};

type FeeStructure = {
  id: string;
  name: string;
  year: number;
  className: string;
  description: string;
  items: FeeItem[];
  status: "Active" | "Inactive";
};

type Student = {
  id: string;
  name: string;
  admissionNo: string;
  className: string;
  parent: string;
};

function formatTZS(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function getFeeForClass(
  structures: FeeStructure[],
  className: string
) {
  const structure = structures.find(
    (item) =>
      item.className === className &&
      item.status === "Active"
  );

  if (!structure) return 0;

  return structure.items.reduce(
    (total, item) => total + Number(item.amount || 0),
    0
  );
}

export default function AccountantDashboardPage() {
  const supabase = useMemo(() => createClient(), []);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [students, setStudents] = useState<Student[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [schoolId, setSchoolId] = useState<string | null>(null);

  const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);
  const [rejectingPaymentId, setRejectingPaymentId] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [reviewSuccess, setReviewSuccess] = useState("");
  const [proofLoadingId, setProofLoadingId] = useState<string | null>(null);

  // LOAD DASHBOARD DATA
  useEffect(() => {
    let cancelled = false;

    async function loadDashboardData() {
      setLoading(true);
      setLoadError("");

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        if (!authData.user) {
          throw new Error(
            "Hujaingia kwenye mfumo. Tafadhali ingia tena."
          );
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id, role")
          .eq("id", authData.user.id)
          .single();

        if (profileError) throw profileError;

        if (cancelled) return;

        setSchoolId(profile.school_id ?? null);

        let paymentsQuery = supabase
          .from("payments")
          .select(
            "id, school_id, student_id, student_name, parent_name, amount, method, status, reference, payment_date, proof, rejection_reason"
          )
          .order("payment_date", { ascending: false });

        let feesQuery = supabase
          .from("fee_structures")
          .select(
            "id, school_id, name, year, class_name, description, items, status"
          )
          .order("year", { ascending: false });

        let studentsQuery = supabase
          .from("students")
          .select(
            "id, school_id, full_name, admission_number, class_name, parent_name"
          )
          .order("full_name", { ascending: true });

        // School users can only load their own school's records.
        // Platform owners with no school_id can see platform-wide data.
        if (profile.role !== "owner") {
          if (!profile.school_id) {
            throw new Error(
              "Akaunti hii haijahusishwa na shule."
            );
          }

          paymentsQuery = paymentsQuery.eq(
            "school_id",
            profile.school_id
          );

          feesQuery = feesQuery.eq(
            "school_id",
            profile.school_id
          );

          studentsQuery = studentsQuery.eq(
            "school_id",
            profile.school_id
          );
        }

        const [
          paymentsResult,
          feesResult,
          studentsResult,
        ] = await Promise.all([
          paymentsQuery,
          feesQuery,
          studentsQuery,
        ]);

        if (paymentsResult.error) throw paymentsResult.error;
        if (feesResult.error) throw feesResult.error;
        if (studentsResult.error) throw studentsResult.error;

        if (cancelled) return;

        setPayments(
          (paymentsResult.data ?? []).map((row) => ({
            id: row.id,
            studentId: row.student_id ?? null,
            student: row.student_name ?? "",
            parent: row.parent_name ?? "",
            amount: Number(row.amount ?? 0),
            method: row.method ?? "",
            status: row.status as Payment["status"],
            reference: row.reference ?? "",
            date: row.payment_date ?? "",
            proof: row.proof ?? "",
            rejectionReason: row.rejection_reason ?? "",
          }))
        );

        setFeeStructures(
          (feesResult.data ?? []).map((row) => ({
            id: row.id,
            name: row.name,
            year: Number(row.year),
            className: row.class_name ?? "",
            description: row.description ?? "",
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
                    id: item.id ?? index,
                    name: item.name ?? "",
                    amount: Number(item.amount ?? 0),
                    required: item.required ?? true,
                  })
                )
              : [],
            status: row.status as FeeStructure["status"],
          }))
        );

        setStudents(
          (studentsResult.data ?? []).map((row) => ({
            id: row.id,
            name: row.full_name ?? "",
            admissionNo: row.admission_number ?? "",
            className: row.class_name ?? "",
            parent: row.parent_name ?? "",
          }))
        );
      } catch (error) {
        console.error(
          "Failed to load accountant dashboard data:",
          error
        );

        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupakia taarifa za fedha kutoka Supabase."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  // VERIFY OR REJECT PAYMENT
  const reviewPayment = async (
    paymentId: string,
    decision: "Verified" | "Rejected",
    reason = ""
  ) => {
    setReviewError("");
    setReviewSuccess("");

    if (decision === "Rejected" && !reason.trim()) {
      setReviewError(
        "Tafadhali weka sababu ya kukataa malipo."
      );
      return;
    }

    if (!schoolId) {
      setReviewError(
        "Akaunti hii haijahusishwa na shule."
      );
      return;
    }

    setReviewingPaymentId(paymentId);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error(
          "Tafadhali ingia tena kwenye mfumo."
        );
      }

      const { data: updatedPayment, error: updateError } =
        await supabase
          .from("payments")
          .update({
            status: decision,
            reviewed_by: authData.user.id,
            reviewed_at: new Date().toISOString(),
            rejection_reason:
              decision === "Rejected"
                ? reason.trim()
                : null,
          })
          .eq("id", paymentId)
          .eq("school_id", schoolId)
          .eq("status", "Pending")
          .select("id")
          .maybeSingle();

      if (updateError) throw updateError;

      if (!updatedPayment) {
        throw new Error(
          "Malipo hayakubadilishwa. Huenda tayari yamepitiwa au huna ruhusa."
        );
      }

      setPayments((currentPayments) =>
        currentPayments.map((payment) =>
          payment.id === paymentId
            ? {
                ...payment,
                status: decision,
                rejectionReason:
                  decision === "Rejected"
                    ? reason.trim()
                    : "",
              }
            : payment
        )
      );

      setRejectingPaymentId(null);
      setRejectionReasonInput("");

      setReviewSuccess(
        decision === "Verified"
          ? "Malipo yamethibitishwa kikamilifu."
          : "Malipo yamekataliwa na sababu imehifadhiwa."
      );
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuhifadhi mabadiliko ya malipo."
      );
    } finally {
      setReviewingPaymentId(null);
    }
  };

  // OPEN PAYMENT PROOF FROM PRIVATE STORAGE
  const viewPaymentProof = async (payment: Payment) => {
    setReviewError("");

    if (!payment.proof) {
      setReviewError(
        "Ushahidi wa malipo haujapakiwa."
      );
      return;
    }

    setProofLoadingId(payment.id);

    try {
      const { data, error } = await supabase.storage
        .from("payment-proofs")
        .createSignedUrl(payment.proof, 600);

      if (error) throw error;

      if (!data?.signedUrl) {
        throw new Error(
          "Imeshindikana kupata link ya ushahidi."
        );
      }

      window.open(
        data.signedUrl,
        "_blank",
        "noopener,noreferrer"
      );
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kufungua ushahidi wa malipo."
      );
    } finally {
      setProofLoadingId(null);
    }
  };

  // PAYMENT GROUPS
  const verifiedPayments = useMemo(() => {
    return payments.filter(
      (payment) => payment.status === "Verified"
    );
  }, [payments]);

  const pendingPayments = useMemo(() => {
    return payments.filter(
      (payment) => payment.status === "Pending"
    );
  }, [payments]);

  const rejectedPayments = useMemo(() => {
    return payments.filter(
      (payment) => payment.status === "Rejected"
    );
  }, [payments]);

  // TOTAL FEES
  const totalFees = useMemo(() => {
    return students.reduce((total, student) => {
      return (
        total +
        getFeeForClass(
          feeStructures,
          student.className
        )
      );
    }, 0);
  }, [feeStructures, students]);

  // ONLY VERIFIED PAYMENTS COUNT AS COLLECTED
  const totalCollected = useMemo(() => {
    return verifiedPayments.reduce(
      (total, payment) =>
        total + Number(payment.amount || 0),
      0
    );
  }, [verifiedPayments]);

  const totalOutstanding = Math.max(
    totalFees - totalCollected,
    0
  );

  const collectionRate =
    totalFees > 0
      ? (totalCollected / totalFees) * 100
      : 0;

  const todayPayments = useMemo(() => {
    const now = new Date();

    const today = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;

    return verifiedPayments
      .filter((payment) =>
        payment.date?.startsWith(today)
      )
      .reduce(
        (total, payment) =>
          total + Number(payment.amount || 0),
        0
      );
  }, [verifiedPayments]);

  // CLASS STATISTICS
  const classStats = useMemo(() => {
    const classes = Array.from(
      new Set(
        students
          .map((student) => student.className)
          .filter(Boolean)
      )
    ).sort((a, b) =>
      a.localeCompare(b, undefined, {
        numeric: true,
      })
    );

    return classes.map((className) => {
      const classStudents = students.filter(
        (student) =>
          student.className === className
      );

      const fees = classStudents.reduce(
        (total, student) =>
          total +
          getFeeForClass(
            feeStructures,
            student.className
          ),
        0
      );

      const paid = classStudents.reduce(
        (total, student) => {
          const studentPayments =
            verifiedPayments.filter(
              (payment) =>
                payment.studentId === student.id ||
                payment.student === student.name
            );

          return (
            total +
            studentPayments.reduce(
              (sum, payment) =>
                sum + Number(payment.amount || 0),
              0
            )
          );
        },
        0
      );

      return {
        className,
        fees,
        paid,
        outstanding: Math.max(fees - paid, 0),
        rate:
          fees > 0
            ? (paid / fees) * 100
            : 0,
      };
    });
  }, [feeStructures, verifiedPayments, students]);

  // PAYMENT METHODS
  const paymentMethods = useMemo(() => {
    const methods = [
      "M-Pesa",
      "Airtel Money",
      "Bank",
      "Cash",
    ];

    return methods.map((method) => {
      const amount = verifiedPayments
        .filter(
          (payment) => payment.method === method
        )
        .reduce(
          (total, payment) =>
            total + Number(payment.amount || 0),
          0
        );

      return {
        method,
        amount,
      };
    });
  }, [verifiedPayments]);

  const maxMethodAmount = Math.max(
    ...paymentMethods.map((item) => item.amount),
    1
  );

  return (
    <main className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">
            Accounts & Finance
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Finance Dashboard
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Real-time overview of school financial performance.
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            href="/dashboard/accounts/payments"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            View Payments
          </Link>

          <Link
            href="/dashboard/accounts/reports"
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Financial Reports
          </Link>
        </div>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Loading finance data from Supabase...
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {loadError}
        </div>
      )}

      {/* KPI CARDS */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            Total Fees
          </p>

          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatTZS(totalFees)}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            From active fee structures
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            Total Collected
          </p>

          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {formatTZS(totalCollected)}
          </p>

          <p className="mt-2 text-xs text-emerald-600">
            Verified payments
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            Outstanding
          </p>

          <p className="mt-2 text-2xl font-bold text-red-600">
            {formatTZS(totalOutstanding)}
          </p>

          <p className="mt-2 text-xs text-red-500">
            Remaining student balances
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            Collection Rate
          </p>

          <p className="mt-2 text-2xl font-bold text-blue-600">
            {collectionRate.toFixed(1)}%
          </p>

          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500"
              style={{
                width: `${Math.min(
                  collectionRate,
                  100
                )}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            Today&apos;s Payments
          </p>

          <p className="mt-2 text-2xl font-bold text-purple-600">
            {formatTZS(todayPayments)}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            Verified today
          </p>
        </div>
      </section>

      {/* MAIN GRAPHS */}
      <section className="grid gap-6 xl:grid-cols-2">
        {/* COLLECTION BY CLASS */}
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Fee Collection by Class
              </h2>

              <p className="text-sm text-slate-500">
                Paid amount against total fees.
              </p>
            </div>

            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              Live Data
            </span>
          </div>

          <div className="mt-6 space-y-5">
            {classStats.length === 0 ? (
              <p className="text-sm text-slate-500">
                No class data available.
              </p>
            ) : (
              classStats.map((item) => (
                <div key={item.className}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700">
                      {item.className}
                    </span>

                    <span className="text-slate-500">
                      {formatTZS(item.paid)} /{" "}
                      {formatTZS(item.fees)}
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.min(
                          item.rate,
                          100
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="mt-1 flex justify-between text-xs text-slate-400">
                    <span>
                      {item.rate.toFixed(1)}% collected
                    </span>

                    <span>
                      Outstanding:{" "}
                      {formatTZS(item.outstanding)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* PAYMENT METHODS */}
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Payment Methods
            </h2>

            <p className="text-sm text-slate-500">
              Verified collections by payment method.
            </p>
          </div>

          <div className="mt-6 space-y-5">
            {paymentMethods.map((item) => {
              const percentage =
                (item.amount / maxMethodAmount) * 100;

              return (
                <div key={item.method}>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700">
                      {item.method}
                    </span>

                    <span className="font-semibold text-slate-900">
                      {formatTZS(item.amount)}
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{
                        width: `${percentage}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FEE POSITION */}
      <section className="grid gap-6 xl:grid-cols-3">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 xl:col-span-2">
          <h2 className="text-lg font-bold text-slate-900">
            Fee Collection Overview
          </h2>

          <p className="text-sm text-slate-500">
            Overall school fee position.
          </p>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="flex items-center justify-center">
              <div
                className="relative flex h-52 w-52 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(
                    #10b981 0deg
                    ${Math.min(collectionRate, 100) * 3.6}deg,
                    #e2e8f0
                    ${Math.min(collectionRate, 100) * 3.6}deg
                    360deg
                  )`,
                }}
              >
                <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-white">
                  <span className="text-3xl font-bold text-slate-900">
                    {collectionRate.toFixed(1)}%
                  </span>

                  <span className="text-xs text-slate-400">
                    Collected
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-center space-y-5">
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-4">
                <div>
                  <p className="text-sm font-medium text-emerald-700">
                    Paid
                  </p>

                  <p className="mt-1 text-xl font-bold text-emerald-800">
                    {formatTZS(totalCollected)}
                  </p>
                </div>

                <div className="h-4 w-4 rounded-full bg-emerald-500" />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-red-50 p-4">
                <div>
                  <p className="text-sm font-medium text-red-700">
                    Outstanding
                  </p>

                  <p className="mt-1 text-xl font-bold text-red-800">
                    {formatTZS(totalOutstanding)}
                  </p>
                </div>

                <div className="h-4 w-4 rounded-full bg-red-500" />
              </div>
            </div>
          </div>
        </div>

        {/* PENDING PAYMENTS */}
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Pending Payments
              </h2>

              <p className="text-sm text-slate-500">
                Awaiting verification.
              </p>
            </div>

            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
              {pendingPayments.length}
            </span>
          </div>

          {reviewError && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {reviewError}
            </p>
          )}

          {reviewSuccess && (
            <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
              {reviewSuccess}
            </p>
          )}

          <div className="mt-5 space-y-3">
            {pendingPayments.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                No pending payments.
              </div>
            ) : (
              pendingPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="rounded-xl border border-slate-100 p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-800">
                      {payment.student}
                    </p>

                    <p className="font-bold text-slate-900">
                      {formatTZS(payment.amount)}
                    </p>
                  </div>

                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                    <span>Parent: {payment.parent}</span>
                    <span>{payment.method}</span>
                    <span>Ref: {payment.reference}</span>
                    <span>{payment.date}</span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void viewPaymentProof(payment)
                      }
                      disabled={
                        proofLoadingId === payment.id ||
                        !payment.proof
                      }
                      className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                    >
                      {proofLoadingId === payment.id
                        ? "Opening..."
                        : "View Proof"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void reviewPayment(
                          payment.id,
                          "Verified"
                        )
                      }
                      disabled={
                        reviewingPaymentId === payment.id
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {reviewingPaymentId === payment.id
                        ? "Saving..."
                        : "Verify"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReviewError("");
                        setReviewSuccess("");
                        setRejectingPaymentId(payment.id);
                        setRejectionReasonInput("");
                      }}
                      disabled={
                        reviewingPaymentId === payment.id
                      }
                      className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>

                  {rejectingPaymentId === payment.id && (
                    <div className="mt-4 space-y-2">
                      <textarea
                        value={rejectionReasonInput}
                        onChange={(event) =>
                          setRejectionReasonInput(
                            event.target.value
                          )
                        }
                        placeholder="Enter reason for rejecting this payment..."
                        rows={3}
                        className="w-full rounded-lg border border-slate-200 p-3 text-sm outline-none focus:border-red-400"
                      />

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void reviewPayment(
                              payment.id,
                              "Rejected",
                              rejectionReasonInput
                            )
                          }
                          disabled={
                            reviewingPaymentId === payment.id
                          }
                          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                        >
                          {reviewingPaymentId === payment.id
                            ? "Saving..."
                            : "Confirm Rejection"}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRejectingPaymentId(null);
                            setRejectionReasonInput("");
                          }}
                          className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <Link
            href="/dashboard/accounts/payments"
            className="mt-4 block rounded-xl bg-amber-500 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-amber-600"
          >
            Review Payments
          </Link>
        </div>
      </section>

      {/* REJECTED PAYMENTS */}
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Rejected Payments
            </h2>

            <p className="text-sm text-slate-500">
              Payments rejected by the accountant.
            </p>
          </div>

          <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-700">
            {rejectedPayments.length}
          </span>
        </div>

        <div className="mt-5 space-y-3">
          {rejectedPayments.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
              No rejected payments.
            </p>
          ) : (
            rejectedPayments.map((payment) => (
              <div
                key={payment.id}
                className="rounded-xl border border-red-100 p-4"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-semibold text-slate-800">
                    {payment.student}
                  </p>

                  <p className="font-bold text-slate-900">
                    {formatTZS(payment.amount)}
                  </p>
                </div>

                <p className="mt-2 text-sm text-slate-500">
                  Parent: {payment.parent} Â· {payment.method}
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Reference: {payment.reference} Â· {payment.date}
                </p>

                <div className="mt-3 rounded-lg bg-red-50 p-3">
                  <p className="text-xs font-bold text-red-700">
                    Rejection reason
                  </p>

                  <p className="mt-1 text-sm text-red-800">
                    {payment.rejectionReason ||
                      "No reason recorded."}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* RECENT VERIFIED PAYMENTS */}
      <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 p-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Recent Verified Payments
            </h2>

            <p className="text-sm text-slate-500">
              Latest payments received by the school.
            </p>
          </div>

          <Link
            href="/dashboard/accounts/payments"
            className="text-sm font-semibold text-emerald-600 hover:text-emerald-700"
          >
            View all
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-6 py-4">Student</th>
                <th className="px-6 py-4">Amount</th>
                <th className="px-6 py-4">Method</th>
                <th className="px-6 py-4">Reference</th>
                <th className="px-6 py-4">Status</th>
              </tr>
            </thead>

            <tbody>
              {verifiedPayments.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-sm text-slate-500"
                  >
                    No verified payments yet.
                  </td>
                </tr>
              ) : (
                verifiedPayments
                  .slice()
                  .reverse()
                  .slice(0, 8)
                  .map((payment) => (
                    <tr
                      key={payment.id}
                      className="border-b border-slate-50"
                    >
                      <td className="px-6 py-4">
                        <p className="font-semibold text-slate-800">
                          {payment.student}
                        </p>

                        <p className="text-xs text-slate-400">
                          {payment.parent}
                        </p>
                      </td>

                      <td className="px-6 py-4 font-semibold text-slate-900">
                        {formatTZS(payment.amount)}
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-600">
                        {payment.method}
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-500">
                        {payment.reference}
                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                          Verified
                        </span>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* QUICK ACTIONS */}
      <section>
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Quick Actions
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            href="/dashboard/accounts/payments"
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <p className="mt-3 font-bold text-slate-900">
              Verify Payment
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Review parent payment submissions.
            </p>
          </Link>

          <Link
            href="/dashboard/accounts/fees"
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <p className="mt-3 font-bold text-slate-900">
              Fee Structure
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Manage school fee structures.
            </p>
          </Link>

          <Link
            href="/dashboard/accounts/payroll"
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <p className="mt-3 font-bold text-slate-900">
              Payroll
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Manage staff payroll.
            </p>
          </Link>

          <Link
            href="/dashboard/accounts/reports"
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <p className="mt-3 font-bold text-slate-900">
              Reports
            </p>

            <p className="mt-1 text-sm text-slate-500">
              View financial reports.
            </p>
          </Link>
        </div>
      </section>
    </main>
  );
}
