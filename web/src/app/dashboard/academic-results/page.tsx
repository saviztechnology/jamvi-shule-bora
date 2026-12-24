
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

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
  academic_year: string | number;
  term: string | null;
  exam_date: string | null;
};

type ExamResult = {
  id: number;
  exam_id: string;
  student_id: string;
  subject_id: string;
  marks: number | null;
  remarks: string | null;
};

type SubjectMark = {
  subject: string;
  code: string;
  marks: number;
  remarks: string;
};

type AcademicResult = {
  id: string;
  student: string;
  admissionNo: string;
  className: string;
  exam: string;
  examId: string;
  term: string;
  academicYear: string;
  average: number;
  position: number;
  totalStudents: number;
  subjects: SubjectMark[];
};

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-TZ", {
    maximumFractionDigits: 2,
  }).format(value);
}

export default function AcademicResultsPage() {
  const router = useRouter();

  const supabase = useMemo(() => createClient(), []);

  const [results, setResults] = useState<AcademicResult[]>([]);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("All");
  const [examFilter, setExamFilter] = useState("All");
  const [selectedResult, setSelectedResult] =
    useState<AcademicResult | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userRole, setUserRole] = useState<string>("");

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Session imeisha. Tafadhali ingia tena.");
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("id, school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        throw new Error("Imeshindikana kupata taarifa za akaunti.");
      }

      if (!profile.school_id) {
        throw new Error("Akaunti hii haijaunganishwa na shule.");
      }

      if (
        !["academic_master", "admin", "director", "teacher"].includes(
          profile.role
        )
      ) {
        throw new Error("Huna ruhusa ya kuona matokeo ya taaluma.");
      }

      setUserRole(profile.role);

      const [
        studentsResponse,
        examsResponse,
        subjectsResponse,
        resultsResponse,
      ] = await Promise.all([
        supabase
          .from("students")
          .select("id, full_name, admission_number, class_name")
          .eq("school_id", profile.school_id)
          .order("full_name"),

        supabase
          .from("exams")
          .select("id, name, class_name, academic_year, term, exam_date")
          .eq("school_id", profile.school_id)
          .order("created_at", { ascending: false }),

        supabase
          .from("school_subjects")
          .select("id, name, code")
          .eq("school_id", profile.school_id)
          .order("name"),

        supabase
          .from("exam_results")
          .select(
            "id, exam_id, student_id, subject_id, marks, remarks"
          )
          .eq("school_id", profile.school_id),
      ]);

      if (studentsResponse.error) throw studentsResponse.error;
      if (examsResponse.error) throw examsResponse.error;
      if (subjectsResponse.error) throw subjectsResponse.error;
      if (resultsResponse.error) throw resultsResponse.error;

      const students = (studentsResponse.data || []) as Student[];
      const exams = (examsResponse.data || []) as Exam[];
      const subjects = (subjectsResponse.data || []) as Subject[];
      const examResults = (resultsResponse.data || []) as ExamResult[];

      const studentMap = new Map(
        students.map((student) => [student.id, student])
      );

      const examMap = new Map(
        exams.map((exam) => [exam.id, exam])
      );

      const subjectMap = new Map(
        subjects.map((subject) => [subject.id, subject])
      );

      const grouped = new Map<string, AcademicResult>();

      for (const item of examResults) {
        const student = studentMap.get(item.student_id);
        const exam = examMap.get(item.exam_id);
        const subject = subjectMap.get(item.subject_id);

        if (!student || !exam || item.marks === null) continue;

        const key = `${item.exam_id}_${item.student_id}`;

        if (!grouped.has(key)) {
          grouped.set(key, {
            id: key,
            student: student.full_name,
            admissionNo: student.admission_number,
            className: student.class_name,
            exam: exam.name,
            examId: exam.id,
            term: exam.term || "Not specified",
            academicYear: String(exam.academic_year),
            average: 0,
            position: 0,
            totalStudents: 0,
            subjects: [],
          });
        }

        const row = grouped.get(key)!;

        row.subjects.push({
          subject: subject?.name || "Unknown subject",
          code: subject?.code || "",
          marks: Number(item.marks),
          remarks: item.remarks || "",
        });
      }

      const groupedResults = Array.from(grouped.values());

      for (const row of groupedResults) {
        const total = row.subjects.reduce(
          (sum, subject) => sum + subject.marks,
          0
        );

        row.average =
          row.subjects.length > 0
            ? total / row.subjects.length
            : 0;
      }

      
