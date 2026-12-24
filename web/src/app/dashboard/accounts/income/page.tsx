
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type IncomeStatus = "received" | "pending";

type Income = {
  id: string;
  school_id: string;
  category: string;
  description: string;
  amount: number;
  source: string | null;
  payment_method: string | null;
  reference: string | null;
  income_date: string;
  status: IncomeStatus;
  notes: string | null;
  created_at: string;
};

type IncomeForm = {
  category: string;
  description: string;
  amount: string;
  source: string;
  payment_method: string;
  reference: string;
  income_date: string;
  status: IncomeStatus;
  notes: string;
  amendment_reason: string;
};

const emptyForm: IncomeForm = {
  category: "",
  description: "",
  amount: "",
  source: "",
  payment_method: "Cash",
  reference: "",
  income_date: new Date().toLocaleDateString("en-CA", {
    timeZone: "Africa/Dar_es_Salaam",
  }),
  status: "received",
  notes: "",
  amendment_reason: "",
};

function formatTZS(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

function formatDate(date: string) {
  if (!date) return "â€”";

  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
  });
}

function statusLabel(status: IncomeStatus) {
  return status === "received" ? "Received" : "Pending";
}

function statusStyle(status: IncomeStatus) {
  return status === "received"
    ? "bg-emerald-50 text-emerald-700"
    : "bg-amber-50 text-amber-700";
}

