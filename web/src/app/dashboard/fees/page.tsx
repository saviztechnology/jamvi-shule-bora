
"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/language";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type FeeRow = {
  id: string;
  student: string;
  className: string;
  totalFees: number;
  paid: number;
  balance: number;
  status: "Paid" | "Partially Paid" | "Outstanding" | "No fee structure";
};

type StudentRecord = {
  id: string;
  full_name: string;
  class_name: string | null;
  school_id: string;
};

type FeeItem = {
  name?: string;
  amount?: number | string;
  required?: boolean;
};

type FeeStructure = {
  id: string;
  school_id: string;
  name: string;
  year: number | null;
  class_name: string;
  items: FeeItem[] | null;
  status: string;
};

type PaymentRecord = {
  student_id: string;
  amount: number | string;
  status: string;
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-TZ").format(amount);
}

function getFeeTotal(items: FeeItem[] | null): number {
  if (!Array.isArray(items)) return 0;

  return items.reduce((sum, item) => {
    if (item.required === false) return sum;

    const amount = Number(item.amount ?? 0);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

export default function FeesPage() {
  const { t } = useLanguage();
  const supabase = createClient();

  const [feeData, setFeeData] = useState<FeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadFees() {
      setLoading(true);
      setLoadError("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error(
            "Tafadhali ingia kwenye akaunti yako tena."
          );
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id, role")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (profile.role !== "parent") {
          throw new Error(
            "Ukurasa huu umeandaliwa kwa akaunti za wazazi."
          );
        }

        if (!profile.school_id) {
          throw new Error(
            "Akaunti yako bado haijaunganishwa na shule."
          );
        }

        // Pata watoto waliounganishwa na mzazi huyu katika shule yake.
        const { data: links, error: linksError } = await supabase
          .from("parent_students")
          .select("student_id")
          .eq("parent_id", user.id)
          .eq("school_id", profile.school_id);

        if (linksError) throw linksError;

        const studentIds = [
          ...new Set(
            (links ?? [])
              .map((link) => link.student_id)
              .filter((id): id is string => Boolean(id))
          ),
        ];

        if (studentIds.length === 0) {
          if (!cancelled) setFeeData([]);
          return;
        }

        // Soma wanafunzi wa shule hiyo tu.
        const { data: students, error: studentsError } = await supabase
          .from("students")
          .select("id, full_name, class_name, school_id")
          .eq("school_id", profile.school_id)
          .in("id", studentIds);

        if (studentsError) throw studentsError;

        // Soma miundo ya ada iliyo Active ya shule hiyo tu.
        const { data: structures, error: structuresError } =
          await supabase
            .from("fee_structures")
            .select(
              "id, school_id, name, year, class_name, items, status"
            )
            .eq("school_id", profile.school_id)
            .eq("status", "Active")
            .order("year", { ascending: false });

        if (structuresError) throw structuresError;

        // Malipo yaliyothibitishwa pekee ndiyo yanahesabiwa kuwa yamelipwa.
        const { data: payments, error: paymentsError } = await supabase
          .from("payments")
          .select("student_id, amount, status")
          .eq("school_id", profile.school_id)
          .in("student_id", studentIds)
          .eq("status", "Verified");

        if (paymentsError) throw paymentsError;

        const studentRows = (students ?? []) as StudentRecord[];
        const feeStructures = (structures ?? []) as FeeStructure[];
        const verifiedPayments = (payments ?? []) as PaymentRecord[];

        const rows: FeeRow[] = studentRows.map((student) => {
          const studentClass = student.class_name ?? "";

          // Miundo imepangwa kwa mwaka unaoanzia wa karibuni.
          // Chagua muundo wa kwanza Active unaolingana na darasa.
          const structure = feeStructures.find(
            (item) => item.class_name === studentClass
          );

          const hasStructure = Boolean(structure);
          const totalFees = structure
            ? getFeeTotal(structure.items)
            : 0;

          const paid = verifiedPayments
            .filter((payment) => payment.student_id === student.id)
            .reduce((sum, payment) => {
              const amount = Number(payment.amount ?? 0);
              return sum + (
                Number.isFinite(amount) ? amount : 0
              );
            }, 0);

          const balance = Math.max(totalFees - paid, 0);

          let status: FeeRow["status"];

          if (!hasStructure) {
            status = "No fee structure";
          } else if (totalFees > 0 && balance === 0) {
            status = "Paid";
          } else if (paid > 0 && balance > 0) {
            status = "Partially Paid";
          } else {
            status = "Outstanding";
          }

          return {
            id: student.id,
            student: student.full_name,
            className: studentClass,
            totalFees,
            paid,
            balance,
            status,
          };
        });

        if (!cancelled) setFeeData(rows);
      } catch (error) {
        console.error("Failed to load school fees:", error);

        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Imeshindikana kupata taarifa za ada."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadFees();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const totalFees = feeData.reduce(
    (sum, student) => sum + student.totalFees,
    0
  );

  const totalPaid = feeData.reduce(
    (sum, student) => sum + student.paid,
    0
  );

  const totalBalance = feeData.reduce(
    (sum, student) => sum + student.balance,
    0
  );

  const translateClass = (className: string) => {
    const classes: Record<string, string> = {
      "Form One": t("Kidato cha Kwanza", "Form One"),
      "Form Two": t("Kidato cha Pili", "Form Two"),
      "Form Three": t("Kidato cha Tatu", "Form Three"),
      "Form Four": t("Kidato cha Nne", "Form Four"),
      "Form Five": t("Kidato cha Tano", "Form Five"),
      "Form Six": t("Kidato cha Sita", "Form Six"),
      "Class One": t("Darasa la Kwanza", "Class One"),
      "Class Two": t("Darasa la Pili", "Class Two"),
      "Class Three": t("Darasa la Tatu", "Class Three"),
      "Class Four": t("Darasa la Nne", "Class Four"),
      "Class Five": t("Darasa la Tano", "Class Five"),
      "Class Six": t("Darasa la Sita", "Class Six"),
      "Class Seven": t("Darasa la Saba", "Class Seven"),
    };

    return classes[className] || className || t("Darasa halijawekwa", "Class not set");
  };

  const translateStatus = (status: FeeRow["status"]) => {
    const statuses: Record<FeeRow["status"], string> = {
      Paid: t("Imelipwa", "Paid"),
      "Partially Paid": t("Imelipwa kwa sehemu", "Partially Paid"),
      Outstanding: t("Haijalipwa", "Outstanding"),
      "No fee structure": t("Muundo wa ada haupo", "No fee structure"),
    };

    return statuses[status];
  };

  const statusStyle = (status: FeeRow["status"]) => {
    if (status === "Paid") {
      return "bg-green-100 text-green-700";
    }

    if (status === "Partially Paid") {
      return "bg-blue-100 text-blue-700";
    }

    if (status === "No fee structure") {
      return "bg-slate-100 text-slate-700";
    }

    return "bg-orange-100 text-orange-700";
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <p className="text-sm text-slate-500">
          {t("Usimamizi wa Ada za Shule", "School Fees Management")}
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          {t("Ada na Malipo", "Fees & Payments")}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Angalia ada za shule, malipo na salio la ada la watoto wako.",
            "View school fees, payments and outstanding balances for your children."
          )}
        </p>
      </div>

      {/* Loading and Error */}
      {loading && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          {t("Inapakia taarifa za ada...", "Loading fee information...")}
        </div>
      )}

      {!loading && loadError && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <p className="font-semibold">
            {t("Imeshindikana kupakia ada", "Could not load fees")}
          </p>
          <p className="mt-1">{loadError}</p>
        </div>
      )}

      {/* Summary Cards */}
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">
                {t("Jumla ya Ada", "Total Fees")}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                TZS {formatCurrency(totalFees)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-xl">
              💰
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">
                {t("Jumla Iliyolipwa", "Total Paid")}
              </p>
              <p className="mt-2 text-2xl font-bold text-green-700">
                TZS {formatCurrency(totalPaid)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100 text-xl">
              ✅
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">
                {t("Salio la Ada", "Outstanding Balance")}
              </p>
              <p className="mt-2 text-2xl font-bold text-orange-600">
                TZS {formatCurrency(totalBalance)}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 text-xl">
              ⚠️
            </div>
          </div>
        </div>
      </div>

      {/* Children Fees */}
      {!loading && !loadError && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-900">
              {t("Akaunti za Ada za Watoto", "Children Fee Accounts")}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Angalia hali ya ada za shule za kila mtoto.",
                "View each child's school fee status."
              )}
            </p>
          </div>

          {feeData.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t(
                "Hakuna watoto waliounganishwa na akaunti yako.",
                "No children are linked to your account."
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {feeData.map((student) => {
                const percentage =
                  student.totalFees > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (student.paid / student.totalFees) * 100
                        )
                      )
                    : 0;

                return (
                  <div key={student.id} className="p-6">
                    {/* Student Header */}
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-4">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-xl font-bold text-green-700">
                          {student.student.charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <h3 className="font-semibold text-slate-900">
                            {student.student}
                          </h3>
                          <p className="text-sm text-slate-500">
                            {translateClass(student.className)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusStyle(student.status)}`}
                      >
                        {translateStatus(student.status)}
                      </span>
                    </div>

                    {/* Fee Details */}
                    <div className="mt-5 grid gap-4 sm:grid-cols-3">
                      <div className="rounded-xl bg-slate-50 p-4">
                        <p className="text-xs text-slate-500">
                          {t("Jumla ya Ada", "Total Fees")}
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          TZS {formatCurrency(student.totalFees)}
                        </p>
                      </div>

                      <div className="rounded-xl bg-green-50 p-4">
                        <p className="text-xs text-green-700">
                          {t("Kiasi Kilicholipwa", "Amount Paid")}
                        </p>
                        <p className="mt-1 font-semibold text-green-700">
                          TZS {formatCurrency(student.paid)}
                        </p>
                      </div>

                      <div className="rounded-xl bg-orange-50 p-4">
                        <p className="text-xs text-orange-700">
                          {t("Salio Lililobaki", "Remaining Balance")}
                        </p>
                        <p className="mt-1 font-semibold text-orange-700">
                          TZS {formatCurrency(student.balance)}
                        </p>
                      </div>
                    </div>

                    {/* Progress */}
                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">
                          {t("Maendeleo ya Malipo", "Payment Progress")}
                        </span>
                        <span className="text-xs font-semibold text-green-700">
                          {percentage}%
                        </span>
                      </div>

                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-green-500"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>

                    {/* Buttons: use student UUID, not the name */}
                    <div className="mt-5 flex flex-wrap gap-3">
                      <Link
                        href={`/dashboard/fees/payments?student=${encodeURIComponent(student.id)}`}
                        className="rounded-xl bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800"
                      >
                        {t("Fanya Malipo", "Make Payment")}
                      </Link>

                      <Link
                        href={`/dashboard/fees/receipts?student=${encodeURIComponent(student.id)}`}
                        className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        {t("Angalia Risiti", "View Receipts")}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Payment Information */}
      <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5">
        <h3 className="font-semibold text-blue-900">
          {t("Taarifa za Malipo", "Payment Information")}
        </h3>

        <p className="mt-2 text-sm leading-6 text-blue-800">
          {t(
            "Baada ya kufanya malipo, mzazi ataweza kutuma uthibitisho wa malipo kupitia mfumo. Mhasibu atakagua malipo hayo kabla hayajathibitishwa na risiti rasmi kutengenezwa.",
            "After making a payment, the parent can submit proof of payment through the system. The accountant will review the payment before it is confirmed and an official receipt is generated."
          )}
        </p>
      </div>
    </div>
  );
}
