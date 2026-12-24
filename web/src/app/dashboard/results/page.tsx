"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useLanguage } from "@/lib/language";

type Student = {
  id: string;
  full_name: string;
  admission_number: string;
  class_name: string;
};

type Subject = {
  id: string;
  name: string;
  code: string | null;
};

type Exam = {
  id: string;
  name: string;
  class_name: string;
  academic_year: string;
  term: string | null;
  exam_date: string | null;
};

type ExamResult = {
  id: string;
  exam_id: string;
  student_id: string;
  subject_id: string;
  marks: number;
  remarks: string | null;
};

type ResultRow = ExamResult & {
  studentName: string;
  admissionNumber: string;
  className: string;
  subjectName: string;
};

function getGrade(marks: number) {
  // Mfumo wa muda; vigezo vya madaraja vitarekebishwa kulingana na shule.
  if (marks >= 80) return "A";
  if (marks >= 70) return "B";
  if (marks >= 60) return "C";
  if (marks >= 50) return "D";
  return "F";
}

export default function ResultsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { t } = useLanguage();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [role, setRole] = useState("");
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [userId, setUserId] = useState("");
  const [teacherClassNames, setTeacherClassNames] = useState<string[]>([]);

  const [students, setStudents] = useState<Student[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);

  const [selectedExamId, setSelectedExamId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("all");

  const [subjectName, setSubjectName] = useState("");
  const [subjectCode, setSubjectCode] = useState("");

  const [examName, setExamName] = useState("");
  const [examClass, setExamClass] = useState("");
  const [academicYear, setAcademicYear] = useState(
    String(new Date().getFullYear())
  );
  const [term, setTerm] = useState("");
  const [examDate, setExamDate] = useState("");

  const [entryStudentId, setEntryStudentId] = useState("");
  const [entrySubjectId, setEntrySubjectId] = useState("");
  const [entryMarks, setEntryMarks] = useState("");
  const [entryRemarks, setEntryRemarks] = useState("");

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const canManage = role === "academic_master";
  const canEnterResults =
    role === "teacher" || role === "academic_master";
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error(
          t("Tafadhali ingia kwenye akaunti yako.", "Please sign in.")
        );
      }

      setUserId(user.id);

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, school_id")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error(
          t(
            "Akaunti yako haijaunganishwa na shule.",
            "Your account is not linked to a school."
          )
        );
      }

      setRole(profile.role ?? "");
      setSchoolId(profile.school_id);
      let assignedClassNames: string[] = [];

if (profile.role === "teacher") {
  const { data: assignedClasses, error: assignedClassesError } =
    await supabase
      .from("classes")
      .select("name")
      .eq("school_id", profile.school_id)
      .eq("teacher_id", user.id);

  if (assignedClassesError) throw assignedClassesError;

  assignedClassNames = (assignedClasses ?? []).map(
    (item) => item.name
  );
}

setTeacherClassNames(assignedClassNames);

      const [
        studentsResponse,
        subjectsResponse,
        examsResponse,
        resultsResponse,
      ] = await Promise.all([
        supabase
          .from("students")
          .select("id, full_name, admission_number, class_name")
          .eq("school_id", profile.school_id)
          .order("full_name"),

        supabase
          .from("school_subjects")
          .select("id, name, code")
          .eq("school_id", profile.school_id)
          .order("name"),

        supabase
          .from("exams")
          .select("id, name, class_name, academic_year, term, exam_date")
          .eq("school_id", profile.school_id)
          .order("created_at", { ascending: false }),

        supabase
          .from("exam_results")
          .select("id, exam_id, student_id, subject_id, marks, remarks")
          .eq("school_id", profile.school_id),
      ]);

      if (studentsResponse.error) throw studentsResponse.error;
      if (subjectsResponse.error) throw subjectsResponse.error;
      if (examsResponse.error) throw examsResponse.error;
      if (resultsResponse.error) throw resultsResponse.error;

      const schoolStudents = (studentsResponse.data ?? []) as Student[];
const schoolExams = (examsResponse.data ?? []) as Exam[];

const visibleStudents =
  profile.role === "teacher"
    ? schoolStudents.filter((student) =>
        assignedClassNames.includes(student.class_name)
      )
    : schoolStudents;

