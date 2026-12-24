"use client";

import { useEffect, useState } from "react";

type Settings = {
  nssfEnabled: boolean;
  nssfEmployeeRate: number;
  nssfEmployerRate: number;

  nhifEnabled: boolean;
  nhifEmployeeRate: number;
  nhifEmployerRate: number;

  payeEnabled: boolean;
  payeBands: {
    id: number;
    from: number;
    to: number | null;
    rate: number;
  }[];

  effectiveDate: string;
};

const defaultSettings: Settings = {
  nssfEnabled: true,
  nssfEmployeeRate: 10,
  nssfEmployerRate: 10,

  nhifEnabled: true,
  nhifEmployeeRate: 3,
  nhifEmployerRate: 3,

  payeEnabled: true,

  payeBands: [
    {
      id: 1,
      from: 0,
      to: 270000,
      rate: 0,
    },
    {
      id: 2,
      from: 270001,
      to: 520000,
      rate: 8,
    },
    {
      id: 3,
      from: 520001,
      to: 760000,
      rate: 20,
    },
    {
      id: 4,
      from: 760001,
      to: 1000000,
      rate: 25,
    },
    {
      id: 5,
      from: 1000001,
      to: null,
      rate: 30,
    },
  ],

  effectiveDate: "2026-10-01",
};

