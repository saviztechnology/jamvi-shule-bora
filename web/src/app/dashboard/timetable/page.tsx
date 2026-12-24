
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type SchoolClass = {
  id: string;
  name: string;
  room: string | null;
};

type SchoolSubject = {
  id: string;
  name: string;
  code: string | null;
};

type Teacher = {
  id: string;
  full_name: string;
};

type TimetableRecord = {
  id: string;
  school_id: string;
  class_id: string;
  subject_id: string;
  teacher_id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  room: string | null;
};

type TimetableItem = TimetableRecord & {
  class_name: string;
  subject_name: string;
  teacher_name: string;
};

type TimetableForm = {
  class_id: string;
  subject_id: string;
  teacher_id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  room: string;
};

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const EMPTY_FORM: TimetableForm = {
  class_id: "",
  subject_id: "",
  teacher_id: "",
  day_of_week: "Monday",
  start_time: "08:00",
  end_time: "09:00",
  room: "",
};

const dayLabels: Record<string, string> = {
  Monday: "Jumatatu",
  Tuesday: "Jumanne",
  Wednesday: "Jumatano",
  Thursday: "Alhamisi",
  Friday: "Ijumaa",
  Saturday: "Jumamosi",
};

function formatTime(value: string) {
  return value?.slice(0, 5) ?? "";
}

