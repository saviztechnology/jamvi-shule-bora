
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type StudentInfo = {
  id: string;
  full_name: string;
  admission_number: string | null;
  class_name: string | null;
  status: string | null;
};

type StaffInfo = {
  employee_number: string;
  full_name: string;
  gender: string | null;
  department: string | null;
  position: string | null;
  phone: string | null;
  employment_type: string;
  date_joined: string;
  status: string;
};

type AccountData = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  schoolId: string | null;
  schoolName: string;
  accountCreated: string | null;
  lastSignIn: string | null;
  emailVerified: boolean;
  avatarUrl: string | null;
  avatarPath: string | null;
  staff: StaffInfo | null;
  students: StudentInfo[];
};

const roleNames: Record<string, string> = {
  owner: "System Owner",
  admin: "School Administrator",
  director: "Director",
  accountant: "Accountant",
  teacher: "Teacher",
  parent: "Parent",
  academic_master: "Academic Master",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "Haijapatikana";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Haijapatikana";

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function InfoRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-gray-100 py-3 last:border-0 dark:border-gray-800 sm:flex-row sm:justify-between sm:gap-4">
      <span className="text-sm text-gray-500 dark:text-gray-400">
        {label}
      </span>
      <span className="break-words text-sm font-medium text-gray-900 dark:text-gray-100 sm:text-right">
        {value || "Haijapatikana"}
      </span>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
      <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-gray-100">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function AccountInformationPage() {
  const [account, setAccount] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;

    async function loadAccount() {
      try {
        const supabase = createClient();

        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error("Tafadhali ingia kwenye mfumo tena.");
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name, role, school_id, created_at")
          .eq("id", user.id)
          .single();

        if (profileError || !profile) {
          throw new Error("Imeshindikana kupata taarifa za akaunti.");
        }

        const { data: avatarData, error: avatarError } = await supabase
          .from("profile_avatars")
          .select("avatar_url, storage_path")
          .eq("user_id", user.id)
          .maybeSingle();

        if (avatarError) throw avatarError;

        let schoolName = "";

        if (profile.school_id) {
          const { data: school, error: schoolError } = await supabase
            .from("schools")
            .select("name")
            .eq("id", profile.school_id)
            .maybeSingle();

          if (schoolError) throw schoolError;

          schoolName = school?.name ?? "";
        }

        let staff: StaffInfo | null = null;

        if (profile.role !== "parent" && profile.role !== "owner") {
          const { data: staffData, error: staffError } = await supabase
            .from("staff")
            .select(
              "employee_number, full_name, gender, department, position, phone, employment_type, date_joined, status"
            )
            .eq("user_id", user.id)
            .maybeSingle();

          if (staffError) throw staffError;

          staff = staffData as StaffInfo | null;
        }

        let students: StudentInfo[] = [];

        if (profile.role === "parent") {
          const { data: links, error: linksError } = await supabase
            .from("parent_students")
            .select("student_id")
            .eq("parent_id", user.id);

          if (linksError) throw linksError;

          const studentIds = (links ?? []).map(
            (link) => link.student_id
          );

          if (studentIds.length > 0) {
            const { data: studentData, error: studentsError } =
              await supabase
                .from("students")
                .select(
                  "id, full_name, admission_number, class_name, status"
                )
                .in("id", studentIds)
                .order("full_name");

            if (studentsError) throw studentsError;

            students = (studentData ?? []) as StudentInfo[];
          }
        }

        if (!active) return;

        setAccount({
          id: user.id,
          fullName: profile.full_name ?? user.user_metadata?.full_name ?? "",
          email: user.email ?? "",
          role: profile.role,
          schoolId: profile.school_id,
          schoolName,
          accountCreated: user.created_at ?? profile.created_at ?? null,
          lastSignIn: user.last_sign_in_at ?? null,
          emailVerified: Boolean(user.email_confirmed_at),
          avatarUrl: avatarData?.avatar_url ?? null,
          avatarPath: avatarData?.storage_path ?? null,
          staff,
          students,
        });
      } catch (err) {
        console.error("Account information loading failed:", err);

        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Imeshindikana kupata taarifa za akaunti."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void Promise.resolve().then(() => loadAccount());

    return () => {
      active = false;
    };
  }, []);

  async function handleAvatarUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];

    if (!file || !account) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.type)) {
      setAvatarMessage("Tafadhali chagua picha ya JPG, PNG au WebP.");
      input.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setAvatarMessage("Picha imezidi 5 MB. Chagua picha ndogo zaidi.");
      input.value = "";
      return;
    }

    setAvatarUploading(true);
    setAvatarMessage("");

    let uploadedPath = "";

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user || user.id !== account.id) {
        throw new Error("Tafadhali ingia kwenye mfumo tena.");
      }

      const extension =
        file.type === "image/jpeg"
          ? "jpg"
          : file.type === "image/png"
            ? "png"
            : "webp";

      uploadedPath = `${user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(uploadedPath, file, {
          contentType: file.type,
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from("avatars")
        .getPublicUrl(uploadedPath);

      const newAvatarUrl = publicUrlData.publicUrl;

      const { error: saveError } = await supabase
        .from("profile_avatars")
        .upsert(
          {
            user_id: user.id,
            avatar_url: newAvatarUrl,
            storage_path: uploadedPath,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );

      if (saveError) {
        await supabase.storage.from("avatars").remove([uploadedPath]);
        uploadedPath = "";
        throw saveError;
      }

      const oldPath = account.avatarPath;

      setAccount((previous) =>
        previous
          ? {
              ...previous,
              avatarUrl: newAvatarUrl,
              avatarPath: uploadedPath,
            }
          : previous
      );

      if (oldPath && oldPath !== uploadedPath) {
        const { error: removeError } = await supabase.storage
          .from("avatars")
          .remove([oldPath]);

        if (removeError) {
          setAvatarMessage(
            "Picha mpya imehifadhiwa, lakini picha ya zamani haikuweza kufutwa."
          );
        } else {
          setAvatarMessage("Picha yako imebadilishwa kikamilifu.");
        }
      } else {
        setAvatarMessage("Picha yako imehifadhiwa kikamilifu.");
      }
    } catch (err) {
      console.error("Avatar upload failed:", err);

      setAvatarMessage(
        err instanceof Error
          ? err.message
          : "Imeshindikana kupakia picha. Jaribu tena."
      );
    } finally {
      setAvatarUploading(false);
      input.value = "";
    }
  }

  async function handleAvatarDelete() {
    if (!account || !account.avatarUrl) return;

    const confirmed = window.confirm(
      "Una uhakika unataka kufuta picha yako ya profile?"
    );

    if (!confirmed) return;

    setAvatarUploading(true);
    setAvatarMessage("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user || user.id !== account.id) {
        throw new Error("Tafadhali ingia kwenye mfumo tena.");
      }

      const { error: deleteError } = await supabase
        .from("profile_avatars")
        .delete()
        .eq("user_id", user.id);

      if (deleteError) throw deleteError;

      setAccount((previous) =>
        previous
          ? {
              ...previous,
              avatarUrl: null,
              avatarPath: null,
            }
          : previous
      );

      if (account.avatarPath) {
        const { error: storageError } = await supabase.storage
          .from("avatars")
          .remove([account.avatarPath]);

        if (storageError) {
          setAvatarMessage(
            "Picha imeondolewa kwenye akaunti, lakini faili lake halikuweza kufutwa kwenye Storage."
          );
        } else {
          setAvatarMessage("Picha yako imefutwa kikamilifu.");
        }
      } else {
        setAvatarMessage("Picha yako imeondolewa kwenye akaunti.");
      }
    } catch (err) {
      console.error("Avatar deletion failed:", err);

      setAvatarMessage(
        err instanceof Error
          ? err.message
          : "Imeshindikana kufuta picha. Jaribu tena."
      );
    } finally {
      setAvatarUploading(false);
    }
  }

  const sectionClass =
    "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900";

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Inapakia taarifa za akaunti...
        </p>
      </main>
    );
  }

  if (error || !account) {
    return (
      <main className="mx-auto max-w-5xl p-6">
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {error || "Taarifa za akaunti hazijapatikana."}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 text-gray-900 dark:text-gray-100 md:p-6">
      <header>
        <h1 className="text-2xl font-bold">Taarifa za Akaunti</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Angalia taarifa zako binafsi na taarifa za akaunti yako kwenye Jamvi Shule Bora.
        </p>
      </header>

      {/* Profile Picture */}
      <section className={sectionClass}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          {account.avatarUrl ? (
            <Image
              src={account.avatarUrl}
              alt="Profile picture"
              width={88}
              height={88}
              unoptimized
              className="h-[88px] w-[88px] shrink-0 rounded-full border-2 border-gray-200 object-cover dark:border-gray-700"
            />
          ) : (
            <div className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full bg-blue-100 text-3xl font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              {(account.fullName || account.email || "U")
                .charAt(0)
                .toUpperCase()}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">
              {account.fullName || "Mtumiaji"}
            </h2>

            <p className="text-sm text-gray-500 dark:text-gray-400">
              {roleNames[account.role] ?? account.role}
            </p>

            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Picha ya akaunti yako. JPG, PNG au WebP, kiwango cha juu 5 MB.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarUpload}
              disabled={avatarUploading}
              className="hidden"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {avatarUploading
                  ? "Inahifadhi..."
                  : account.avatarUrl
                    ? "Badilisha Picha"
                    : "Weka Picha"}
              </button>

              {account.avatarUrl && (
                <button
                  type="button"
                  onClick={handleAvatarDelete}
                  disabled={avatarUploading}
                  className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950"
                >
                  Futa Picha
                </button>
              )}
            </div>

            {avatarMessage && (
              <p
                className="mt-3 text-sm text-gray-600 dark:text-gray-300"
                role="status"
              >
                {avatarMessage}
              </p>
            )}
          </div>
        </div>
      </section>

      <Section title="Taarifa Binafsi">
        <InfoRow label="Jina Kamili" value={account.fullName} />
        <InfoRow label="Barua Pepe" value={account.email} />
        <InfoRow
          label="Uthibitisho wa Email"
          value={account.emailVerified ? "Imethibitishwa" : "Haijathibitishwa"}
        />
      </Section>

      <Section title="Taarifa za Akaunti">
        <InfoRow label="Account ID" value={account.id} />
        <InfoRow
          label="Aina ya Akaunti"
          value={roleNames[account.role] ?? account.role}
        />
        <InfoRow
          label="Tarehe ya Kufunguliwa"
          value={formatDate(account.accountCreated)}
        />
        <InfoRow
          label="Mara ya Mwisho Kuingia"
          value={formatDate(account.lastSignIn)}
        />
      </Section>

      <Section title="Taarifa za Shule">
        <InfoRow label="Jina la Shule" value={account.schoolName} />
        <InfoRow label="School ID" value={account.schoolId} />
      </Section>

      {account.staff && (
        <Section title="Taarifa za Ajira">
          <InfoRow
            label="Namba ya Mfanyakazi"
            value={account.staff.employee_number}
          />
          <InfoRow
            label="Jina"
            value={account.staff.full_name}
          />
          <InfoRow
            label="Jinsia"
            value={account.staff.gender}
          />
          <InfoRow
            label="Idara"
            value={account.staff.department}
          />
          <InfoRow
            label="Cheo"
            value={account.staff.position}
          />
          <InfoRow
            label="Simu"
            value={account.staff.phone}
          />
          <InfoRow
            label="Aina ya Ajira"
            value={account.staff.employment_type}
          />
          <InfoRow
            label="Tarehe ya Kuajiriwa"
            value={formatDate(account.staff.date_joined)}
          />
          <InfoRow
            label="Hali ya Ajira"
            value={account.staff.status}
          />
        </Section>
      )}

      {account.role === "parent" && (
        <Section title="Watoto Wangu">
          {account.students.length === 0 ? (
            <p className="py-3 text-sm text-gray-500 dark:text-gray-400">
              Hakuna mwanafunzi aliyeunganishwa na akaunti yako kwa sasa.
            </p>
          ) : (
            <div className="space-y-3">
              {account.students.map((student) => (
                <div
                  key={student.id}
                  className="rounded-lg border border-gray-200 p-4 dark:border-gray-700"
                >
                  <h3 className="font-semibold">
                    {student.full_name}
                  </h3>

                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <InfoRow
                      label="Namba ya Usajili"
                      value={student.admission_number}
                    />
                    <InfoRow
                      label="Darasa"
                      value={student.class_name}
                    />
                    <InfoRow
                      label="Hali"
                      value={student.status}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section title="Usalama na Mipangilio">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/dashboard/change-password"
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-blue-700"
          >
            Badili Password
          </Link>

          <Link
            href="/dashboard/settings"
            className="rounded-lg border border-gray-300 px-4 py-2.5 text-center text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            Mipangilio ya Akaunti
          </Link>
        </div>
      </Section>
    </main>
  );
}
