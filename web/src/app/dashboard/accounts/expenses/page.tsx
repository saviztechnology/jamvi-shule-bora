
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ExpenseStatus = "pending" | "rejected" | "approved" | "paid";

type Expense = {
  id: string;
  school_id: string;
  category: string;
  description: string;
  amount: number;
  payee: string | null;
  payment_method: string | null;
  reference: string | null;
  expense_date: string;
  status: ExpenseStatus;
  notes: string | null;
  approved_by: string | null;
  approved_at: string | null;
  paid_by: string | null;
  paid_at: string | null;
  rejection_reason: string | null;
  rejected_by: string | null;
  rejected_at: string | null;
  created_at: string;
};

type ExpenseForm = {
  category: string;
  description: string;
  amount: string;
  payee: string;
  payment_method: string;
  reference: string;
  expense_date: string;
  notes: string;
  amendment_reason: string;
};

const emptyForm: ExpenseForm = {
  category: "",
  description: "",
  amount: "",
  payee: "",
  payment_method: "Cash",
  reference: "",
  expense_date: new Date().toLocaleDateString("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
  }),
  notes: "",
  amendment_reason: "",
};

function formatTZS(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function formatDate(date: string | null) {
  if (!date) return "â€”";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
  });
}

function formatDateTime(date: string | null) {
  if (!date) return "â€”";

  return new Date(date).toLocaleString("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
  });
}

function statusLabel(status: ExpenseStatus) {
  const labels: Record<ExpenseStatus, string> = {
    pending: "Pending",
    rejected: "Rejected",
    approved: "Approved",
    paid: "Paid",
  };

  return labels[status];
}