export default function IncomePage() {
  const [incomeRecords, setIncomeRecords] = useState<Income[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [role, setRole] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<IncomeForm>(emptyForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const isAccountant = role === "accountant";
  const canManage = isAccountant;

  const loadIncome = useCallback(async () => {
    const supabase = createClient();

    try {
      setLoading(true);
      setLoadError("");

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
          "Huna ruhusa ya kuona taarifa za mapato ya shule hii."
        );
      }

      setRole(currentRole);
      setSchoolId(currentSchoolId);

      const { data, error } = await supabase
        .from("income")
        .select(
          "id, school_id, category, description, amount, source, payment_method, reference, income_date, status, notes, created_at"
        )
        .eq("school_id", currentSchoolId)
        .order("income_date", { ascending: false });

      if (error) throw error;

      setIncomeRecords(
        (data ?? []).map((row) => ({
          ...row,
          amount: Number(row.amount ?? 0),
          status: row.status as IncomeStatus,
        }))
      );
    } catch (error) {
      console.error("Income loading error:", error);
      setIncomeRecords([]);
      setLoadError(
        error instanceof Error
          ? error.message
          : "Imeshindikana kupakia taarifa za mapato."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadIncome());
  }, [loadIncome]);

  const filteredIncome = useMemo(() => {
    const query = search.trim().toLowerCase();

    return incomeRecords.filter((item) => {
      const matchesSearch =
        !query ||
        item.category.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        (item.source ?? "").toLowerCase().includes(query) ||
        (item.reference ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "all" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [incomeRecords, search, statusFilter]);

  const totals = useMemo(() => {
    const received = incomeRecords
      .filter((item) => item.status === "received")
      .reduce((sum, item) => sum + item.amount, 0);

    const pending = incomeRecords
      .filter((item) => item.status === "pending")
      .reduce((sum, item) => sum + item.amount, 0);

    return {
      total: incomeRecords.reduce((sum, item) => sum + item.amount, 0),
      received,
      pending,
      count: incomeRecords.length,
    };
  }, [incomeRecords]);

  function openAddForm() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setModalOpen(true);
  }

  function openEditForm(item: Income) {
    setEditingId(item.id);

    setForm({
      category: item.category,
      description: item.description,
      amount: String(item.amount),
      source: item.source ?? "",
      payment_method: item.payment_method ?? "Cash",
      reference: item.reference ?? "",
      income_date: item.income_date,
      status: item.status,
      notes: item.notes ?? "",
      amendment_reason: "",
    });

    setMessage("");
    setModalOpen(true);
  }

  async function saveIncome(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!schoolId || !isAccountant) return;

    const amount = Number(form.amount);

    if (!form.category.trim() || !form.description.trim()) {
      setMessage("Jaza category na maelezo ya mapato.");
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

    const supabase = createClient();

    try {
      setSaving(true);
      setMessage("");

      if (editingId) {
        const { error } = await supabase
          .from("income")
          .update({
            category: form.category.trim(),
            description: form.description.trim(),
            amount,
            source: form.source.trim() || null,
            payment_method: form.payment_method,
            reference: form.reference.trim() || null,
            income_date: form.income_date,
            status: form.status,
            notes: form.notes.trim() || null,
            amendment_reason: form.amendment_reason.trim(),
          })
          .eq("id", editingId)
          .eq("school_id", schoolId);

        if (error) throw error;

        setMessage("Marekebisho ya mapato yamehifadhiwa.");
      } else {
        const { error } = await supabase.from("income").insert({
          school_id: schoolId,
          category: form.category.trim(),
          description: form.description.trim(),
          amount,
          source: form.source.trim() || null,
          payment_method: form.payment_method,
          reference: form.reference.trim() || null,
          income_date: form.income_date,
          status: form.status,
          notes: form.notes.trim() || null,
        });

        if (error) throw error;

        setMessage("Mapato mapya yamehifadhiwa.");
      }

      setModalOpen(false);
      setForm(emptyForm);
      setEditingId(null);
      await loadIncome();
    } catch (error) {
      console.error("Income save error:", error);
      setMessage(
        error instanceof Error
          ? error.message
          : "Imeshindikana kuhifadhi mapato."
      );
    } finally {
      setSaving(false);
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
          Inapakia taarifa za mapato...
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-medium text-emerald-600">
            Accounts &amp; Finance
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            Other Income Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Record and monitor other school income, excluding student fees.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAddForm}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            + Add Income
          </button>
        )}
      </div>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Total Other Income</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {formatTZS(totals.total)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {totals.count} recorded entries
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Received Income</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {formatTZS(totals.received)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Money already received
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <p className="text-sm text-slate-500">Pending Income</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {formatTZS(totals.pending)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Awaiting collection
          </p>
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-col gap-3 md:flex-row">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search category, description, source or reference..."
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
          >
            <option value="all">All statuses</option>
            <option value="received">Received</option>
            <option value="pending">Pending</option>
          </select>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Other Income Records
            </h2>
            <p className="text-sm text-slate-500">
              Income belonging to this school, excluding student fee payments.
            </p>
          </div>

          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            {filteredIncome.length} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Category / Description</th>
                <th className="px-5 py-4">Source</th>
                <th className="px-5 py-4">Payment Method</th>
                <th className="px-5 py-4">Amount</th>
                <th className="px-5 py-4">Status</th>
                {canManage && <th className="px-5 py-4">Actions</th>}
              </tr>
            </thead>

            <tbody>
              {filteredIncome.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 6}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No income records found.
                  </td>
                </tr>
              ) : (
                filteredIncome.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-50 hover:bg-slate-50"
                  >
                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                      {formatDate(item.income_date)}
                    </td>

                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">
                        {item.category}
                      </p>
                      <p className="mt-1 max-w-xs text-xs text-slate-500">
                        {item.description}
                      </p>
                      {item.reference && (
                        <p className="mt-1 text-xs text-slate-400">
                          Ref: {item.reference}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {item.source || "â€”"}
                    </td>

                    <td className="px-5 py-4 text-sm text-slate-600">
                      {item.payment_method || "â€”"}
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-sm font-bold text-slate-900">
                      {formatTZS(item.amount)}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(
                          item.status
                        )}`}
                      >
                        {statusLabel(item.status)}
                      </span>
                    </td>

                    {canManage && (
                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => openEditForm(item)}
                          className="rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          Amend
                        </button>
                      </td>
                    )}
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
                  {editingId ? "Amend Income" : "Record New Income"}
                </h2>
                <p className="text-sm text-slate-500">
                  {editingId
                    ? "A reason is required for every amendment."
                    : "Enter other school income details below."}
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

            <form onSubmit={saveIncome} className="space-y-4 p-5">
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
                    <option value="Donations">Donations</option>
                    <option value="Grants">Grants</option>
                    <option value="Rent Income">Rent Income</option>
                    <option value="Sale of Items">Sale of Items</option>
                    <option value="Interest">Interest</option>
                    <option value="Fundraising">Fundraising</option>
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
                  placeholder="Describe the income"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Source
                  </label>
                  <input
                    value={form.source}
                    onChange={(event) =>
                      setForm({ ...form, source: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                    placeholder="Name of donor, organisation or source"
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
                    Income Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={form.income_date}
                    onChange={(event) =>
                      setForm({ ...form, income_date: event.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status: event.target.value as IncomeStatus,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                >
                  <option value="received">Received</option>
                  <option value="pending">Pending</option>
                </select>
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
                    placeholder="Explain why this income is being amended..."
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
                      ? "Save Amendment"
                      : "Save Income"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
