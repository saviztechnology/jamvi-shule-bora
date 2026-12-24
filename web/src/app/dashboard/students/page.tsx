
"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLanguage } from "@/lib/language";
import { createClient } from "@/lib/supabase/client";

type StudentStatus = "Active" | "Inactive";
type Gender = "Male" | "Female";

type Student = {
  id: string;
  admissionNumber: string;
  name: string;
  gender: Gender;
  className: string;
  parentName: string;
  phone: string;
  status: StudentStatus;
  photoUrl: string | null;
};

type StudentForm = {
  admissionNumber: string;
  name: string;
  gender: Gender;
  className: string;
  parentName: string;
  phone: string;
  status: StudentStatus;
};

const emptyForm: StudentForm = {
  admissionNumber: "",
  name: "",
  gender: "Male",
  className: "Form 1",
  parentName: "",
  phone: "",
  status: "Active",
};

const MAX_PHOTO_SIZE = 2 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export default function StudentsPage() {
  const { t } = useLanguage();
  const supabase = useMemo(() => createClient(), []);

  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedStudent, setSelectedStudent] =
    useState<Student | null>(null);

  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<StudentForm>(emptyForm);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const canAddStudent =
    role === "admin" || role === "academic_master";

  const resetStudentForm = () => {
    setForm(emptyForm);
    setPhotoFile(null);
    setPhotoPreview(null);
    setError("");
    setShowForm(false);
  };

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        setError(
          t(
            "Tafadhali ingia kwenye akaunti yako tena.",
            "Please sign in to your account again."
          )
        );
        setStudents([]);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, school_id")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      setRole(profile.role ?? "");
      setSchoolId(profile.school_id ?? null);

      if (!profile.school_id) {
        setStudents([]);
        setError(
          t(
            "Akaunti hii haijaunganishwa na shule. Chagua au unganisha shule kabla ya kusimamia wanafunzi.",
            "This account is not linked to a school. Select or link a school before managing students."
          )
        );
        return;
      }

      const { data, error: studentsError } = await supabase
        .from("students")
        .select(
          "id, admission_number, full_name, gender, class_name, parent_name, phone, status, photo_url"
        )
        .eq("school_id", profile.school_id)
        .order("created_at", { ascending: false });

      if (studentsError) throw studentsError;

      const mappedStudents: Student[] = (data ?? []).map((row) => ({
        id: row.id,
        admissionNumber: row.admission_number,
        name: row.full_name,
        gender: row.gender as Gender,
        className: row.class_name,
        parentName: row.parent_name ?? "",
        phone: row.phone ?? "",
        status: row.status as StudentStatus,
        photoUrl: row.photo_url ?? null,
      }));

      setStudents(mappedStudents);
    } catch (err) {
      console.error("Failed to load students:", err);

      setError(
        t(
          "Imeshindikana kupakia wanafunzi. Hakikisha umeingia na ruhusa za akaunti yako ziko sahihi.",
          "Could not load students. Check your sign-in and account permissions."
        )
      );

      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [supabase, t]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchStudents());
  }, [fetchStudents, refreshKey]);

  const filteredStudents = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    return students.filter((student) => {
      const matchesSearch =
        student.name.toLowerCase().includes(searchText) ||
        student.admissionNumber.toLowerCase().includes(searchText) ||
        student.parentName.toLowerCase().includes(searchText);

      const matchesClass =
        classFilter === "All" || student.className === classFilter;

      const matchesStatus =
        statusFilter === "All" || student.status === statusFilter;

      return matchesSearch && matchesClass && matchesStatus;
    });
  }, [students, search, classFilter, statusFilter]);

  const totalStudents = students.length;

  const activeStudents = students.filter(
    (student) => student.status === "Active"
  ).length;

  const maleStudents = students.filter(
    (student) => student.gender === "Male"
  ).length;

  const femaleStudents = students.filter(
    (student) => student.gender === "Female"
  ).length;

  const translateStatus = (status: StudentStatus) =>
    status === "Active"
      ? t("Hai", "Active")
      : t("Haitumiki", "Inactive");

  const translateGender = (gender: Gender) =>
    gender === "Male"
      ? t("Kiume", "Male")
      : t("Kike", "Female");

  function handlePhotoChange(file: File | undefined) {
    setError("");
    setPhotoFile(null);
    setPhotoPreview(null);

    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setError(
        t(
          "Chagua picha ya JPG, PNG au WebP pekee.",
          "Please select a JPG, PNG or WebP image."
        )
      );
      return;
    }

    if (file.size > MAX_PHOTO_SIZE) {
      setError(
        t(
          "Ukubwa wa picha usizidi 2MB.",
          "Photo size must not exceed 2MB."
        )
      );
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoFile(file);
        setPhotoPreview(reader.result);
      } else {
        setError(
          t(
            "Imeshindikana kusoma picha.",
            "Could not read the image."
          )
        );
      }
    };

    reader.onerror = () => {
      setPhotoFile(null);
      setPhotoPreview(null);

      setError(
        t(
          "Imeshindikana kusoma picha.",
          "Could not read the image."
        )
      );
    };

    reader.readAsDataURL(file);
  }

  async function handleAddStudent(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!schoolId) {
      setError(
        t(
          "Akaunti haina shule iliyounganishwa.",
          "No school is linked to this account."
        )
      );
      return;
    }

    if (!canAddStudent) {
      setError(
        t(
          "Ni Academic Master au Admin pekee anayeweza kuongeza mwanafunzi.",
          "Only an Academic Master or Admin can add a student."
        )
      );
      return;
    }

    if (!photoFile) {
      setError(
        t(
          "Picha ya mwanafunzi ni lazima kabla ya kuhifadhi.",
          "Student passport photo is required before saving."
        )
      );
      return;
    }

    if (!ALLOWED_PHOTO_TYPES.includes(photoFile.type)) {
      setError(
        t(
          "Aina ya picha hairuhusiwi.",
          "Invalid photo format."
        )
      );
      return;
    }

    if (photoFile.size > MAX_PHOTO_SIZE) {
      setError(
        t(
          "Picha isizidi 2MB.",
          "Photo must not exceed 2MB."
        )
      );
      return;
    }

    if (!form.admissionNumber.trim() || !form.name.trim()) {
      setError(
        t(
          "Jaza namba ya usajili na jina la mwanafunzi.",
          "Enter the admission number and student name."
        )
      );
      return;
    }

    setSaving(true);

    let uploadedPath: string | null = null;

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Authentication required.");
      }

      const extension =
        photoFile.type === "image/png"
          ? "png"
          : photoFile.type === "image/webp"
            ? "webp"
            : "jpg";

      const filePath =
        `${user.id}/${schoolId}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("student-photos")
        .upload(filePath, photoFile, {
          contentType: photoFile.type,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      uploadedPath = filePath;

      const {
        data: { publicUrl },
      } = supabase.storage
        .from("student-photos")
        .getPublicUrl(filePath);

      const { error: insertError } = await supabase
        .from("students")
        .insert({
          school_id: schoolId,
          admission_number: form.admissionNumber.trim(),
          full_name: form.name.trim(),
          gender: form.gender,
          class_name: form.className,
          parent_name: form.parentName.trim(),
          phone: form.phone.trim(),
          status: form.status,
          photo_url: publicUrl,
          photo_path: filePath,
        });

      if (insertError) throw insertError;

      setForm(emptyForm);
      setPhotoFile(null);
      setPhotoPreview(null);
      setShowForm(false);

      setNotice(
        t(
          "Mwanafunzi na picha yake wamehifadhiwa kwa mafanikio.",
          "Student and photo saved successfully."
        )
      );

      setRefreshKey((value) => value + 1);
    } catch (err) {
      console.error("Failed to add student:", err);

      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage
          .from("student-photos")
          .remove([uploadedPath]);

        if (cleanupError) {
          console.error(
            "Failed to remove unused student photo:",
            cleanupError
          );
        }
      }

      const message =
        err instanceof Error ? err.message : "";

      if (
        message.toLowerCase().includes("duplicate") ||
        message.toLowerCase().includes("unique")
      ) {
        setError(
          t(
            "Namba hii ya usajili tayari inatumika kwenye shule hii.",
            "This admission number is already used in this school."
          )
        );
      } else {
        setError(
          t(
            "Imeshindikana kuhifadhi mwanafunzi au picha. Hakikisha Storage bucket na ruhusa zake ziko sahihi.",
            "Could not save student or photo. Check the Storage bucket and its permissions."
          )
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            {t("Usimamizi wa Shule", "School Management")}
          </p>

          <h1 className="mt-1 text-3xl font-black text-slate-900">
            {t("Wanafunzi", "Students")}
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            {t(
              "Simamia na fuatilia wanafunzi wote wa shule.",
              "Manage and monitor all students in the school."
            )}
          </p>
        </div>

        {canAddStudent && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setNotice("");
              setForm(emptyForm);
              setPhotoFile(null);
              setPhotoPreview(null);
              setShowForm(true);
            }}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
          >
            {t("+ Ongeza Mwanafunzi", "+ Add Student")}
          </button>
        )}
      </div>

      {error && !showForm && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {notice}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: t("Jumla ya Wanafunzi", "Total Students"),
            value: totalStudents,
            color: "text-slate-900",
          },
          {
            label: t("Wanafunzi Hai", "Active Students"),
            value: activeStudents,
            color: "text-emerald-600",
          },
          {
            label: t("Wanafunzi wa Kiume", "Male Students"),
            value: maleStudents,
            color: "text-slate-900",
          },
          {
            label: t("Wanafunzi wa Kike", "Female Students"),
            value: femaleStudents,
            color: "text-slate-900",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <p className="text-sm text-slate-500">{item.label}</p>

            <p className={`mt-2 text-3xl font-black ${item.color}`}>
              {loading ? "—" : item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">
              {t("Tafuta", "Search")}
            </label>

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t(
                "Tafuta jina, namba ya usajili au mzazi...",
                "Search name, admission or parent..."
              )}
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">
              {t("Darasa", "Class")}
            </label>

            <select
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
            >
              <option value="All">
                {t("Madarasa Yote", "All Classes")}
              </option>
              <option value="Form 1">Form 1</option>
              <option value="Form 2">Form 2</option>
              <option value="Form 3">Form 3</option>
              <option value="Form 4">Form 4</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">
              {t("Hali", "Status")}
            </label>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
            >
              <option value="All">
                {t("Hali Zote", "All Status")}
              </option>
              <option value="Active">{t("Hai", "Active")}</option>
              <option value="Inactive">
                {t("Haitumiki", "Inactive")}
              </option>
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-bold text-slate-900">
              {t("Orodha ya Wanafunzi", "Student List")}
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              {t("Wanafunzi waliopatikana:", "Students found:")}{" "}
              {loading ? "..." : filteredStudents.length}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {t("Onyesha upya", "Refresh")}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="bg-slate-50">
              <tr>
                {[
                  t("Namba ya Usajili", "Admission"),
                  t("Mwanafunzi", "Student"),
                  t("Jinsia", "Gender"),
                  t("Darasa", "Class"),
                  t("Mzazi / Mlezi", "Parent / Guardian"),
                  t("Hali", "Status"),
                  t("Kitendo", "Action"),
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wide text-slate-400"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredStudents.map((student) => (
                <tr key={student.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4 text-sm font-semibold text-slate-700">
                    {student.admissionNumber}
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        {student.photoUrl ? (
                          <Image
                            src={student.photoUrl}
                            alt={student.name}
                            width={40}
                            height={48}
                            unoptimized
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs font-bold text-slate-400">
                            {student.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {student.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {student.phone}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4 text-sm text-slate-600">
                    {translateGender(student.gender)}
                  </td>

                  <td className="px-5 py-4 text-sm font-semibold text-slate-700">
                    {student.className}
                  </td>

                  <td className="px-5 py-4 text-sm text-slate-600">
                    {student.parentName}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        student.status === "Active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {translateStatus(student.status)}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(student)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      {t("Angalia", "View")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {loading && (
          <div className="p-10 text-center text-sm text-slate-500">
            {t("Inapakia wanafunzi...", "Loading students...")}
          </div>
        )}

        {!loading && !error && filteredStudents.length === 0 && (
          <div className="p-10 text-center">
            <p className="font-semibold text-slate-700">
              {t("Hakuna mwanafunzi aliyepatikana", "No students found")}
            </p>

            <p className="mt-1 text-sm text-slate-400">
              {t(
                "Jaribu kubadilisha utafutaji au vichujio, au ongeza mwanafunzi mpya.",
                "Try changing your search or filters, or add a new student."
              )}
            </p>
          </div>
        )}
      </div>

      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-6 w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  {t("Wasifu wa Mwanafunzi", "Student Profile")}
                </p>

                <h2 className="mt-1 text-2xl font-black text-slate-900">
                  {selectedStudent.name}
                </h2>
              </div>

              <button
                type="button"
                aria-label={t("Funga", "Close")}
                onClick={() => setSelectedStudent(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                ×
              </button>
            </div>

            <div className="mt-6 flex justify-center">
              <div className="h-44 w-36 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                {selectedStudent.photoUrl ? (
                  <Image
                    src={selectedStudent.photoUrl}
                    alt={selectedStudent.name}
                    width={144}
                    height={176}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-4xl font-black text-slate-400">
                    {selectedStudent.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-400">
                  {t("Namba ya Usajili", "Admission Number")}
                </p>

                <p className="mt-1 font-bold text-slate-800">
                  {selectedStudent.admissionNumber}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-400">
                  {t("Darasa", "Class")}
                </p>

                <p className="mt-1 font-bold text-slate-800">
                  {selectedStudent.className}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-400">
                  {t("Jinsia", "Gender")}
                </p>

                <p className="mt-1 font-bold text-slate-800">
                  {translateGender(selectedStudent.gender)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs text-slate-400">
                  {t("Hali", "Status")}
                </p>

                <p className="mt-1 font-bold text-emerald-700">
                  {translateStatus(selectedStudent.status)}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2">
                <p className="text-xs text-slate-400">
                  {t("Mzazi / Mlezi", "Parent / Guardian")}
                </p>

                <p className="mt-1 font-bold text-slate-800">
                  {selectedStudent.parentName}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {selectedStudent.phone}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                {t("Funga", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <form
            onSubmit={handleAddStudent}
            className="my-6 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  {t("Usimamizi wa Shule", "School Management")}
                </p>

                <h2 className="mt-1 text-2xl font-black text-slate-900">
                  {t("Ongeza Mwanafunzi", "Add Student")}
                </h2>
              </div>

              <button
                type="button"
                aria-label={t("Funga", "Close")}
                onClick={resetStudentForm}
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                ×
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-700">
                  {t(
                    "Picha ya Passport ya Mwanafunzi",
                    "Student Passport Photo"
                  )}{" "}
                  *
                </label>

                <div className="mt-2 flex flex-col gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center">
                  <div className="flex h-36 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {photoPreview ? (
                      <Image
                        src={photoPreview}
                        alt="Student passport photo preview"
                        width={112}
                        height={144}
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="px-2 text-center text-xs text-slate-400">
                        {t(
                          "Hakuna picha iliyochaguliwa",
                          "No photo selected"
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex-1">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      required
                      onChange={(event) => {
                        handlePhotoChange(
                          event.target.files?.[0]
                        );
                      }}
                      className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-4 file:py-2 file:font-bold file:text-emerald-700 hover:file:bg-emerald-200"
                    />

                    <p className="mt-2 text-xs text-slate-500">
                      {t(
                        "Chagua picha safi ya uso wa mwanafunzi, inayofanana na picha ya passport. JPG, PNG au WebP. Ukubwa usizidi 2MB.",
                        "Select a clear passport-style student portrait. JPG, PNG or WebP. Maximum size 2MB."
                      )}
                    </p>

                    {photoFile && (
                      <p className="mt-2 text-xs font-semibold text-emerald-700">
                        {t(
                          "Picha imechaguliwa tayari.",
                          "Photo selected successfully."
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <label className="text-sm font-semibold text-slate-700">
                {t("Namba ya Usajili", "Admission Number")} *

                <input
                  required
                  value={form.admissionNumber}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      admissionNumber: event.target.value,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-emerald-500"
                  placeholder="JSB006"
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                {t("Jina Kamili", "Full Name")} *

                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      name: event.target.value,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-emerald-500"
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                {t("Jinsia", "Gender")} *

                <select
                  value={form.gender}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      gender: event.target.value as Gender,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-emerald-500"
                >
                  <option value="Male">{t("Kiume", "Male")}</option>
                  <option value="Female">{t("Kike", "Female")}</option>
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700">
                {t("Darasa", "Class")} *

                <select
                  required
                  value={form.className}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      className: event.target.value,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-emerald-500"
                >
                  <option value="Form 1">Form 1</option>
                  <option value="Form 2">Form 2</option>
                  <option value="Form 3">Form 3</option>
                  <option value="Form 4">Form 4</option>
                </select>
              </label>

              <label className="text-sm font-semibold text-slate-700">
                {t(
                  "Jina la Mzazi / Mlezi",
                  "Parent / Guardian Name"
                )}

                <input
                  value={form.parentName}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      parentName: event.target.value,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-emerald-500"
                />
              </label>

              <label className="text-sm font-semibold text-slate-700">
                {t(
                  "Simu ya Mzazi / Mlezi",
                  "Parent / Guardian Phone"
                )}

                <input
                  type="tel"
                  value={form.phone}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      phone: event.target.value,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 font-normal outline-none focus:border-emerald-500"
                />
              </label>

              <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                {t("Hali ya Mwanafunzi", "Student Status")}

                <select
                  value={form.status}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      status: event.target.value as StudentStatus,
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-emerald-500"
                >
                  <option value="Active">{t("Hai", "Active")}</option>
                  <option value="Inactive">
                    {t("Haitumiki", "Inactive")}
                  </option>
                </select>
              </label>
            </div>

            {error && (
              <p role="alert" className="mt-4 text-sm text-red-600">
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={resetStudentForm}
                disabled={saving}
                className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                {t("Ghairi", "Cancel")}
              </button>

              <button
                type="submit"
                disabled={saving || !photoFile}
                className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving
                  ? t("Inahifadhi...", "Saving...")
                  : t("Hifadhi Mwanafunzi", "Save Student")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
