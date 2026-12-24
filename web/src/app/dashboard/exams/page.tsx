
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Exam = {
  id: string;
  name: string;
  class_name: string;
  academic_year: string;
  term: string | null;
  exam_date: string | null;
  created_at: string;
};

type SchoolClass = {
  id: string;
  name: string;
  academic_year: string;
  status: string;
};

type ExamForm = {
  name: string;
  class_name: string;
  academic_year: string;
  term: string;
  exam_date: string;
};

const emptyForm: ExamForm = {
  name: "",
  class_name: "",
  academic_year: String(new Date().getFullYear()),
  term: "",
  exam_date: "",
};

export default function ExamsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [role, setRole] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [form, setForm] = useState<ExamForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");

  const normalizedRole = role.trim().toLowerCase();
  const canManage = normalizedRole === "academic_master";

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

      const [classesResult, examsResult] = await Promise.all([
        supabase
          .from("classes")
          .select("id, name, academic_year, status")
          .eq("school_id", profile.school_id)
          .order("name"),

        supabase
          .from("exams")
          .select(
            "id, name, class_name, academic_year, term, exam_date, created_at"
          )
          .eq("school_id", profile.school_id)
          .order("created_at", { ascending: false }),
      ]);

      if (classesResult.error) throw classesResult.error;
      if (examsResult.error) throw examsResult.error;

      setClasses(classesResult.data || []);
      setExams(examsResult.data || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia taarifa za mitihani."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredExams = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return exams;

    return exams.filter((exam) =>
      [
        exam.name,
        exam.class_name,
        exam.academic_year,
        exam.term || "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [exams, search]);

  function openAddForm() {
    if (!canManage) return;

    setEditingId(null);
    setForm({
      ...emptyForm,
      academic_year: String(new Date().getFullYear()),
      class_name: classes[0]?.name || "",
    });
    setError("");
    setNotice("");
    setShowForm(true);
  }

  function openEditForm(exam: Exam) {
    if (!canManage) return;

    setEditingId(exam.id);
    setForm({
      name: exam.name,
      class_name: exam.class_name,
      academic_year: exam.academic_year,
      term: exam.term || "",
      exam_date: exam.exam_date || "",
    });
    setError("");
    setNotice("");
    setShowForm(true);
  }

  function handleClassChange(className: string) {
    const selectedClass = classes.find(
      (schoolClass) => schoolClass.name === className
    );

    setForm((current) => ({
      ...current,
      class_name: className,
      academic_year:
        selectedClass?.academic_year || current.academic_year,
    }));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || !schoolId) {
      setError("Huna ruhusa ya kusimamia mitihani.");
      return;
    }

    if (
      !form.name.trim() ||
      !form.class_name ||
      !form.academic_year.trim()
    ) {
      setError("Jaza jina la mtihani, darasa na mwaka wa masomo.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    const examData = {
      name: form.name.trim(),
      class_name: form.class_name,
      academic_year: form.academic_year.trim(),
      term: form.term || null,
      exam_date: form.exam_date || null,
    };

    try {
      if (editingId) {
        const { error: updateError } = await supabase
          .from("exams")
          .update(examData)
          .eq("id", editingId)
          .eq("school_id", schoolId);

        if (updateError) throw updateError;

        setNotice("Taarifa za mtihani zimebadilishwa kikamilifu.");
      } else {
        const { error: insertError } = await supabase
          .from("exams")
          .insert({
            school_id: schoolId,
            ...examData,
          });

        if (insertError) throw insertError;

        setNotice("Mtihani umeongezwa kikamilifu.");
      }

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kuhifadhi mtihani."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(exam: Exam) {
    if (!canManage || !schoolId) return;

    const confirmed = window.confirm(
      `Una uhakika unataka kufuta mtihani "${exam.name}" wa ${exam.class_name}?`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    const { error: deleteError } = await supabase
      .from("exams")
      .delete()
      .eq("id", exam.id)
      .eq("school_id", schoolId);

    if (deleteError) {
      setError(
        `Imeshindikana kufuta mtihani: ${deleteError.message}`
      );
      return;
    }

    setNotice("Mtihani umefutwa.");
    await loadData();
  }

  if (loading) {
    return (
      <div className="p-6 text-gray-600">
        Inapakia taarifa za mitihani...
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Exam Management
          </h1>
          <p className="mt-1 text-sm text-gray-600">
            Usimamizi wa mitihani ya shule na madarasa.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAddForm}
            className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
          >
            + Ongeza Mtihani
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
          Una ruhusa ya kuona taarifa za mitihani pekee.
          Mabadiliko ya mitihani yanafanywa na Academic Master pekee.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Jumla ya Mitihani</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {exams.length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Madarasa</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {classes.length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-4 shadow-sm">
          <p className="text-sm text-gray-500">Mitihani Iliyopatikana</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">
            {filteredExams.length}
          </p>
        </div>
      </div>

      {showForm && canManage && (
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              {editingId ? "Badilisha Taarifa za Mtihani" : "Ongeza Mtihani Mpya"}
            </h2>

            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-sm text-gray-500 hover:text-gray-800"
            >
              Funga
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Jina la Mtihani *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Mfano: Mid Term Examination"
                  className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Darasa *
                </label>
                <select
                  required
                  value={form.class_name}
                  onChange={(event) =>
                    handleClassChange(event.target.value)
                  }
                  className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="">Chagua darasa</option>
                  {classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.name}>
                      {schoolClass.name}
                    </option>
                  ))}
                </select>

                {classes.length === 0 && (
                  <p className="mt-1 text-xs text-red-600">
                    Hakuna madarasa yaliyosajiliwa. Sajili darasa kwanza.
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Mwaka wa Masomo *
                </label>
                <input
                  required
                  value={form.academic_year}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      academic_year: event.target.value,
                    })
                  }
                  placeholder="2026"
                  className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Muhula
                </label>
                <select
                  value={form.term}
                  onChange={(event) =>
                    setForm({ ...form, term: event.target.value })
                  }
                  className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
                >
                  <option value="">Chagua muhula</option>
                  <option value="Term 1">Term 1</option>
                  <option value="Term 2">Term 2</option>
                  <option value="Term 3">Term 3</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Tarehe ya Mtihani
                </label>
                <input
                  type="date"
                  value={form.exam_date}
                  onChange={(event) =>
                    setForm({ ...form, exam_date: event.target.value })
                  }
                  className="w-full rounded-lg border px-3 py-2 text-gray-900 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                disabled={saving || classes.length === 0}
                className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Inahifadhi..."
                  : editingId
                    ? "Hifadhi Mabadiliko"
                    : "Hifadhi Mtihani"}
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
            Orodha ya Mitihani
          </h2>

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tafuta mtihani, darasa au mwaka..."
            className="w-full rounded-lg border px-3 py-2 text-sm text-gray-900 sm:max-w-xs"
          />
        </div>

        {filteredExams.length === 0 ? (
          <div className="p-8 text-center text-sm text-gray-500">
            {exams.length === 0
              ? "Bado hakuna mitihani iliyosajiliwa."
              : "Hakuna mtihani unaolingana na utafutaji wako."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mtihani</th>
                  <th className="px-4 py-3 font-semibold">Darasa</th>
                  <th className="px-4 py-3 font-semibold">Mwaka</th>
                  <th className="px-4 py-3 font-semibold">Muhula</th>
                  <th className="px-4 py-3 font-semibold">Tarehe</th>
                  {canManage && (
                    <th className="px-4 py-3 text-right font-semibold">
                      Vitendo
                    </th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y">
                {filteredExams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {exam.name}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {exam.class_name}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {exam.academic_year}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {exam.term || "â€”"}
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {exam.exam_date || "Haijawekwa"}
                    </td>

                    {canManage && (
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(exam)}
                            className="rounded-md border border-blue-200 px-3 py-1.5 text-blue-700 hover:bg-blue-50"
                          >
                            Badilisha
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(exam)}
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