const rankingGroups = new Map<string, AcademicResult[]>();

for (const row of groupedResults) {
  const key = `${row.examId}_${row.className}`;

  if (!rankingGroups.has(key)) {
    rankingGroups.set(key, []);
  }

  rankingGroups.get(key)!.push(row);
}

for (const group of rankingGroups.values()) {
  group.sort((a, b) => b.average - a.average);



  // Idadi ya wanafunzi wote waliosajiliwa kwenye darasa
  const totalClassStudents = group.length;

  let currentPosition = 0;
  let previousAverage: number | null = null;

  group.forEach((row, index) => {
    // Wanafunzi wenye wastani sawa wanapata nafasi sawa
    if (
      previousAverage === null ||
      Math.abs(row.average - previousAverage) > 0.000000001
    ) {
      currentPosition = index + 1;
    }

    row.position = currentPosition;
    row.totalStudents = totalClassStudents;

    previousAverage = row.average;
  });
}

      groupedResults.sort((a, b) => {
        const examComparison = a.exam.localeCompare(b.exam);
        if (examComparison !== 0) return examComparison;

        return a.className.localeCompare(b.className);
      });

      setResults(groupedResults);
    } catch (err) {
      console.error("Academic results error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia matokeo."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadResults());
  }, [loadResults]);

  const classes = useMemo(
    () =>
      Array.from(
        new Set(results.map((result) => result.className).filter(Boolean))
      ).sort(),
    [results]
  );

  const exams = useMemo(
    () =>
      Array.from(
        new Map(
          results.map((result) => [
            result.examId,
            { id: result.examId, name: result.exam },
          ])
        ).values()
      ),
    [results]
  );

  const filteredResults = useMemo(() => {
    return results.filter((result) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        result.student.toLowerCase().includes(searchText) ||
        result.admissionNo.toLowerCase().includes(searchText);

      const matchesClass =
        classFilter === "All" || result.className === classFilter;

      const matchesExam =
        examFilter === "All" || result.examId === examFilter;

      return matchesSearch && matchesClass && matchesExam;
    });
  }, [results, search, classFilter, examFilter]);

  const allRecordedMarks = results.flatMap((result) =>
    result.subjects.map((subject) => subject.marks)
  );

  const averagePerformance =
    allRecordedMarks.length > 0
      ? allRecordedMarks.reduce((sum, mark) => sum + mark, 0) /
        allRecordedMarks.length
      : 0;

  const uniqueStudents = new Set(
    results.map((result) => result.admissionNo)
  ).size;

  const uniqueClasses = new Set(
    results.map((result) => result.className)
  ).size;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Academic Results
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Review and monitor actual student academic performance.
          </p>
        </div>

        <div className="flex gap-3">
          <button
            onClick={loadResults}
            disabled={loading}
            className="rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {loading ? "Loading..." : "Refresh"}
          </button>

          {(userRole === "academic_master" || userRole === "teacher") && (
            <button
            onClick={() => router.push("/dashboard/results")}
            className="rounded-lg bg-green-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
          >
            + Enter Results
          </button>
          )}
        </div>
      </div>

      <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
        <h2 className="font-semibold text-blue-900">
          How to read student results
        </h2>

        <div className="mt-2 grid gap-3 text-sm text-blue-800 md:grid-cols-3">
          <div>
            <strong>Average:</strong> Wastani wa alama za mwanafunzi.
          </div>

          <div>
            <strong>Position:</strong> Nafasi ndani ya darasa kwa mtihani huo.
          </div>

          <div>
            <strong>Subjects:</strong> Alama za kila somo alilofanya mwanafunzi.
          </div>
        </div>

        <p className="mt-3 border-t border-blue-200 pt-3 text-sm text-blue-800">
          Huu ni ukurasa wa kuangalia matokeo. Uingizaji na mabadiliko ya
          alama yanafanyika kwenye ukurasa wa Results.
        </p>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <p className="text-sm text-gray-500">Total Results</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {results.length}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <p className="text-sm text-gray-500">Students with Results</p>
          <p className="mt-2 text-3xl font-bold text-blue-600">
            {uniqueStudents}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <p className="text-sm text-gray-500">Classes</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {uniqueClasses}
          </p>
        </div>

        <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
          <p className="text-sm text-gray-500">Overall Average</p>
          <p className="mt-2 text-3xl font-bold text-green-600">
            {formatNumber(averagePerformance)}%
          </p>
        </div>
      </div>

      <div className="mb-6 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Search Student
            </label>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or admission number..."
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-green-500 focus:ring-2 focus:ring-green-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Class
            </label>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="All">All Classes</option>
              {classes.map((className) => (
                <option key={className} value={className}>
                  {className}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Examination
            </label>

            <select
              value={examFilter}
              onChange={(e) => setExamFilter(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-green-500"
            >
              <option value="All">All Examinations</option>
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-gray-100">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="font-semibold text-gray-900">
            Student Results
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {filteredResults.length} result
            {filteredResults.length === 1 ? "" : "s"} found
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gray-50">
              <tr>
                {[
                  "Student",
                  "Class",
                  "Examination",
                  "Term",
                  "Average",
                  "Position",
                  "Action",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-gray-500"
                  >
                    Loading academic results...
                  </td>
                </tr>
              ) : filteredResults.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-gray-500"
                  >
                    No academic results found.
                  </td>
                </tr>
              ) : (
                filteredResults.map((result) => (
                  <tr key={result.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-gray-900">
                        {result.student}
                      </p>
                      <p className="text-xs text-gray-500">
                        {result.admissionNo}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {result.className}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {result.exam}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-700">
                      {result.term}
                    </td>

                    <td className="px-5 py-4">
                      <span className="font-semibold text-gray-900">
                        {formatNumber(result.average)}%
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className="font-semibold text-gray-900">
                        {result.position}
                      </span>
                      <span className="text-sm text-gray-500">
                        {" "}/ {result.totalStudents}
                      </span>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => setSelectedResult(result)}
                        className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  Result Details
                </h2>
                <p className="text-sm text-gray-500">
                  {selectedResult.student}
                </p>
              </div>

              <button
                onClick={() => setSelectedResult(null)}
                className="text-2xl text-gray-400 hover:text-gray-700"
                aria-label="Close"
              >
                Ã—
              </button>
            </div>

            <div className="space-y-5 p-6">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Admission No.</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {selectedResult.admissionNo}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Class</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {selectedResult.className}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Academic Year</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {selectedResult.academicYear}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Examination</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {selectedResult.exam}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Term</p>
                  <p className="mt-1 font-semibold text-gray-900">
                    {selectedResult.term}
                  </p>
                </div>

                <div className="rounded-lg bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Average</p>
                  <p className="mt-1 text-xl font-bold text-green-600">
                    {formatNumber(selectedResult.average)}%
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-blue-50 p-4">
                <p className="text-sm text-blue-800">
                  <strong>Class Position:</strong>{" "}
                  {selectedResult.position} / {selectedResult.totalStudents}
                </p>
              </div>

              <div>
                <h3 className="mb-3 font-semibold text-gray-900">
                  Subject Performance
                </h3>

                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="min-w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                          Subject
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                          Marks
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-gray-500">
                          Remarks
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {selectedResult.subjects.map((subject, index) => (
                        <tr key={`${subject.subject}-${index}`}>
                          <td className="px-4 py-3 text-sm text-gray-800">
                            <p className="font-medium">{subject.subject}</p>
                            {subject.code && (
                              <p className="text-xs text-gray-500">
                                {subject.code}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3 text-sm font-semibold text-gray-900">
                            {formatNumber(subject.marks)}
                          </td>

                          <td className="px-4 py-3 text-sm text-gray-600">
                            {subject.remarks || "â€”"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-gray-100 px-6 py-4">
              <button
                onClick={() => setSelectedResult(null)}
                className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

