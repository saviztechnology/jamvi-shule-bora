"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type Payment = {
  id: string | number;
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
  id: string | number;
  name: string;
  year: number;
  className: string;
  description: string;
  items: FeeItem[];
  status: "Active" | "Inactive";
};

type Payroll = {
  status?: string;
  payrollMonth?: string;
  totals?: {
    gross?: number;
    totalDeductions?: number;
    net?: number;
    employerContributions?: number;
    employerCost?: number;
  };
  staff?: unknown[];
};

type Student = {
  id: string;
  name: string;
  className: string;
};

type AttendanceRecord = {
  attendance_date: string;
  status: "present" | "absent" | "late";
};

type MonthlyAttendance = {
  key: string;
  month: string;
  rate: number;
  total: number;
};

function formatTZS(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function normalizePaymentStatus(
  value: unknown
): Payment["status"] {
  const status = String(value ?? "").trim().toLowerCase();

  if (
    status === "verified" ||
    status === "approved" ||
    status === "paid"
  ) {
    return "Verified";
  }

  if (
    status === "rejected" ||
    status === "declined"
  ) {
    return "Rejected";
  }

  return "Pending";
}

function normalizeFeeStatus(
  value: unknown
): FeeStructure["status"] {
  const status = String(value ?? "").trim().toLowerCase();

  return status === "inactive" ||
    status === "disabled" ||
    status === "archived"
    ? "Inactive"
    : "Active";
}

function getFeeForClass(
  structures: FeeStructure[],
  className: string
) {
  const structure = structures.find(
    (item) =>
      item.className?.trim().toLowerCase() ===
        className?.trim().toLowerCase() &&
      item.status === "Active"
  );

  if (!structure) return 0;

  return structure.items.reduce(
    (total, item) => total + Number(item.amount || 0),
    0
  );
}

export default function DashboardPage() {
  const { t } = useLanguage();

  const [students, setStudents] = useState<Student[]>([]);
  const [staffCount, setStaffCount] = useState(0);
  const [classCount, setClassCount] = useState(0);
  const [attendanceRecords, setAttendanceRecords] =
    useState<AttendanceRecord[]>([]);

  const [schoolDataLoading, setSchoolDataLoading] =
    useState(true);
  const [schoolDataError, setSchoolDataError] =
    useState(false);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [feeStructures, setFeeStructures] =
    useState<FeeStructure[]>([]);
  const [payroll, setPayroll] = useState<Payroll | null>(null);

  // Payroll bado inasomwa kutoka localStorage.
  // Hatubadilishi sehemu hii mpaka chanzo halisi cha payroll
  // kwenye database kithibitishwe.
  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;

      try {
        const savedPayroll = localStorage.getItem(
          "jamvi_current_payroll"
        );

        if (savedPayroll) {
          setPayroll(JSON.parse(savedPayroll) as Payroll);
        }
      } catch (error) {
        console.error(
          "Failed to load director payroll data:",
          error
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Pakia taarifa za shule, ada na malipo kutoka Supabase.
  useEffect(() => {
    let cancelled = false;

    async function loadSchoolData() {
      setSchoolDataLoading(true);
      setSchoolDataError(false);

      try {
        const supabase = createClient();

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error(
            authError?.message || "No authenticated user."
          );
        }

        const { data: profile, error: profileError } =
          await supabase
            .from("profiles")
            .select("school_id, role")
            .eq("id", user.id)
            .single();

        if (profileError) {
          throw profileError;
        }

        if (
          !profile?.school_id ||
          profile.role === "owner"
        ) {
          throw new Error(
            "The current account must be assigned to a school."
          );
        }

        const schoolId = profile.school_id;

        const [
          studentsResult,
          classesResult,
          staffResult,
          attendanceResult,
          paymentsResult,
          feesResult,
        ] = await Promise.all([
          supabase
            .from("students")
            .select("id, full_name, class_name")
            .eq("school_id", schoolId),

          supabase
            .from("classes")
            .select("id", {
              count: "exact",
              head: true,
            })
            .eq("school_id", schoolId),

          supabase
            .from("staff")
            .select("id", {
              count: "exact",
              head: true,
            })
            .eq("school_id", schoolId),

          supabase
            .from("attendance")
            .select("attendance_date, status")
            .eq("school_id", schoolId),

          supabase
            .from("payments")
            .select(
              "id, school_id, student_id, student_name, parent_name, amount, method, status, reference, payment_date"
            )
            .eq("school_id", schoolId)
            .order("payment_date", {
              ascending: false,
            }),

          supabase
            .from("fee_structures")
            .select(
              "id, school_id, name, year, class_name, description, items, status"
            )
            .eq("school_id", schoolId)
            .order("year", {
              ascending: false,
            }),
        ]);

        if (studentsResult.error) {
          throw studentsResult.error;
        }

        if (classesResult.error) {
          throw classesResult.error;
        }

        if (staffResult.error) {
          throw staffResult.error;
        }

        if (attendanceResult.error) {
          throw attendanceResult.error;
        }

        if (paymentsResult.error) {
          throw paymentsResult.error;
        }

        if (feesResult.error) {
          throw feesResult.error;
        }

        if (cancelled) return;

        setStudents(
          (studentsResult.data ?? []).map((student) => ({
            id: String(student.id),
            name: student.full_name ?? "",
            className: student.class_name ?? "",
          }))
        );

        setClassCount(classesResult.count ?? 0);
        setStaffCount(staffResult.count ?? 0);

        setAttendanceRecords(
          (attendanceResult.data ?? []).map((record) => ({
            attendance_date: record.attendance_date,
            status: String(
              record.status ?? ""
            ).toLowerCase() as AttendanceRecord["status"],
          }))
        );

        setPayments(
          (paymentsResult.data ?? []).map((row) => ({
            id: row.id,
            student: row.student_name ?? "",
            parent: row.parent_name ?? "",
            amount: Number(row.amount ?? 0),
            method: row.method ?? "",
            status: normalizePaymentStatus(row.status),
            reference: row.reference ?? "",
            date: row.payment_date ?? "",
          }))
        );

        setFeeStructures(
          (feesResult.data ?? []).map((row) => {
            const rawItems: unknown = row.items;

            const items: FeeItem[] = Array.isArray(rawItems)
              ? rawItems.map((value, index) => {
                  const item = value as {
                    id?: string | number;
                    name?: string;
                    amount?: number | string;
                    required?: boolean;
                  };

                  return {
                    id: item.id ?? index,
                    name: item.name ?? "",
                    amount: Number(item.amount ?? 0),
                    required: item.required ?? true,
                  };
                })
              : [];

            return {
              id: row.id,
              name: row.name ?? "",
              year: Number(row.year ?? 0),
              className: row.class_name ?? "",
              description: row.description ?? "",
              items,
              status: normalizeFeeStatus(row.status),
            };
          })
        );
      } catch (error) {
        console.error(
          "Failed to load director dashboard data:",
          error
        );

        if (!cancelled) {
          setSchoolDataError(true);
        }
      } finally {
        if (!cancelled) {
          setSchoolDataLoading(false);
        }
      }
    }

    void loadSchoolData();

    return () => {
      cancelled = true;
    };
  }, []);

  const verifiedPayments = useMemo(
    () =>
      payments.filter(
        (payment) => payment.status === "Verified"
      ),
    [payments]
  );

  const pendingPayments = useMemo(
    () =>
      payments.filter(
        (payment) => payment.status === "Pending"
      ),
    [payments]
  );

  // Makadirio ya ada: ada ya muundo Active kwa kila mwanafunzi
  // kulingana na darasa lake. Si salio la mtu mmoja mmoja.
  const totalFees = useMemo(
    () =>
      students.reduce(
        (total, student) =>
          total +
          getFeeForClass(
            feeStructures,
            student.className
          ),
        0
      ),
    [feeStructures, students]
  );

  const totalCollected = useMemo(
    () =>
      verifiedPayments.reduce(
        (total, payment) =>
          total + Number(payment.amount || 0),
        0
      ),
    [verifiedPayments]
  );

  const outstanding = Math.max(
    totalFees - totalCollected,
    0
  );

  const collectionRate =
    totalFees > 0
      ? (totalCollected / totalFees) * 100
      : 0;

  const payrollNet = Number(
    payroll?.totals?.net || 0
  );

  const payrollCost = Number(
    payroll?.totals?.employerCost ||
      payroll?.totals?.gross ||
      0
  );

  // Present na Late huhesabiwa kama mahudhurio.
  const attendanceRate = useMemo(() => {
    if (attendanceRecords.length === 0) {
      return null;
    }

    const attended = attendanceRecords.filter(
      (record) =>
        record.status === "present" ||
        record.status === "late"
    ).length;

    return Math.round(
      (attended / attendanceRecords.length) * 100
    );
  }, [attendanceRecords]);

  // Mwenendo wa mahudhurio wa miezi sita.
  const monthlyAttendance = useMemo<MonthlyAttendance[]>(
    () => {
      const now = new Date();

      return Array.from({ length: 6 }, (_, index) => {
        const monthDate = new Date(
          now.getFullYear(),
          now.getMonth() - (5 - index),
          1
        );

        const year = monthDate.getFullYear();
        const monthIndex = monthDate.getMonth();

        const monthRecords = attendanceRecords.filter(
          (record) => {
            const date = new Date(
              `${record.attendance_date}T00:00:00`
            );

            return (
              date.getFullYear() === year &&
              date.getMonth() === monthIndex
            );
          }
        );

        const attended = monthRecords.filter(
          (record) =>
            record.status === "present" ||
            record.status === "late"
        ).length;

        const rate =
          monthRecords.length > 0
            ? Math.round(
                (attended / monthRecords.length) * 100
              )
            : 0;

        return {
          key: `${year}-${monthIndex}`,
          month: monthDate.toLocaleDateString("en", {
            month: "short",
          }),
          rate,
          total: monthRecords.length,
        };
      });
    },
    [attendanceRecords]
  );

  const payrollStatus = (status?: string) => {
    if (!status) {
      return t("Haijatengenezwa", "Not Generated");
    }

    if (status === "Approved") {
      return t("Imeidhinishwa", "Approved");
    }

    if (status === "Pending Approval") {
      return t("Inasubiri idhini", "Pending Approval");
    }

    if (status === "Rejected") {
      return t("Imekataliwa", "Rejected");
    }

    return status;
  };

  const attendanceText =
    attendanceRate === null
      ? "â€”"
      : `${attendanceRate}%`;

  return (
    <main className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            {t("Usimamizi wa Shule", "School Management")}
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            {t("Dashibodi ya Mkurugenzi", "Director Dashboard")}
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Muhtasari wa taarifa za shule nzima.",
              "School-wide overview of school information."
            )}
          </p>
        </div>

        <div className="flex gap-2">
          <Link
            href="/dashboard/accounts"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t("Fedha", "Finance")}
          </Link>

          <Link
            href="/dashboard/school-reports"
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {t("Ripoti", "Reports")}
          </Link>
        </div>
      </div>

      {schoolDataError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {t(
            "Imeshindikana kupakia taarifa za shule, ada au malipo kutoka database. Angalia console ya browser kwa maelezo ya kosa.",
            "Could not load school, fee or payment data from the database. Check the browser console for details."
          )}
        </div>
      )}

      {/* KPI CARDS */}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Wanafunzi", "Students")}
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {schoolDataLoading ? "â€¦" : students.length}
          </p>

          <p className="mt-2 text-xs text-emerald-600">
            {t(
              "Wanafunzi waliosajiliwa",
              "Registered students"
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Watumishi", "Staff")}
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {schoolDataLoading ? "â€¦" : staffCount}
          </p>

          <p className="mt-2 text-xs text-blue-600">
            {t(
              "Watumishi waliosajiliwa",
              "Registered staff"
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Ada Zilizokusanywa", "Fee Collection")}
          </p>

          <p className="mt-2 text-xl font-bold text-emerald-600">
            {formatTZS(totalCollected)}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            {collectionRate.toFixed(1)}%{" "}
            {t("zimekusanywa", "collected")}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Ada Zinazodaiwa", "Outstanding")}
          </p>

          <p className="mt-2 text-xl font-bold text-red-600">
            {formatTZS(outstanding)}
          </p>

          <p className="mt-2 text-xs text-red-500">
            {t(
              "Salio la ada za wanafunzi",
              "Student fee balances"
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Mahudhurio", "Attendance")}
          </p>

          <p className="mt-2 text-3xl font-bold text-blue-600">
            {schoolDataLoading ? "â€¦" : attendanceText}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            {t(
              "Kutokana na rekodi zilizopo",
              "Based on recorded attendance"
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">
            {t("Mambo Yanayosubiri", "Pending Items")}
          </p>

          <p className="mt-2 text-3xl font-bold text-amber-600">
            {pendingPayments.length +
              (payroll?.status === "Pending Approval" ? 1 : 0)}
          </p>

          <p className="mt-2 text-xs text-amber-600">
            {t(
              "Yanahitaji uangalizi",
              "Require attention"
            )}
          </p>
        </div>
      </section>

      {/* FEE COLLECTION + ACADEMIC PERFORMANCE */}
      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {t(
              "Hali ya Ukusanyaji wa Ada",
              "Fee Collection Summary"
            )}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Muhtasari wa malipo yaliyohakikiwa kwenye database ya shule hii.",
              "Summary of verified payments in this school's database."
            )}
          </p>

          <div className="mt-8">
            <div className="mb-2 flex justify-between text-sm">
              <span className="font-medium text-slate-600">
                {t("Ada zilizokusanywa", "Collected")}
              </span>

              <span className="font-bold text-emerald-700">
                {formatTZS(totalCollected)}
              </span>
            </div>

            <div className="h-4 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: `${Math.min(collectionRate, 100)}%`,
                }}
              />
            </div>

            <div className="mt-2 flex justify-between text-xs text-slate-500">
              <span>
                {collectionRate.toFixed(1)}%{" "}
                {t("ya ada zilizopangwa", "of calculated fees")}
              </span>

              <span>{formatTZS(totalFees)}</span>
            </div>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-sm text-emerald-700">
                {t("Malipo yaliyohakikiwa", "Verified Payments")}
              </p>

              <p className="mt-1 text-2xl font-bold text-emerald-900">
                {verifiedPayments.length}
              </p>
            </div>

            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-sm text-amber-700">
                {t("Malipo yanayosubiri", "Pending Payments")}
              </p>

              <p className="mt-1 text-2xl font-bold text-amber-900">
                {pendingPayments.length}
              </p>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-400">
            {t(
              "Ada na malipo vinasomwa kutoka database ya shule hii. Jumla ya ada ni makadirio yanayotokana na muundo Active wa kila darasa.",
              "Fees and payments are loaded from this school's database. Total fees are estimated from the active fee structure for each class."
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Ufaulu wa Kitaaluma", "Academic Performance")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Ripoti ya ufaulu itaonekana baada ya kuunganisha dashibodi na jedwali halisi la matokeo.",
              "Academic results will appear after the dashboard is connected to the actual results table."
            )}
          </p>

          <div className="mt-7 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="text-3xl font-bold text-slate-400">
              â€”
            </p>

            <p className="mt-2 font-semibold text-slate-700">
              {t(
                "Hakuna takwimu za ufaulu zilizounganishwa",
                "No academic performance data connected"
              )}
            </p>

            <p className="mt-2 text-sm text-slate-500">
              {t(
                "Hakuna asilimia za kubuni zinazoonyeshwa hapa.",
                "No fabricated percentages are shown here."
              )}
            </p>
          </div>
        </div>
      </section>

      {/* ATTENDANCE + FEE POSITION */}
      <section className="grid gap-6 xl:grid-cols-3">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 xl:col-span-2">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Mwenendo wa Mahudhurio", "Attendance Trend")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Asilimia zinahesabiwa kutokana na rekodi za kila mwezi.",
              "Percentages are calculated from each month's attendance records."
            )}
          </p>

          {monthlyAttendance.every((item) => item.total === 0) ? (
            <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="font-semibold text-slate-700">
                {t(
                  "Bado hakuna rekodi za mahudhurio",
                  "No attendance records yet"
                )}
              </p>

              <p className="mt-2 text-sm text-slate-500">
                {t(
                  "Weka wanafunzi na rekodi za mahudhurio ili kuona mwenendo hapa.",
                  "Add students and attendance records to see the trend here."
                )}
              </p>
            </div>
          ) : (
            <div className="mt-8 flex h-52 items-end gap-3">
              {monthlyAttendance.map((item) => (
                <div
                  key={item.key}
                  className="flex min-w-0 flex-1 flex-col items-center"
                >
                  <span className="mb-2 text-xs font-bold text-slate-700">
                    {item.total > 0 ? `${item.rate}%` : "â€”"}
                  </span>

                  <div className="flex h-40 w-full items-end rounded-t-lg bg-slate-50">
                    <div
                      className="w-full rounded-t-lg bg-blue-500"
                      style={{
                        height:
                          item.total > 0
                            ? `${item.rate}%`
                            : "0%",
                      }}
                    />
                  </div>

                  <span className="mt-2 text-xs text-slate-500">
                    {item.month}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Hali ya Ada", "Fee Position")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Zilizolipwa dhidi ya zinazodaiwa.",
              "Paid vs outstanding."
            )}
          </p>

          <div className="mt-6 flex justify-center">
            <div
              className="relative flex h-48 w-48 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#10b981 0deg ${
                  Math.min(collectionRate, 100) * 3.6
                }deg, #fee2e2 ${
                  Math.min(collectionRate, 100) * 3.6
                }deg 360deg)`,
              }}
            >
              <div className="flex h-32 w-32 flex-col items-center justify-center rounded-full bg-white">
                <span className="text-2xl font-bold text-slate-900">
                  {collectionRate.toFixed(1)}%
                </span>

                <span className="text-xs text-slate-400">
                  {t("Zilizokusanywa", "Collected")}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex justify-between rounded-xl bg-emerald-50 p-3">
              <span className="text-sm text-emerald-700">
                {t("Zilizolipwa", "Paid")}
              </span>

              <span className="font-bold text-emerald-800">
                {formatTZS(totalCollected)}
              </span>
            </div>

            <div className="flex justify-between rounded-xl bg-red-50 p-3">
              <span className="text-sm text-red-700">
                {t("Zinazodaiwa", "Outstanding")}
              </span>

              <span className="font-bold text-red-800">
                {formatTZS(outstanding)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* PAYROLL + SCHOOL SNAPSHOT + MANAGEMENT */}
      <section className="grid gap-6 xl:grid-cols-3">
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {t("Mishahara", "Payroll")}
              </h2>

              <p className="text-sm text-slate-500">
                {t(
                  "Hali ya sasa ya mishahara.",
                  "Current payroll status."
                )}
              </p>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                payroll?.status === "Approved"
                  ? "bg-emerald-50 text-emerald-700"
                  : payroll?.status === "Pending Approval"
                    ? "bg-amber-50 text-amber-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {payrollStatus(payroll?.status)}
            </span>
          </div>

          <div className="mt-6 space-y-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Mwezi wa Mishahara", "Payroll Month")}
              </p>

              <p className="mt-1 font-bold text-slate-900">
                {payroll?.payrollMonth ||
                  t("Haipatikani", "Not available")}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Mshahara Halisi", "Net Payroll")}
              </p>

              <p className="mt-1 font-bold text-slate-900">
                {formatTZS(payrollNet)}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Gharama kwa Mwajiri", "Employer Cost")}
              </p>

              <p className="mt-1 font-bold text-slate-900">
                {formatTZS(payrollCost)}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-400">
            {t(
              "Taarifa za mishahara bado zinasomwa kutoka localStorage.",
              "Payroll information is still read from localStorage."
            )}
          </p>

          <Link
            href="/dashboard/accounts/payroll/review"
            className="mt-5 block rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {t("Kagua Mishahara", "Review Payroll")}
          </Link>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Muhtasari wa Shule", "School Snapshot")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Takwimu halisi kutoka database ya shule.",
              "Actual statistics from the school database."
            )}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Madarasa", "Classes")}
              </p>

              <p className="mt-1 text-2xl font-bold text-slate-900">
                {schoolDataLoading ? "â€¦" : classCount}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Wanafunzi", "Students")}
              </p>

              <p className="mt-1 text-2xl font-bold text-slate-900">
                {schoolDataLoading ? "â€¦" : students.length}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Watumishi", "Staff")}
              </p>

              <p className="mt-1 text-2xl font-bold text-slate-900">
                {schoolDataLoading ? "â€¦" : staffCount}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-400">
                {t("Mahudhurio", "Attendance")}
              </p>

              <p className="mt-1 text-2xl font-bold text-blue-600">
                {schoolDataLoading ? "â€¦" : attendanceText}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Hatua za Mkurugenzi", "Director Actions")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Hatua muhimu za usimamizi.",
              "Important management actions."
            )}
          </p>

          <div className="mt-6 space-y-3">
            <Link
              href="/dashboard/accounts/payroll/review"
              className="block rounded-xl border border-slate-200 p-4 hover:bg-slate-50"
            >
              <p className="font-semibold text-slate-900">
                {t("Kagua Mishahara", "Review Payroll")}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {t(
                  "Idhinisha au rudisha mishahara kwa marekebisho.",
                  "Approve or return current payroll."
                )}
              </p>
            </Link>

            <Link
              href="/dashboard/accounts"
              className="block rounded-xl border border-slate-200 p-4 hover:bg-slate-50"
            >
              <p className="font-semibold text-slate-900">
                {t("Fedha", "Finance")}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {t(
                  "Fuatilia hali ya fedha za shule.",
                  "Monitor school finances."
                )}
              </p>
            </Link>

            <Link
              href="/dashboard/school-reports"
              className="block rounded-xl border border-slate-200 p-4 hover:bg-slate-50"
            >
              <p className="font-semibold text-slate-900">
                {t("Ripoti", "Reports")}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {t(
                  "Angalia ripoti za utendaji wa shule.",
                  "View school performance reports."
                )}
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* MANAGEMENT ALERTS */}
      <section className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="border-b border-slate-100 p-6">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Tahadhari za Usimamizi", "Management Alerts")}
          </h2>

          <p className="text-sm text-slate-500">
            {t(
              "Mambo yanayoweza kuhitaji uangalizi wa Mkurugenzi.",
              "Items that may require Director attention."
            )}
          </p>
        </div>

        <div className="grid gap-4 p-6 md:grid-cols-3">
          <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
            <p className="font-semibold text-amber-800">
              {t("Malipo Yanayosubiri", "Pending Payments")}
            </p>

            <p className="mt-1 text-2xl font-bold text-amber-900">
              {pendingPayments.length}
            </p>

            <p className="mt-1 text-xs text-amber-700">
              {t(
                "Yanasubiri uhakiki wa mhasibu.",
                "Awaiting accountant verification."
              )}
            </p>
          </div>

          <div className="rounded-xl border border-red-100 bg-red-50 p-4">
            <p className="font-semibold text-red-800">
              {t("Ada Zinazodaiwa", "Outstanding Fees")}
            </p>

            <p className="mt-1 text-xl font-bold text-red-900">
              {formatTZS(outstanding)}
            </p>

            <p className="mt-1 text-xs text-red-700">
              {t(
                "Kiasi kinachokadiriwa kutokana na ada za madarasa na malipo yaliyohakikiwa.",
                "Estimated amount based on class fees and verified payments."
              )}
            </p>
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
            <p className="font-semibold text-blue-800">
              {t("Hali ya Mishahara", "Payroll Status")}
            </p>

            <p className="mt-1 text-xl font-bold text-blue-900">
              {payrollStatus(payroll?.status)}
            </p>

            <p className="mt-1 text-xs text-blue-700">
              {t(
                "Hali ya sasa ya mchakato wa mishahara.",
                "Current payroll workflow status."
              )}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
