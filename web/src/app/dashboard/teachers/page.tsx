
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Teacher = {
  id: string;
  full_name: string;
};

type SchoolClass = {
  id: string;
  name: string;
  teacher_id: string | null;
  class_teacher: string | null;
  academic_year: string | null;
};

export default function TeachersPage() {
  const supabase = useMemo(() => createClient(), []);

  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingTeacher, setSavingTeacher] = useState(false);
  const [teacherMessage, setTeacherMessage] = useState("");
  const [teacherError, setTeacherError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Session imeisha. Tafadhali ingia tena.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        setError("Imeshindikana kupata taarifa za akaunti.");
        return;
      }

      if (profile.role !== "academic_master") {
        setError("Ukurasa huu unapatikana kwa Academic Master pekee.");
        return;
      }

      if (!profile.school_id) {
        setError("Akaunti hii haijaunganishwa na shule.");
        return;
      }

      const [teacherResult, classResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name")
          .eq("school_id", profile.school_id)
          .eq("role", "teacher")
          .order("full_name"),

        supabase
          .from("classes")
          .select("id, name, teacher_id, class_teacher, academic_year")
          .eq("school_id", profile.school_id)
          .order("name"),
      ]);

      if (teacherResult.error) {
        setError(`Imeshindikana kupata walimu: ${teacherResult.error.message}`);
        return;
      }

      if (classResult.error) {
        setError(`Imeshindikana kupata madarasa: ${classResult.error.message}`);
        return;
      }

      setTeachers(teacherResult.data ?? []);
      setClasses(classResult.data ?? []);
    } catch {
      setError("Hitilafu imetokea wakati wa kupata taarifa.");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const handleTeacherSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);

    setSavingTeacher(true);
    setTeacherMessage("");
    setTeacherError("");

    const payload = {
      employeeId: String(formData.get("employeeId") || ""),
      name: String(formData.get("name") || ""),
      gender: String(formData.get("gender") || ""),
      department: String(formData.get("department") || ""),
      position: String(formData.get("position") || ""),
      phone: String(formData.get("phone") || ""),
      employmentType: String(formData.get("employmentType") || ""),
      dateJoined: String(formData.get("dateJoined") || ""),
      status: String(formData.get("status") || ""),
      accountRole: "teacher",
      email: String(formData.get("email") || ""),
      password: String(formData.get("password") || ""),
    };

    try {
      const response = await fetch("/api/staff/create-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        setTeacherError(result.error || "Imeshindikana kusajili mwalimu.");
        return;
      }

      form.reset();
      setTeacherMessage(
        result.message || "Mwalimu amesajiliwa kikamilifu."
      );

      await loadData();
    } catch {
      setTeacherError("Hitilafu ya mtandao. Jaribu tena.");
    } finally {
      setSavingTeacher(false);
    }
  };

  const assignedClasses = (teacherId: string) =>
    classes.filter((item) => item.teacher_id === teacherId);

  const unassignedClasses = classes.filter((item) => !item.teacher_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            Academic Administration
          </p>
          <h1 className="mt-1 text-3xl font-black text-slate-900">
            Teachers
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage school teachers and their class assignments.
          </p>
        </div>

        <button
          onClick={() => void loadData()}
          disabled={loading}
          className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-900">
            Register New Teacher
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Sajili taarifa za mwalimu na tengeneza akaunti yake ya kuingia kwenye mfumo.
          </p>
        </div>

        {teacherMessage && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            {teacherMessage}
          </div>
        )}

        {teacherError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {teacherError}
          </div>
        )}

        <form onSubmit={handleTeacherSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Employee ID *
              </label>
              <input
                name="employeeId"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                placeholder="e.g. EMP001"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                name="name"
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                placeholder="Teacher full name"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Gender
              </label>
              <select
                name="gender"
                defaultValue=""
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Department
              </label>
              <input
                name="department"
                defaultValue="Academic"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Position
              </label>
              <input
                name="position"
                defaultValue="Teacher"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Phone
              </label>
              <input
                name="phone"
                type="tel"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                placeholder="Phone number"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Employment Type *
              </label>
              <select
                name="employmentType"
                required
                defaultValue="Full Time"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="Full Time">Full Time</option>
                <option value="Part Time">Part Time</option>
                <option value="Contract">Contract</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Date Joined *
              </label>
              <input
                name="dateJoined"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Status *
              </label>
              <select
                name="status"
                required
                defaultValue="Active"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Login Email *
              </label>
              <input
                name="email"
                type="email"
                required
                autoComplete="off"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                placeholder="teacher@example.com"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700">
                Initial Password *
              </label>
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                placeholder="At least 8 characters"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Account Role: Teacher (automatically assigned)
            </p>

            <button
              type="submit"
              disabled={savingTeacher}
              className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingTeacher ? "Registering..." : "Register Teacher"}
            </button>
          </div>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Teachers</p>
          <p className="mt-2 text-3xl font-black text-slate-900">
            {loading ? "â€”" : teachers.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Assigned Classes</p>
          <p className="mt-2 text-3xl font-black text-emerald-600">
            {loading ? "â€”" : classes.filter((item) => item.teacher_id).length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Unassigned Classes</p>
          <p className="mt-2 text-3xl font-black text-amber-600">
            {loading ? "â€”" : unassignedClasses.length}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-bold text-emerald-900">
            Class Assignments
          </h2>
          <p className="mt-1 text-sm text-emerald-800">
            Assign teachers to classes or change existing assignments.
          </p>
        </div>

        <Link
          href="/dashboard/classes"
          className="rounded-xl bg-emerald-600 px-5 py-3 text-center text-sm font-bold text-white hover:bg-emerald-700"
        >
          Assign Classes
        </Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">Teachers List</h2>
          <p className="mt-1 text-xs text-slate-400">
            {loading ? "Loading..." : `${teachers.length} teacher(s) found`}
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading teachers...
          </div>
        ) : teachers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Hakuna akaunti zenye role ya teacher kwenye shule hii.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {teachers.map((teacher) => {
              const teacherClasses = assignedClasses(teacher.id);

              return (
                <div
                  key={teacher.id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900">
                      {teacher.full_name}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      {teacherClasses.length} assigned class(es)
                    </p>

                    <div className="mt-2 flex flex-wrap gap-2">
                      {teacherClasses.length > 0 ? (
                        teacherClasses.map((item) => (
                          <span
                            key={item.id}
                            className="rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
                          >
                            {item.name}
                            {item.academic_year
                              ? ` â€¢ ${item.academic_year}`
                              : ""}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-amber-600">
                          No class assigned yet
                        </span>
                      )}
                    </div>
                  </div>

                  <Link
                    href="/dashboard/classes"
                    className="shrink-0 rounded-xl border border-emerald-200 px-4 py-2.5 text-center text-sm font-bold text-emerald-700 hover:bg-emerald-50"
                  >
                    Assign Classes
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
