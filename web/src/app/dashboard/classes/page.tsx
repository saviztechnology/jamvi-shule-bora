"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type ClassStatus = "Active" | "Inactive";

type Teacher = {
  id: string;
  full_name: string;
};

type SchoolClass = {
  id: string;
  school_id: string;
  name: string;
  teacherId: string | null;
  classTeacher: string;
  students: number;
  capacity: number;
  academicYear: string;
  status: ClassStatus;
  room: string;
};

type ClassForm = {
  name: string;
  teacherId: string;
  capacity: string;
  academicYear: string;
  status: ClassStatus;
  room: string;
};

const emptyForm: ClassForm = {
  name: "",
  teacherId: "",
  capacity: "45",
  academicYear: "2026",
  status: "Active",
  room: "",
};

export default function ClassesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedClass, setSelectedClass] = useState<SchoolClass | null>(null);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newClass, setNewClass] = useState<ClassForm>({ ...emptyForm });

  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isTeacher = userRole === "teacher";

  const canManageClasses =
  userRole === "owner" ||
  userRole === "admin" ||
  userRole === "director" ||
  userRole === "academic_master";

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setClasses([]);
        setTeachers([]);
        setSchoolId(null);
        setUserRole(null);
        setSelectedClass(null);
        setError("Hujaingia kwenye akaunti. Tafadhali ingia tena.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        setClasses([]);
        setTeachers([]);
        setSchoolId(null);
        setUserRole(null);
        setSelectedClass(null);
        setError("Imeshindikana kupata taarifa za akaunti yako.");
        return;
      }

      setUserRole(profile.role);

      if (!profile.school_id) {
        setClasses([]);
        setTeachers([]);
        setSchoolId(null);
        setSelectedClass(null);

        setError(
          profile.role === "owner"
            ? "Akaunti ya owner haina shule iliyochaguliwa. Chagua shule kabla ya kusimamia madarasa."
            : "Akaunti hii haijaunganishwa na shule. Wasiliana na msimamizi."
        );

        return;
      }

      const currentSchoolId = profile.school_id as string;

      setSchoolId(currentSchoolId);

      // Mwalimu anaomba madarasa aliyopangiwa tu.
      // Roles nyingine zinaendelea kutumia ruhusa zao za RLS.
      let classesQuery = supabase
        .from("classes")
        .select(
          "id, school_id, name, class_teacher, teacher_id, capacity, academic_year, status, room"
        )
        .eq("school_id", currentSchoolId);

      if (profile.role === "teacher") {
        classesQuery = classesQuery.eq("teacher_id", user.id);
      }

      const classRequest = classesQuery.order("name");

      // Mwalimu hahitaji orodha ya walimu wengine.
      const teacherRequest =
        profile.role === "teacher"
          ? Promise.resolve({
              data: [] as Teacher[],
              error: null,
            })
          : supabase
              .from("profiles")
              .select("id, full_name")
              .eq("school_id", currentSchoolId)
              .eq("role", "teacher")
              .order("full_name");

      const [classResult, studentResult, teacherResult] =
        await Promise.all([
          classRequest,

          supabase
            .from("students")
            .select("id, class_name")
            .eq("school_id", currentSchoolId),

          teacherRequest,
        ]);

      if (classResult.error) {
        setClasses([]);
        setSelectedClass(null);
        setError(
          `Imeshindikana kusoma madarasa: ${classResult.error.message}`
        );
        return;
      }

      if (teacherResult.error) {
        setClasses([]);
        setTeachers([]);
        setError(
          `Imeshindikana kusoma walimu: ${teacherResult.error.message}`
        );
        return;
      }

      const teacherRows: Teacher[] = teacherResult.data ?? [];

      setTeachers(teacherRows);

      const studentRows = studentResult.data ?? [];
      const counts = new Map<string, number>();

      const normalizeClassName = (name: string) =>
        name.trim().toLowerCase();

      for (const student of studentRows) {
        if (student.class_name?.trim()) {
          const normalizedName = normalizeClassName(student.class_name);
          counts.set(
            normalizedName,
            (counts.get(normalizedName) ?? 0) + 1
          );
        }
      }

      const rows: SchoolClass[] = (classResult.data ?? []).map((item) => {
        const assignedTeacher = teacherRows.find(
          (teacher) => teacher.id === item.teacher_id
        );

        return {
          id: item.id,
          school_id: item.school_id,
          name: item.name,
          teacherId: item.teacher_id ?? null,
          classTeacher:
            assignedTeacher?.full_name ?? item.class_teacher ?? "",
          students: counts.get(normalizeClassName(item.name)) ?? 0,
          capacity: Number(item.capacity) || 0,
          academicYear: item.academic_year ?? "",
          status: item.status as ClassStatus,
          room: item.room ?? "",
        };
      });

      setClasses(rows);

      // Ondoa darasa lililochaguliwa ikiwa halipo tena kwenye orodha.
      setSelectedClass((current) => {
        if (!current) return null;

        return rows.find((item) => item.id === current.id) ?? null;
      });

      if (studentResult.error) {
        setNotice(
          "Madarasa yamepatikana, lakini hesabu za wanafunzi hazijapatikana. Kagua ruhusa za kusoma public.students."
        );
      }
    } catch {
      setError(
        "Hitilafu imetokea wakati wa kuwasiliana na Supabase."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredClasses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return classes.filter((item) => {
      const searchMatch =
        item.name.toLowerCase().includes(term) ||
        item.classTeacher.toLowerCase().includes(term) ||
        item.room.toLowerCase().includes(term);

      const statusMatch =
        statusFilter === "All" || item.status === statusFilter;

      return searchMatch && statusMatch;
    });
  }, [classes, search, statusFilter]);

  const totalStudents = classes.reduce(
    (sum, item) => sum + item.students,
    0
  );

  const totalCapacity = classes.reduce(
    (sum, item) => sum + item.capacity,
    0
  );

  const activeClasses = classes.filter(
    (item) => item.status === "Active"
  ).length;

  const availableSpaces = totalCapacity - totalStudents;

  const openAddModal = () => {
    if (!canManageClasses) return;

    setEditingClass(null);
    setNewClass({ ...emptyForm });
    setError("");
    setNotice("");
    setShowAddModal(true);
  };

  const openEditModal = (item: SchoolClass) => {
    if (!canManageClasses) return;

    setEditingClass(item);

    setNewClass({
      name: item.name,
      teacherId: item.teacherId ?? "",
      capacity: String(item.capacity),
      academicYear: item.academicYear,
      status: item.status,
      room: item.room,
    });

    setSelectedClass(null);
    setError("");
    setNotice("");
    setShowAddModal(true);
  };

  const handleSaveClass = async () => {
    // Ukaguzi huu unazuia mwalimu kutumia fomu hii ya kuhariri.
    if (!canManageClasses) {
      setError("Huna ruhusa ya kuongeza au kuhariri madarasa.");
      return;
    }

    if (!schoolId) {
      setError("Hakuna shule iliyochaguliwa.");
      return;
    }

    const capacity = Number(newClass.capacity);

    const selectedTeacher = teachers.find(
      (teacher) => teacher.id === newClass.teacherId
    );

    if (
      !newClass.name.trim() ||
      !newClass.room.trim() ||
      !newClass.academicYear.trim() ||
      !Number.isInteger(capacity) ||
      capacity < 0
    ) {
      setError(
        "Jaza jina la darasa, chumba na mwaka wa masomo. Capacity iwe namba kamili isiyo hasi."
      );
      return;
    }

    if (!selectedTeacher) {
      setError(
        "Chagua mwalimu kutoka kwenye orodha ya walimu wa shule hii."
      );
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    const payload = {
      name: newClass.name.trim(),
      teacher_id: selectedTeacher.id,
      class_teacher: selectedTeacher.full_name,
      capacity,
      academic_year: newClass.academicYear.trim(),
      status: newClass.status,
      room: newClass.room.trim(),
    };

    try {
      const result = editingClass
        ? await supabase
            .from("classes")
            .update(payload)
            .eq("id", editingClass.id)
            .eq("school_id", schoolId)
        : await supabase.from("classes").insert({
            ...payload,
            school_id: schoolId,
          });

      if (result.error) {
        setError(
          result.error.code === "23505"
            ? "Darasa lenye jina hilo na mwaka huo tayari lipo."
            : `Imeshindikana kuhifadhi darasa: ${result.error.message}`
        );
        return;
      }

      setShowAddModal(false);
      setEditingClass(null);
      setNewClass({ ...emptyForm });

      setNotice(
        editingClass
          ? "Darasa na mwalimu wake vimehifadhiwa."
          : "Darasa na mwalimu wake vimeongezwa."
      );

      await loadData();
    } catch {
      setError(
        "Hitilafu imetokea wakati wa kuhifadhi darasa."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClass = async (item: SchoolClass) => {
    if (!canManageClasses) {
      setError("Huna ruhusa ya kufuta darasa.");
      return;
    }

    if (!schoolId) {
      setError("Hakuna shule iliyochaguliwa.");
      return;
    }

    const confirmed = window.confirm(
      `Una uhakika unataka kufuta darasa "${item.name}" (${item.academicYear})?`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    const { error: deleteError } = await supabase
      .from("classes")
      .delete()
      .eq("id", item.id)
      .eq("school_id", schoolId);

    if (deleteError) {
      setError(
        `Imeshindikana kufuta darasa: ${deleteError.message}`
      );
      return;
    }

    setSelectedClass(null);
    setNotice("Darasa limefutwa.");

    await loadData();
  };

  return (
    <div className="min-h-screen bg-[#f6f8f7] p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Classes Management
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              {isTeacher
                ? "View the classes assigned to you."
                : "Manage school classes, assigned teachers, students and capacity."}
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

            {canManageClasses && (
              <button
                onClick={openAddModal}
                disabled={!schoolId || loading}
                className="rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                + Add Class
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

        {isTeacher && (
          <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
            Unaweza kuona madarasa uliyopangiwa na taarifa zake.
            Mabadiliko ya darasa na idadi ya wanafunzi husimamiwa na
            Director au msimamizi mwenye ruhusa.
          </div>
        )}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Classes</p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading ? "â€”" : classes.length}
            </h2>

            <p className="mt-1 text-xs text-green-600">
              {activeClasses} active classes
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Students</p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading ? "â€”" : totalStudents}
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              {isTeacher
                ? "Students in your assigned classes"
                : "Across all classes"}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Total Capacity</p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading ? "â€”" : totalCapacity}
            </h2>

            <p className="mt-1 text-xs text-gray-500">
              Maximum student capacity
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Available Spaces</p>

            <h2 className="mt-2 text-3xl font-bold text-gray-900">
              {loading ? "â€”" : availableSpaces}
            </h2>

            <p className="mt-1 text-xs text-green-600">
              Remaining capacity
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-2xl bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
            <input
              type="text"
              placeholder="Search class, teacher or room..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead className="border-b border-gray-100 bg-gray-50">
                <tr>
                  {[
                    "Class",
                    "Class Teacher",
                    "Students",
                    "Capacity",
                    "Academic Year",
                    "Status",
                    "Action",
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
                {filteredClasses.map((item) => {
                  const percentage =
                    item.capacity > 0
                      ? Math.round(
                          (item.students / item.capacity) * 100
                        )
                      : 0;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-gray-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">
                          {item.name}
                        </p>

                        <p className="text-xs text-gray-500">
                          {item.room}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-700">
                        {item.classTeacher || (
                          <span className="text-amber-700">
                            Hajapangiwa
                          </span>
                        )}

                        {item.teacherId && (
                          <p className="mt-1 text-xs text-gray-400">
                            ID: {item.teacherId}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-gray-900">
                          {item.students}
                        </p>

                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-gray-200">
                          <div
                            className="h-full rounded-full bg-green-500"
                            style={{
                              width: `${Math.min(percentage, 100)}%`,
                            }}
                          />
                        </div>
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-700">
                        {item.capacity}
                      </td>

                      <td className="px-5 py-4 text-sm text-gray-700">
                        {item.academicYear}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            item.status === "Active"
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setSelectedClass(item)}
                            className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            View
                          </button>

                          {canManageClasses && (
                            <>
                              <button
                                onClick={() => openEditModal(item)}
                                className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                              >
                                Edit
                              </button>

                              <button
                                onClick={() =>
                                  void handleDeleteClass(item)
                                }
                                className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!loading && filteredClasses.length === 0 && (
            <div className="p-10 text-center">
              <p className="font-semibold text-gray-700">
                No classes found
              </p>

              <p className="mt-1 text-sm text-gray-500">
                {classes.length === 0
                  ? isTeacher
                    ? "Bado hujapangiwa darasa lolote. Wasiliana na Director."
                    : "Hakuna madarasa yaliyohifadhiwa kwenye shule hii."
                  : "Jaribu utafutaji au kichujio kingine."}
              </p>
            </div>
          )}

          {loading && (
            <p className="p-8 text-center text-sm text-gray-500">
              Inapakia taarifa kutoka Supabase...
            </p>
          )}
        </div>

        {!loading &&
          canManageClasses &&
          teachers.length === 0 &&
          schoolId && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Hakuna akaunti zenye role ya teacher kwenye shule hii.
              Hakikisha akaunti za walimu zipo kwenye profiles za shule
              hii na role yake ni teacher.
            </div>
          )}
      </div>

      {selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {selectedClass.name}
                </h2>

                <p className="text-sm text-gray-500">
                  Class details
                </p>
              </div>

              <button
                onClick={() => setSelectedClass(null)}
                className="text-2xl leading-none text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                Ã—
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                [
                  "Class Teacher",
                  selectedClass.classTeacher || "Hajapangiwa",
                ],
                [
                  "Teacher ID",
                  selectedClass.teacherId ?? "Hajapangiwa",
                ],
                ["Room", selectedClass.room],
                ["Students", String(selectedClass.students)],
                ["Capacity", String(selectedClass.capacity)],
                ["Academic Year", selectedClass.academicYear],
                ["Status", selectedClass.status],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-xl bg-gray-50 p-4"
                >
                  <p className="text-xs text-gray-500">{label}</p>

                  <p className="mt-1 break-words font-semibold text-gray-900">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex gap-3">
              {canManageClasses && (
                <button
                  onClick={() => openEditModal(selectedClass)}
                  className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Edit Class
                </button>
              )}

              <button
                onClick={() => setSelectedClass(null)}
                className="flex-1 rounded-xl bg-gray-900 px-4 py-3 text-sm font-semibold text-white hover:bg-gray-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && canManageClasses && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {editingClass ? "Edit Class" : "Add New Class"}
                </h2>

                <p className="text-sm text-gray-500">
                  {editingClass
                    ? "Update class information and assigned teacher."
                    : "Create a new school class and assign its teacher."}
                </p>
              </div>

              <button
                onClick={() => setShowAddModal(false)}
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
                  Class Name
                </label>

                <input
                  value={newClass.name}
                  onChange={(e) =>
                    setNewClass({
                      ...newClass,
                      name: e.target.value,
                    })
                  }
                  placeholder="e.g. Form 5"
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Assign Teacher
                </label>

                <select
                  value={newClass.teacherId}
                  onChange={(e) =>
                    setNewClass({
                      ...newClass,
                      teacherId: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
                >
                  <option value="">-- Select teacher --</option>

                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.full_name}
                    </option>
                  ))}
                </select>

                <p className="mt-1 text-xs text-gray-500">
                  Orodha hii inatoka Supabase profiles kwa shule hii pekee.
                </p>

                {teachers.length === 0 && (
                  <p className="mt-1 text-sm text-amber-700">
                    Hakuna walimu waliopatikana. Hakikisha akaunti za
                    walimu zipo kwenye profiles na role yake ni teacher.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Capacity
                  </label>

                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newClass.capacity}
                    onChange={(e) =>
                      setNewClass({
                        ...newClass,
                        capacity: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Academic Year
                  </label>

                  <input
                    type="number"
                    value={newClass.academicYear}
                    onChange={(e) =>
                      setNewClass({
                        ...newClass,
                        academicYear: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Classroom / Room
                </label>

                <input
                  value={newClass.room}
                  onChange={(e) =>
                    setNewClass({
                      ...newClass,
                      room: e.target.value,
                    })
                  }
                  placeholder="e.g. Block A - Room 3"
                  className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
                />
              </div>

              {editingClass && (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Status
                  </label>

                  <select
                    value={newClass.status}
                    onChange={(e) =>
                      setNewClass({
                        ...newClass,
                        status: e.target.value as ClassStatus,
                      })
                    }
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-green-500"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              )}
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
                onClick={() => setShowAddModal(false)}
                disabled={saving}
                className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                onClick={() => void handleSaveClass()}
                disabled={saving || teachers.length === 0}
                className="flex-1 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingClass
                    ? "Update Class"
                    : "Save Class"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
