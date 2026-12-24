import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

type Student = {
  id: string;
  full_name: string;
  admission_number: string | null;
  gender: string | null;
  class_name: string | null;
  status: string | null;
};

function formatPercentage(value: number | null) {
  return value === null ? "Hakuna taarifa" : `${value.toFixed(1)}%`;
}

export default async function ChildProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  // 1. Hakikisha mtumiaji ameingia kwenye mfumo.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <h1 className="text-xl font-bold text-red-700">
          Hujasajiliwa kwenye mfumo
        </h1>
        <p className="mt-2 text-sm text-red-600">
          Tafadhali ingia kwenye akaunti yako ili kuendelea.
        </p>
      </div>
    );
  }

  // 2. Pata taarifa za akaunti ya mtumiaji.
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, role, school_id")
    .eq("id", user.id)
    .single();

  if (
    profileError ||
    !profile ||
    profile.role !== "parent" ||
    !profile.school_id
  ) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <h1 className="text-xl font-bold text-red-700">
          Ruhusa haijapatikana
        </h1>
        <p className="mt-2 text-sm text-red-600">
          Ukurasa huu unapatikana kwa akaunti ya mzazi yenye taarifa
          sahihi za shule pekee.
        </p>
      </div>
    );
  }

  // 3. Hakikisha mtoto ameunganishwa na mzazi huyu.
  const { data: link, error: linkError } = await supabase
    .from("parent_students")
    .select("student_id")
    .eq("parent_id", user.id)
    .eq("student_id", id)
    .eq("school_id", profile.school_id)
    .maybeSingle();

  if (linkError || !link) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <h1 className="text-xl font-bold text-red-700">
          Student Not Found
        </h1>
        <p className="mt-2 text-sm text-red-600">
          Mwanafunzi huyu hajapatikana au hajaunganishwa na akaunti yako.
        </p>
        <Link
          href="/dashboard/children"
          className="mt-4 inline-block text-sm font-semibold text-green-700 hover:underline"
        >
          Rudi kwa watoto wangu
        </Link>
      </div>
    );
  }

  // 4. Pata taarifa halisi za mwanafunzi kutoka Supabase.
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, full_name, admission_number, gender, class_name, status")
    .eq("id", link.student_id)
    .eq("school_id", profile.school_id)
    .maybeSingle();

  if (studentError || !student) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <h1 className="text-xl font-bold text-red-700">
          Taarifa hazijapatikana
        </h1>
        <p className="mt-2 text-sm text-red-600">
          Imeshindikana kupata taarifa za mwanafunzi kutoka kwenye
          mfumo wa shule.
        </p>
      </div>
    );
  }

  const child = student as Student;

  // 5. Pata mahudhurio na matokeo ya mwanafunzi huyu pekee.
  const [
    { data: attendanceRecords, error: attendanceError },
    { data: resultRecords, error: resultsError },
  ] = await Promise.all([
    supabase
      .from("attendance")
      .select("status")
      .eq("student_id", child.id)
      .eq("school_id", profile.school_id),

    supabase
      .from("exam_results")
      .select("marks")
      .eq("student_id", child.id)
      .eq("school_id", profile.school_id),
  ]);

  const attendanceAvailable = !attendanceError;
  const resultsAvailable = !resultsError;

  const attendance = attendanceRecords ?? [];
  const results = resultRecords ?? [];

  const presentCount = attendance.filter(
    (record) => record.status?.toLowerCase() === "present"
  ).length;

  const attendancePercentage =
    attendanceAvailable && attendance.length > 0
      ? (presentCount / attendance.length) * 100
      : null;

  const validMarks = results
    .map((result) => Number(result.marks))
    .filter((mark) => Number.isFinite(mark));

  const averageMarks =
    resultsAvailable && validMarks.length > 0
      ? validMarks.reduce((total, mark) => total + mark, 0) /
        validMarks.length
      : null;

  return (
    <div>
      {/* HEADER */}
      <div className="mb-6">
        <p className="text-sm text-slate-500">
          <Link
            href="/dashboard/children"
            className="hover:text-green-700"
          >
            My Children
          </Link>{" "}
          / Student Profile
        </p>

        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          {child.full_name}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {child.class_name || "Darasa halijatajwa"} {" • "} 
          {child.admission_number || "Namba ya usajili haipo"}
        </p>
      </div>

      {/* PROFILE CARD */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-green-100 text-3xl font-bold text-green-700">
              {child.full_name.charAt(0).toUpperCase()}
            </div>

            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {child.full_name}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {child.class_name || "Darasa halijatajwa"}
              </p>

              <span className="mt-3 inline-block rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
                {child.status || "Hali haijatajwa"}
              </span>
            </div>
          </div>
        </div>

        {/* STUDENT INFORMATION */}
        <div className="p-6">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">
            Student Information
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Admission Number
              </p>
              <p className="mt-1 break-words font-semibold text-slate-900">
                {child.admission_number || "Haipo"}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Class</p>
              <p className="mt-1 font-semibold text-slate-900">
                {child.class_name || "Haijatajwa"}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Gender</p>
              <p className="mt-1 font-semibold text-slate-900">
                {child.gender || "Haijatajwa"}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Status</p>
              <p className="mt-1 font-semibold text-slate-900">
                {child.status || "Haijatajwa"}
              </p>
            </div>
          </div>
        </div>

        {/* ATTENDANCE */}
        <div className="border-t border-slate-200 p-6">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">
            Attendance
          </h3>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm text-slate-500">
              Attendance Percentage
            </p>

            <p className="mt-1 text-2xl font-bold text-green-700">
              {attendanceAvailable
                ? formatPercentage(attendancePercentage)
                : "Imeshindikana kupakia"}
            </p>

            {attendanceAvailable && (
              <p className="mt-2 text-sm text-slate-600">
                Rekodi za mahudhurio: {attendance.length}
              </p>
            )}
          </div>

          <Link
            href={`/dashboard/attendance?student=${child.id}`}
            className="mt-4 inline-block text-sm font-semibold text-green-700 hover:underline"
          >
            Angalia mahudhurio →
          </Link>
        </div>

        {/* EXAM RESULTS */}
        <div className="border-t border-slate-200 p-6">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">
            Academic Performance
          </h3>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-sm text-slate-500">
              Average Marks
            </p>

            <p className="mt-1 text-2xl font-bold text-slate-900">
              {resultsAvailable
                ? averageMarks === null
                  ? "Hakuna matokeo"
                  : `${averageMarks.toFixed(1)}`
                : "Imeshindikana kupakia"}
            </p>

            {resultsAvailable && (
              <p className="mt-2 text-sm text-slate-600">
                Masomo yenye matokeo: {validMarks.length}
              </p>
            )}
          </div>

          <Link
            href={`/dashboard/results?student=${child.id}`}
            className="mt-4 inline-block text-sm font-semibold text-green-700 hover:underline"
          >
            Angalia matokeo →
          </Link>
        </div>

        {/* FEES */}
        <div className="border-t border-slate-200 p-6">
          <h3 className="mb-3 text-lg font-semibold text-slate-900">
            Fee Information
          </h3>

          <p className="text-sm text-slate-600">
            Kwa taarifa za ada na malipo, tembelea ukurasa wa ada.
            Salio halijaonyeshwa hapa kwa sababu bado hatujathibitisha
            chanzo cha hesabu ya salio la kila mwanafunzi.
          </p>

          <Link
            href={`/dashboard/fees?student=${child.id}`}
            className="mt-4 inline-block rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Angalia ada na malipo
          </Link>
        </div>
      </div>
    </div>
  );
}