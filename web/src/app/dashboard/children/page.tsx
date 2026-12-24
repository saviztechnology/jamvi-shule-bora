
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Child = {
  id: string;
  name: string;
  className: string;
  admissionNumber: string;
  status: string;
};

export default function ChildrenPage() {
  const [children, setChildren] = useState<Child[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadChildren() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          if (active) {
            setError("Tafadhali ingia kwenye mfumo ili kuona watoto wako.");
            setLoading(false);
          }
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, role, school_id")
          .eq("id", user.id)
          .single();

        if (profileError || !profile || profile.role !== "parent") {
          if (active) {
            setError("Ukurasa huu unapatikana kwa akaunti za wazazi pekee.");
            setLoading(false);
          }
          return;
        }

        const { data: links, error: linksError } = await supabase
          .from("parent_students")
          .select("student_id")
          .eq("parent_id", user.id)
          .eq("school_id", profile.school_id);

        if (linksError) {
          throw linksError;
        }

        const studentIds = (links ?? []).map((link) => link.student_id);

        if (studentIds.length === 0) {
          if (active) {
            setChildren([]);
            setLoading(false);
          }
          return;
        }

        const { data: students, error: studentsError } = await supabase
          .from("students")
          .select("id, full_name, class_name, admission_number, status")
          .in("id", studentIds)
          .eq("school_id", profile.school_id);

        if (studentsError) {
          throw studentsError;
        }

        if (active) {
          setChildren(
            (students ?? []).map((student) => ({
              id: student.id,
              name: student.full_name,
              className: student.class_name || "—",
              admissionNumber: student.admission_number || "—",
              status: student.status || "Active",
            }))
          );
        }
      } catch (err) {
        console.error("Failed to load linked children:", err);
        if (active) {
          setError("Imeshindikana kupakia taarifa za watoto. Jaribu tena.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadChildren();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          My Children
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          View your children&apos;s school information and profiles.
        </p>
      </div>

      {loading && (
        <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          Loading children...
        </p>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && children.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-semibold text-slate-900">
            No children linked yet
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Contact your school administrator to link your parent account
            to your child&apos;s student record.
          </p>
        </div>
      )}

      {!loading && !error && children.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2">
          {children.map((child) => (
            <div
              key={child.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-200 p-5">
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-green-100 text-xl font-bold text-green-700">
                    {child.name.charAt(0)}
                  </div>
                  <div>
                    <h2 className="font-semibold text-slate-900">
                      {child.name}
                    </h2>
                    <p className="text-sm text-slate-500">
                      {child.className}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 p-5">
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">
                    Admission No.
                  </div>
                  <div className="mt-1 break-words text-sm font-semibold text-slate-900">
                    {child.admissionNumber}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs text-slate-500">
                    Status
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900">
                    {child.status}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 border-t border-slate-200 p-5">
                <Link
                  href={`/dashboard/children/${child.id}`}
                  className="rounded-xl bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800"
                >
                  View Profile
                </Link>
                <Link
                  href={`/dashboard/attendance?student=${child.id}`}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Attendance
                </Link>
                <Link
                  href={`/dashboard/results?student=${child.id}`}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Results
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