const visibleExams =
  profile.role === "teacher"
    ? schoolExams.filter((exam) =>
        assignedClassNames.includes(exam.class_name)
      )
    : schoolExams;

setStudents(visibleStudents);
setSubjects((subjectsResponse.data ?? []) as Subject[]);
setExams(visibleExams);
setResults((resultsResponse.data ?? []) as ExamResult[]);

setSelectedExamId((current) => {
  if (current && visibleExams.some((exam) => exam.id === current)) {
    return current;
  }

  return visibleExams[0]?.id ?? "";
});
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Imeshindikana kupakia taarifa.", "Failed to load data.")
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const selectedExam = exams.find(
    (exam) => exam.id === selectedExamId
  );

  const studentsInExam = selectedExam
    ? students.filter(
        (student) => student.class_name === selectedExam.class_name
      )
    : [];

  const visibleResults: ResultRow[] = results
    .filter((result) => result.exam_id === selectedExamId)
    .filter(
      (result) =>
        selectedStudentId === "all" ||
        result.student_id === selectedStudentId
    )
    .map((result) => {
      const student = students.find(
        (item) => item.id === result.student_id
      );

      const subject = subjects.find(
        (item) => item.id === result.subject_id
      );

      return {
        ...result,
        studentName: student?.full_name ?? t("Mwanafunzi hajapatikana", "Student not found"),
        admissionNumber: student?.admission_number ?? "â€”",
        className: student?.class_name ?? "â€”",
        subjectName: subject?.name ?? t("Somo halijapatikana", "Subject not found"),
      };
    })
    .sort((a, b) => a.studentName.localeCompare(b.studentName));

  const average =
    visibleResults.length > 0
      ? visibleResults.reduce(
          (total, result) => total + Number(result.marks),
          0
        ) / visibleResults.length
      : 0;

  const classOptions = Array.from(
    new Set(students.map((student) => student.class_name).filter(Boolean))
  ).sort();

  async function handleAddSubject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!canManage || !schoolId) {
      setError(t("Huna ruhusa ya kuongeza somo.", "You cannot add subjects."));
      return;
    }

    if (!subjectName.trim()) {
      setError(t("Ingiza jina la somo.", "Enter a subject name."));
      return;
    }

    setSaving(true);

    try {
      const { error: insertError } = await supabase
        .from("school_subjects")
        .insert({
          school_id: schoolId,
          name: subjectName.trim(),
          code: subjectCode.trim() || null,
        });

      if (insertError) throw insertError;

      setSubjectName("");
      setSubjectCode("");
      setNotice(t("Somo limeongezwa.", "Subject added successfully."));
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Imeshindikana kuongeza somo.", "Could not add subject.")
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAddExam(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!canManage || !schoolId) {
      setError(t("Huna ruhusa ya kuongeza mtihani.", "You cannot add exams."));
      return;
    }

    if (!examName.trim() || !examClass || !academicYear.trim()) {
      setError(
        t(
          "Jaza jina la mtihani, darasa na mwaka wa masomo.",
          "Enter the exam name, class and academic year."
        )
      );
      return;
    }

    setSaving(true);

    try {
      const { error: insertError } = await supabase.from("exams").insert({
        school_id: schoolId,
        name: examName.trim(),
        class_name: examClass,
        academic_year: academicYear.trim(),
        term: term.trim() || null,
        exam_date: examDate || null,
      });

      if (insertError) throw insertError;

      setExamName("");
      setTerm("");
      setExamDate("");

      setNotice(t("Mtihani umeongezwa.", "Exam added successfully."));
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Imeshindikana kuongeza mtihani.", "Could not add exam.")
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveResult(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!canEnterResults || !schoolId || !userId) {
      setError(
        t("Huna ruhusa ya kuingiza alama.", "You cannot enter marks.")
      );
      return;
    }

    const marks = Number(entryMarks);

    if (
      !selectedExamId ||
      !entryStudentId ||
      !entrySubjectId ||
      entryMarks.trim() === "" ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > 100
    ) {
      setError(
        t(
          "Chagua mtihani, mwanafunzi na somo, kisha ingiza alama kati ya 0 na 100.",
          "Select an exam, student and subject, then enter marks from 0 to 100."
        )
      );
      return;
    }

    const studentBelongsToExam = studentsInExam.some(
      (student) => student.id === entryStudentId
    );

    if (!studentBelongsToExam) {
      setError(
        t(
          "Mwanafunzi hayupo kwenye darasa la mtihani uliochagua.",
          "The student does not belong to the selected exam class."
        )
      );
      return;
    }

    setSaving(true);

    try {
      const { error: saveError } = await supabase
        .from("exam_results")
        .upsert(
          {
            school_id: schoolId,
            exam_id: selectedExamId,
            student_id: entryStudentId,
            subject_id: entrySubjectId,
            marks,
            remarks: entryRemarks.trim() || null,
            created_by: userId,
          },
          {
            onConflict: "exam_id,student_id,subject_id",
          }
        );

      if (saveError) throw saveError;

      setEntryMarks("");
      setEntryRemarks("");

      setNotice(
        t(
          "Alama zimehifadhiwa. Ikiwa rekodi hiyo ilikuwepo, imesasishwa.",
          "Marks saved. If the record already existed, it has been updated."
        )
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Imeshindikana kuhifadhi alama.", "Could not save marks.")
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">
          {t("Utendaji wa Kitaaluma", "Academic Performance")}
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          {t("Matokeo", "Results")}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {t(
            "Simamia mitihani, masomo na matokeo ya wanafunzi wa shule yako.",
            "Manage exams, subjects and student results for your school."
          )}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          {notice}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
          {t("Inapakia taarifa...", "Loading data...")}
        </div>
      ) : (
        <>
          {/* Examination selector */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <label
              htmlFor="selectedExam"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              {t("Chagua mtihani", "Select examination")}
            </label>

            <select
              id="selectedExam"
              value={selectedExamId}
              onChange={(event) => {
                setSelectedExamId(event.target.value);
                setSelectedStudentId("all");
                setEntryStudentId("");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-green-600 sm:max-w-xl"
            >
              <option value="">
                {t("Hakuna mtihani uliopo", "No examinations available")}
              </option>

              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name} â€” {exam.class_name} â€” {exam.academic_year}
                </option>
              ))}
            </select>

            {selectedExam && (
              <p className="mt-3 text-sm text-slate-500">
                {selectedExam.class_name} â€¢ {selectedExam.academic_year}
                {selectedExam.term ? ` â€¢ ${selectedExam.term}` : ""}
                {selectedExam.exam_date ? ` â€¢ ${selectedExam.exam_date}` : ""}
              </p>
            )}
          </section>

          {/* Summary */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                {t("Rekodi za Matokeo", "Result Records")}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {visibleResults.length}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                {t("Wastani wa Alama", "Average Marks")}
              </p>
              <p className="mt-2 text-2xl font-bold text-green-700">
                {visibleResults.length ? `${average.toFixed(1)}%` : "â€”"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">
                {t("Masomo Yenye Matokeo", "Subjects with Results")}
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {new Set(visibleResults.map((result) => result.subject_id)).size}
              </p>
            </div>
          </div>

          {/* Management forms */}
          {canManage && (
            <div className="grid gap-6 xl:grid-cols-2">
              {/* Add subject */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  {t("Ongeza Somo", "Add Subject")}
                </h2>

                <form onSubmit={handleAddSubject} className="mt-4 space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      {t("Jina la somo", "Subject name")}
                    </label>

                    <input
                      value={subjectName}
                      onChange={(event) => setSubjectName(event.target.value)}
                      placeholder={t("Mfano: Mathematics", "e.g. Mathematics")}
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      {t("Kodi ya somo (si lazima)", "Subject code (optional)")}
                    </label>

                    <input
                      value={subjectCode}
                      onChange={(event) => setSubjectCode(event.target.value)}
                      placeholder={t("Mfano: MAT", "e.g. MAT")}
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-green-700 px-5 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                  >
                    {saving
                      ? t("Inahifadhi...", "Saving...")
                      : t("Hifadhi Somo", "Save Subject")}
                  </button>
                </form>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <p className="text-sm font-semibold text-slate-700">
                    {t("Masomo yaliyosajiliwa", "Registered subjects")} ({subjects.length})
                  </p>

                  {subjects.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">
                      {t("Bado hakuna somo lililosajiliwa.", "No subjects have been registered yet.")}
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {subjects.map((subject) => (
                        <span
                          key={subject.id}
                          className="rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700"
                        >
                          {subject.name}
                          {subject.code ? ` (${subject.code})` : ""}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Add exam */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  {t("Sajili Mtihani", "Create Examination")}
                </h2>

                <form onSubmit={handleAddExam} className="mt-4 space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      {t("Jina la mtihani", "Examination name")}
                    </label>

                    <input
                      value={examName}
                      onChange={(event) => setExamName(event.target.value)}
                      placeholder={t("Mfano: Midterm Examination", "e.g. Midterm Examination")}
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      {t("Darasa", "Class")}
                    </label>

                    <select
                      value={examClass}
                      onChange={(event) => setExamClass(event.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm"
                      required
                    >
                      <option value="">
                        {t("Chagua darasa", "Select class")}
                      </option>

                      {classOptions.map((className) => (
                        <option key={className} value={className}>
                          {className}
                        </option>
                      ))}
                    </select>

                    {classOptions.length === 0 && (
                      <p className="mt-1 text-xs text-amber-700">
                        {t("Sajili wanafunzi wenye madarasa kwanza.", "Register students with class names first.")}
                      </p>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        {t("Mwaka wa masomo", "Academic year")}
                      </label>

                      <input
                        value={academicYear}
                        onChange={(event) => setAcademicYear(event.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        {t("Muhula (si lazima)", "Term (optional)")}
                      </label>

                      <input
                        value={term}
                        onChange={(event) => setTerm(event.target.value)}
                        placeholder={t("Mfano: Term 1", "e.g. Term 1")}
                        className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      {t("Tarehe ya mtihani (si lazima)", "Exam date (optional)")}
                    </label>

                    <input
                      type="date"
                      value={examDate}
                      onChange={(event) => setExamDate(event.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving || classOptions.length === 0}
                    className="rounded-xl bg-green-700 px-5 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                  >
                    {saving
                      ? t("Inahifadhi...", "Saving...")
                      : t("Hifadhi Mtihani", "Save Examination")}
                  </button>
                </form>
              </section>
            </div>
          )}

          
          {/* Enter marks */}
          {canEnterResults && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                {t("Ingiza Alama", "Enter Marks")}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {t(
                  "Chagua mtihani, mwanafunzi na somo. Kuingiza alama tena kwa mchanganyiko uleule kutasasisha rekodi iliyopo.",
                  "Choose an exam, student and subject. Re-entering marks for the same combination updates the existing record."
                )}
              </p>

              {role === "teacher" && teacherClassNames.length === 0 && (
                <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                  {t(
                    "Hujapangiwa darasa bado. Wasiliana na uongozi wa shule.",
                    "You have not been assigned a class yet. Contact school management."
                  )}
                </p>
              )}

              {role === "teacher" &&
                teacherClassNames.length > 0 &&
                !selectedExamId && (
                  <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                    {t(
                      "Hakuna mtihani wa darasa lako bado.",
                      "No examination is available for your assigned class yet."
                    )}
                  </p>
                )}

              {selectedExamId && (
                <form
                  onSubmit={handleSaveResult}
                  className="mt-5 space-y-4"
                >
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        {t("Mwanafunzi", "Student")}
                      </label>

                      <select
                        value={entryStudentId}
                        onChange={(event) =>
                          setEntryStudentId(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm"
                        required
                      >
                        <option value="">
                          {t("Chagua mwanafunzi", "Select student")}
                        </option>

                        {studentsInExam.map((student) => (
                          <option key={student.id} value={student.id}>
                            {student.full_name} â€” {student.admission_number}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        {t("Somo", "Subject")}
                      </label>

                      <select
                        value={entrySubjectId}
                        onChange={(event) =>
                          setEntrySubjectId(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm"
                        required
                      >
                        <option value="">
                          {t("Chagua somo", "Select subject")}
                        </option>

                        {subjects.map((subject) => (
                          <option key={subject.id} value={subject.id}>
                            {subject.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        {t("Alama (0â€“100)", "Marks (0â€“100)")}
                      </label>

                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={entryMarks}
                        onChange={(event) =>
                          setEntryMarks(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm"
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        {t("Maoni (si lazima)", "Remarks (optional)")}
                      </label>

                      <input
                        value={entryRemarks}
                        onChange={(event) =>
                          setEntryRemarks(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm"
                      />
                    </div>
                  </div>

                  {subjects.length === 0 && (
                    <p className="text-sm text-amber-700">
                      {t(
                        "Ongeza somo kabla ya kuingiza alama.",
                        "Add a subject before entering marks."
                      )}
                    </p>
                  )}

                  {studentsInExam.length === 0 && (
                    <p className="text-sm text-amber-700">
                      {t(
                        "Hakuna wanafunzi wenye darasa linalolingana na mtihani huu.",
                        "No students match the class selected for this exam."
                      )}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      subjects.length === 0 ||
                      studentsInExam.length === 0
                    }
                    className="rounded-xl bg-green-700 px-5 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                  >
                    {saving
                      ? t("Inahifadhi...", "Saving...")
                      : t("Hifadhi Alama", "Save Marks")}
                  </button>
                </form>
              )}
            </section>
          )}


          {/* Results table */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {t("Matokeo ya Mtihani", "Examination Results")}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {t(
                    "Taarifa hizi zinatoka kwenye database ya shule yako.",
                    "These records come from your school's database."
                  )}
                </p>
              </div>

              <div>
                <label
                  htmlFor="filterStudent"
                  className="mb-1 block text-sm font-medium text-slate-700"
                >
                  {t("Chuja mwanafunzi", "Filter student")}
                </label>

                <select
                  id="filterStudent"
                  value={selectedStudentId}
                  onChange={(event) => setSelectedStudentId(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:min-w-64"
                >
                  <option value="all">
                    {t("Wanafunzi wote", "All students")}
                  </option>

                  {studentsInExam.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.full_name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead>
                  <tr className="bg-slate-50 text-left">
                    <th className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {t("Mwanafunzi", "Student")}
                    </th>
                    <th className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {t("Namba ya Usajili", "Admission No.")}
                    </th>
                    <th className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {t("Somo", "Subject")}
                    </th>
                    <th className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {t("Alama", "Marks")}
                    </th>
                    <th className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {t("Daraja", "Grade")}
                    </th>
                    <th className="px-5 py-4 text-sm font-semibold text-slate-700">
                      {t("Maoni", "Remarks")}
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {visibleResults.map((result) => (
                    <tr
                      key={result.id}
                      className="border-t border-slate-100"
                    >
                      <td className="px-5 py-4 text-sm font-medium text-slate-900">
                        {result.studentName}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600">
                        {result.admissionNumber}
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-900">
                        {result.subjectName}
                      </td>

                      <td className="px-5 py-4 text-sm font-semibold text-slate-900">
                        {Number(result.marks).toFixed(1)}%
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
                          {getGrade(Number(result.marks))}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm text-slate-600">
                        {result.remarks || "â€”"}
                      </td>
                    </tr>
                  ))}

                  {visibleResults.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-12 text-center"
                      >
                        <p className="font-semibold text-slate-700">
                          {t("Hakuna matokeo bado", "No results yet")}
                        </p>

                        <p className="mt-2 text-sm text-slate-500">
                          {selectedExam
                            ? t(
                                "Matokeo yataonekana hapa baada ya kuhifadhi alama za wanafunzi.",
                                "Results will appear here after student marks are saved."
                              )
                            : t(
                                "Sajili mtihani na uchague mtihani ili kuona matokeo.",
                                "Create and select an exam to view its results."
                              )}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
            <h3 className="font-semibold text-blue-900">
              {t("Taarifa Muhimu", "Important Information")}
            </h3>

            <p className="mt-2 text-sm leading-6 text-blue-800">
              {t(
                "Matokeo yataonekana baada ya shule kuingiza alama. Madaraja yanayoonekana sasa yanatumia mfumo wa muda wa A (80+), B (70â€“79), C (60â€“69), D (50â€“59) na F (chini ya 50). Tutarekebisha vigezo hivi kulingana na mfumo rasmi wa shule.",
                "Results appear after the school enters marks. Grades currently use a temporary scale: A (80+), B (70â€“79), C (60â€“69), D (50â€“59) and F (below 50). We can adjust this to match the school's official grading system."
              )}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
