
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type TeacherClass = {
  id: string;
  name: string;
  class_teacher: string | null;
  academic_year: number | null;
  status: string | null;
  room: string | null;
};

type Student = {
  id: string;
  full_name: string;
  class_name: string;
};

type AttendanceRecord = {
  student_id: string;
  attendance_date: string;
  status: string;
};

type ExamRecord = {
  id: string;
  name: string;
  class_name: string;
  exam_date: string | null;
  term: string | null;
};

type ResultRecord = {
  exam_id: string;
  student_id: string;
  subject_id: string;
  marks: number;
};

type SubjectRecord = {
  id: string;
  name: string;
};

type TimetableRecord = {
  id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  room: string | null;
  class_name: string;
  subject_name: string;
  teacher_name: string;
};

type AnnouncementRecord = {
  id: string;
  title: string;
  message: string;
  audience: string;
  created_at: string;
};

type RelatedName = { name: string } | { name: string }[] | null;

function getRelatedName(value: RelatedName): string {
  if (Array.isArray(value)) {
    return value[0]?.name ?? "";
  }

  return value?.name ?? "";
}

const WEEK_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

function formatDay(day: string, t: (sw: string, en: string) => string) {
  const normalized = day.toLowerCase().trim();

  const days: Record<string, [string, string]> = {
    monday: ["Jumatatu", "Monday"],
    tuesday: ["Jumanne", "Tuesday"],
    wednesday: ["Jumatano", "Wednesday"],
    thursday: ["Alhamisi", "Thursday"],
    friday: ["Ijumaa", "Friday"],
    saturday: ["Jumamosi", "Saturday"],
    sunday: ["Jumapili", "Sunday"],
  };

  const translated = days[normalized];

  return translated ? t(translated[0], translated[1]) : day;
}