function statusStyle(status: ExpenseStatus) {
  const styles: Record<ExpenseStatus, string> = {
    pending: "bg-amber-50 text-amber-700",
    rejected: "bg-red-50 text-red-700",
    approved: "bg-emerald-50 text-emerald-700",
    paid: "bg-blue-50 text-blue-700",
  };

  return styles[status];
}

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [role, setRole] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ExpenseForm>(emptyForm);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const isAccountant = role === "accountant";
  const isDirector = role === "director";
  const canAdd = isAccountant;

  const fetchExpenses = useCallback(async () => {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      throw new Error("Hujaingia kwenye mfumo. Ingia tena.");
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("school_id, role")
      .eq("id", user.id)
      .single();

    if (profileError) throw profileError;

    const currentRole = String(profile?.role ?? "").toLowerCase();
    const currentSchoolId = String(profile?.school_id ?? "");

    if (
      !["accountant", "admin", "director"].includes(currentRole) ||
      !currentSchoolId
    ) {
      throw new Error(
        "Huna ruhusa ya kuona taarifa za matumizi ya shule hii."
      );
    }

    const { data, error } = await supabase
      .from("expenses")
      .select(
        "id, school_id, category, description, amount, payee, payment_method, reference, expense_date, status, notes, approved_by, approved_at, paid_by, paid_at, rejection_reason, rejected_by, rejected_at, created_at"
      )
      .eq("school_id", currentSchoolId)
      .order("expense_date", { ascending: false });

    if (error) throw error;

    return {
      role: currentRole,
      schoolId: currentSchoolId,
      expenses: (data ?? []).map((row) => ({
        ...row,
        amount: Number(row.amount ?? 0),
        status: row.status as ExpenseStatus,
      })),
    };
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const result = await fetchExpenses();

      setRole(result.role);
      setSchoolId(result.schoolId);
      setExpenses(result.expenses);
    } catch (error) {
      console.error("Expenses loading error:", error);
      setExpenses([]);

      setLoadError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kupakia matumizi."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchExpenses]);

  useEffect(() => {
    let active = true;

    void fetchExpenses()
      .then((result) => {
        if (!active) return;

        setRole(result.role);
        setSchoolId(result.schoolId);
        setExpenses(result.expenses);
      })
      .catch((error) => {
        if (!active) return;

        console.error("Expenses loading error:", error);
        setExpenses([]);

        setLoadError(
          error instanceof Error
            ? error.message
            : "Imeshindikana kupakia matumizi."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchExpenses]);
  const filteredExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return expenses.filter((expense) => {
      const matchesSearch =
        !query ||
        expense.category.toLowerCase().includes(query) ||
        expense.description.toLowerCase().includes(query) ||
        (expense.payee ?? "").toLowerCase().includes(query) ||
        (expense.reference ?? "").toLowerCase().includes(query) ||
        (expense.rejection_reason ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" || expense.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [expenses, search, statusFilter]);

  const totals = useMemo(() => {
    const calculate = (status: ExpenseStatus) => {
      const records = expenses.filter((item) => item.status === status);

      return {
        amount: records.reduce((sum, item) => sum + item.amount, 0),
        count: records.length,
      };
    };

    return {
      total: expenses.reduce((sum, item) => sum + item.amount, 0),
      count: expenses.length,
      pending: calculate("pending"),
      rejected: calculate("rejected"),
      approved: calculate("approved"),
      paid: calculate("paid"),
    };
  }, [expenses]);

  function openAddForm() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setMessage("");
    setModalOpen(true);
  }

  function openEditForm(expense: Expense) {
    if (!isAccountant || expense.status !== "rejected") return;

    setEditingId(expense.id);

    setForm({
      category: expense.category,
      description: expense.description,
      amount: String(expense.amount),
      payee: expense.payee ?? "",
      payment_method: expense.payment_method ?? "Cash",
      reference: expense.reference ?? "",
      expense_date: expense.expense_date,
      notes: expense.notes ?? "",
      amendment_reason: "",
    });

    setMessage("");
    setModalOpen(true);
  }

  async function saveExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!schoolId || !isAccountant) return;

    const amount = Number(form.amount);

    if (!form.category.trim() || !form.description.trim()) {
      setMessage("Jaza category na maelezo ya matumizi.");
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage("Weka kiasi sahihi cha fedha.");
      return;
    }

    if (editingId && !form.amendment_reason.trim()) {
      setMessage("Eleza sababu ya kufanya marekebisho.");
      return;
    }

    if (editingId) {
      const existing = expenses.find((item) => item.id === editingId);

      if (!existing || existing.status !== "rejected") {
        setMessage("Unaweza kurekebisha matumizi yaliyokataliwa pekee.");
        return;
      }
    }

    const supabase = createClient();

    try {
      setSaving(true);
      setMessage("");

      let savedExpenseId = "";

      if (editingId) {
        const { data, error } = await supabase
          .from("expenses")
          .update({
            category: form.category.trim(),
            description: form.description.trim(),
            amount,
            payee: form.payee.trim() || null,
            payment_method: form.payment_method,
            reference: form.reference.trim() || null,
            expense_date: form.expense_date,
            notes: form.notes.trim() || null,
            status: "pending",
            amendment_reason: form.amendment_reason.trim(),
          })
          .eq("id", editingId)
          .eq("school_id", schoolId)
          .eq("status", "rejected")
          .select("id")
          .single();

        if (error) throw error;

        if (!data?.id) {
          throw new Error(
            "Marekebisho hayakuhifadhiwa. Hakikisha matumizi bado yako Rejected."
          );
        }

        savedExpenseId = data.id;
        setMessage("Marekebisho yamehifadhiwa na kuwasilishwa tena.");
      } else {
        const { data, error } = await supabase
          .from("expenses")
          .insert({
            school_id: schoolId,
            category: form.category.trim(),
            description: form.description.trim(),
            amount,
            payee: form.payee.trim() || null,
            payment_method: form.payment_method,
            reference: form.reference.trim() || null,
            expense_date: form.expense_date,
            status: "pending",
            notes: form.notes.trim() || null,
          })
          .select("id")
          .single();

        if (error) throw error;

        if (!data?.id) {
          throw new Error("Matumizi yamehifadhiwa bila kupata ID yake.");
        }

        savedExpenseId = data.id;
        setMessage("Matumizi mapya yamehifadhiwa na kusubiri approval.");
      }

      // Tuma notification kwa Directors kupitia RPC.
      const { data: notificationCount, error: notificationError } =
        await supabase.rpc("notify_directors_of_expense", {
          p_expense_id: savedExpenseId,
        });

      console.log("EXPENSE NOTIFICATION RESULT:", {
        notificationCount,
        notificationError,
        savedExpenseId,
      });

      if (notificationError) {
        console.error("Expense notification error:", notificationError);

        setMessage(
          "Matumizi yamehifadhiwa, lakini notification haikutumwa: " +
            notificationError.message
        );
      } else if (notificationCount === 0) {
        setMessage(
          "Matumizi yamehifadhiwa, lakini hakuna Director aliyepatikana kwenye shule hii."
        );
      } else {
        setMessage(
          editingId
            ? "Marekebisho yamehifadhiwa na notification imetumwa kwa Director."
            : "Matumizi mapya yamehifadhiwa na notification imetumwa kwa Director."
        );
      }

      setModalOpen(false);
      setForm({ ...emptyForm });
      setEditingId(null);

      await loadExpenses();
    } catch (error) {
      console.error("Expense save error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuhifadhi matumizi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function approveExpense(expense: Expense) {
    if (!isDirector || expense.status !== "pending") return;

    const confirmed = window.confirm(
      `Unaidhinisha matumizi ya ${formatTZS(expense.amount)}?`
    );

    if (!confirmed) return;

    const supabase = createClient();

    try {
      setActionId(expense.id);
      setMessage("");

      const { error } = await supabase.rpc("approve_expense", {
        p_expense_id: expense.id,
      });

      if (error) throw error;

      setMessage("Matumizi yameidhinishwa kikamilifu.");
      await loadExpenses();
    } catch (error) {
      console.error("Expense approval error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuidhinisha matumizi."
      );
    } finally {
      setActionId(null);
    }
  }

  async function rejectExpense(expense: Expense) {
    if (!isDirector || expense.status !== "pending") return;

    const reason = window.prompt(
      "Andika sababu ya kukataa matumizi haya:"
    );

    if (reason === null) return;

    if (!reason.trim()) {
      setMessage("Sababu ya kukataa matumizi inahitajika.");
      return;
    }

    const supabase = createClient();

    try {
      setActionId(expense.id);
      setMessage("");

      const { error } = await supabase.rpc("reject_expense", {
        p_expense_id: expense.id,
        p_rejection_reason: reason.trim(),
      });

      if (error) throw error;

      setMessage("Matumizi yamekataliwa. Accountant ataweza kuyaamend.");
      await loadExpenses();
    } catch (error) {
      console.error("Expense rejection error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Imeshindikana kukataa matumizi."
      );
    } finally {
      setActionId(null);
    }
  }

  async function markExpensePaid(expense: Expense) {
    if (!isAccountant || expense.status !== "approved") return;

    const confirmed = window.confirm(
      `Unathibitisha kuwa matumizi ya ${formatTZS(expense.amount)} yamelipwa?`
    );

    if (!confirmed) return;

    const supabase = createClient();

    try {
      setActionId(expense.id);
      setMessage("");

      const { error } = await supabase.rpc("mark_expense_paid", {
        p_expense_id: expense.id,
      });

      if (error) throw error;

      setMessage("Matumizi yamewekwa kuwa Paid.");
      await loadExpenses();
    } catch (error) {
      console.error("Mark expense paid error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuweka matumizi kuwa Paid."
      );
    } finally {
      setActionId(null);
    }
  }

  return (
    <main className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {loadError}
        </div>
      )}

      {message && !modalOpen && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500">
          Inapakia taarifa za matumizi...
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">
            Accounts &amp; Finance
          </p>

          <h1 className="text-2xl font-bold text-slate-900">
            Expenses Management
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Record, review and manage school expenses.
          </p>
        </div>

        {canAdd && (
          <button
            type="button"
            onClick={openAddForm}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            + Add Expense
          </button>
        )}
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Total Expenses</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatTZS(totals.total)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {totals.count} recorded entries
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-amber-600">Pending Expenses</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {formatTZS(totals.pending.amount)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {totals.pending.count} awaiting approval
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-red-600">Rejected Expenses</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {formatTZS(totals.rejected.amount)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {totals.rejected.count} rejected records
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-emerald-600">Approved Expenses</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {formatTZS(totals.approved.amount)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {totals.approved.count} awaiting payment
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-blue-600">Paid Expenses</p>
          <p className="mt-2 text-2xl font-bold text-blue-600">
            {formatTZS(totals.paid.amount)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {totals.paid.count} paid records
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-col gap-3 md:flex-row">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search category, description, payee or reference..."
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
            <option value="approved">Approved</option>
            <option value="paid">Paid</option>
          </select>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Expense Records
            </h2>
            <p className="text-sm text-slate-500">
              Expenses belonging to this school.
            </p>
          </div>

          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            {filteredExpenses.length} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Category / Description</th>
                <th className="px-5 py-4">Payee</th>
                <th className="px-5 py-4">Payment Method</th>
                <th className="px-5 py-4">Amount</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No expense records found.
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((expense) => (
                  <tr
                    key={expense.id}
                    className="border-b border-slate-50 hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                      {formatDate(expense.expense_date)}
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">
                        {expense.category}
                      </p>

                      <p className="mt-1 max-w-xs text-xs text-slate-500">
                        {expense.description}
                      </p>

                      {expense.reference && (
                        <p className="mt-1 text-xs text-slate-400">
                          Ref: {expense.reference}
                        </p>
                      )}

                      {expense.status === "rejected" &&
                        expense.rejection_reason && (
                          <div className="mt-2 rounded-lg border border-red-100 bg-red-50 p-2">
                            <p className="text-xs font-bold text-red-700">
                              Director&apos;s rejection reason
                            </p>
                            <p className="mt-1 text-xs text-red-700">
                              {expense.rejection_reason}
                            </p>
                            {expense.rejected_at && (
                              <p className="mt-1 text-[11px] text-red-500">
                                {formatDateTime(expense.rejected_at)}
                              </p>
                            )}
                          </div>
                        )}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {expense.payee || "â€”"}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {expense.payment_method || "â€”"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm font-bold text-slate-900">
                      {formatTZS(expense.amount)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(
                          expense.status
                        )}`}
                      >
                        {statusLabel(expense.status)}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex min-w-max flex-wrap gap-2">
                        {isDirector && expense.status === "pending" && (
                          <>
                            <button
                              type="button"
                              onClick={() => void approveExpense(expense)}
                              disabled={actionId === expense.id}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {actionId === expense.id
                                ? "Processing..."
                                : "Approve"}
                            </button>

                            <button
                              type="button"
                              onClick={() => void rejectExpense(expense)}
                              disabled={actionId === expense.id}
                              className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {isAccountant && expense.status === "rejected" && (
                          <button
                            type="button"
                            onClick={() => openEditForm(expense)}
                            className="rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-200"
                          >
                            Amend
                          </button>
                        )}

                        {isAccountant && expense.status === "approved" && (
                          <button
                            type="button"
                            onClick={() => void markExpensePaid(expense)}
                            disabled={actionId === expense.id}
                            className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {actionId === expense.id
                              ? "Processing..."
                              : "Mark as Paid"}
                          </button>
                        )}

                        {expense.status === "paid" && (
                          <span className="text-xs text-slate-400">
                            Completed
                          </span>
                        )}

                        {expense.status === "pending" && isAccountant && (
                          <span className="text-xs text-slate-400">
                            Awaiting Director
                          </span>
                        )}

                        {expense.status === "approved" && isDirector && (
                          <span className="text-xs text-slate-400">
                            Awaiting payment
                          </span>
                        )}

                        {expense.status === "rejected" && isDirector && (
                          <span className="text-xs text-slate-400">
                            Rejected
                          </span>
                        )}

                        {role === "admin" && (
                          <span className="text-xs text-slate-400">
                            View only
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingId ? "Amend Rejected Expense" : "Record New Expense"}
                </h2>

                <p className="text-sm text-slate-500">
                  {editingId
                    ? "Correct the details and submit the expense again for Director approval."
                    : "Enter the expense details below. New expenses will be submitted as Pending."}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100"
              >
                âœ•
              </button>
            </div>

            <form onSubmit={saveExpense} className="space-y-4 p-5">
              {message && (
                <div
                  role="alert"
                  className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                >
                  {message}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Category *
                  </label>

                  <select
                    required
                    value={form.category}
                    onChange={(event) =>
                      setForm({ ...form, category: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  >
                    <option value="">Select category</option>
                    <option value="Salaries">Salaries</option>
                    <option value="Utilities">Utilities</option>
                    <option value="Office Supplies">Office Supplies</option>
                    <option value="Repairs and Maintenance">
                      Repairs and Maintenance
                    </option>
                    <option value="Transport">Transport</option>
                    <option value="Food and Catering">Food and Catering</option>
                    <option value="Learning Materials">Learning Materials</option>
                    <option value="Rent">Rent</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Amount (TZS) *
                  </label>

                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(event) =>
                      setForm({ ...form, amount: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    placeholder="Enter amount"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Description *
                </label>

                <input
                  required
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  placeholder="Describe the expense"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Payee / Supplier
                  </label>

                  <input
                    value={form.payee}
                    onChange={(event) =>
                      setForm({ ...form, payee: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    placeholder="Name of recipient"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Payment Method
                  </label>

                  <select
                    value={form.payment_method}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        payment_method: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank</option>
                    <option value="M-Pesa">M-Pesa</option>
                    <option value="Airtel Money">Airtel Money</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Reference
                  </label>

                  <input
                    value={form.reference}
                    onChange={(event) =>
                      setForm({ ...form, reference: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    placeholder="Receipt or transaction number"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Expense Date *
                  </label>

                  <input
                    required
                    type="date"
                    value={form.expense_date}
                    onChange={(event) =>
                      setForm({ ...form, expense_date: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Notes
                </label>

                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) =>
                    setForm({ ...form, notes: event.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  placeholder="Additional information (optional)"
                />
              </div>

              {editingId && (
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Reason for Amendment *
                  </label>

                  <textarea
                    required
                    rows={3}
                    value={form.amendment_reason}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        amendment_reason: event.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-amber-200 px-3 py-3 text-sm outline-none focus:border-amber-500"
                    placeholder="Explain what has been corrected and why..."
                  />
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save Amendment & Resubmit"
                      : "Submit Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
