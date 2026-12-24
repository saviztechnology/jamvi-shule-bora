"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Payment = {
  id: string;
  studentId: string | null;
  schoolId: string;
  student: string;
  parent: string;
  amount: number;
  method: string;
  status: "Pending" | "Verified" | "Rejected";
  reference: string;
  date: string;
};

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
  year: number;
  className: string;
  description: string;
  items: FeeItem[];
  status: "Active" | "Inactive";
};

type Student = {
  id: string;
  schoolId: string;
  name: string;
  admissionNo: string;
  className: string;
  parent: string;
};

type Announcement = {
  id: string;
  title: string;
  message: string;
  audience: string;
  created_at: string;
};

function formatTZS(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function getFeeForStudent(
  structures: FeeStructure[],
  student: Student
) {
  const structure = structures
    .filter(
      (item) =>
        item.schoolId === student.schoolId &&
        item.className === student.className &&
        item.status === "Active"
    )
    .sort((a, b) => b.year - a.year)[0];

  if (!structure) return 0;

  return structure.items.reduce(
    (total, item) => total + Number(item.amount || 0),
    0
  );
}

export default function AccountantDashboardPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [feeStructures, setFeeStructures] = useState<FeeStructure[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboardData() {
      const supabase = createClient();

      try {
        setLoading(true);
        setLoadError(null);

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;
        if (!user) {
          throw new Error("Hujaingia kwenye mfumo. Ingia tena kisha ujaribu.");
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
          throw new Error("Akaunti hii haina school_id iliyowekwa.");
        }

        // Load announcements independently.
        // Announcement errors must not block the Finance Dashboard.
        if (profile.school_id) {
          try {
            const { data: announcementData, error: announcementError } =
              await supabase
                .from("school_announcements")
                .select("id, title, message, audience, created_at")
                .eq("school_id", profile.school_id)
                .order("created_at", { ascending: false });

            if (announcementError) throw announcementError;

            if (!cancelled) {
              setAnnouncements(announcementData ?? []);
            }
          } catch (announcementError) {
            console.error(
              "Failed to load school announcements:",
              announcementError
            );

            if (!cancelled) {
              setAnnouncements([]);
            }
          }
        } else {
          setAnnouncements([]);
        }

        let paymentsQuery = supabase
          .from("payments")
          .select(
            "id, school_id, student_id, student_name, parent_name, amount, method, reference, payment_date, status"
          );

        let feesQuery = supabase
          .from("fee_structures")
          .select(
            "id, school_id, name, year, class_name, description, items, status"
          );

        let studentsQuery = supabase
          .from("students")
          .select(
            "id, school_id, full_name, admission_number, class_name, parent_name"
          );

        if (!isOwner) {
          paymentsQuery = paymentsQuery.eq("school_id", profile.school_id!);
          feesQuery = feesQuery.eq("school_id", profile.school_id!);
          studentsQuery = studentsQuery.eq("school_id", profile.school_id!);
        }

        const [paymentsResult, feesResult, studentsResult] =
          await Promise.all([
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
            id: String(row.id),
            studentId: row.student_id ? String(row.student_id) : null,
            schoolId: String(row.school_id),
            student: row.student_name ?? "",
            parent: row.parent_name ?? "",
            amount: Number(row.amount ?? 0),
            method: row.method ?? "",
            status: row.status as Payment["status"],
            reference: row.reference ?? "",
            date: row.payment_date ?? "",
          }))
        );

        setFeeStructures(
          (feesResult.data ?? []).map((row) => ({
            id: String(row.id),
            schoolId: String(row.school_id),
            name: row.name,
            year: Number(row.year),
            className: row.class_name,
            description: row.description ?? "",
            items: Array.isArray(row.items)
              ? row.items.map((rawItem, index) => {
                  const item = rawItem as Record<string, unknown>;

                  return {
                    id:
                      typeof item.id === "string" ||
                      typeof item.id === "number"
                        ? item.id
                        : index,
                    name: String(item.name ?? ""),
                    amount: Number(item.amount ?? 0),
                    required: Boolean(item.required),
                  };
                })
              : [],
            status: row.status as FeeStructure["status"],
          }))
        );

        setStudents(
          (studentsResult.data ?? []).map((row) => ({
            id: String(row.id),
            schoolId: String(row.school_id),
            name: row.full_name,
            admissionNo: row.admission_number,
            className: row.class_name,
            parent: row.parent_name ?? "",
          }))
        );
      } catch (error) {
        console.error(
          "Failed to load Accounts Dashboard from Supabase:",
          error
        );

        if (!cancelled) {
          setPayments([]);
          setFeeStructures([]);
          setStudents([]);
          setLoadError(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupakia taarifa kutoka Supabase."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, []);

  const verifiedPayments = useMemo(
    () => payments.filter((payment) => payment.status === "Verified"),
    [payments]
  );

  const pendingPayments = useMemo(
    () => payments.filter((payment) => payment.status === "Pending"),
    [payments]
  );

  const totalFees = useMemo(
    () =>
      students.reduce(
        (total, student) =>
          total + getFeeForStudent(feeStructures, student),
        0
      ),
    [feeStructures, students]
  );

  const totalCollected = useMemo(
    () =>
      verifiedPayments.reduce(
        (total, payment) => total + Number(payment.amount || 0),
        0
      ),
    [verifiedPayments]
  );

  const totalOutstanding = Math.max(totalFees - totalCollected, 0);

  const collectionRate =
    totalFees > 0 ? (totalCollected / totalFees) * 100 : 0;

  const todayPayments = useMemo(() => {
    const today = new Date().toLocaleDateString("en-CA", {
      timeZone: "Africa/Dar_es_Salaam",
    });

    return verifiedPayments
      .filter((payment) => payment.date?.startsWith(today))
      .reduce(
        (total, payment) => total + Number(payment.amount || 0),
        0
      );
  }, [verifiedPayments]);

  const classStats = useMemo(() => {
    const classes = Array.from(
      new Set(
        students
          .map((student) => student.className)
          .filter(Boolean)
      )
    ).sort();

    return classes.map((className) => {
      const classStudents = students.filter(
        (student) => student.className === className
      );

      const fees = classStudents.reduce(
        (total, student) =>
          total + getFeeForStudent(feeStructures, student),
        0
      );

      const paid = classStudents.reduce((total, student) => {
        const studentPayments = verifiedPayments.filter(
          (payment) =>
            payment.schoolId === student.schoolId &&
            (payment.studentId === student.id ||
              (!payment.studentId && payment.student === student.name))
        );

        return (
          total +
          studentPayments.reduce(
            (sum, payment) => sum + Number(payment.amount || 0),
            0
          )
        );
      }, 0);

      return {
        className,
        fees,
        paid,
        outstanding: Math.max(fees - paid, 0),
        rate: fees > 0 ? (paid / fees) * 100 : 0,
      };
    });
  }, [students, feeStructures, verifiedPayments]);

  const paymentMethods = useMemo(() => {
    const methods = ["M-Pesa", "Airtel Money", "Bank", "Cash"];

    return methods.map((method) => ({
      method,
      amount: verifiedPayments
        .filter((payment) => payment.method === method)
        .reduce(
          (total, payment) => total + Number(payment.amount || 0),
          0
        ),
    }));
  }, [verifiedPayments]);

  const maxMethodAmount = Math.max(
    ...paymentMethods.map((item) => item.amount),
    1
  );

  return (
    <main className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          Imeshindikana kupakia data za Accounts kutoka Supabase: {loadError}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
          Inapakia taarifa za fedha kutoka Supabase...
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">
            Accounts &amp; Finance
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Finance Dashboard
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Real-time overview of school financial performance.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
  <Link
    href="/dashboard/accounts/payments"
    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
  >
    View Payments
  </Link>

  <Link
    href="/dashboard/accounts/expenses"
    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
  >
    Expenses
  </Link>

  <Link
    href="/dashboard/accounts/income"
    className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
  >
    Income
  </Link>

  <Link
    href="/dashboard/accounts/reports"
    className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
  >
    Financial Reports
  </Link>
</div>
      </div>

      {/* ANNOUNCEMENTS CARD - ALWAYS VISIBLE */}
      <section
        aria-label="School announcements"
        className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm"
      >
        <div className="flex items-center">
          <div className="flex shrink-0 items-center gap-2 self-stretch bg-emerald-700 px-4 py-4 text-sm font-bold text-white">
            <span className="text-xl">📢</span>
            <span>ANNOUNCEMENTS</span>
          </div>

          <div className="announcement-window min-w-0 flex-1 py-4">
            <div className="announcement-track">
              {[0, 1].map((copy) => (
                <div
                  key={copy}
                  className="announcement-group"
                  aria-hidden={copy === 1}
                >
                  {announcements.length > 0 ? (
                    announcements.map((announcement) => (
                      <div
                        key={`${copy}-${announcement.id}`}
                        className="flex shrink-0 items-center gap-3 px-8 text-sm text-slate-700"
                      >
                        <span className="font-bold text-emerald-700">
                          {announcement.title}
                        </span>

                        <span>{announcement.message}</span>

                        <span className="font-bold text-emerald-500">
                          ◆
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="flex shrink-0 items-center gap-3 px-8 text-sm text-slate-500">
                      <span className="font-semibold text-emerald-700">
                        No announcements yet
                      </span>
                      <span>
                        School announcements will appear here when published.
                      </span>
                      <span className="font-bold text-emerald-500">◆</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Link
            href="/dashboard/announcements"
            className="hidden shrink-0 px-4 text-sm font-semibold text-emerald-700 hover:text-emerald-900 sm:block"
          >
            View All →
          </Link>
        </div>
      </section>

      {/* KPI CARDS */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Total Fees</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatTZS(totalFees)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            From active fee structures
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Total Collected</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {formatTZS(totalCollected)}
          </p>
          <p className="mt-2 text-xs text-emerald-600">
            Verified payments
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Outstanding</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {formatTZS(totalOutstanding)}
          </p>
          <p className="mt-2 text-xs text-red-500">
            Remaining student balances
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Collection Rate</p>
          <p className="mt-2 text-2xl font-bold text-blue-600">
            {collectionRate.toFixed(1)}%
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500"
              style={{
                width: `${Math.min(collectionRate, 100)}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Today&apos;s Payments</p>
          <p className="mt-2 text-2xl font-bold text-purple-600">
            {formatTZS(todayPayments)}
          </p>
          <p className="mt-2 text-xs text-slate-400">Verified today</p>
        </div>
      </section>

      {/* MAIN GRAPHS */}
      <section className="grid gap-6 xl:grid-cols-2">
        {/* Collection by Class */}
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
                      {formatTZS(item.paid)} / {formatTZS(item.fees)}
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${Math.min(item.rate, 100)}%`,
                      }}
                    />
                  </div>

                  <div className="mt-1 flex justify-between text-xs text-slate-400">
                    <span>{item.rate.toFixed(1)}% collected</span>
                    <span>
                      Outstanding: {formatTZS(item.outstanding)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Payment Methods */}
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
                      style={{ width: `${percentage}%` }}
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
                  background: `conic-gradient(#10b981 0deg ${
                    Math.min(collectionRate, 100) * 3.6
                  }deg, #e2e8f0 ${
                    Math.min(collectionRate, 100) * 3.6
                  }deg 360deg)`,
                }}
              >
                <div className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-white">
                  <span className="text-3xl font-bold text-slate-900">
                    {collectionRate.toFixed(1)}%
                  </span>
                  <span className="text-xs text-slate-400">Collected</span>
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

        {/* Pending */}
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

          <div className="mt-5 space-y-3">
            {pendingPayments.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">
                No pending payments.
              </div>
            ) : (
              pendingPayments.slice(0, 5).map((payment) => (
                <div
                  key={payment.id}
                  className="rounded-xl border border-slate-100 p-4"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-800">
                      {payment.student}
                    </p>
                    <p className="font-bold text-slate-900">
                      {formatTZS(payment.amount)}
                    </p>
                  </div>

                  <div className="mt-1 flex justify-between text-xs text-slate-400">
                    <span>{payment.method}</span>
                    <span>{payment.reference}</span>
                  </div>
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

      {/* RECENT PAYMENTS */}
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
            href="/dashboard/accounts/students"
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-2xl">
              🎓
            </div>
            <p className="mt-3 font-bold text-slate-900">
              Student Accounts
            </p>
            <p className="mt-1 text-sm text-slate-500">
              View student fees, payments and outstanding balances.
            </p>
            <p className="mt-3 text-sm font-semibold text-blue-600">
              Manage Student Accounts →
            </p>
          </Link>

          <Link
            href="/dashboard/accounts/payments"
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="text-2xl">💳</div>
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
            <div className="text-2xl">📋</div>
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
            <div className="text-2xl">💼</div>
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
            <div className="text-2xl">📊</div>
            <p className="mt-3 font-bold text-slate-900">
              Reports
            </p>
            <p className="mt-1 text-sm text-slate-500">
              View financial reports.
            </p>
          </Link>
        </div>
      </section>

      <style jsx>{`
        .announcement-window {
          overflow: hidden;
        }

        .announcement-track {
          display: flex;
          width: max-content;
          animation: announcement-scroll 35s linear infinite;
          will-change: transform;
        }

        .announcement-group {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          width: max-content;
        }

        .announcement-window:hover .announcement-track {
          animation-play-state: paused;
        }

        @keyframes announcement-scroll {
          from {
            transform: translateX(0);
          }

          to {
            transform: translateX(-50%);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .announcement-track {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
}