export default function TeacherDashboard() {
  const { t } = useLanguage();

  const [teacherName, setTeacherName] = useState("");
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [exams, setExams] = useState<ExamRecord[]>([]);
  const [results, setResults] = useState<ResultRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [timetable, setTimetable] = useState<TimetableRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadTeacherDashboard() {
      setLoading(true);
      setError("");

      try {
        const supabase = createClient();

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error(
            t("Tafadhali ingia tena kwenye mfumo.", "Please sign in again.")
          );
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name, school_id, role")
          .eq("id", user.id)
          .single();

        if (profileError) throw profileError;

        if (profile?.role !== "teacher" || !profile.school_id) {
          throw new Error(
            t(
              "Akaunti hii haijatambuliwa kama mwalimu wa shule.",
              "This account is not configured as a school teacher."
            )
          );
        }

        const { data: classRows, error: classError } = await supabase
          .from("classes")
          .select("id, name, class_teacher, academic_year, status, room")
          .eq("school_id", profile.school_id)
          .eq("teacher_id", user.id)
          .order("name");

        if (classError) throw classError;

        const assignedClasses: TeacherClass[] = (classRows ?? []).map(
          (item) => ({
            id: String(item.id),
            name: item.name ?? "",
            class_teacher: item.class_teacher ?? null,
            academic_year:
              item.academic_year == null
                ? null
                : Number(item.academic_year),
            status: item.status ?? null,
            room: item.room ?? null,
          })
        );

        if (cancelled) return;

        setTeacherName(profile.full_name ?? "");
        setClasses(assignedClasses);

        // Ratiba ya shule nzima: hakuna filter ya teacher_id.
        const [timetableResult, announcementsResult] = await Promise.all([
          supabase
            .from("school_timetable")
            .select(`
              id,
              teacher_id,
              day_of_week,
              start_time,
              end_time,
              room,
              class:classes(name),
              subject:school_subjects(name)
            `)
            .eq("school_id", profile.school_id)
            .order("day_of_week")
            .order("start_time"),

          supabase
            .from("school_announcements")
            .select("id, title, message, audience, created_at")
            .eq("school_id", profile.school_id)
            .in("audience", ["all", "teachers"])
            .order("created_at", { ascending: false }),
        ]);

        if (timetableResult.error) throw timetableResult.error;
        if (announcementsResult.error) throw announcementsResult.error;

        if (cancelled) return;

        // Pata majina ya walimu wote waliopangiwa vipindi.
        const timetableTeacherIds = [
          ...new Set(
            (timetableResult.data ?? []).map((item) =>
              String(item.teacher_id)
            )
          ),
        ];

        const { data: timetableTeachers, error: timetableTeachersError } =
          timetableTeacherIds.length > 0
            ? await supabase
                .from("profiles")
                .select("id, full_name")
                .eq("school_id", profile.school_id)
                .in("id", timetableTeacherIds)
            : { data: [], error: null };

        if (timetableTeachersError) throw timetableTeachersError;

        if (cancelled) return;

        const teacherNames = new Map(
          (timetableTeachers ?? []).map((teacher) => [
            String(teacher.id),
            teacher.full_name ?? "",
          ])
        );

        setTimetable(
          (timetableResult.data ?? []).map((item) => ({
            id: String(item.id),
            day_of_week: item.day_of_week,
            start_time: item.start_time,
            end_time: item.end_time,
            room: item.room,
            class_name: getRelatedName(item.class),
            subject_name: getRelatedName(item.subject),
            teacher_name:
              teacherNames.get(String(item.teacher_id)) ?? "",
          }))
        );

        setAnnouncements(announcementsResult.data ?? []);

        if (assignedClasses.length === 0) {
          setStudents([]);
          setAttendance([]);
          setExams([]);
          setResults([]);
          setSubjects([]);
          return;
        }

        const classNames = [
          ...new Set(
            assignedClasses.map((item) => item.name.trim()).filter(Boolean)
          ),
        ];

        const { data: studentRows, error: studentError } = await supabase
          .from("students")
          .select("id, full_name, class_name")
          .eq("school_id", profile.school_id)
          .in("class_name", classNames)
          .order("full_name");

        if (studentError) throw studentError;

        const assignedStudents: Student[] = (studentRows ?? []).map(
          (item) => ({
            id: String(item.id),
            full_name: item.full_name ?? "",
            class_name: item.class_name ?? "",
          })
        );

        if (cancelled) return;
        setStudents(assignedStudents);

        const studentIds = assignedStudents.map((item) => item.id);

        const { data: examRows, error: examError } = await supabase
          .from("exams")
          .select("id, name, class_name, exam_date, term")
          .eq("school_id", profile.school_id)
          .in("class_name", classNames)
          .order("exam_date", { ascending: false });

        if (examError) throw examError;

        const assignedExams: ExamRecord[] = (examRows ?? []).map((item) => ({
          id: String(item.id),
          name: item.name ?? "",
          class_name: item.class_name ?? "",
          exam_date: item.exam_date ?? null,
          term: item.term ?? null,
        }));

        if (cancelled) return;
        setExams(assignedExams);

        const examIds = assignedExams.map((item) => item.id);

        const attendancePromise =
          studentIds.length > 0
            ? supabase
                .from("attendance")
                .select("student_id, attendance_date, status")
                .eq("school_id", profile.school_id)
                .in("student_id", studentIds)
                .order("attendance_date", { ascending: false })
                .limit(5000)
            : Promise.resolve({ data: [], error: null });

        const resultsPromise =
          studentIds.length > 0 && examIds.length > 0
            ? supabase
                .from("exam_results")
                .select("exam_id, student_id, subject_id, marks")
                .eq("school_id", profile.school_id)
                .in("student_id", studentIds)
                .in("exam_id", examIds)
                .limit(5000)
            : Promise.resolve({ data: [], error: null });

        const subjectsPromise = supabase
          .from("school_subjects")
          .select("id, name")
          .eq("school_id", profile.school_id);

        const [attendanceResponse, resultsResponse, subjectsResponse] =
          await Promise.all([
            attendancePromise,
            resultsPromise,
            subjectsPromise,
          ]);

        if (attendanceResponse.error) throw attendanceResponse.error;
        if (resultsResponse.error) throw resultsResponse.error;
        if (subjectsResponse.error) throw subjectsResponse.error;

        if (cancelled) return;

        setAttendance(
          (attendanceResponse.data ?? []) as AttendanceRecord[]
        );

        setResults(
          (resultsResponse.data ?? []).map((item) => ({
            exam_id: String(item.exam_id),
            student_id: String(item.student_id),
            subject_id: String(item.subject_id),
            marks: Number(item.marks),
          }))
        );

        setSubjects(
          (subjectsResponse.data ?? []).map((item) => ({
            id: String(item.id),
            name: item.name ?? "",
          }))
        );
      } catch (err) {
        console.error("Teacher dashboard loading failed:", err);

        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : t(
                  "Imeshindwa kupakia dashboard ya mwalimu.",
                  "Could not load the teacher dashboard."
                )
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadTeacherDashboard();

    return () => {
      cancelled = true;
    };
  }, [t]);

  const studentCount = students.length;

  const activeClasses = classes.filter(
    (item) => item.status?.toLowerCase() === "active"
  ).length;

  const presentCount = attendance.filter((item) =>
    ["present", "present ", "po", "yupo"].includes(
      item.status.trim().toLowerCase()
    )
  ).length;

  const absentCount = attendance.filter((item) =>
    ["absent", "hayupo", "hakupo"].includes(
      item.status.trim().toLowerCase()
    )
  ).length;

  const lateCount = attendance.filter((item) =>
    ["late", "amechelewa", "chelewa"].includes(
      item.status.trim().toLowerCase()
    )
  ).length;

  const attendanceDates = [
    ...new Set(attendance.map((item) => item.attendance_date)),
  ]
    .sort()
    .slice(-7);

  const attendanceTrend = attendanceDates.map((date) => {
    const daily = attendance.filter((item) => item.attendance_date === date);

    const present = daily.filter((item) =>
      ["present", "present ", "po", "yupo"].includes(
        item.status.trim().toLowerCase()
      )
    ).length;

    return {
      date,
      total: daily.length,
      present,
      percentage: daily.length ? (present / daily.length) * 100 : 0,
    };
  });

  const examPerformance = exams
    .map((exam) => {
      const examResults = results.filter(
        (item) => item.exam_id === exam.id
      );

      const average = examResults.length
        ? examResults.reduce((sum, item) => sum + item.marks, 0) /
          examResults.length
        : null;

      return { ...exam, average, resultCount: examResults.length };
    })
    .filter((item) => item.resultCount > 0)
    .slice(0, 6)
    .reverse();

  const subjectNames = new Map(subjects.map((item) => [item.id, item.name]));

  const sortedTimetable = [...timetable].sort((a, b) => {
    const dayA = WEEK_DAYS.indexOf(a.day_of_week.toLowerCase().trim());
    const dayB = WEEK_DAYS.indexOf(b.day_of_week.toLowerCase().trim());

    return (
      (dayA === -1 ? 99 : dayA) - (dayB === -1 ? 99 : dayB) ||
      a.start_time.localeCompare(b.start_time)
    );
  });

  return (
    <main className="space-y-6">
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <p className="text-sm font-semibold text-emerald-600">
          {t("Eneo la Mwalimu", "Teacher Workspace")}
        </p>

        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          {t("Dashibodi ya Mwalimu", "Teacher Dashboard")}
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          {teacherName
            ? `${t("Karibu", "Welcome")}, ${teacherName}.`
            : t(
                "Karibu kwenye dashibodi yako ya mwalimu.",
                "Welcome to your teacher dashboard."
              )}
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          {
            label: t("Madarasa Yangu", "My Classes"),
            value: classes.length,
            color: "text-slate-900",
            note: t("Madarasa uliyopangiwa", "Classes assigned to you"),
          },
          {
            label: t("Wanafunzi Wangu", "My Students"),
            value: studentCount,
            color: "text-emerald-600",
            note: t(
              "Wanafunzi wa madarasa yako",
              "Students in your assigned classes"
            ),
          },
          {
            label: t("Madarasa Yanayofanya Kazi", "Active Classes"),
            value: activeClasses,
            color: "text-blue-600",
            note: t(
              "Kulingana na hali ya database",
              "Based on database status"
            ),
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100"
          >
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className={`mt-2 text-3xl font-bold ${card.color}`}>
              {loading ? "..." : card.value}
            </p>
            <p className="mt-2 text-xs text-slate-500">{card.note}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Madarasa Niliyopangiwa", "My Assigned Classes")}
        </h2>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">
            {t("Inapakia taarifa...", "Loading information...")}
          </p>
        ) : classes.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            {t(
              "Bado hujapangiwa darasa. Wasiliana na mkurugenzi.",
              "No classes assigned yet. Contact your director."
            )}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b text-slate-500">
                  <th className="px-3 py-3">{t("Darasa", "Class")}</th>
                  <th className="px-3 py-3">{t("Chumba", "Room")}</th>
                  <th className="px-3 py-3">{t("Mwaka", "Year")}</th>
                  <th className="px-3 py-3">{t("Wanafunzi", "Students")}</th>
                  <th className="px-3 py-3">{t("Hali", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-3 py-4 font-semibold">{item.name}</td>
                    <td className="px-3 py-4">{item.room || "—"}</td>
                    <td className="px-3 py-4">
                      {item.academic_year ?? "—"}
                    </td>
                    <td className="px-3 py-4">
                      {
                        students.filter(
                          (student) =>
                            student.class_name.trim().toLowerCase() ===
                            item.name.trim().toLowerCase()
                        ).length
                      }
                    </td>
                    <td className="px-3 py-4">{item.status || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Link
          href="/dashboard/classes"
          className="mt-4 inline-flex rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          {t("Fungua Madarasa", "Open Classes")}
        </Link>
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Grafu ya Mahudhurio", "Attendance Graph")}
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Mahudhurio ya wanafunzi wa madarasa yako.",
            "Attendance records for students in your assigned classes."
          )}
        </p>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">
            {t("Inapakia...", "Loading...")}
          </p>
        ) : attendance.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            {t(
              "Hakuna rekodi za mahudhurio zilizopatikana.",
              "No attendance records were found."
            )}
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700">
                  {t("Wamehudhuria", "Present")}
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {presentCount}
                </p>
              </div>

              <div className="rounded-xl bg-red-50 p-3">
                <p className="text-xs text-red-700">
                  {t("Hawapo", "Absent")}
                </p>
                <p className="mt-1 text-2xl font-bold text-red-700">
                  {absentCount}
                </p>
              </div>

              <div className="rounded-xl bg-amber-50 p-3">
                <p className="text-xs text-amber-700">
                  {t("Wamechelewa", "Late")}
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700">
                  {lateCount}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              {attendanceTrend.map((item) => (
                <div key={item.date}>
                  <div className="mb-1 flex justify-between gap-3 text-xs text-slate-600">
                    <span>{item.date}</span>
                    <span>
                      {item.present}/{item.total} ·{" "}
                      {Math.round(item.percentage)}%
                    </span>
                  </div>

                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Grafu ya Matokeo", "Results Graph")}
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Wastani wa alama zilizohifadhiwa kwa kila mtihani.",
            "Average recorded marks for each exam."
          )}
        </p>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">
            {t("Inapakia...", "Loading...")}
          </p>
        ) : examPerformance.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            {t(
              "Hakuna matokeo ya mitihani yaliyopatikana kwa madarasa yako.",
              "No exam results were found for your assigned classes."
            )}
          </p>
        ) : (
          <div className="mt-5 space-y-5">
            {examPerformance.map((exam) => (
              <div key={exam.id}>
                <div className="mb-1 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-800">{exam.name}</p>
                    <p className="text-xs text-slate-500">
                      {exam.class_name}
                      {exam.term ? ` · ${exam.term}` : ""}
                      {exam.exam_date ? ` · ${exam.exam_date}` : ""}
                    </p>
                  </div>

                  <span className="text-sm font-bold text-blue-700">
                    {exam.average?.toFixed(1)}%
                  </span>
                </div>

                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, exam.average ?? 0)
                      )}%`,
                    }}
                  />
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  {exam.resultCount} {t("rekodi za alama", "recorded marks")}
                </p>
              </div>
            ))}
          </div>
        )}

        {results.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <h3 className="font-semibold text-slate-800">
              {t("Masomo yenye matokeo", "Subjects with results")}
            </h3>

            <div className="mt-2 flex flex-wrap gap-2">
              {[...new Set(results.map((item) => item.subject_id))].map(
                (id) => (
                  <span
                    key={id}
                    className="rounded-full bg-blue-50 px-3 py-1 text-xs text-blue-800"
                  >
                    {subjectNames.get(id) || t("Somo", "Subject")}
                  </span>
                )
              )}
            </div>
          </div>
        )}
      </section>

      {/* RATIBA YA SHULE NZIMA */}
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-emerald-600">
              {t("Ratiba ya Shule", "School Schedule")}
            </p>

            <h2 className="mt-1 text-xl font-bold text-slate-900">
              {t("Ratiba ya Vipindi ya Shule Nzima", "Whole School Timetable")}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {t(
                "Unaona vipindi vyote vilivyopangwa kwa madarasa na walimu wote.",
                "View all scheduled periods for every class and teacher."
              )}
            </p>
          </div>

          <span className="rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700">
            {t("Jumla ya vipindi", "Total periods")}: {timetable.length}
          </span>
        </div>

        {loading ? (
          <p className="mt-5 text-sm text-slate-500">
            {t("Inapakia ratiba...", "Loading timetable...")}
          </p>
        ) : timetable.length === 0 ? (
          <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            {t(
              "Bado hakuna vipindi vilivyopangwa na Academic Master.",
              "No periods have been scheduled by the Academic Master yet."
            )}
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-slate-600">
                  <th className="px-3 py-3">{t("Siku", "Day")}</th>
                  <th className="px-3 py-3">{t("Muda", "Time")}</th>
                  <th className="px-3 py-3">{t("Darasa", "Class")}</th>
                  <th className="px-3 py-3">{t("Somo", "Subject")}</th>
                  <th className="px-3 py-3">{t("Mwalimu", "Teacher")}</th>
                  <th className="px-3 py-3">{t("Chumba", "Room")}</th>
                </tr>
              </thead>

              <tbody>
                {sortedTimetable.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-3 py-4 font-semibold text-slate-800">
                      {formatDay(item.day_of_week, t)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-4">
                      {item.start_time.slice(0, 5)} –{" "}
                      {item.end_time.slice(0, 5)}
                    </td>

                    <td className="px-3 py-4 font-medium">
                      {item.class_name || "—"}
                    </td>

                    <td className="px-3 py-4 font-semibold text-emerald-700">
                      {item.subject_name || "—"}
                    </td>

                    <td className="px-3 py-4">
                      {item.teacher_name || "—"}
                    </td>

                    <td className="px-3 py-4">{item.room || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* MATANGAZO YA SHULE */}
      <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          {t("Matangazo ya Shule", "School Announcements")}
        </h2>

        {loading ? (
          <p className="mt-3 text-sm text-slate-500">
            {t("Inapakia matangazo...", "Loading announcements...")}
          </p>
        ) : announcements.length === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            {t(
              "Hakuna matangazo mapya kwa sasa.",
              "There are no announcements at the moment."
            )}
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {announcements.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-slate-100 p-3"
              >
                <h3 className="font-semibold text-slate-800">
                  {item.title}
                </h3>

                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                  {item.message}
                </p>

                <p className="mt-2 text-xs text-slate-400">
                  {new Date(item.created_at).toLocaleDateString()}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
