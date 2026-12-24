
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

type AttendanceStatus = "present" | "absent" | "late";

type Student = {
  id: string;
  admission_number: string;
  full_name: string;
  class_name: string;
};

type AttendanceRecord = {
  id: string;
  student_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  remarks: string | null;
};

type AttendanceDraft = {
  status: string;
  remarks: string;
};

const VALID_STATUSES: AttendanceStatus[] = [
  "present",
  "absent",
  "late",
];

function getLocalDate() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function AttendancePage() {
  const supabase = createClient();
  const { t } = useLanguage();

  const [schoolId, setSchoolId] = useState("");
  const [role, setRole] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");

  const [students, setStudents] = useState<Student[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraft>>({});

  const [selectedDate, setSelectedDate] = useState(getLocalDate);
  const [selectedClass, setSelectedClass] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const isTeacher = role === "teacher";
  const isAcademicMaster = role === "academic_master";
  const canManageAttendance = isTeacher;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        setError(
          t(
            "Tafadhali ingia kwenye mfumo kwanza.",
            "Please sign in first."
          )
        );
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        setError(
          t(
            "Akaunti hii haijahusishwa na shule.",
            "This account is not linked to a school."
          )
        );
        return;
      }

      const userRole = String(profile.role ?? "");

      if (
        ![
          "director",
          "admin",
          "teacher",
          "parent",
          "academic_master",
        ].includes(userRole)
      ) {
        setError(
          t(
            "Huna ruhusa ya kufungua ukurasa wa mahudhurio.",
            "You do not have permission to access attendance."
          )
        );
        return;
      }

      setSchoolId(profile.school_id);
      setRole(userRole);
      setCurrentUserId(user.id);

      let assignedClassNames: string[] | null = null;
      let parentStudentIds: string[] | null = null;

      // Parents can access only students linked to their own account.
      if (userRole === "parent") {
        const { data: links, error: linksError } = await supabase
          .from("parent_students")
          .select("student_id")
          .eq("parent_id", user.id)
          .eq("school_id", profile.school_id);

        if (linksError) throw linksError;

        parentStudentIds = [
          ...new Set((links ?? []).map((link) => link.student_id)),
        ];

        if (parentStudentIds.length === 0) {
          setStudents([]);
          setRecords([]);
          setDrafts({});
          return;
        }
      }

      // Teachers can access only classes assigned to their profile ID.
      if (userRole === "teacher") {
        const { data: assignedClasses, error: classesError } =
          await supabase
            .from("classes")
            .select("name")
            .eq("school_id", profile.school_id)
            .eq("teacher_id", user.id);

        if (classesError) throw classesError;

        assignedClassNames = [
          ...new Set(
            (assignedClasses ?? [])
              .map((item) => item.name)
              .filter(
                (name): name is string =>
                  typeof name === "string" && name.trim().length > 0
              )
          ),
        ];
      }

      // Academic Master, Director and Admin can see all school students.
      let studentQuery = supabase
        .from("students")
        .select("id, admission_number, full_name, class_name")
        .eq("school_id", profile.school_id)
        .order("full_name");

      if (assignedClassNames !== null) {
        if (assignedClassNames.length === 0) {
          setStudents([]);
          setRecords([]);
          setDrafts({});
          return;
        }

        studentQuery = studentQuery.in("class_name", assignedClassNames);
      }

      if (parentStudentIds !== null) {
        studentQuery = studentQuery.in("id", parentStudentIds);
      }

      const { data: studentRows, error: studentsError } =
        await studentQuery;

      if (studentsError) throw studentsError;

      const studentList = (studentRows ?? []) as Student[];
      setStudents(studentList);

      const { data: attendanceRows, error: attendanceError } =
        await supabase
          .from("attendance")
          .select("id, student_id, attendance_date, status, remarks")
          .eq("school_id", profile.school_id)
          .eq("attendance_date", selectedDate);

      if (attendanceError) throw attendanceError;

      const studentIds = new Set(studentList.map((student) => student.id));

      // Keep only records belonging to the students loaded for this user.
      const attendanceList = (
        (attendanceRows ?? []) as AttendanceRecord[]
      ).filter((record) => studentIds.has(record.student_id));

      setRecords(attendanceList);

      const nextDrafts: Record<string, AttendanceDraft> = {};

      studentList.forEach((student) => {
        const record = attendanceList.find(
          (item) => item.student_id === student.id
        );

        nextDrafts[student.id] = {
          status: record?.status ?? "",
          remarks: record?.remarks ?? "",
        };
      });

      setDrafts(nextDrafts);
    } catch (err) {
      console.error("Attendance loading failed:", err);
      setError(
        t(
          "Imeshindikana kupakia mahudhurio. Hakikisha ruhusa za Supabase na muunganisho viko sawa, kisha jaribu tena.",
          "Could not load attendance. Check the Supabase permissions and connection, then try again."
        )
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDate, supabase, t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const classes = useMemo(
    () =>
      [
        ...new Set(
          students
            .map((student) => student.class_name)
            .filter((name) => Boolean(name))
        ),
      ].sort(),
    [students]
  );

  const visibleStudents =
    selectedClass === "all"
      ? students
      : students.filter(
          (student) => student.class_name === selectedClass
        );

  const recordsByStudent = useMemo(() => {
    const result = new Map<string, AttendanceRecord>();

    records.forEach((record) => {
      result.set(record.student_id, record);
    });

    return result;
  }, [records]);

  const visibleStudentIds = new Set(
    visibleStudents.map((student) => student.id)
  );

  const visibleRecords = records.filter((record) =>
    visibleStudentIds.has(record.student_id)
  );

  const presentCount = visibleRecords.filter(
    (record) => record.status === "present"
  ).length;

  const absentCount = visibleRecords.filter(
    (record) => record.status === "absent"
  ).length;

  const lateCount = visibleRecords.filter(
    (record) => record.status === "late"
  ).length;

  const updateDraft = (
    studentId: string,
    field: keyof AttendanceDraft,
    value: string
  ) => {
    if (!canManageAttendance) return;

    setDrafts((current) => ({
      ...current,
      [studentId]: {
        status: current[studentId]?.status ?? "",
        remarks: current[studentId]?.remarks ?? "",
        [field]: value,
      },
    }));

    setError("");
    setMessage("");
  };

  const saveAttendance = async () => {
    setError("");
    setMessage("");

    if (!schoolId || !currentUserId || !canManageAttendance) {
      setError(
        t(
          "Huna ruhusa ya kurekodi au kurekebisha mahudhurio.",
          "You are not allowed to record or edit attendance."
        )
      );
      return;
    }

    if (visibleStudents.length === 0) {
      setError(
        t(
          "Hakuna wanafunzi wa kuhifadhi katika darasa hili.",
          "There are no students to save for this class."
        )
      );
      return;
    }

    const changes = visibleStudents
      .filter((student) =>
        VALID_STATUSES.includes(
          drafts[student.id]?.status as AttendanceStatus
        )
      )
      .filter((student) => {
        const draft = drafts[student.id];
        const existing = recordsByStudent.get(student.id);

        if (!existing) return true;

        return (
          existing.status !== draft.status ||
          (existing.remarks ?? "") !== draft.remarks.trim()
        );
      });

    if (changes.length === 0) {
      setError(
        t(
          "Hakuna mabadiliko mapya ya kuhifadhi. Chagua hali ya mahudhurio au badilisha rekodi iliyopo.",
          "There are no changes to save. Select an attendance status or change an existing record."
        )
      );
      return;
    }

    setSaving(true);

    try {
      let savedCount = 0;

      for (const student of changes) {
        const draft = drafts[student.id];
        const existing = recordsByStudent.get(student.id);

        const values = {
          status: draft.status as AttendanceStatus,
          remarks: draft.remarks.trim() || null,
          recorded_by: currentUserId,
        };

        if (existing) {
          const { error: updateError } = await supabase
            .from("attendance")
            .update(values)
            .eq("id", existing.id)
            .eq("school_id", schoolId)
            .eq("student_id", student.id)
            .eq("attendance_date", selectedDate);

          if (updateError) throw updateError;
        } else {
          const { error: insertError } = await supabase
            .from("attendance")
            .insert({
              school_id: schoolId,
              student_id: student.id,
              attendance_date: selectedDate,
              ...values,
            });

          if (insertError) throw insertError;
        }

        savedCount += 1;
      }

      setMessage(
        t(
          `Mabadiliko ya mahudhurio yamehifadhiwa kwa wanafunzi ${savedCount}.`,
          `Attendance changes saved for ${savedCount} student(s).`
        )
      );

      await loadData();
    } catch (err) {
      console.error("Attendance save failed:", err);

      setError(
        t(
          "Kuhifadhi kumeshindikana. Huenda ruhusa za RLS haziruhusu mabadiliko, au baadhi ya rekodi zimehifadhiwa kabla ya hitilafu. Bonyeza Onyesha upya kisha kagua rekodi.",
          "Saving failed. RLS permissions may be blocking the change, or some records may have saved before the error. Refresh and check the records."
        )
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-slate-600">
        {t("Inapakia mahudhurio...", "Loading attendance...")}
      </div>
    );
  }

  if (error && !schoolId) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {t("Mahudhurio ya Wanafunzi", "Student Attendance")}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {role === "parent"
            ? t(
                "Unaona mahudhurio ya mwanafunzi aliyeunganishwa na akaunti yako pekee. Huwezi kuhariri rekodi.",
                "You can view attendance only for the student linked to your account. You cannot edit records."
              )
            : isTeacher
              ? t(
                  "Rekodi na rekebisha mahudhurio ya madarasa uliyopangiwa.",
                  "Record and edit attendance for your assigned classes."
                )
              : isAcademicMaster
                ? t(
                    "Unaona mahudhurio ya wanafunzi wote wa shule yako. Una ruhusa ya kutazama tu.",
                    "You can view attendance for all students across your school. View only."
                  )
                : t(
                    "Angalia na rekodi mahudhurio ya wanafunzi wa shule yako.",
                    "View and record attendance for students in your school."
                  )}
        </p>

        {(isTeacher || role === "parent" || isAcademicMaster) && (
          <p className="mt-2 text-sm font-medium text-blue-700">
            {role === "parent"
              ? t("Akaunti: Mzazi â€” kutazama tu", "Account: Parent â€” view only")
              : isAcademicMaster
                ? t(
                    "Akaunti: Academic Master â€” kutazama tu",
                    "Account: Academic Master â€” view only"
                  )
                : t("Akaunti: Mwalimu", "Account: Teacher")}
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">
            {t("Wanafunzi", "Students")}
          </p>
          <p className="mt-2 text-3xl font-bold">
            {visibleStudents.length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">
            {t("Waliopo", "Present")}
          </p>
          <p className="mt-2 text-3xl font-bold text-green-700">
            {presentCount}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">
            {t("Wasiokuwepo", "Absent")}
          </p>
          <p className="mt-2 text-3xl font-bold text-red-600">
            {absentCount}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <p className="text-sm text-slate-500">
            {t("Waliochelewa", "Late")}
          </p>
          <p className="mt-2 text-3xl font-bold text-orange-600">
            {lateCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-white p-5">
        <div>
          <label className="mb-1 block text-sm font-medium">
            {t("Tarehe", "Date")}
          </label>

          <input
            type="date"
            value={selectedDate}
            onChange={(event) => {
              setSelectedDate(event.target.value);
              setMessage("");
              setError("");
            }}
            className="rounded-lg border border-slate-300 p-2"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            {t("Darasa", "Class")}
          </label>

          <select
            value={selectedClass}
            onChange={(event) => setSelectedClass(event.target.value)}
            className="rounded-lg border border-slate-300 p-2"
          >
            <option value="all">
              {t("Madarasa yote", "All classes")}
            </option>

            {classes.map((className) => (
              <option key={className} value={className}>
                {className}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-lg border border-slate-300 px-4 py-2 font-medium hover:bg-slate-50"
        >
          {t("Onyesha upya", "Refresh")}
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
          <div>
            <h2 className="font-semibold text-slate-900">
              {t("Orodha ya mahudhurio", "Attendance register")}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {t("Rekodi za tarehe", "Records for")} {selectedDate}
            </p>
          </div>

          {canManageAttendance && (
            <button
              type="button"
              onClick={() => void saveAttendance()}
              disabled={saving || visibleStudents.length === 0}
              className="rounded-lg bg-green-700 px-4 py-2 font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? t("Inahifadhi...", "Saving...")
                : t("Hifadhi mabadiliko", "Save changes")}
            </button>
          )}
        </div>

        {visibleStudents.length === 0 ? (
          <div className="p-6 text-slate-500">
            {role === "parent"
              ? t(
                  "Hakuna mwanafunzi aliyeunganishwa na akaunti yako.",
                  "No student is linked to your account."
                )
              : isTeacher
                ? t(
                    "Hujapangiwa darasa lenye wanafunzi. Hakikisha mwalimu amehusishwa na darasa kupitia teacher_id.",
                    "No students were found in your assigned classes. Make sure your profile is assigned to a class through teacher_id."
                  )
                : t(
                    "Hakuna wanafunzi waliopatikana katika shule hii.",
                    "No students were found for this school."
                  )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">
                    {t("Mwanafunzi", "Student")}
                  </th>
                  <th className="p-3">
                    {t("Namba ya usajili", "Admission No.")}
                  </th>
                  <th className="p-3">{t("Darasa", "Class")}</th>
                  <th className="p-3">{t("Hali", "Status")}</th>
                  <th className="p-3">{t("Maelezo", "Remarks")}</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {visibleStudents.map((student) => {
                  const draft = drafts[student.id] ?? {
                    status: "",
                    remarks: "",
                  };

                  const alreadyRecorded = recordsByStudent.has(student.id);

                  return (
                    <tr key={student.id}>
                      <td className="p-3 font-medium text-slate-900">
                        {student.full_name}
                      </td>

                      <td className="p-3">
                        {student.admission_number || "â€”"}
                      </td>

                      <td className="p-3">{student.class_name}</td>

                      <td className="p-3">
                        <select
                          value={draft.status}
                          onChange={(event) =>
                            updateDraft(
                              student.id,
                              "status",
                              event.target.value
                            )
                          }
                          disabled={!canManageAttendance}
                          className="w-full min-w-32 rounded-lg border border-slate-300 p-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
                        >
                          <option value="">
                            {t("Chagua hali", "Select status")}
                          </option>
                          <option value="present">
                            {t("Yupo", "Present")}
                          </option>
                          <option value="absent">
                            {t("Hayupo", "Absent")}
                          </option>
                          <option value="late">
                            {t("Amechelewa", "Late")}
                          </option>
                        </select>

                        {alreadyRecorded && (
                          <p className="mt-1 text-xs text-blue-700">
                            {t("Rekodi iliyopo", "Existing record")}
                          </p>
                        )}
                      </td>

                      <td className="p-3">
                        <input
                          type="text"
                          value={draft.remarks}
                          onChange={(event) =>
                            updateDraft(
                              student.id,
                              "remarks",
                              event.target.value
                            )
                          }
                          disabled={!canManageAttendance}
                          placeholder={t("Hiari", "Optional")}
                          className="w-full min-w-40 rounded-lg border border-slate-300 p-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-sm text-slate-500">
        {role === "parent" || isAcademicMaster
          ? t(
              "Ukurasa huu ni wa kutazama tu. Huwezi kurekodi au kubadilisha mahudhurio.",
              "This page is view-only. You cannot record or change attendance."
            )
          : t(
              "Unaweza kubadilisha hali na maelezo ya rekodi iliyopo. Ruhusa za Supabase ndizo zinazodhibiti rekodi unazoweza kuona na kubadilisha.",
              "You can change the status and remarks of an existing record. Supabase permissions control which records you can see and edit."
            )}
      </p>
    </div>
  );
}