export default function TimetablePage() {
  const supabase = useMemo(() => createClient(), []);

  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<SchoolSubject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [timetable, setTimetable] = useState<TimetableItem[]>([]);

  const [form, setForm] = useState<TimetableForm>({ ...EMPTY_FORM });
  const [editing, setEditing] = useState<TimetableItem | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [selectedDay, setSelectedDay] = useState("All");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const canManage = userRole === "academic_master";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Hujaingia kwenye akaunti. Tafadhali ingia tena.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        setError("Imeshindikana kupata taarifa za akaunti yako.");
        return;
      }

      const currentSchoolId = profile.school_id as string | null;
      const currentRole = String(profile.role ?? "").toLowerCase().trim();

      setUserRole(currentRole);
      setSchoolId(currentSchoolId);

      if (!currentSchoolId) {
        setError("Akaunti hii haijaunganishwa na shule.");
        return;
      }

      const allowedRoles = [
        "academic_master",
        "teacher",
        "director",
        "school director",
        "admin",
        "school administrator",
      ];

      if (!allowedRoles.includes(currentRole)) {
        setError("Huna ruhusa ya kuona ratiba ya shule.");
        return;
      }

      const [
        classResult,
        subjectResult,
        teacherResult,
        timetableResult,
      ] = await Promise.all([
        supabase
          .from("classes")
          .select("id, name, room")
          .eq("school_id", currentSchoolId)
          .order("name"),

        supabase
          .from("school_subjects")
          .select("id, name, code")
          .eq("school_id", currentSchoolId)
          .order("name"),

        supabase
          .from("profiles")
          .select("id, full_name")
          .eq("school_id", currentSchoolId)
          .eq("role", "teacher")
          .order("full_name"),

        supabase
          .from("school_timetable")
          .select(
            "id, school_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room"
          )
          .eq("school_id", currentSchoolId),
      ]);

      if (classResult.error) {
        throw new Error(
          `Imeshindikana kusoma madarasa: ${classResult.error.message}`
        );
      }

      if (subjectResult.error) {
        throw new Error(
          `Imeshindikana kusoma masomo: ${subjectResult.error.message}`
        );
      }

      if (teacherResult.error) {
        throw new Error(
          `Imeshindikana kusoma walimu: ${teacherResult.error.message}`
        );
      }

      if (timetableResult.error) {
        throw new Error(
          `Imeshindikana kusoma ratiba: ${timetableResult.error.message}`
        );
      }

      const classRows = (classResult.data ?? []) as SchoolClass[];
      const subjectRows = (subjectResult.data ?? []) as SchoolSubject[];
      const teacherRows = (teacherResult.data ?? []) as Teacher[];
      const timetableRows =
        (timetableResult.data ?? []) as TimetableRecord[];

      setClasses(classRows);
      setSubjects(subjectRows);
      setTeachers(teacherRows);

      const classMap = new Map(
        classRows.map((item) => [item.id, item.name])
      );

      const subjectMap = new Map(
        subjectRows.map((item) => [item.id, item.name])
      );

      const teacherMap = new Map(
        teacherRows.map((item) => [item.id, item.full_name])
      );

      const mapped: TimetableItem[] = timetableRows.map((item) => ({
        ...item,
        class_name: classMap.get(item.class_id) ?? "Darasa halijapatikana",
        subject_name:
          subjectMap.get(item.subject_id) ?? "Somo halijapatikana",
        teacher_name:
          teacherMap.get(item.teacher_id) ?? "Mwalimu hajapatikana",
      }));

      mapped.sort((a, b) => {
        const dayDifference =
          DAYS.indexOf(a.day_of_week) - DAYS.indexOf(b.day_of_week);

        if (dayDifference !== 0) return dayDifference;

        return a.start_time.localeCompare(b.start_time);
      });

      setTimetable(mapped);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Hitilafu imetokea wakati wa kusoma ratiba."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredTimetable = useMemo(() => {
    const term = search.trim().toLowerCase();

    return timetable.filter((item) => {
      const dayMatch =
        selectedDay === "All" || item.day_of_week === selectedDay;

      const searchMatch =
        !term ||
        item.class_name.toLowerCase().includes(term) ||
        item.subject_name.toLowerCase().includes(term) ||
        item.teacher_name.toLowerCase().includes(term) ||
        (item.room ?? "").toLowerCase().includes(term);

      return dayMatch && searchMatch;
    });
  }, [timetable, selectedDay, search]);

  const openAddForm = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setError("");
    setNotice("");
    setShowForm(true);
  };

  const openEditForm = (item: TimetableItem) => {
    if (!canManage) return;

    setEditing(item);
    setForm({
      class_id: item.class_id,
      subject_id: item.subject_id,
      teacher_id: item.teacher_id,
      day_of_week: item.day_of_week,
      start_time: formatTime(item.start_time),
      end_time: formatTime(item.end_time),
      room: item.room ?? "",
    });

    setError("");
    setNotice("");
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!canManage) {
      setError("Huna ruhusa ya kusimamia ratiba.");
      return;
    }

    if (!schoolId) {
      setError("Hakuna shule iliyochaguliwa.");
      return;
    }

    if (
      !form.class_id ||
      !form.subject_id ||
      !form.teacher_id ||
      !form.day_of_week ||
      !form.start_time ||
      !form.end_time
    ) {
      setError("Jaza taarifa zote zinazohitajika.");
      return;
    }

    if (form.end_time <= form.start_time) {
      setError("Muda wa kumaliza lazima uwe baada ya muda wa kuanza.");
      return;
    }

    const selectedClass = classes.find(
      (item) => item.id === form.class_id
    );

    const selectedSubject = subjects.find(
      (item) => item.id === form.subject_id
    );

    const selectedTeacher = teachers.find(
      (item) => item.id === form.teacher_id
    );

    if (!selectedClass || !selectedSubject || !selectedTeacher) {
      setError("Darasa, somo au mwalimu aliyechaguliwa si sahihi.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const { data: existingRows, error: existingError } = await supabase
        .from("school_timetable")
        .select(
          "id, class_id, teacher_id, day_of_week, start_time, end_time, room"
        )
        .eq("school_id", schoolId)
        .eq("day_of_week", form.day_of_week);

      if (existingError) {
        throw new Error(
          `Imeshindikana kukagua migongano: ${existingError.message}`
        );
      }

      const conflicts = (existingRows ?? []).filter((item) => {
        if (editing && item.id === editing.id) return false;

        const overlaps =
          form.start_time < formatTime(item.end_time) &&
          form.end_time > formatTime(item.start_time);

        if (!overlaps) return false;

        if (item.teacher_id === form.teacher_id) {
          return true;
        }

        if (item.class_id === form.class_id) {
          return true;
        }

        const sameRoom =
          form.room.trim() &&
          item.room &&
          form.room.trim().toLowerCase() === item.room.trim().toLowerCase();

        return Boolean(sameRoom);
      });

      if (conflicts.length > 0) {
        const conflict = conflicts[0];

        const reason =
          conflict.teacher_id === form.teacher_id
            ? "Mwalimu huyu tayari ana kipindi kingine katika muda huo."
            : conflict.class_id === form.class_id
              ? "Darasa hili tayari lina kipindi kingine katika muda huo."
              : "Chumba hiki tayari kimetumika katika muda huo.";

        setError(reason);
        return;
      }

      const payload = {
        school_id: schoolId,
        class_id: form.class_id,
        subject_id: form.subject_id,
        teacher_id: form.teacher_id,
        day_of_week: form.day_of_week,
        start_time: form.start_time,
        end_time: form.end_time,
        room: form.room.trim() || null,
      };

      const result = editing
        ? await supabase
            .from("school_timetable")
            .update(payload)
            .eq("id", editing.id)
            .eq("school_id", schoolId)
        : await supabase.from("school_timetable").insert(payload);

      if (result.error) {
        throw new Error(
          `Imeshindikana kuhifadhi ratiba: ${result.error.message}`
        );
      }

      setShowForm(false);
      setEditing(null);
      setForm({ ...EMPTY_FORM });

      setNotice(
        editing
          ? "Kipindi kimehaririwa kikamilifu."
          : "Kipindi kimeongezwa kwenye ratiba."
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Hitilafu imetokea wakati wa kuhifadhi."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: TimetableItem) => {
    if (!canManage || !schoolId) return;

    const confirmed = window.confirm(
      `Una uhakika unataka kufuta kipindi cha ${item.subject_name} - ${item.class_name}?`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    const { error: deleteError } = await supabase
      .from("school_timetable")
      .delete()
      .eq("id", item.id)
      .eq("school_id", schoolId);

    if (deleteError) {
      setError(`Imeshindikana kufuta kipindi: ${deleteError.message}`);
      return;
    }

    setNotice("Kipindi kimefutwa.");
    await loadData();
  };

  return (
    <div className="min-h-screen bg-[#f6f8f7] p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              School Timetable
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Ratiba nzima ya masomo ya shule.
              {canManage
                ? " Una ruhusa ya kusimamia vipindi."
                : " Una ruhusa ya kuona ratiba pekee."}
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => void loadData()}
              disabled={loading}
              className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Refresh
            </button>

            {canManage && (
              <button
                onClick={openAddForm}
                disabled={loading || !schoolId}
                className="rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                + Add Period
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {notice}
          </div>
        )}

        {!canManage && userRole === "teacher" && (
          <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Unaweza kuona ratiba nzima ya shule. Mabadiliko ya ratiba
            yanafanywa na Academic Master pekee.
          </div>
        )}

        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Periods</p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading ? "â€”" : timetable.length}
            </h2>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Classes Scheduled</p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading
                ? "â€”"
                : new Set(timetable.map((item) => item.class_id)).size}
            </h2>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Teachers Scheduled</p>
            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading
                ? "â€”"
                : new Set(timetable.map((item) => item.teacher_id)).size}
            </h2>
          </div>
        </div>

        <div className="mb-5 rounded-2xl bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
            <input
              type="text"
              placeholder="Search class, subject, teacher or room..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
            />

            <select
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="All">Siku zote</option>
              {DAYS.map((day) => (
                <option key={day} value={day}>
                  {dayLabels[day]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left">
              <thead className="border-b border-gray-100 bg-gray-50">
                <tr>
                  {[
                    "Day",
                    "Time",
                    "Class",
                    "Subject",
                    "Teacher",
                    "Room",
                    ...(canManage ? ["Actions"] : []),
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="px-5 py-4 text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredTimetable.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4 text-sm font-semibold text-gray-800">
                      {dayLabels[item.day_of_week] ?? item.day_of_week}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {formatTime(item.start_time)} -{" "}
                      {formatTime(item.end_time)}
                    </td>

                    <td className="px-5 py-4 text-sm font-semibold text-gray-900">
                      {item.class_name}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {item.subject_name}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {item.teacher_name}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {item.room || "â€”"}
                    </td>

                    {canManage && (
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => openEditForm(item)}
                            className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => void handleDelete(item)}
                            className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!loading && filteredTimetable.length === 0 && (
            <div className="p-10 text-center">
              <p className="font-semibold text-gray-700">
                Hakuna vipindi vilivyopatikana
              </p>
              <p className="mt-1 text-sm text-gray-500">
                {timetable.length === 0
                  ? "Bado hakuna ratiba iliyohifadhiwa kwenye shule hii."
                  : "Jaribu kubadilisha utafutaji au siku uliyochagua."}
              </p>
            </div>
          )}

          {loading && (
            <p className="p-8 text-center text-sm text-gray-500">
              Inapakia ratiba kutoka Supabase...
            </p>
          )}
        </div>
      </div>

      {showForm && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {editing ? "Edit Timetable Period" : "Add Timetable Period"}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Chagua darasa, somo, mwalimu na muda wa kipindi.
                </p>
              </div>

              <button
                onClick={() => setShowForm(false)}
                disabled={saving}
                className="text-2xl leading-none text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                Ã—
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Class
                </label>
                <select
                  value={form.class_id}
                  onChange={(e) =>
                    setForm({ ...form, class_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                >
                  <option value="">-- Select class --</option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Subject
                </label>
                <select
                  value={form.subject_id}
                  onChange={(e) =>
                    setForm({ ...form, subject_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                >
                  <option value="">-- Select subject --</option>
                  {subjects.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.code ? ` (${item.code})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Teacher
                </label>
                <select
                  value={form.teacher_id}
                  onChange={(e) =>
                    setForm({ ...form, teacher_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                >
                  <option value="">-- Select teacher --</option>
                  {teachers.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Day
                </label>
                <select
                  value={form.day_of_week}
                  onChange={(e) =>
                    setForm({ ...form, day_of_week: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                >
                  {DAYS.map((day) => (
                    <option key={day} value={day}>
                      {dayLabels[day]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={form.start_time}
                    onChange={(e) =>
                      setForm({ ...form, start_time: e.target.value })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={form.end_time}
                    onChange={(e) =>
                      setForm({ ...form, end_time: e.target.value })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Room (Optional)
                </label>
                <input
                  value={form.room}
                  onChange={(e) =>
                    setForm({ ...form, room: e.target.value })
                  }
                  placeholder="e.g. Room A1"
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm"
                />
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setShowForm(false)}
                disabled={saving}
                className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700"
              >
                Cancel
              </button>

              <button
                onClick={() => void handleSave()}
                disabled={
                  saving ||
                  classes.length === 0 ||
                  subjects.length === 0 ||
                  teachers.length === 0
                }
                className="flex-1 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editing
                    ? "Update Period"
                    : "Save Period"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
