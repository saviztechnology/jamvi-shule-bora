"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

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
  academicYear: string;
  className: string;
  description: string;
  status: "Active" | "Inactive";
  items: FeeItem[];
};

type School = {
  id: string;
  name: string;
};

function formatAmount(amount: number) {
  return `TZS ${Number(amount || 0).toLocaleString("en-TZ")}`;
}

export default function FeeStructurePage() {
  const { t } = useLanguage();
  const supabase = useMemo(() => createClient(), []);

  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [selectedStructure, setSelectedStructure] =
    useState<FeeStructure | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newName, setNewName] = useState("");
  const [newYear, setNewYear] = useState("2026");
  const [newClass, setNewClass] = useState("Form 1");
  const [newDescription, setNewDescription] = useState("");
  const [newFeeName, setNewFeeName] = useState("Tuition Fees");
  const [newFeeAmount, setNewFeeAmount] = useState("");
  const [newFeeRequired, setNewFeeRequired] = useState(true);
  const [newItems, setNewItems] = useState<FeeItem[]>([]);

  const loadStructures = useCallback(async () => {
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
          t("Hujaingia kwenye mfumo. Ingia tena.", "Please sign in again.")
        );
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;
      if (!profile) {
        throw new Error(
          t("Taarifa za akaunti hazijapatikana.", "Account profile not found.")
        );
      }

      const owner = profile.role === "owner";
      setIsOwner(owner);

      let schoolList: School[] = [];

      if (owner) {
        const { data, error } = await supabase
          .from("schools")
          .select("id, name")
          .order("name");

        if (error) throw error;

        schoolList = (data ?? []).map((school) => ({
          id: String(school.id),
          name: school.name,
        }));

        setSchools(schoolList);
      } else {
        if (!profile.school_id) {
          throw new Error(
            t(
              "Akaunti hii haina shule iliyounganishwa.",
              "This account has no assigned school."
            )
          );
        }

        schoolList = [
          {
            id: String(profile.school_id),
            name: "",
          },
        ];

        setSchools([]);
        setSelectedSchoolId(String(profile.school_id));
      }

      let query = supabase
        .from("fee_structures")
        .select(
          "id, school_id, name, year, class_name, description, items, status"
        )
        .order("created_at", { ascending: false });

      if (!owner) {
        query = query.eq("school_id", profile.school_id);
      }

      const { data, error } = await query;

      if (error) throw error;

      const rows: FeeStructure[] = (data ?? []).map((row) => ({
        id: String(row.id),
        schoolId: String(row.school_id),
        name: row.name ?? "",
        academicYear: String(row.year ?? ""),
        className: row.class_name ?? "",
        description: row.description ?? "",
        status: row.status === "Inactive" ? "Inactive" : "Active",
        items: Array.isArray(row.items)
          ? row.items.map((item: Record<string, unknown>, index: number) => ({
              id:
                typeof item.id === "string" || typeof item.id === "number"
                  ? item.id
                  : index + 1,
              name: String(item.name ?? ""),
              amount: Number(item.amount ?? 0),
              required: item.required !== false,
            }))
          : [],
      }));

      setStructures(rows);

      if (owner && schoolList.length > 0) {
        setSelectedSchoolId((current) =>
          schoolList.some((school) => school.id === current)
            ? current
            : schoolList[0].id
        );
      }
    } catch (error) {
      console.error("Failed to load fee structures:", error);
      setLoadError(
        error instanceof Error
          ? error.message
          : t("Imeshindikana kupakia ada.", "Failed to load fee structures.")
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadStructures());
  }, [loadStructures]);

  const filteredStructures = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    return structures.filter(
      (structure) =>
        structure.name.toLowerCase().includes(searchText) ||
        structure.className.toLowerCase().includes(searchText) ||
        structure.academicYear.toLowerCase().includes(searchText)
    );
  }, [structures, search]);

  const totalStructures = structures.length;

  const activeStructures = structures.filter(
    (structure) => structure.status === "Active"
  ).length;

  const totalFeeItems = structures.reduce(
    (total, structure) => total + structure.items.length,
    0
  );

  function displayFeeName(name: string) {
    const translations: Record<string, [string, string]> = {
      "Tuition Fees": ["Ada ya Masomo", "Tuition Fees"],
      "Examination Fees": ["Ada ya Mitihani", "Examination Fees"],
      Meals: ["Chakula", "Meals"],
      Registration: ["Usajili", "Registration"],
    };

    const pair = translations[name];
    return pair ? t(pair[0], pair[1]) : name;
  }

  function displayStructureName(name: string) {
    const match = name.match(/^Form ([1-4]) Annual Fees$/);

    return match
      ? t(`Ada za Mwaka - Kidato cha ${match[1]}`, name)
      : name;
  }

  function displayDescription(description: string) {
    const match = description.match(
      /^Standard annual fee structure for Form ([1-4]) students\.$/
    );

    return match
      ? t(
          `Muundo wa kawaida wa ada za mwaka kwa wanafunzi wa Kidato cha ${match[1]}.`,
          description
        )
      : description;
  }

  function addFeeItem() {
    const amount = Number(newFeeAmount);

    if (!newFeeName.trim()) {
      alert(t("Tafadhali ingiza jina la ada.", "Please enter fee name."));
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      alert(
        t(
          "Tafadhali ingiza kiasi sahihi cha ada.",
          "Please enter a valid fee amount."
        )
      );
      return;
    }

    setNewItems((current) => [
      ...current,
      {
        id: `${Date.now()}-${current.length}`,
        name: newFeeName.trim(),
        amount,
        required: newFeeRequired,
      },
    ]);

    setNewFeeAmount("");
  }

  function removeNewFeeItem(id: string | number) {
    setNewItems((current) => current.filter((item) => item.id !== id));
  }

  async function createStructure() {
    if (!newName.trim()) {
      alert(
        t(
          "Tafadhali ingiza jina la muundo wa ada.",
          "Please enter the fee structure name."
        )
      );
      return;
    }

    if (!newYear.trim()) {
      alert(t("Ingiza mwaka wa masomo.", "Enter the academic year."));
      return;
    }

    if (!newItems.length) {
      alert(
        t(
          "Tafadhali ongeza angalau kipengele kimoja cha ada.",
          "Please add at least one fee item."
        )
      );
      return;
    }

    if (!selectedSchoolId) {
      alert(
        t(
          "Hakuna shule iliyochaguliwa. Chagua shule kwanza.",
          "No school selected. Select a school first."
        )
      );
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase.from("fee_structures").insert({
        school_id: selectedSchoolId,
        name: newName.trim(),
        year: newYear.trim(),
        class_name: newClass,
        description: newDescription.trim(),
        items: newItems,
        status: "Active",
      });

      if (error) throw error;

      setNewName("");
      setNewYear("2026");
      setNewClass("Form 1");
      setNewDescription("");
      setNewFeeName("Tuition Fees");
      setNewFeeAmount("");
      setNewFeeRequired(true);
      setNewItems([]);
      setShowAddForm(false);

      await loadStructures();

      alert(t("Muundo wa ada umehifadhiwa.", "Fee structure saved."));
    } catch (error) {
      console.error("Failed to create fee structure:", error);
      alert(
        error instanceof Error
          ? error.message
          : t("Imeshindikana kuhifadhi ada.", "Failed to save fee structure.")
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleStructureStatus(structure: FeeStructure) {
    const nextStatus =
      structure.status === "Active" ? "Inactive" : "Active";

    setSaving(true);

    try {
      const { error } = await supabase
        .from("fee_structures")
        .update({ status: nextStatus })
        .eq("id", structure.id)
        .eq("school_id", structure.schoolId);

      if (error) throw error;

      setStructures((current) =>
        current.map((item) =>
          item.id === structure.id ? { ...item, status: nextStatus } : item
        )
      );

      setSelectedStructure((current) =>
        current?.id === structure.id
          ? { ...current, status: nextStatus }
          : current
      );
    } catch (error) {
      console.error("Failed to update fee structure:", error);
      alert(
        error instanceof Error
          ? error.message
          : t("Imeshindikana kubadilisha status.", "Failed to update status.")
      );
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-emerald-500";

  const labelClass = "text-sm font-bold text-slate-700";

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {t("Muundo wa Ada", "Fee Structure")}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {t(
              "Tengeneza na simamia miundo ya ada za wanafunzi.",
              "Create and manage student fee structures."
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm(true)}
          className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700"
        >
          + {t("Ongeza Muundo wa Ada", "Add Fee Structure")}
        </button>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={() => void loadStructures()}
            className="mt-2 font-bold underline"
          >
            {t("Jaribu tena", "Try again")}
          </button>
        </div>
      )}

      {isOwner && (
        <div className="max-w-md">
          <label className={labelClass}>
            {t("Chagua shule", "Select school")}
          </label>
          <select
            value={selectedSchoolId}
            onChange={(event) => setSelectedSchoolId(event.target.value)}
            className={inputClass}
          >
            {schools.length === 0 && (
              <option value="">
                {t("Hakuna shule zilizopatikana", "No schools found")}
              </option>
            )}
            {schools.map((school) => (
              <option key={school.id} value={school.id}>
                {school.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            {t("Miundo Yote", "Total Structures")}
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {totalStructures}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            {t("Miundo Hai", "Active Structures")}
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-600">
            {activeStructures}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">
            {t("Vipengele vya Ada", "Fee Items")}
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {totalFeeItems}
          </p>
        </div>
      </div>

      <div>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t(
            "Tafuta kwa jina, darasa au mwaka...",
            "Search by name, class or year..."
          )}
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
        />
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">
          {t("Inapakia miundo ya ada...", "Loading fee structures...")}
        </div>
      ) : filteredStructures.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="font-bold text-slate-800">
            {t("Hakuna miundo ya ada", "No fee structures found")}
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            {t(
              "Ongeza muundo mpya wa ada ili uanze.",
              "Add a new fee structure to get started."
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {filteredStructures.map((structure) => {
            const total = structure.items.reduce(
              (sum, item) => sum + Number(item.amount || 0),
              0
            );

            return (
              <div
                key={structure.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {displayStructureName(structure.name)}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      {structure.className} Â· {structure.academicYear}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      structure.status === "Active"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {structure.status === "Active"
                      ? t("Hai", "Active")
                      : t("Haifanyi kazi", "Inactive")}
                  </span>
                </div>

                {structure.description && (
                  <p className="mt-3 text-sm text-slate-600">
                    {displayDescription(structure.description)}
                  </p>
                )}

                <div className="mt-4 space-y-2">
                  {structure.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between gap-3 text-sm"
                    >
                      <span className="text-slate-600">
                        {displayFeeName(item.name)}
                        {!item.required && (
                          <span className="ml-1 text-xs text-slate-400">
                            ({t("Hiari", "Optional")})
                          </span>
                        )}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {formatAmount(item.amount)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs text-slate-500">
                      {t("Jumla ya Ada", "Total Fees")}
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-700">
                      {formatAmount(total)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStructure(structure)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {t("Maelezo", "Details")}
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void toggleStructureStatus(structure)}
                      className="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                    >
                      {structure.status === "Active"
                        ? t("Zima", "Deactivate")
                        : t("Washa", "Activate")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAddForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {t("Ongeza Muundo wa Ada", "Add Fee Structure")}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg px-3 py-2 text-xl text-slate-500 hover:bg-slate-100"
              >
                Ã—
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>
                  {t("Jina la Muundo", "Structure Name")}
                </label>
                <input
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  className={inputClass}
                  placeholder={t(
                    "Mfano: Ada za Mwaka 2026",
                    "Example: Annual Fees 2026"
                  )}
                />
              </div>

              <div>
                <label className={labelClass}>
                  {t("Mwaka wa Masomo", "Academic Year")}
                </label>
                <input
                  value={newYear}
                  onChange={(event) => setNewYear(event.target.value)}
                  className={inputClass}
                  placeholder="2026"
                />
              </div>

              <div>
                <label className={labelClass}>
                  {t("Darasa", "Class")}
                </label>
                <select
                  value={newClass}
                  onChange={(event) => setNewClass(event.target.value)}
                  className={inputClass}
                >
                  {[
                    "Form 1",
                    "Form 2",
                    "Form 3",
                    "Form 4",
                    "Form 5",
                    "Form 6",
                    "Standard 1",
                    "Standard 2",
                    "Standard 3",
                    "Standard 4",
                    "Standard 5",
                    "Standard 6",
                    "Standard 7",
                  ].map((className) => (
                    <option key={className} value={className}>
                      {className}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>
                  {t("Maelezo", "Description")}
                </label>
                <textarea
                  value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)}
                  className={inputClass}
                  rows={2}
                />
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900">
                {t("Vipengele vya Ada", "Fee Items")}
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>
                    {t("Jina la Ada", "Fee Name")}
                  </label>
                  <input
                    value={newFeeName}
                    onChange={(event) => setNewFeeName(event.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    {t("Kiasi (TZS)", "Amount (TZS)")}
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newFeeAmount}
                    onChange={(event) => setNewFeeAmount(event.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={newFeeRequired}
                  onChange={(event) =>
                    setNewFeeRequired(event.target.checked)
                  }
                  className="h-4 w-4"
                />
                {t("Ada hii ni ya lazima", "This fee is required")}
              </label>

              <button
                type="button"
                onClick={addFeeItem}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                + {t("Ongeza Kipengele", "Add Fee Item")}
              </button>

              {newItems.length > 0 && (
                <div className="mt-4 space-y-2">
                  {newItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {item.name}
                        </p>
                        <p className="text-sm text-slate-500">
                          {formatAmount(item.amount)} Â·{" "}
                          {item.required
                            ? t("Lazima", "Required")
                            : t("Hiari", "Optional")}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeNewFeeItem(item.id)}
                        className="text-sm font-semibold text-red-600 hover:underline"
                      >
                        {t("Ondoa", "Remove")}
                      </button>
                    </div>
                  ))}

                  <div className="flex justify-between border-t border-slate-200 pt-3 font-bold">
                    <span>{t("Jumla", "Total")}</span>
                    <span>
                      {formatAmount(
                        newItems.reduce((sum, item) => sum + item.amount, 0)
                      )}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700"
              >
                {t("Ghairi", "Cancel")}
              </button>

              <button
                type="button"
                onClick={() => void createStructure()}
                disabled={saving || (isOwner && !selectedSchoolId)}
                className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving
                  ? t("Inahifadhi...", "Saving...")
                  : t("Hifadhi Muundo", "Save Structure")}
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedStructure && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {displayStructureName(selectedStructure.name)}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedStructure.className} Â·{" "}
                  {selectedStructure.academicYear}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedStructure(null)}
                className="rounded-lg px-3 py-2 text-xl text-slate-500 hover:bg-slate-100"
              >
                Ã—
              </button>
            </div>

            {selectedStructure.description && (
              <p className="mt-4 text-sm text-slate-600">
                {displayDescription(selectedStructure.description)}
              </p>
            )}

            <div className="mt-5 space-y-3">
              {selectedStructure.items.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between gap-4 border-b border-slate-100 pb-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {displayFeeName(item.name)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.required
                        ? t("Ada ya lazima", "Required fee")
                        : t("Ada ya hiari", "Optional fee")}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-slate-800">
                    {formatAmount(item.amount)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-between rounded-xl bg-emerald-50 p-4">
              <span className="font-bold text-slate-800">
                {t("Jumla ya Ada", "Total Fees")}
              </span>
              <span className="font-bold text-emerald-700">
                {formatAmount(
                  selectedStructure.items.reduce(
                    (sum, item) => sum + Number(item.amount || 0),
                    0
                  )
                )}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => void toggleStructureStatus(selectedStructure)}
                className="rounded-xl border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-700 disabled:opacity-50"
              >
                {selectedStructure.status === "Active"
                  ? t("Zima Muundo", "Deactivate Structure")
                  : t("Washa Muundo", "Activate Structure")}
              </button>

              <button
                type="button"
                onClick={() => setSelectedStructure(null)}
                className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white"
              >
                {t("Funga", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
