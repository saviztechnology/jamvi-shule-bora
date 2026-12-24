
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Subject = {
  id: string;
  name: string;
  code: string | null;
  created_at: string;
};

export default function SubjectsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [role, setRole] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const normalizedRole = role.trim().toLowerCase();
  const canManage =
    normalizedRole === "academic_master" ||
    normalizedRole === "admin";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Tafadhali ingia kwenye akaunti yako tena.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, school_id")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error("Akaunti hii haijaunganishwa na shule.");
      }

      setRole(profile.role || "");
      setSchoolId(profile.school_id);

      const { data, error: subjectsError } = await supabase
        .from("school_subjects")
        .select("id, name, code, created_at")
        .eq("school_id", profile.school_id)
        .order("name");

      if (subjectsError) throw subjectsError;

      setSubjects(data || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia masomo."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredSubjects = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return subjects;

    return subjects.filter((subject) =>
      `${subject.name} ${subject.code || ""}`
        .toLowerCase()
        .includes(term)
    );
  }, [subjects, search]);

  function openAddForm() {
    if (!canManage) return;

    setEditingId(null);
    setName("");
    setCode("");
    setError("");
    setNotice("");
    setShowForm(true);
  }

  function openEditForm(subject: Subject) {
    if (!canManage) return;

    setEditingId(subject.id);
    setName(subject.name);
    setCode(subject.code || "");
    setError("");
    setNotice("");
    setShowForm(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || !schoolId) {
      setError("Huna ruhusa ya kusimamia masomo.");
      return;
    }

    if (!name.trim()) {
      setError("Weka jina la somo.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    const subjectData = {
      name: name.trim(),
      code: code.trim() || null,
    };

    try {
      if (editingId) {
        const { error: updateError } = await supabase
          .from("school_subjects")
          .update(subjectData)
          .eq("id", editingId)
          .eq("school_id", schoolId);

        if (updateError) throw updateError;

        setNotice("Taarifa za somo zimebadilishwa.");
      } else {
        const { error: insertError } = await supabase
          .from("school_subjects")
          .insert({
            school_id: schoolId,
            ...subjectData,
          });

        if (insertError) throw insertError;

        setNotice("Somo limeongezwa kikamilifu.");
      }

      setShowForm(false);
      setEditingId(null);
      setName("");
      setCode("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kuhifadhi somo."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(subject: Subject) {
    if (!canManage || !schoolId) return;

    const confirmed = window.confirm(
      `Una uhakika unataka kufuta somo "${subject.name}"?`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    const { error: deleteError } = await supabase
      .from("school_subjects")
      .delete()
      .eq("id", subject.id)
      .eq("school_id", schoolId);

    if (deleteError) {
      setError(`Imeshindikana kufuta somo: ${deleteError.message}`);
      return;
    }

    setNotice("Somo limefutwa.");
    await loadData();
  }

  if (loading) {
    return (
      <div className="p-6 text-gray-600">
        Inapakia taarifa za masomo...
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Subjects Management
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Usimamizi wa masomo ya shule.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAddForm}
            className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
          >
            + Ongeza Somo
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {notice}
        </div>
      )}

      {!canManage && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          Una ruhusa ya kuona masomo pekee. Academic Master au Admin ndiye anayeruhusiwa kusimamia masomo.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Jumla ya Masomo</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {subjects.length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Masomo Yaliyopatikana</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {filteredSubjects.length}
          </p>
        </div>
      </div>

      {showForm && canManage && (
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-900">
            {editingId ? "Badilisha Somo" : "Ongeza Somo Jipya"}
          </h2>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Jina la Somo *
              </label>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Mfano: Mathematics"
                className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Code ya Somo (Hiari)
              </label>
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="Mfano: MAT"
                className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Inahifadhi..."
                  : editingId
                    ? "Hifadhi Mabadiliko"
                    : "Hifadhi Somo"}
              </button>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border px-5 py-2.5 text-gray-700 hover:bg-gray-50"
              >
                Ghairi
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold text-gray-900">
            Orodha ya Masomo
          </h2>

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tafuta somo au code..."
            className="w-full rounded-lg border px-3 py-2 text-sm text-gray-900 sm:max-w-xs"
          />
        </div>

        {filteredSubjects.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            {subjects.length === 0
              ? "Bado hakuna masomo yaliyosajiliwa."
              : "Hakuna somo linalolingana na utafutaji wako."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Jina la Somo</th>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  {canManage && (
                    <th className="px-4 py-3 text-right font-semibold">
                      Vitendo
                    </th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y">
                {filteredSubjects.map((subject, index) => (
                  <tr key={subject.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-gray-500">
                      {index + 1}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {subject.name}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {subject.code || "â€”"}
                    </td>

                    {canManage && (
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(subject)}
                            className="rounded-md border border-blue-200 px-3 py-1.5 text-blue-700 hover:bg-blue-50"
                          >
                            Badilisha
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(subject)}
                            className="rounded-md border border-red-200 px-3 py-1.5 text-red-700 hover:bg-red-50"
                          >
                            Futa
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
