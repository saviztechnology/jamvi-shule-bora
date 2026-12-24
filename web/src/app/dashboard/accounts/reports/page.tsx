
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PaymentStatus = "Verified" | "Pending" | "Rejected";

type ReportType =
  | "fees"
  | "payments"
  | "outstanding"
  | "trial_balance"
  | "income_expense"
  | "balance_sheet";

type ReportRow = {
  id: string;
  schoolId: string;
  student: string;
  className: string;
  expected: number;
  paid: number;
  balance: number;
  credit: number;
  status: PaymentStatus;
};

type StudentRecord = {
  id: string;
  school_id: string;
  full_name: string;
  class_name: string | null;
};

type FeeItem = {
  id?: string | number;
  name?: string;
  amount?: number | string;
  required?: boolean;
};

type FeeStructure = {
  id: string;
  schoolId: string;
  name: string;
  year: number;
  className: string;
  items: FeeItem[];
  status: string;
};

type PaymentRecord = {
  id: string;
  schoolId: string;
  studentId: string | null;
  studentName: string;
  amount: number;
  method: string;
  reference: string;
  paymentDate: string;
  status: PaymentStatus;
};

type TrialBalanceRow = {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
};

type IncomeExpenseRow = {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: "Income" | "Expense";
  totalDebit: number;
  totalCredit: number;
  amount: number;
};

type AccountRecord = {
  id: string;
  account_code: string;
  account_name: string;
  account_type: string;
};

type JournalRecord = {
  id: string;
  entry_date: string;
};

type JournalLineRecord = {
  journal_entry_id: string;
  account_id: string;
  debit: number | string;
  credit: number | string;
};

type BalanceSheetRow = {
  accountId: string;
  accountCode: string;
  accountName: string;
  balance: number;
};

