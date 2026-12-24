"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

type Journal = {
  id: string;
  entry_number: number;
  entry_date: string;
  description: string;
  reference: string | null;
  status: "Draft" | "Posted" | "Reversed";
  posted_at: string | null;
};

type Account = {
  id: string;
  account_code: string;
  account_name: string;
};

type JournalLine = {
  journal_entry_id: string;
  account_id: string;
  debit: number;
  credit: number;
  account_name?: string;
  account_code?: string;
};

function localDate() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

export default function JournalPage() {
  const supabase = createClient();
  const { t } = useLanguage();

  const [journals, setJournals] = useState<Journal[]>([]);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [postingId, setPostingId] = useState("");
  const [saving, setSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [entryDate, setEntryDate] = useState(localDate());
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [debitAccount, setDebitAccount] = useState("");
  const [creditAccount, setCreditAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        throw new Error("Tafadhali ingia tena kwenye mfumo.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, school_id")
        .eq("id", authData.user.id)
        .single();

      if (profileError || !profile) {
        throw new Error("Imeshindikana kupata taarifa za akaunti.");
      }

      setRole(profile.role);

      if (!["owner", "accountant", "director"].includes(profile.role)) {
        throw new Error("Huna ruhusa ya kuona Journal Entries.");
      }

      let journalQuery = supabase
        .from("journal_entries")
        .select(
          "id, entry_number, entry_date, description, reference, status, posted_at"
        )
        .order("created_at", { ascending: false });

      let accountQuery = supabase
        .from("chart_of_accounts")
        .select("id, account_code, account_name")
        .eq("is_active", true)
        .order("account_code", { ascending: true });

      if (profile.role !== "owner") {
        if (!profile.school_id) {
          throw new Error("Akaunti hii haina school_id.");
        }

        journalQuery = journalQuery.eq("school_id", profile.school_id);
        accountQuery = accountQuery.eq("school_id", profile.school_id);
      }

      const [
        { data: journalData, error: journalError },
        { data: accountData, error: accountError },
      ] = await Promise.all([journalQuery, accountQuery]);

      if (journalError) throw journalError;
      if (accountError) throw accountError;

      const journalList = (journalData ?? []) as Journal[];
      const accountList = (accountData ?? []) as Account[];

      setJournals(journalList);
      setAccounts(accountList);

      if (!debitAccount && accountList.length > 0) {
        setDebitAccount(accountList[0].id);
      }
      if (!creditAccount && accountList.length > 1) {
        setCreditAccount(accountList[1].id);
      }

      if (journalList.length === 0) {
        setLines([]);
        return;
      }

      const { data: lineData, error: lineError } = await supabase
        .from("journal_lines")
        .select("journal_entry_id, account_id, debit, credit")
        .in(
          "journal_entry_id",
          journalList.map((journal) => journal.id)
        );

      if (lineError) throw lineError;

      const mappedLines = (lineData ?? []).map((line) => {
        const account = accountList.find(
          (item) => item.id === line.account_id
        );

        return {
          ...line,
          debit: Number(line.debit ?? 0),
          credit: Number(line.credit ?? 0),
          account_name: account?.account_name ?? "Unknown account",
          account_code: account?.account_code ?? "",
        };
      });

      setLines(mappedLines);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Imeshindikana kupakia journals."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, debitAccount, creditAccount]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    const numericAmount = Number(amount);

    if (!description.trim()) {
      setError("Weka maelezo ya Journal.");
      return;
    }
    if (!debitAccount || !creditAccount) {
      setError("Chagua Debit Account na Credit Account.");
      return;
    }
    if (debitAccount === creditAccount) {
      setError("Debit Account na Credit Account haziwezi kuwa sawa.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Weka kiasi sahihi kinachozidi sifuri.");
      return;
    }

    setSaving(true);

    try {
      const { data: journalId, error: createError } = await supabase.rpc(
        "create_journal_entry",
        {
          p_entry_date: entryDate,
          p_description: description.trim(),
          p_reference: reference.trim() || null,
          p_lines: [
            {
              account_id: debitAccount,
              debit: numericAmount,
              credit: 0,
              description: description.trim(),
            },
            {
              account_id: creditAccount,
              debit: 0,
              credit: numericAmount,
              description: description.trim(),
            },
          ],
        }
      );

      if (createError) throw createError;
      if (!journalId) throw new Error("Journal haikuhifadhiwa.");

      setNotice("Journal imehifadhiwa kama Draft. Unaweza kuipost kwenye Action.");
      setShowCreate(false);
      setDescription("");
      setReference("");
      setAmount("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Imeshindikana kuhifadhi Journal."
      );
    } finally {
      setSaving(false);
    }
  }

  async function postJournal(journalId: string) {
    const confirmed = window.confirm(
      "Una uhakika unataka ku-post Journal hii? Baada ya posting, mistari yake haitahaririwa."
    );

    if (!confirmed) return;

    setPostingId(journalId);
    setError("");
    setNotice("");

    try {
      const { error: rpcError } = await supabase.rpc(
        "post_journal_entry",
        { p_journal_id: journalId }
      );

      if (rpcError) throw rpcError;

      setNotice("Journal ime-postiwa kwa mafanikio.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Imeshindikana ku-post journal."
      );
    } finally {
      setPostingId("");
    }
  }

  function money(value: number) {
    return `TZS ${value.toLocaleString("en-TZ", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  if (loading) {
    return (
      <div className="p-8 text-sm text-slate-500">
        {t("Inapakia journals...", "Loading journals...")}
      </div>
    );
  }
    return (
    <main className="space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-600">
            Accounts & Finance
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            Journal Entries
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage and post double-entry accounting journals.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {role === "accountant" && (
            <button
              type="button"
              onClick={() => {
                setError("");
                setNotice("");
                setShowCreate(true);
              }}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              + New Journal
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      {showCreate && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Create Journal Entry
              </h2>
              <p className="text-sm text-slate-500">
                Journal itahifadhiwa kwanza kama Draft.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
          </div>

          <form onSubmit={createDraft} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Entry Date
                <input
                  type="date"
                  required
                  value={entryDate}
                  onChange={(event) => setEntryDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Reference (optional)
                <input
                  type="text"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="e.g. JE-2026-001"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              Description
              <input
                type="text"
                required
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Eleza sababu ya journal"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Debit Account
                <select
                  required
                  value={debitAccount}
                  onChange={(event) => setDebitAccount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Chagua account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.account_code} â€” {account.account_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-medium text-slate-700">
                Credit Account
                <select
                  required
                  value={creditAccount}
                  onChange={(event) => setCreditAccount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">Chagua account</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.account_code} â€” {account.account_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block max-w-md text-sm font-medium text-slate-700">
              Amount (TZS)
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <p className="text-xs text-slate-500">
                Debit na Credit zitatumia kiasi sawa. Hakikisha accounts
                zimechaguliwa kwa usahihi.
              </p>
              <button
                type="submit"
                disabled={saving || accounts.length < 2}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save as Draft"}
              </button>
            </div>
            {accounts.length < 2 && (
              <p className="text-sm text-red-600">
                Hakuna accounts mbili hai zinazopatikana kwa shule hii.
              </p>
            )}
          </form>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-slate-500">Total Journals</p>
          <p className="mt-2 text-2xl font-bold">{journals.length}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-slate-500">Draft Journals</p>
          <p className="mt-2 text-2xl font-bold text-amber-600">
            {journals.filter((j) => j.status === "Draft").length}
          </p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-slate-500">Posted Journals</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {journals.filter((j) => j.status === "Posted").length}
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b p-4">
          <h2 className="font-bold text-slate-900">Journal Register</h2>
        </div>

        {journals.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            Hakuna Journal Entries zilizopatikana.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-4">Date / Reference</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Debit</th>
                  <th className="p-4">Credit</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Action</th>
                </tr>
              </thead>

              <tbody>
                {journals.map((journal) => {
                  const journalLines = lines.filter(
                    (line) => line.journal_entry_id === journal.id
                  );

                  const debit = journalLines.reduce(
                    (sum, line) => sum + line.debit,
                    0
                  );

                  const credit = journalLines.reduce(
                    (sum, line) => sum + line.credit,
                    0
                  );

                  return (
                    <tr key={journal.id} className="border-t align-top">
                      <td className="p-4">
                        <p className="font-semibold">{journal.entry_date}</p>
                        <p className="text-xs text-slate-500">
                          {journal.reference || `JE-${journal.entry_number}`}
                        </p>
                      </td>

                      <td className="p-4">
                        <p className="font-medium">{journal.description}</p>
                        <div className="mt-2 space-y-1">
                          {journalLines.map((line, index) => (
                            <p
                              key={`${line.account_id}-${index}`}
                              className="text-xs text-slate-500"
                            >
                              {line.account_code} â€” {line.account_name}
                              {line.debit > 0
                                ? ` | Dr ${money(line.debit)}`
                                : ` | Cr ${money(line.credit)}`}
                            </p>
                          ))}
                        </div>
                      </td>

                      <td className="p-4 font-medium">{money(debit)}</td>
                      <td className="p-4 font-medium">{money(credit)}</td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            journal.status === "Posted"
                              ? "bg-emerald-100 text-emerald-700"
                              : journal.status === "Draft"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {journal.status}
                        </span>
                      </td>

                      <td className="p-4">
                        {journal.status === "Draft" &&
                          ["owner", "accountant"].includes(role) && (
                            <button
                              type="button"
                              onClick={() => void postJournal(journal.id)}
                              disabled={postingId === journal.id}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {postingId === journal.id
                                ? "Posting..."
                                : "Post Journal"}
                            </button>
                          )}

                        {journal.status === "Posted" && (
                          <span className="text-xs text-emerald-700">
                            Posted
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
