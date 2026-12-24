
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type Student = {
  id: string;
  full_name: string;
  class_name: string | null;
  school_id: string;
};

type ParentProfile = {
  school_id: string | null;
  full_name: string | null;
  role: string;
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_FILE_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
];

const FEE_TYPES = [
  "School Fees",
  "Transport",
  "Meals",
  "Uniform",
  "Examination",
  "Other",
];

const PAYMENT_METHODS = [
  "M-Pesa",
  "Airtel Money",
  "Tigo Pesa",
  "Bank",
  "Cash",
];

const formatMoney = (amount: number) =>
  `TZS ${amount.toLocaleString("en-TZ")}`;

export default function PaymentPage() {
  const { t } = useLanguage();

  const [students, setStudents] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState("");
  const [profile, setProfile] = useState<ParentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [verifiedPayments, setVerifiedPayments] = useState(0);
  const [requiredFees, setRequiredFees] = useState<number | null>(null);
const [feeStructureName, setFeeStructureName] = useState("");
const [feeLoadError, setFeeLoadError] = useState("");

  const [feeType, setFeeType] = useState("School Fees");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("M-Pesa");
  const [transactionNumber, setTransactionNumber] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const supabase = createClient();

  const selectedStudent =
    students.find((student) => student.id === studentId) ?? null;

  const translateClass = (className: string | null) => {
    if (!className) return t("Haijawekwa", "Not specified");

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

    return classes[className] || className;
  };

  const translateFeeType = (value: string) => {
    const types: Record<string, string> = {
      "School Fees": t("Ada za Shule", "School Fees"),
      Transport: t("Usafiri", "Transport"),
      Meals: t("Chakula", "Meals"),
      Uniform: t("Sare za Shule", "Uniform"),
      Examination: t("Mitihani", "Examination"),
      Other: t("Nyingine", "Other"),
    };

    return types[value] || value;
  };

  const translatePaymentMethod = (value: string) => {
    const methods: Record<string, string> = {
      "M-Pesa": "M-Pesa",
      "Airtel Money": "Airtel Money",
      "Tigo Pesa": "Tigo Pesa",
      Bank: t("Benki", "Bank"),
      Cash: t("Taslimu", "Cash"),
    };

    return methods[value] || value;
  };

  // Pata watoto waliounganishwa na akaunti ya mzazi.
  useEffect(() => {
    let cancelled = false;

    async function loadStudents() {
      setLoading(true);
      setError("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          throw new Error(
            t(
              "Tafadhali ingia kwenye akaunti yako tena.",
              "Please sign in to your account again."
            )
          );
        }

        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("school_id, full_name, role")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (profileData.role !== "parent" || !profileData.school_id) {
          throw new Error(
            t(
              "Akaunti hii haijatambuliwa kama akaunti ya mzazi yenye shule.",
              "This account is not configured as a parent account with a school."
            )
          );
        }

        const parentProfile = profileData as ParentProfile;

        const { data: links, error: linksError } = await supabase
          .from("parent_students")
          .select("student_id, school_id")
          .eq("parent_id", user.id)
          .eq("school_id", parentProfile.school_id);

        if (linksError) throw linksError;

        const linkedStudentIds = [
          ...new Set((links ?? []).map((link) => link.student_id)),
        ];

        if (linkedStudentIds.length === 0) {
          throw new Error(
            t(
              "Hakuna mwanafunzi aliyeunganishwa na akaunti yako. Wasiliana na shule.",
              "No student is linked to your account. Please contact the school."
            )
          );
        }

        const { data: studentData, error: studentsError } = await supabase
          .from("students")
          .select("id, full_name, class_name, school_id")
          .eq("school_id", parentProfile.school_id)
          .in("id", linkedStudentIds)
          .order("full_name");

        if (studentsError) throw studentsError;

        const validStudents = (studentData ?? []) as Student[];

        if (validStudents.length === 0) {
          throw new Error(
            t(
              "Taarifa za wanafunzi waliounganishwa hazijapatikana.",
              "The linked students could not be found."
            )
          );
        }

        const requestedStudentId = new URLSearchParams(
          window.location.search
        ).get("student");

        const initialStudent =
          validStudents.find(
            (student) => student.id === requestedStudentId
          ) ?? validStudents[0];

        if (!cancelled) {
          setProfile(parentProfile);
          setStudents(validStudents);
          setStudentId(initialStudent.id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : t(
                  "Imeshindikana kupakia taarifa za mwanafunzi.",
                  "Could not load student information."
                )
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadStudents();

    return () => {
      cancelled = true;
    };
  }, [supabase, t]);

  // Onyesha jumla ya malipo yaliyothibitishwa kwa mwanafunzi aliyechaguliwa.
  useEffect(() => {
    let cancelled = false;

    async function loadVerifiedPayments() {
      if (!selectedStudent || !profile?.school_id) {
        setVerifiedPayments(0);
        return;
      }

      const { data, error: paymentsError } = await supabase
        .from("payments")
        .select("amount")
        .eq("school_id", profile.school_id)
        .eq("student_id", selectedStudent.id)
        .eq("status", "Verified");

      if (cancelled) return;

      if (paymentsError) {
        setVerifiedPayments(0);
        return;
      }

      const total = (data ?? []).reduce(
        (sum, payment) => sum + Number(payment.amount || 0),
        0
      );

      setVerifiedPayments(total);
    }

    void loadVerifiedPayments();

    return () => {
      cancelled = true;
    };
  }, [selectedStudent, profile?.school_id, supabase]);

  // Pata ada ya darasa la mwanafunzi kutoka shule yake.
useEffect(() => {
  let cancelled = false;

  async function loadRequiredFees() {
    setRequiredFees(null);
    setFeeStructureName("");
    setFeeLoadError("");

    if (!selectedStudent || !profile?.school_id) return;

    if (!selectedStudent.class_name) {
      setFeeLoadError(
        t("Mwanafunzi hana darasa lililowekwa.", "Student has no class assigned.")
      );
      return;
    }

    const { data, error } = await supabase
      .from("fee_structures")
      .select("name, items")
      .eq("school_id", profile.school_id)
      .eq("class_name", selectedStudent.class_name)
      .eq("status", "Active")
      .order("year", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cancelled) return;

    if (error) {
      setFeeLoadError(
        t("Imeshindikana kupakia ada.", "Failed to load fee structure.")
      );
      console.error("Failed to load required fees:", error);
      return;
    }

    if (!data) {
      setFeeLoadError(
        t(
          "Hakuna muundo hai wa ada kwa darasa hili. Wasiliana na shule.",
          "No active fee structure exists for this class. Contact the school."
        )
      );
      return;
    }

    const items = Array.isArray(data.items) ? data.items : [];

    const total = items.reduce(
      (sum: number, item: { amount?: number; required?: boolean }) => {
        // Ada za hiari hazijumuishwi kwenye ada inayotakiwa.
        if (item.required === false) return sum;

        const amount = Number(item.amount ?? 0);
        return sum + (Number.isFinite(amount) && amount > 0 ? amount : 0);
      },
      0
    );

    setRequiredFees(total);
    setFeeStructureName(data.name ?? "");
  }

  void loadRequiredFees();

  return () => {
    cancelled = true;
  };
}, [selectedStudent, profile?.school_id, supabase, t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (saving) return;

    if (!selectedStudent || !profile?.school_id) {
      setError(
        t(
          "Chagua mwanafunzi halali aliyeunganishwa na akaunti yako.",
          "Select a valid student linked to your account."
        )
      );
      return;
    }

    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError(
        t(
          "Weka kiasi cha malipo kilicho sahihi na kikubwa kuliko sifuri.",
          "Enter a valid payment amount greater than zero."
        )
      );
      return;
    }

    if (!transactionNumber.trim()) {
      setError(
        t(
          "Weka namba ya muamala.",
          "Enter the transaction reference."
        )
      );
      return;
    }

    if (!paymentDate) {
      setError(
        t("Weka tarehe ya malipo.", "Enter the payment date.")
      );
      return;
    }

    if (!proofFile) {
      setError(
        t(
          "Tafadhali pakia uthibitisho wa malipo.",
          "Please upload payment proof."
        )
      );
      return;
    }

    if (!ALLOWED_FILE_TYPES.includes(proofFile.type)) {
      setError(
        t(
          "Tumia picha ya JPG/PNG au hati ya PDF pekee.",
          "Use a JPG/PNG image or PDF file only."
        )
      );
      return;
    }

    if (proofFile.size > MAX_FILE_SIZE) {
      setError(
        t(
          "Faili limezidi ukubwa wa MB 10.",
          "The file exceeds the 10 MB limit."
        )
      );
      return;
    }

    setSaving(true);

    let uploadedFilePath = "";

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error(
          t(
            "Kipindi cha kuingia kimeisha. Ingia tena.",
            "Your session has expired. Please sign in again."
          )
        );
      }

      // Hakiki tena uhusiano wa mzazi na mwanafunzi kabla ya kutuma.
      const { data: link, error: linkError } = await supabase
        .from("parent_students")
        .select("student_id, school_id")
        .eq("parent_id", user.id)
        .eq("student_id", selectedStudent.id)
        .eq("school_id", profile.school_id)
        .maybeSingle();

      if (linkError) throw linkError;

      if (!link) {
        throw new Error(
          t(
            "Huna ruhusa ya kuwasilisha malipo kwa mwanafunzi huyu.",
            "You are not authorized to submit a payment for this student."
          )
        );
      }

      const extension =
        proofFile.name
          .split(".")
          .pop()
          ?.toLowerCase()
          .replace(/[^a-z0-9]/g, "") || "file";

      // Mpangilio huu unaendana na Storage policy iliyowekwa:
      // school_id / parent_id / student_id / filename
      uploadedFilePath = [
        profile.school_id,
        user.id,
        selectedStudent.id,
        `${Date.now()}-${crypto.randomUUID()}.${extension}`,
      ].join("/");

      const { error: uploadError } = await supabase.storage
        .from("payment-proofs")
        .upload(uploadedFilePath, proofFile, {
          contentType: proofFile.type,
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const paymentNotes = [
        `Aina ya ada: ${feeType}`,
        note.trim() ? `Maelezo: ${note.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      const { error: insertError } = await supabase
        .from("payments")
        .insert({
          school_id: profile.school_id,
          student_id: selectedStudent.id,
          student_name: selectedStudent.full_name,
          parent_name: profile.full_name,
          amount: numericAmount,
          method: paymentMethod,
          reference: transactionNumber.trim(),
          payment_date: paymentDate,
          status: "Pending",
          proof: uploadedFilePath,
          notes: paymentNotes,
          submitted_by: user.id,
        });

      if (insertError) {
        throw new Error(
          `${t(
            "Faili limepakiwa lakini taarifa za malipo hazijahifadhiwa.",
            "The proof was uploaded, but the payment record was not saved."
          )} ${insertError.message}`
        );
      }

      setSubmitted(true);
      setSuccessMessage(
        t(
          "Malipo yamehifadhiwa na yanasubiri uhakiki wa mhasibu.",
          "Your payment has been saved and is awaiting accountant verification."
        )
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t(
              "Imeshindikana kuwasilisha malipo. Jaribu tena.",
              "Payment submission failed. Please try again."
            )
      );
    } finally {
      setSaving(false);
    }
  }

  function resetForm() {
    setFeeType("School Fees");
    setAmount("");
    setPaymentMethod("M-Pesa");
    setTransactionNumber("");
    setPaymentDate("");
    setProofFile(null);
    setNote("");
    setError("");
    setSuccessMessage("");
    setSubmitted(false);
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm text-slate-600">
          {t(
            "Inapakia taarifa za wanafunzi...",
            "Loading student information..."
          )}
        </p>
      </div>
    );
  }

  if (error && students.length === 0) {
    return (
      <div>
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-900">
            {t("Wasilisha Malipo", "Submit Payment")}
          </h1>
        </div>

        <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
          <p className="text-sm leading-6 text-red-700">{error}</p>
          <Link
            href="/dashboard/fees"
            className="mt-5 inline-flex rounded-xl bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
          >
            {t("Rudi kwenye Ada", "Back to Fees")}
          </Link>
        </div>
      </div>
    );
  }

  if (submitted && selectedStudent) {
    return (
      <div>
        <div className="mb-6">
          <p className="text-sm text-slate-500">
            {t(
              "Ada na Malipo / Fanya Malipo",
              "Fees & Payments / Make Payment"
            )}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            {t("Malipo Yamewasilishwa", "Payment Submitted")}
          </h1>
        </div>

        <div className="rounded-2xl border border-green-200 bg-green-50 p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl text-green-800">
            âœ“
          </div>

          <h2 className="mt-4 text-xl font-bold text-green-800">
            {t(
              "Uthibitisho wa Malipo Umetumwa",
              "Payment Proof Submitted"
            )}
          </h2>

          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-green-700">
            {successMessage}
          </p>

          <div className="mx-auto mt-6 max-w-md rounded-xl border border-green-200 bg-white p-5 text-left">
            <div className="flex justify-between gap-4 border-b border-slate-100 py-2">
              <span className="text-sm text-slate-500">
                {t("Mwanafunzi", "Student")}
              </span>
              <span className="text-right text-sm font-semibold text-slate-900">
                {selectedStudent.full_name}
              </span>
            </div>

            <div className="flex justify-between gap-4 border-b border-slate-100 py-2">
              <span className="text-sm text-slate-500">
                {t("Aina ya Ada", "Fee Type")}
              </span>
              <span className="text-right text-sm font-semibold text-slate-900">
                {translateFeeType(feeType)}
              </span>
            </div>

            <div className="flex justify-between gap-4 border-b border-slate-100 py-2">
              <span className="text-sm text-slate-500">
                {t("Kiasi", "Amount")}
              </span>
              <span className="text-right text-sm font-semibold text-slate-900">
                {formatMoney(Number(amount))}
              </span>
            </div>

            <div className="flex justify-between gap-4 border-b border-slate-100 py-2">
              <span className="text-sm text-slate-500">
                {t("Njia ya Malipo", "Method")}
              </span>
              <span className="text-right text-sm font-semibold text-slate-900">
                {translatePaymentMethod(paymentMethod)}
              </span>
            </div>

            <div className="flex justify-between gap-4 border-b border-slate-100 py-2">
              <span className="text-sm text-slate-500">
                {t("Namba ya Muamala", "Transaction Reference")}
              </span>
              <span className="text-right text-sm font-semibold text-slate-900">
                {transactionNumber}
              </span>
            </div>

            <div className="flex justify-between gap-4 py-2">
              <span className="text-sm text-slate-500">
                {t("Hali", "Status")}
              </span>
              <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-700">
                {t("Inasubiri Uhakiki", "Pending Verification")}
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/dashboard/fees"
              className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
            >
              {t("Rudi kwenye Ada", "Back to Fees")}
            </Link>

            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t("Wasilisha Malipo Mengine", "Submit Another Payment")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <p className="text-sm text-slate-500">
          {t(
            "Ada na Malipo / Fanya Malipo",
            "Fees & Payments / Make Payment"
          )}
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          {t("Wasilisha Malipo", "Submit Payment")}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Wasilisha taarifa na uthibitisho wa malipo ili vikaguliwe na mhasibu wa shule.",
            "Submit your payment details and proof for verification by the school accountant."
          )}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
        >
          {error}
        </div>
      )}

      <div className="mb-6 rounded-2xl border border-orange-200 bg-orange-50 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <label
              htmlFor="student"
              className="mb-2 block text-sm text-orange-700"
            >
              {t("Mwanafunzi Aliyechaguliwa", "Selected Student")}
            </label>

            <select
              id="student"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              className="w-full rounded-xl border border-orange-200 bg-white px-3 py-2.5 text-sm font-semibold text-orange-900 outline-none focus:border-green-500 sm:min-w-64"
              required
            >
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.full_name} â€” {translateClass(student.class_name)}
                </option>
              ))}
            </select>

            {selectedStudent && (
              <p className="mt-2 text-sm text-orange-700">
                {translateClass(selectedStudent.class_name)}
              </p>
            )}
          </div>

          <div className="sm:text-right">
           
<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
  <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
    <p className="text-xs text-blue-700">
      {t("Ada Inayotakiwa", "Required Fees")}
    </p>
    <p className="mt-1 text-xl font-bold text-blue-800">
      {requiredFees === null ? "â€”" : formatMoney(requiredFees)}
    </p>
    {feeStructureName && (
      <p className="mt-1 text-xs text-blue-700">
        {feeStructureName}
      </p>
    )}
  </div>

  <div className="rounded-lg border border-green-200 bg-green-50 p-4">
    <p className="text-xs text-green-700">
      {t("Malipo Yaliyothibitishwa", "Verified Payments")}
    </p>
    <p className="mt-1 text-xl font-bold text-green-800">
      {formatMoney(verifiedPayments)}
    </p>
  </div>

  <div className="rounded-lg border border-orange-200 bg-orange-50 p-4">
    <p className="text-xs text-orange-700">
      {t("Salio la Ada", "Outstanding Balance")}
    </p>
    <p className="mt-1 text-xl font-bold text-orange-800">
      {requiredFees === null
        ? "â€”"
        : formatMoney(Math.max(0, requiredFees - verifiedPayments))}
    </p>
  </div>
</div>

{feeLoadError && (
  <p className="mt-3 text-sm text-red-600">
    {feeLoadError}
  </p>
)}

          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 p-6">
          <h2 className="text-lg font-bold text-slate-900">
            {t("Taarifa za Malipo", "Payment Information")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Jaza taarifa zote za malipo kwa usahihi.",
              "Fill in all payment details correctly."
            )}
          </p>
        </div>

        <div className="grid gap-6 p-6 md:grid-cols-2">
          <div>
            <label
              htmlFor="feeType"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Aina ya Ada", "Fee Type")}
            </label>
            <select
              id="feeType"
              value={feeType}
              onChange={(event) => setFeeType(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              required
            >
              {FEE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {translateFeeType(type)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="amount"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Kiasi Kilicholipwa (TZS)", "Amount Paid (TZS)")}
            </label>
            <input
              id="amount"
              type="number"
              min="1"
              step="1"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder={t("Mfano: 200000", "e.g. 200000")}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              required
            />
          </div>

          <div>
            <label
              htmlFor="paymentMethod"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Njia ya Malipo", "Payment Method")}
            </label>
            <select
              id="paymentMethod"
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              required
            >
              {PAYMENT_METHODS.map((method) => (
                <option key={method} value={method}>
                  {translatePaymentMethod(method)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="transactionNumber"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Namba ya Muamala", "Transaction Number")}
            </label>
            <input
              id="transactionNumber"
              type="text"
              value={transactionNumber}
              onChange={(event) => setTransactionNumber(event.target.value)}
              placeholder={t("Mfano: QWE1234567", "e.g. QWE1234567")}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              required
            />
          </div>

          <div>
            <label
              htmlFor="paymentDate"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Tarehe ya Malipo", "Payment Date")}
            </label>
            <input
              id="paymentDate"
              type="date"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
              required
            />
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="proof"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Pakia Uthibitisho wa Malipo", "Upload Payment Proof")}
            </label>
            <input
              id="proof"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              onChange={(event) =>
                setProofFile(event.target.files?.[0] ?? null)
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-green-100 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-green-700"
              required
            />
            <p className="mt-2 text-xs text-slate-500">
              {t(
                "Pakia picha ya JPG/PNG au PDF. Ukubwa wa juu ni MB 10.",
                "Upload a JPG/PNG image or PDF. Maximum file size is 10 MB."
              )}
            </p>
            {proofFile && (
              <p className="mt-2 text-sm font-medium text-green-700">
                {t("Faili lililochaguliwa:", "Selected:")} {proofFile.name}
              </p>
            )}
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="note"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Maelezo ya Ziada", "Additional Note")}
              <span className="ml-1 font-normal text-slate-400">
                ({t("Si lazima", "Optional")})
              </span>
            </label>
            <textarea
              id="note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={4}
              placeholder={t(
                "Ongeza taarifa nyingine kuhusu malipo haya...",
                "Add any additional information about this payment..."
              )}
              className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            {t(
              "Malipo yatasubiri uhakiki kabla ya kuthibitishwa.",
              "Payment will remain pending until verified."
            )}
          </p>

          <div className="flex gap-3">
            <Link
              href="/dashboard/fees"
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t("Ghairi", "Cancel")}
            </Link>

            <button
              type="submit"
              disabled={saving || !selectedStudent}
              className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? t("Inawasilisha...", "Submitting...")
                : t("Wasilisha Uthibitisho", "Submit Payment Proof")}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