export default function FinanceSettingsPage() {
  const [settings, setSettings] =
    useState<Settings>(defaultSettings);

  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      const stored = localStorage.getItem("jamvi_payroll_settings");

      if (!stored) return;

      try {
        const parsed = JSON.parse(stored);

        setSettings({
          ...defaultSettings,
          ...parsed,
          payeBands: parsed.payeBands || defaultSettings.payeBands,
        });
      } catch {
        setSettings(defaultSettings);
      }
    });
  }, []);

  function updateSetting<K extends keyof Settings>(
    key: K,
    value: Settings[K]
  ) {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));

    setSaved(false);
  }

  function updatePayeBand(
    id: number,
    field: "from" | "to" | "rate",
    value: string
  ) {
    setSettings((current) => ({
      ...current,
      payeBands: current.payeBands.map(
        (band) =>
          band.id === id
            ? {
                ...band,
                [field]:
                  field === "to" &&
                  value === ""
                    ? null
                    : Number(value),
              }
            : band
      ),
    }));

    setSaved(false);
  }

  function saveSettings() {
    localStorage.setItem(
      "jamvi_payroll_settings",
      JSON.stringify(settings)
    );

    window.dispatchEvent(
      new Event("jamvi-payroll-settings-updated")
    );

    setSaved(true);

    setTimeout(() => {
      setSaved(false);
    }, 3000);
  }

  return (
    <main className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            Accounts & Finance
          </p>

          <h1 className="text-3xl font-bold text-slate-900">
            Finance Settings
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage statutory payroll deductions and
            payroll calculation settings.
          </p>
        </div>

        <button
          onClick={saveSettings}
          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          Save Settings
        </button>
      </div>

      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
          âœ“ Payroll settings saved successfully.
        </div>
      )}

      {/* NSSF */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              NSSF
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              National Social Security Fund contribution.
            </p>
          </div>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={settings.nssfEnabled}
              onChange={(e) =>
                updateSetting(
                  "nssfEnabled",
                  e.target.checked
                )
              }
              className="h-5 w-5 accent-emerald-600"
            />

            <span className="text-sm font-semibold text-slate-700">
              Enabled
            </span>
          </label>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Employee Contribution %
            </label>

            <div className="relative">
              <input
                type="number"
                min="0"
                max="10"
                value={settings.nssfEmployeeRate}
                onChange={(e) =>
                  updateSetting(
                    "nssfEmployeeRate",
                    Number(e.target.value)
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-10 outline-none focus:border-emerald-500"
              />

              <span className="absolute right-4 top-3 text-slate-400">
                %
              </span>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Employer Contribution %
            </label>

            <div className="relative">
              <input
                type="number"
                min="0"
                value={settings.nssfEmployerRate}
                onChange={(e) =>
                  updateSetting(
                    "nssfEmployerRate",
                    Number(e.target.value)
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-10 outline-none focus:border-emerald-500"
              />

              <span className="absolute right-4 top-3 text-slate-400">
                %
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          Current setup:{" "}
          <strong>
            {settings.nssfEmployeeRate}%
          </strong>{" "}
          employee +{" "}
          <strong>
            {settings.nssfEmployerRate}%
          </strong>{" "}
          employer.
        </div>
      </section>

      {/* NHIF */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              NHIF / Health Insurance
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Health insurance contribution settings.
            </p>
          </div>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={settings.nhifEnabled}
              onChange={(e) =>
                updateSetting(
                  "nhifEnabled",
                  e.target.checked
                )
              }
              className="h-5 w-5 accent-emerald-600"
            />

            <span className="text-sm font-semibold text-slate-700">
              Enabled
            </span>
          </label>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Employee Contribution %
            </label>

            <div className="relative">
              <input
                type="number"
                min="0"
                value={settings.nhifEmployeeRate}
                onChange={(e) =>
                  updateSetting(
                    "nhifEmployeeRate",
                    Number(e.target.value)
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-10 outline-none focus:border-emerald-500"
              />

              <span className="absolute right-4 top-3 text-slate-400">
                %
              </span>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-700">
              Employer Contribution %
            </label>

            <div className="relative">
              <input
                type="number"
                min="0"
                value={settings.nhifEmployerRate}
                onChange={(e) =>
                  updateSetting(
                    "nhifEmployerRate",
                    Number(e.target.value)
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-4 py-3 pr-10 outline-none focus:border-emerald-500"
              />

              <span className="absolute right-4 top-3 text-slate-400">
                %
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          Current setup:{" "}
          <strong>
            {settings.nhifEmployeeRate}%
          </strong>{" "}
          employee +{" "}
          <strong>
            {settings.nhifEmployerRate}%
          </strong>{" "}
          employer.
        </div>
      </section>

      {/* PAYE */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              PAYE
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Income tax calculation using progressive
              tax bands.
            </p>
          </div>

          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={settings.payeEnabled}
              onChange={(e) =>
                updateSetting(
                  "payeEnabled",
                  e.target.checked
                )
              }
              className="h-5 w-5 accent-emerald-600"
            />

            <span className="text-sm font-semibold text-slate-700">
              Enabled
            </span>
          </label>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="px-4 py-3 font-semibold">
                  From
                </th>

                <th className="px-4 py-3 font-semibold">
                  To
                </th>

                <th className="px-4 py-3 font-semibold">
                  Rate
                </th>
              </tr>
            </thead>

            <tbody>
              {settings.payeBands.map((band) => (
                <tr
                  key={band.id}
                  className="border-b border-slate-100"
                >
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      value={band.from}
                      onChange={(e) =>
                        updatePayeBand(
                          band.id,
                          "from",
                          e.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-500"
                    />
                  </td>

                  <td className="px-4 py-3">
                    <input
                      type="number"
                      value={
                        band.to === null
                          ? ""
                          : band.to
                      }
                      placeholder="No limit"
                      onChange={(e) =>
                        updatePayeBand(
                          band.id,
                          "to",
                          e.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-emerald-500"
                    />
                  </td>

                  <td className="px-4 py-3">
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        value={band.rate}
                        onChange={(e) =>
                          updatePayeBand(
                            band.id,
                            "rate",
                            e.target.value
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-8 outline-none focus:border-emerald-500"
                      />

                      <span className="absolute right-3 top-2 text-slate-400">
                        %
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          PAYE itatumika kwa progressive tax calculation.
          Tax bands zinaweza kubadilishwa hapa bila
          kubadilisha payroll code.
        </div>
      </section>

      {/* Effective Date */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">
          Effective Date
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Date from which these payroll settings apply.
        </p>

        <div className="mt-5 max-w-md">
          <input
            type="date"
            value={settings.effectiveDate}
            onChange={(e) =>
              updateSetting(
                "effectiveDate",
                e.target.value
              )
            }
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-emerald-500"
          />
        </div>
      </section>

      {/* Info */}
      <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
        <h3 className="font-bold text-blue-900">
          Payroll Calculation
        </h3>

        <p className="mt-2 text-sm leading-6 text-blue-800">
          Mfumo utatumia settings hizi wakati wa
          kutengeneza payroll. NSSF, NHIF na PAYE
          zitaonekana separately kwenye payroll na
          payslip. Staff Loan na Salary Advance
          zitaendelea kuwa kwenye Staff Deductions.
        </p>
      </section>
    </main>
  );
}