type BalanceSheetSection = {
  assets: BalanceSheetRow[];
  liabilities: BalanceSheetRow[];
  equity: BalanceSheetRow[];
  currentEarnings: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  totalLiabilitiesAndEquity: number;
  difference: number;
  balanced: boolean;
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(amount);

const normalize = (value: string | null | undefined) =>
  String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

function getStatus(value: string | null | undefined): PaymentStatus {
  const normalized = String(value ?? "").toLowerCase();

  if (normalized === "verified") return "Verified";
  if (normalized === "rejected") return "Rejected";

  return "Pending";
}

function getLatestFeeStructures(structures: FeeStructure[]) {
  const latest = new Map<string, FeeStructure>();

  for (const fee of structures) {
    if (fee.status.toLowerCase() !== "active") continue;

    const classKey = normalize(fee.className);
    if (!classKey) continue;

    const key = `${fee.schoolId}::${classKey}`;
    const existing = latest.get(key);

    if (!existing || fee.year > existing.year) {
      latest.set(key, fee);
    }
  }

  return latest;
}

function getExpectedFees(
  latestFees: Map<string, FeeStructure>,
  schoolId: string,
  className: string | null
) {
  if (!className) return 0;

  const key = `${schoolId}::${normalize(className)}`;
  const fee = latestFees.get(key);

  if (!fee) return 0;

  return fee.items.reduce((total, item) => {
    if (item.required === false) return total;

    const amount = Number(item.amount ?? 0);

    if (!Number.isFinite(amount) || amount < 0) return total;

    return total + amount;
  }, 0);
}

export default function FinanceReportsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [reportType, setReportType] = useState<ReportType>("fees");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [reportRows, setReportRows] = useState<ReportRow[]>([]);
  const [paymentRows, setPaymentRows] = useState<PaymentRecord[]>([]);
  const [trialBalanceRows, setTrialBalanceRows] = useState<TrialBalanceRow[]>([]);
  const [incomeExpenseRows, setIncomeExpenseRows] = useState<IncomeExpenseRow[]>([]);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetSection | null>(null);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadReport() {
      setLoading(true);
      setLoadError("");

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError) throw authError;

        if (!authData.user) {
          throw new Error("Hujaingia kwenye mfumo. Tafadhali ingia tena.");
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id, role")
          .eq("id", authData.user.id)
          .single();

        if (profileError) throw profileError;
        if (!profile) throw new Error("Profile haijapatikana.");

        const owner = String(profile.role).toLowerCase() === "owner";

        if (!owner && !profile.school_id) {
          throw new Error("Akaunti hii haina shule iliyounganishwa.");
        }

        const isAccountingReport =
          reportType === "trial_balance" ||
          reportType === "income_expense" ||
          reportType === "balance_sheet";

        if (isAccountingReport && owner) {
          throw new Error(
            "Ripoti hii inahitaji shule moja. Ingia kupitia akaunti ya shule husika."
          );
        }

        let studentsQuery = supabase
          .from("students")
          .select("id, school_id, full_name, class_name")
          .order("full_name", { ascending: true });

        let paymentsQuery = supabase
          .from("payments")
          .select(
            "id, school_id, student_id, student_name, amount, method, reference, payment_date, status"
          )
          .order("payment_date", { ascending: false });

        let feesQuery = supabase
          .from("fee_structures")
          .select("id, school_id, name, year, class_name, items, status")
          .order("year", { ascending: false });

        let accountsQuery = supabase
          .from("chart_of_accounts")
          .select("id, school_id, account_code, account_name, account_type")
          .order("account_code", { ascending: true });

        let journalsQuery = supabase
          .from("journal_entries")
          .select("id, school_id, entry_date, status")
          .eq("status", "Posted");

        if (!owner) {
          studentsQuery = studentsQuery.eq("school_id", profile.school_id);
          paymentsQuery = paymentsQuery.eq("school_id", profile.school_id);
          feesQuery = feesQuery.eq("school_id", profile.school_id);
          accountsQuery = accountsQuery.eq("school_id", profile.school_id);
          journalsQuery = journalsQuery.eq("school_id", profile.school_id);
        }

        if (
          reportType === "trial_balance" ||
          reportType === "balance_sheet"
        ) {
          if (dateTo) {
            journalsQuery = journalsQuery.lte("entry_date", dateTo);
          }
        }

        if (reportType === "income_expense") {
          if (dateFrom) {
            journalsQuery = journalsQuery.gte("entry_date", dateFrom);
          }

          if (dateTo) {
            journalsQuery = journalsQuery.lte("entry_date", dateTo);
          }
        }

        const [
          studentsResult,
          paymentsResult,
          feesResult,
          accountsResult,
          journalsResult,
        ] = await Promise.all([
          studentsQuery,
          paymentsQuery,
          feesQuery,
          isAccountingReport
            ? accountsQuery
            : Promise.resolve({ data: [], error: null }),
          isAccountingReport
            ? journalsQuery
            : Promise.resolve({ data: [], error: null }),
        ]);

        if (studentsResult.error) throw studentsResult.error;
        if (paymentsResult.error) throw paymentsResult.error;
        if (feesResult.error) throw feesResult.error;
        if (accountsResult.error) throw accountsResult.error;
        if (journalsResult.error) throw journalsResult.error;

        if (cancelled) return;

        const students: StudentRecord[] = (
          studentsResult.data ?? []
        ).map((row) => ({
          id: String(row.id),
          school_id: String(row.school_id),
          full_name: row.full_name ?? "",
          class_name: row.class_name ?? "",
        }));

        const payments: PaymentRecord[] = (
          paymentsResult.data ?? []
        ).map((row) => ({
          id: String(row.id),
          schoolId: String(row.school_id),
          studentId: row.student_id ? String(row.student_id) : null,
          studentName: row.student_name ?? "",
          amount: Number(row.amount ?? 0),
          method: row.method ?? "—",
          reference: row.reference ?? "—",
          paymentDate: row.payment_date ?? "",
          status: getStatus(row.status),
        }));

        const feeStructures: FeeStructure[] = (
          feesResult.data ?? []
        ).map((row) => ({
          id: String(row.id),
          schoolId: String(row.school_id),
          name: row.name ?? "",
          year: Number(row.year ?? 0),
          className: row.class_name ?? "",
          items: Array.isArray(row.items) ? (row.items as FeeItem[]) : [],
          status: row.status ?? "",
        }));

        const latestFees = getLatestFeeStructures(feeStructures);

        const rows: ReportRow[] = students.map((student) => {
          const expected = getExpectedFees(
            latestFees,
            student.school_id,
            student.class_name
          );

          const studentPayments = payments.filter((payment) => {
            if (payment.schoolId !== student.school_id) return false;

            if (payment.studentId) {
              return payment.studentId === student.id;
            }

            return (
              normalize(payment.studentName) ===
              normalize(student.full_name)
            );
          });

          const paid = studentPayments
            .filter((payment) => payment.status === "Verified")
            .reduce((sum, payment) => {
              return sum + (
                Number.isFinite(payment.amount) && payment.amount > 0
                  ? payment.amount
                  : 0
              );
            }, 0);

          const balance = Math.max(expected - paid, 0);
          const credit = Math.max(paid - expected, 0);

          let studentStatus: PaymentStatus = "Pending";

          if (paid > 0) {
            studentStatus = "Verified";
          } else if (
            studentPayments.length > 0 &&
            studentPayments.every((payment) => payment.status === "Rejected")
          ) {
            studentStatus = "Rejected";
          }

          return {
            id: student.id,
            schoolId: student.school_id,
            student: student.full_name,
            className: student.class_name ?? "Unassigned",
            expected,
            paid,
            balance,
            credit,
            status: studentStatus,
          };
        });

        const accounts = (accountsResult.data ?? []) as AccountRecord[];
        const journals = (journalsResult.data ?? []) as JournalRecord[];
        const journalIds = journals.map((journal) => String(journal.id));

        let journalLines: JournalLineRecord[] = [];

        if (isAccountingReport && journalIds.length > 0) {
          const { data, error } = await supabase
            .from("journal_lines")
            .select("journal_entry_id, account_id, debit, credit")
            .in("journal_entry_id", journalIds);

          if (error) throw error;

          journalLines = (data ?? []).map((line) => ({
            journal_entry_id: String(line.journal_entry_id),
            account_id: String(line.account_id),
            debit: line.debit ?? 0,
            credit: line.credit ?? 0,
          }));
        }

        if (reportType === "trial_balance") {
          const journalDateById = new Map(
            journals.map((journal) => [
              String(journal.id),
              String(journal.entry_date),
            ])
          );

          const trialRows: TrialBalanceRow[] = accounts.map((account) => {
            const accountLines = journalLines.filter(
              (line) => line.account_id === String(account.id)
            );

            let openingDebit = 0;
            let openingCredit = 0;
            let periodDebit = 0;
            let periodCredit = 0;

            for (const line of accountLines) {
              const entryDate = journalDateById.get(line.journal_entry_id);
              const debit = Number(line.debit ?? 0);
              const credit = Number(line.credit ?? 0);

              if (!Number.isFinite(debit) || !Number.isFinite(credit)) {
                continue;
              }

              if (dateFrom && entryDate && entryDate < dateFrom) {
                openingDebit += debit;
                openingCredit += credit;
              } else {
                periodDebit += debit;
                periodCredit += credit;
              }
            }

            const closingNet =
              openingDebit -
              openingCredit +
              periodDebit -
              periodCredit;

            return {
              accountId: String(account.id),
              accountCode: String(account.account_code ?? ""),
              accountName: String(account.account_name ?? ""),
              accountType: String(account.account_type ?? ""),
              openingDebit: Math.max(openingDebit - openingCredit, 0),
              openingCredit: Math.max(openingCredit - openingDebit, 0),
              periodDebit,
              periodCredit,
              closingDebit: Math.max(closingNet, 0),
              closingCredit: Math.max(-closingNet, 0),
            };
          });

          if (!cancelled) setTrialBalanceRows(trialRows);
        }

        if (reportType === "income_expense") {
          const incomeExpense: IncomeExpenseRow[] = accounts
            .filter(
              (account) =>
                account.account_type === "Income" ||
                account.account_type === "Expense"
            )
            .map((account) => {
              const lines = journalLines.filter(
                (line) => line.account_id === String(account.id)
              );

              const totalDebit = lines.reduce(
                (sum, line) => sum + Number(line.debit ?? 0),
                0
              );

              const totalCredit = lines.reduce(
                (sum, line) => sum + Number(line.credit ?? 0),
                0
              );

              const amount =
                account.account_type === "Income"
                  ? totalCredit - totalDebit
                  : totalDebit - totalCredit;

              return {
                accountId: String(account.id),
                accountCode: String(account.account_code ?? ""),
                accountName: String(account.account_name ?? ""),
                accountType: account.account_type as "Income" | "Expense",
                totalDebit,
                totalCredit,
                amount: Math.max(amount, 0),
              };
            });

          if (!cancelled) setIncomeExpenseRows(incomeExpense);
        }

        if (reportType === "balance_sheet") {
          const accountBalances = accounts.map((account) => {
            const lines = journalLines.filter(
              (line) => line.account_id === String(account.id)
            );

            const debit = lines.reduce(
              (sum, line) => sum + Number(line.debit ?? 0),
              0
            );

            const credit = lines.reduce(
              (sum, line) => sum + Number(line.credit ?? 0),
              0
            );

            return {
              accountId: String(account.id),
              accountCode: String(account.account_code ?? ""),
              accountName: String(account.account_name ?? ""),
              accountType: String(account.account_type ?? ""),
              netDebit: debit - credit,
            };
          });

          const assets: BalanceSheetRow[] = accountBalances
            .filter((row) => row.accountType === "Asset")
            .map((row) => ({
              accountId: row.accountId,
              accountCode: row.accountCode,
              accountName: row.accountName,
              balance: row.netDebit,
            }))
            .filter((row) => Math.abs(row.balance) >= 0.01);

          const liabilities: BalanceSheetRow[] = accountBalances
            .filter((row) => row.accountType === "Liability")
            .map((row) => ({
              accountId: row.accountId,
              accountCode: row.accountCode,
              accountName: row.accountName,
              balance: -row.netDebit,
            }))
            .filter((row) => Math.abs(row.balance) >= 0.01);

          const equity: BalanceSheetRow[] = accountBalances
            .filter((row) => row.accountType === "Equity")
            .map((row) => ({
              accountId: row.accountId,
              accountCode: row.accountCode,
              accountName: row.accountName,
              balance: -row.netDebit,
            }))
            .filter((row) => Math.abs(row.balance) >= 0.01);

          const currentEarnings = accountBalances
  .filter(
    (row) =>
      row.accountType === "Income" ||
      row.accountType === "Expense"
  )
  .reduce((sum, row) => {
    return sum - row.netDebit;
  }, 0);

          const totalAssets = assets.reduce(
            (sum, row) => sum + row.balance,
            0
          );

          const totalLiabilities = liabilities.reduce(
            (sum, row) => sum + row.balance,
            0
          );

          const totalEquity =
            equity.reduce((sum, row) => sum + row.balance, 0) +
            currentEarnings;

          const totalLiabilitiesAndEquity =
            totalLiabilities + totalEquity;

          const difference =
            totalAssets - totalLiabilitiesAndEquity;

          const result: BalanceSheetSection = {
            assets,
            liabilities,
            equity,
            currentEarnings,
            totalAssets,
            totalLiabilities,
            totalEquity,
            totalLiabilitiesAndEquity,
            difference,
            balanced: Math.abs(difference) < 0.01,
          };

          if (!cancelled) setBalanceSheet(result);
        }

        if (cancelled) return;

        setReportRows(rows);
        setPaymentRows(payments);
      } catch (error) {
        if (cancelled) return;

        console.error("Finance report loading error:", error);

        setLoadError(
          error instanceof Error
            ? error.message
            : "Imeshindwa kupakia ripoti ya fedha."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadReport();

    return () => {
      cancelled = true;
    };
  }, [supabase, reportType, dateFrom, dateTo]);

  const filteredRows = useMemo(() => {
    return reportRows.filter((row) => {
      const query = normalize(search);

      const matchesSearch =
        !query ||
        normalize(row.student).includes(query) ||
        normalize(row.className).includes(query);

      const matchesStatus =
        status === "all" || row.status === status;

      if (reportType === "outstanding" && row.balance <= 0) {
        return false;
      }

      return matchesSearch && matchesStatus;
    });
  }, [reportRows, search, status, reportType]);

  const filteredPayments = useMemo(() => {
    return paymentRows.filter((payment) => {
      const query = normalize(search);

      const matchesSearch =
        !query ||
        normalize(payment.studentName).includes(query) ||
        normalize(payment.method).includes(query) ||
        normalize(payment.reference).includes(query);

      const matchesStatus =
        status === "all" || payment.status === status;

      return matchesSearch && matchesStatus;
    });
  }, [paymentRows, search, status]);

  const filteredTrialBalance = useMemo(() => {
    const query = normalize(search);

    return trialBalanceRows.filter((row) => {
      return (
        !query ||
        normalize(row.accountCode).includes(query) ||
        normalize(row.accountName).includes(query) ||
        normalize(row.accountType).includes(query)
      );
    });
  }, [trialBalanceRows, search]);

  const filteredIncomeExpense = useMemo(() => {
    const query = normalize(search);

    return incomeExpenseRows.filter((row) => {
      return (
        !query ||
        normalize(row.accountCode).includes(query) ||
        normalize(row.accountName).includes(query) ||
        normalize(row.accountType).includes(query)
      );
    });
  }, [incomeExpenseRows, search]);

  const filteredBalanceSheet = useMemo(() => {
    if (!balanceSheet) return null;

    const query = normalize(search);

    const filterAccounts = (rows: BalanceSheetRow[]) =>
      rows.filter(
        (row) =>
          !query ||
          normalize(row.accountCode).includes(query) ||
          normalize(row.accountName).includes(query)
      );

    return {
      assets: filterAccounts(balanceSheet.assets),
      liabilities: filterAccounts(balanceSheet.liabilities),
      equity: filterAccounts(balanceSheet.equity),
    };
  }, [balanceSheet, search]);

  const expectedFees = reportRows.reduce(
    (sum, row) => sum + row.expected,
    0
  );

  const collectedFees = paymentRows
    .filter((payment) => payment.status === "Verified")
    .reduce((sum, payment) => {
      return sum + (
        Number.isFinite(payment.amount) && payment.amount > 0
          ? payment.amount
          : 0
      );
    }, 0);

  const outstanding = reportRows.reduce(
    (sum, row) => sum + row.balance,
    0
  );

  const studentCredits = reportRows.reduce(
    (sum, row) => sum + row.credit,
    0
  );

  const collectionRate = expectedFees > 0
    ? (collectedFees / expectedFees) * 100
    : 0;

  const trialOpeningDebit = trialBalanceRows.reduce(
    (sum, row) => sum + row.openingDebit,
    0
  );

  const trialOpeningCredit = trialBalanceRows.reduce(
    (sum, row) => sum + row.openingCredit,
    0
  );

  const trialPeriodDebit = trialBalanceRows.reduce(
    (sum, row) => sum + row.periodDebit,
    0
  );

  const trialPeriodCredit = trialBalanceRows.reduce(
    (sum, row) => sum + row.periodCredit,
    0
  );

  const trialClosingDebit = trialBalanceRows.reduce(
    (sum, row) => sum + row.closingDebit,
    0
  );

  const trialClosingCredit = trialBalanceRows.reduce(
    (sum, row) => sum + row.closingCredit,
    0
  );

  const trialDifference = Math.abs(
    trialClosingDebit - trialClosingCredit
  );

  const trialBalanced = trialDifference < 0.01;

  const totalIncome = incomeExpenseRows
    .filter((row) => row.accountType === "Income")
    .reduce((sum, row) => sum + row.amount, 0);

  const totalExpenses = incomeExpenseRows
    .filter((row) => row.accountType === "Expense")
    .reduce((sum, row) => sum + row.amount, 0);

  const surplusDeficit = totalIncome - totalExpenses;

  const incomeRows = filteredIncomeExpense.filter(
    (row) => row.accountType === "Income"
  );

  const expenseRows = filteredIncomeExpense.filter(
    (row) => row.accountType === "Expense"
  );

  const displayedCount =
    reportType === "trial_balance"
      ? filteredTrialBalance.length
      : reportType === "income_expense"
        ? filteredIncomeExpense.length
        : reportType === "balance_sheet"
          ? (
              (filteredBalanceSheet?.assets.length ?? 0) +
              (filteredBalanceSheet?.liabilities.length ?? 0) +
              (filteredBalanceSheet?.equity.length ?? 0)
            )
          : reportType === "payments"
            ? filteredPayments.length
            : filteredRows.length;

  function printReport() {
    window.print();
  }

  function exportCsv() {
    let headers: string[];
    let rows: (string | number)[][];

    if (reportType === "trial_balance") {
      headers = [
        "Account Code",
        "Account Name",
        "Account Type",
        "Opening Debit TZS",
        "Opening Credit TZS",
        "Period Debit TZS",
        "Period Credit TZS",
        "Closing Debit TZS",
        "Closing Credit TZS",
      ];

      rows = filteredTrialBalance.map((row) => [
        row.accountCode,
        row.accountName,
        row.accountType,
        row.openingDebit,
        row.openingCredit,
        row.periodDebit,
        row.periodCredit,
        row.closingDebit,
        row.closingCredit,
      ]);
    } else if (reportType === "income_expense") {
      headers = [
        "Account Code",
        "Account Name",
        "Account Type",
        "Debit TZS",
        "Credit TZS",
        "Net Amount TZS",
      ];

      rows = filteredIncomeExpense.map((row) => [
        row.accountCode,
        row.accountName,
        row.accountType,
        row.totalDebit,
        row.totalCredit,
        row.amount,
      ]);

      rows.push(
        ["TOTAL INCOME", "", "", "", "", totalIncome],
        ["TOTAL EXPENSES", "", "", "", "", totalExpenses],
        ["SURPLUS / DEFICIT", "", "", "", "", surplusDeficit]
      );
    } else if (reportType === "balance_sheet") {
      headers = [
        "Section",
        "Account Code",
        "Account Name",
        "Balance TZS",
      ];

      rows = [];

      filteredBalanceSheet?.assets.forEach((row) => {
        rows.push(["ASSETS", row.accountCode, row.accountName, row.balance]);
      });

      filteredBalanceSheet?.liabilities.forEach((row) => {
        rows.push([
          "LIABILITIES",
          row.accountCode,
          row.accountName,
          row.balance,
        ]);
      });

      filteredBalanceSheet?.equity.forEach((row) => {
        rows.push(["EQUITY", row.accountCode, row.accountName, row.balance]);
      });

      rows.push(
        ["EQUITY", "", "Current Earnings", balanceSheet?.currentEarnings ?? 0],
        ["TOTAL", "", "Total Assets", balanceSheet?.totalAssets ?? 0],
        [
          "TOTAL",
          "",
          "Total Liabilities and Equity",
          balanceSheet?.totalLiabilitiesAndEquity ?? 0,
        ],
        ["TOTAL", "", "Difference", balanceSheet?.difference ?? 0]
      );
    } else if (reportType === "payments") {
      headers = [
        "Payment ID",
        "Student",
        "Amount TZS",
        "Payment Method",
        "Reference",
        "Payment Date",
        "Status",
      ];

      rows = filteredPayments.map((payment) => [
        payment.id,
        payment.studentName,
        payment.amount,
        payment.method,
        payment.reference,
        payment.paymentDate,
        payment.status,
      ]);
    } else {
      headers = [
        "Student",
        "Class",
        "Expected Fees TZS",
        "Verified Paid TZS",
        "Outstanding TZS",
        "Student Credit TZS",
        "Payment Status",
      ];

      rows = filteredRows.map((row) => [
        row.student,
        row.className,
        row.expected,
        row.paid,
        row.balance,
        row.credit,
        row.status,
      ]);
    }

    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `jamvi-${reportType}-report.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  }

  function renderBalanceRows(rows: BalanceSheetRow[]) {
    if (rows.length === 0) {
      return (
        <tr>
          <td colSpan={3} className="px-4 py-6 text-center text-slate-500">
            No account balances found.
          </td>
        </tr>
      );
    }

    return rows.map((row) => (
      <tr key={row.accountId} className="hover:bg-slate-50">
        <td className="whitespace-nowrap px-4 py-3">
          {row.accountCode}
        </td>
        <td className="px-4 py-3 font-medium text-slate-800">
          {row.accountName}
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
          {money(row.balance)}
        </td>
      </tr>
    ));
  }

  return (
    <main className="space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <a
            href="/dashboard/accounts"
            className="text-sm font-semibold text-emerald-700 hover:underline"
          >
            &larr; Accounts &amp; Finance
          </a>

          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Finance Reports
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            View fee collection, payments, outstanding balances and accounting reports.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={printReport}
            disabled={loading || !!loadError}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Print Report
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={loading || !!loadError}
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <p className="font-semibold">
            Failed to load finance report
          </p>
          <p className="mt-1">{loadError}</p>
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading finance report from Supabase...
        </div>
      )}

      {!loading && !loadError && (
        <>
          {reportType !== "trial_balance" &&
            reportType !== "income_expense" &&
            reportType !== "balance_sheet" && (
              <>
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
                    <p className="text-sm font-medium text-slate-500">
                      Expected Fees
                    </p>
                    <p className="mt-2 text-xl font-bold text-slate-900">
                      {money(expectedFees)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
                    <p className="text-sm font-medium text-slate-500">
                      Verified Collections
                    </p>
                    <p className="mt-2 text-xl font-bold text-emerald-700">
                      {money(collectedFees)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
                    <p className="text-sm font-medium text-slate-500">
                      Outstanding Balance
                    </p>
                    <p className="mt-2 text-xl font-bold text-red-600">
                      {money(outstanding)}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
                    <p className="text-sm font-medium text-slate-500">
                      Collection Rate
                    </p>
                    <p className="mt-2 text-xl font-bold text-slate-900">
                      {collectionRate.toFixed(1)}%
                    </p>
                  </div>
                </section>

                <section className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
                    <p className="text-sm font-medium text-blue-700">
                      Student Credits / Overpayments
                    </p>
                    <p className="mt-2 text-xl font-bold text-blue-800">
                      {money(studentCredits)}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-sm font-medium text-slate-500">
                      Verified Payment Transactions
                    </p>
                    <p className="mt-2 text-xl font-bold text-slate-900">
                      {paymentRows.filter(
                        (payment) => payment.status === "Verified"
                      ).length}
                    </p>
                  </div>
                </section>
              </>
            )}

          {reportType === "income_expense" && (
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl bg-emerald-50 p-5 ring-1 ring-emerald-100">
                <p className="text-sm font-medium text-emerald-700">
                  Total Income
                </p>
                <p className="mt-2 text-xl font-bold text-emerald-800">
                  {money(totalIncome)}
                </p>
              </div>

              <div className="rounded-2xl bg-red-50 p-5 ring-1 ring-red-100">
                <p className="text-sm font-medium text-red-700">
                  Total Expenses
                </p>
                <p className="mt-2 text-xl font-bold text-red-800">
                  {money(totalExpenses)}
                </p>
              </div>

              <div className="rounded-2xl bg-slate-100 p-5 ring-1 ring-slate-200">
                <p className="text-sm font-medium text-slate-700">
                  {surplusDeficit >= 0 ? "Surplus" : "Deficit"}
                </p>
                <p
                  className={`mt-2 text-xl font-bold ${
                    surplusDeficit >= 0
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {money(Math.abs(surplusDeficit))}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {surplusDeficit >= 0
                    ? "Income is greater than expenses."
                    : "Expenses are greater than income."}
                </p>
              </div>
            </section>
          )}

          {reportType === "balance_sheet" && balanceSheet && (
            <section className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl bg-emerald-50 p-5 ring-1 ring-emerald-100">
                  <p className="text-sm font-medium text-emerald-700">
                    Total Assets
                  </p>
                  <p className="mt-2 text-xl font-bold text-emerald-800">
                    {money(balanceSheet.totalAssets)}
                  </p>
                </div>

                <div className="rounded-2xl bg-blue-50 p-5 ring-1 ring-blue-100">
                  <p className="text-sm font-medium text-blue-700">
                    Total Liabilities
                  </p>
                  <p className="mt-2 text-xl font-bold text-blue-800">
                    {money(balanceSheet.totalLiabilities)}
                  </p>
                </div>

                <div className="rounded-2xl bg-violet-50 p-5 ring-1 ring-violet-100">
                  <p className="text-sm font-medium text-violet-700">
                    Total Equity
                  </p>
                  <p className="mt-2 text-xl font-bold text-violet-800">
                    {money(balanceSheet.totalEquity)}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-100 p-5 ring-1 ring-slate-200">
                  <p className="text-sm font-medium text-slate-700">
                    Difference
                  </p>
                  <p className="mt-2 text-xl font-bold text-slate-900">
                    {money(Math.abs(balanceSheet.difference))}
                  </p>
                  <p
                    className={`mt-1 text-xs font-bold ${
                      balanceSheet.balanced
                        ? "text-emerald-700"
                        : "text-red-700"
                    }`}
                  >
                    {balanceSheet.balanced ? "BALANCED" : "NOT BALANCED"}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-700">
                      Accounting Equation
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Assets = Liabilities + Equity
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      balanceSheet.balanced
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {balanceSheet.balanced ? "BALANCED" : "CHECK JOURNALS"}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <div className="rounded-lg bg-emerald-50 p-3">
                    <p className="text-xs text-emerald-700">Assets</p>
                    <p className="mt-1 font-bold text-emerald-900">
                      {money(balanceSheet.totalAssets)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-blue-50 p-3">
                    <p className="text-xs text-blue-700">Liabilities</p>
                    <p className="mt-1 font-bold text-blue-900">
                      {money(balanceSheet.totalLiabilities)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-violet-50 p-3">
                    <p className="text-xs text-violet-700">Equity</p>
                    <p className="mt-1 font-bold text-violet-900">
                      {money(balanceSheet.totalEquity)}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 md:p-6">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label
                  htmlFor="reportType"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Report Type
                </label>

                <select
                  id="reportType"
                  value={reportType}
                  onChange={(event) => {
                    setReportType(event.target.value as ReportType);
                    setSearch("");
                    setStatus("all");
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="fees">All Fee Records</option>
                  <option value="payments">Payment Records</option>
                  <option value="outstanding">Outstanding Fees</option>
                  <option value="trial_balance">Trial Balance</option>
                  <option value="income_expense">
                    Income &amp; Expenditure
                  </option>
                  <option value="balance_sheet">Balance Sheet</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="reportSearch"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Search
                </label>

                <input
                  id="reportSearch"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={
                    reportType === "trial_balance" ||
                    reportType === "income_expense" ||
                    reportType === "balance_sheet"
                      ? "Account code or name..."
                      : "Student, class, method or reference..."
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              {reportType !== "trial_balance" &&
              reportType !== "income_expense" &&
              reportType !== "balance_sheet" ? (
                <div>
                  <label
                    htmlFor="paymentStatus"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Payment Status
                  </label>

                  <select
                    id="paymentStatus"
                    value={status}
                    onChange={(event) => setStatus(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Verified">Verified</option>
                    <option value="Pending">Pending</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="dateTo"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    {reportType === "trial_balance"
                      ? "Trial Balance As At"
                      : reportType === "balance_sheet"
                        ? "Balance Sheet As At"
                        : "Period To"}
                  </label>

                  <input
                    id="dateTo"
                    type="date"
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}
            </div>

            {(reportType === "trial_balance" ||
              reportType === "income_expense") && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="dateFrom"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Period From
                  </label>

                  <input
                    id="dateFrom"
                    type="date"
                    value={dateFrom}
                    max={dateTo || undefined}
                    onChange={(event) => setDateFrom(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-end">
                  <p className="text-xs text-slate-500">
                    {reportType === "trial_balance"
                      ? "Entries before Period From are treated as opening balances. Entries up to the selected closing date are included."
                      : "Income and expenses are calculated from Posted journal entries within the selected date range."}
                  </p>
                </div>
              </div>
            )}

            {reportType === "balance_sheet" && (
              <p className="mt-4 text-xs text-slate-500">
                Balance Sheet includes all Posted journal entries from the
                beginning up to the selected date. It does not use the
                Period From date.
              </p>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5 md:p-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {reportType === "trial_balance"
                    ? "Trial Balance"
                    : reportType === "income_expense"
                      ? "Income & Expenditure Report"
                      : reportType === "balance_sheet"
                        ? "Balance Sheet"
                        : reportType === "outstanding"
                          ? "Outstanding Fees"
                          : reportType === "payments"
                            ? "Payment Transactions"
                            : "Student Fee Records"}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {displayedCount} record(s) found
                </p>
              </div>
            </div>

            {reportType === "balance_sheet" ? (
              <div className="space-y-6 p-5 md:p-6">
                {!balanceSheet ? (
                  <p className="py-8 text-center text-slate-500">
                    No Balance Sheet data available.
                  </p>
                ) : (
                  <>
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-base font-bold text-emerald-800">
                          ASSETS
                        </h3>
                        <span className="font-bold text-emerald-700">
                          {money(balanceSheet.totalAssets)}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Code</th>
                              <th className="px-4 py-3">Account Name</th>
                              <th className="px-4 py-3 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {renderBalanceRows(filteredBalanceSheet?.assets ?? [])}
                          </tbody>
                          <tfoot className="bg-slate-50 font-bold">
                            <tr>
                              <td colSpan={2} className="px-4 py-3">
                                TOTAL ASSETS
                              </td>
                              <td className="px-4 py-3 text-right text-emerald-700">
                                {money(balanceSheet.totalAssets)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    <div>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-base font-bold text-blue-800">
                          LIABILITIES
                        </h3>
                        <span className="font-bold text-blue-700">
                          {money(balanceSheet.totalLiabilities)}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Code</th>
                              <th className="px-4 py-3">Account Name</th>
                              <th className="px-4 py-3 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {renderBalanceRows(filteredBalanceSheet?.liabilities ?? [])}
                          </tbody>
                          <tfoot className="bg-slate-50 font-bold">
                            <tr>
                              <td colSpan={2} className="px-4 py-3">
                                TOTAL LIABILITIES
                              </td>
                              <td className="px-4 py-3 text-right text-blue-700">
                                {money(balanceSheet.totalLiabilities)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    <div>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h3 className="text-base font-bold text-violet-800">
                          EQUITY
                        </h3>
                        <span className="font-bold text-violet-700">
                          {money(balanceSheet.totalEquity)}
                        </span>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-100 text-sm">
                          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Code</th>
                              <th className="px-4 py-3">Account Name</th>
                              <th className="px-4 py-3 text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {renderBalanceRows(filteredBalanceSheet?.equity ?? [])}
                            <tr className="bg-violet-50">
                              <td className="px-4 py-3">—</td>
                              <td className="px-4 py-3 font-medium text-violet-800">
                                Current Earnings (Surplus / Deficit)
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-violet-800">
                                {money(balanceSheet.currentEarnings)}
                              </td>
                            </tr>
                          </tbody>
                          <tfoot className="bg-slate-50 font-bold">
                            <tr>
                              <td colSpan={2} className="px-4 py-3">
                                TOTAL EQUITY
                              </td>
                              <td className="px-4 py-3 text-right text-violet-700">
                                {money(balanceSheet.totalEquity)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                      <h3 className="font-bold text-slate-900">
                        TOTAL LIABILITIES &amp; EQUITY
                      </h3>

                      <p className="mt-2 text-xl font-bold text-slate-900">
                        {money(balanceSheet.totalLiabilitiesAndEquity)}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                        <div>
                          <p className="text-sm text-slate-600">
                            Assets less Liabilities and Equity
                          </p>
                          <p className="mt-1 text-lg font-bold text-slate-900">
                            {money(balanceSheet.difference)}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-4 py-2 text-sm font-bold ${
                            balanceSheet.balanced
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {balanceSheet.balanced
                            ? "BALANCED"
                            : "NOT BALANCED"}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500">
                      This Balance Sheet uses Posted journal entries only,
                      up to the selected reporting date. Asset balances use
                      debit less credit. Liability and equity balances use
                      credit less debit. Current earnings are calculated from
                      Income and Expense accounts. Search filters displayed
                      accounts only; it does not change the totals.
                    </p>
                  </>
                )}
              </div>
            ) : reportType === "trial_balance" ? (
              <div className="space-y-5 p-5 md:p-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl bg-emerald-50 p-4">
                    <p className="text-sm text-emerald-700">
                      Closing Debit
                    </p>
                    <p className="mt-2 text-xl font-bold text-emerald-800">
                      {money(trialClosingDebit)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-blue-50 p-4">
                    <p className="text-sm text-blue-700">
                      Closing Credit
                    </p>
                    <p className="mt-2 text-xl font-bold text-blue-800">
                      {money(trialClosingCredit)}
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-100 p-4">
                    <p className="text-sm text-slate-700">
                      Difference
                    </p>
                    <p className="mt-2 text-xl font-bold text-slate-900">
                      {money(trialDifference)}
                    </p>
                    <p
                      className={`mt-1 text-xs font-semibold ${
                        trialBalanced
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                    >
                      {trialBalanced ? "BALANCED" : "NOT BALANCED"}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Code</th>
                        <th className="px-4 py-3">Account Name</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3 text-right">Opening Dr</th>
                        <th className="px-4 py-3 text-right">Opening Cr</th>
                        <th className="px-4 py-3 text-right">Period Dr</th>
                        <th className="px-4 py-3 text-right">Period Cr</th>
                        <th className="px-4 py-3 text-right">Closing Dr</th>
                        <th className="px-4 py-3 text-right">Closing Cr</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {filteredTrialBalance.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-4 py-10 text-center text-slate-500"
                          >
                            No posted journal account balances found.
                          </td>
                        </tr>
                      ) : (
                        filteredTrialBalance.map((row) => (
                          <tr key={row.accountId} className="hover:bg-slate-50">
                            <td className="whitespace-nowrap px-4 py-3">
                              {row.accountCode}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">
                              {row.accountName}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                              {row.accountType}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {row.openingDebit > 0 ? money(row.openingDebit) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {row.openingCredit > 0 ? money(row.openingCredit) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {row.periodDebit > 0 ? money(row.periodDebit) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              {row.periodCredit > 0 ? money(row.periodCredit) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-700">
                              {row.closingDebit > 0 ? money(row.closingDebit) : "—"}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-blue-700">
                              {row.closingCredit > 0 ? money(row.closingCredit) : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>

                    <tfoot className="bg-slate-50 font-bold">
                      <tr>
                        <td colSpan={3} className="px-4 py-4">
                          TOTAL
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          {money(trialOpeningDebit)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          {money(trialOpeningCredit)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          {money(trialPeriodDebit)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          {money(trialPeriodCredit)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          {money(trialClosingDebit)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 text-right">
                          {money(trialClosingCredit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <p className="text-xs text-slate-500">
                  Trial Balance is calculated from Posted journal entries only.
                  Closing balances include posted entries up to the selected
                  Trial Balance As At date. Opening balances include entries
                  before Period From. This report does not import bank
                  statement balances or create journal entries.
                </p>
              </div>
            ) : reportType === "income_expense" ? (
              <div className="space-y-6 p-5 md:p-6">
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-emerald-800">
                      Income Accounts
                    </h3>
                    <span className="text-sm font-semibold text-emerald-700">
                      {money(totalIncome)}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100 text-sm">
                      <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Code</th>
                          <th className="px-4 py-3">Account Name</th>
                          <th className="px-4 py-3 text-right">Debit</th>
                          <th className="px-4 py-3 text-right">Credit</th>
                          <th className="px-4 py-3 text-right">Net Income</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {incomeRows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                              No income account activity found for this period.
                            </td>
                          </tr>
                        ) : (
                          incomeRows.map((row) => (
                            <tr key={row.accountId} className="hover:bg-slate-50">
                              <td className="whitespace-nowrap px-4 py-3">
                                {row.accountCode}
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-800">
                                {row.accountName}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                {money(row.totalDebit)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                {money(row.totalCredit)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-700">
                                {money(row.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-red-800">
                      Expense Accounts
                    </h3>
                    <span className="text-sm font-semibold text-red-700">
                      {money(totalExpenses)}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-100 text-sm">
                      <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Code</th>
                          <th className="px-4 py-3">Account Name</th>
                          <th className="px-4 py-3 text-right">Debit</th>
                          <th className="px-4 py-3 text-right">Credit</th>
                          <th className="px-4 py-3 text-right">Net Expense</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100">
                        {expenseRows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                              No expense account activity found for this period.
                            </td>
                          </tr>
                        ) : (
                          expenseRows.map((row) => (
                            <tr key={row.accountId} className="hover:bg-slate-50">
                              <td className="whitespace-nowrap px-4 py-3">
                                {row.accountCode}
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-800">
                                {row.accountName}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                {money(row.totalDebit)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right">
                                {money(row.totalCredit)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-red-700">
                                {money(row.amount)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm text-slate-600">Total Income</p>
                      <p className="mt-1 text-lg font-bold text-emerald-700">
                        {money(totalIncome)}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-600">Total Expenses</p>
                      <p className="mt-1 text-lg font-bold text-red-700">
                        {money(totalExpenses)}
                      </p>
                    </div>

                    <div>
                      <p className="text-sm text-slate-600">
                        {surplusDeficit >= 0 ? "Surplus" : "Deficit"}
                      </p>
                      <p
                        className={`mt-1 text-lg font-bold ${
                          surplusDeficit >= 0
                            ? "text-emerald-700"
                            : "text-red-700"
                        }`}
                      >
                        {money(Math.abs(surplusDeficit))}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-500">
                  This report uses Posted journal entries only. Income is
                  calculated as credit less debit. Expenses are calculated as
                  debit less credit. Transactions outside the selected date
                  range are excluded. This report does not create journal
                  entries.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                {reportType === "payments" ? (
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-4 font-semibold">Student</th>
                        <th className="px-5 py-4 text-right font-semibold">
                          Amount
                        </th>
                        <th className="px-5 py-4 font-semibold">Method</th>
                        <th className="px-5 py-4 font-semibold">Reference</th>
                        <th className="px-5 py-4 font-semibold">Payment Date</th>
                        <th className="px-5 py-4 font-semibold">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {filteredPayments.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                            No payment transactions match your filters.
                          </td>
                        </tr>
                      ) : (
                        filteredPayments.map((payment) => (
                          <tr key={payment.id} className="hover:bg-slate-50">
                            <td className="px-5 py-4 font-semibold text-slate-800">
                              {payment.studentName || "Unknown Student"}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-slate-800">
                              {money(payment.amount)}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {payment.method}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {payment.reference}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {payment.paymentDate || "—"}
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                  payment.status === "Verified"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : payment.status === "Pending"
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-red-50 text-red-700"
                                }`}
                              >
                                {payment.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="min-w-full divide-y divide-slate-100 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-4 font-semibold">Student</th>
                        <th className="px-5 py-4 font-semibold">Class</th>
                        <th className="px-5 py-4 text-right font-semibold">
                          Expected Fees
                        </th>
                        <th className="px-5 py-4 text-right font-semibold">
                          Verified Paid
                        </th>
                        <th className="px-5 py-4 text-right font-semibold">
                          Outstanding
                        </th>
                        <th className="px-5 py-4 text-right font-semibold">
                          Credit
                        </th>
                        <th className="px-5 py-4 font-semibold">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-10 text-center text-slate-500">
                            No finance records match your filters.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="px-5 py-4 font-semibold text-slate-800">
                              {row.student}
                            </td>
                            <td className="px-5 py-4 text-slate-600">
                              {row.className}
                            </td>
                            <td className="px-5 py-4 text-right text-slate-700">
                              {money(row.expected)}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-emerald-700">
                              {money(row.paid)}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-red-600">
                              {money(row.balance)}
                            </td>
                            <td className="px-5 py-4 text-right font-semibold text-blue-700">
                              {money(row.credit)}
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                  row.status === "Verified"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : row.status === "Pending"
                                      ? "bg-amber-50 text-amber-700"
                                      : "bg-red-50 text-red-700"
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </section>

          {reportType !== "trial_balance" &&
            reportType !== "income_expense" &&
            reportType !== "balance_sheet" && (
              <p className="text-xs text-slate-500">
                Expected fees use the latest active fee structure for each
                school and class. Only required fee items are included.
                Collections include all Verified payment transactions.
                Student balances are calculated separately from student
                credits. Payments without a matching student are included in
                total collections but are not allocated to individual student
                balances.
              </p>
            )}
        </>
      )}

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          button,
          input,
          select,
          a {
            display: none !important;
          }

          main {
            padding: 0 !important;
          }

          section {
            break-inside: avoid;
            box-shadow: none !important;
          }
        }
      `}</style>
    </main>
  );
}
