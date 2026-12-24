
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

const ROLE_IDS = {
  teacher: "2cdf9a4e-137d-438c-8ccf-eed9011006e3",
  accountant: "c66aaa18-7469-4597-b4b2-f914692e936e",
  academic_master: "2065e895-ad60-4013-9618-b73a454b8880",
  admin: "ed188052-098c-43ff-b749-7d1c7d9e40f2",
} as const;

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Supabase server configuration missing: check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message);
  }
  return "Unknown server error";
}

export async function POST(request: Request) {
  let createdUserId: string | null = null;

  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!url || !anonKey) {
      throw new Error(
        "Supabase configuration missing: check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
    }

    const cookieStore = await cookies();

    const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Cookie updates may be unavailable in some contexts.
          }
        },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Tafadhali ingia tena kwenye mfumo." },
        { status: 401 }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, school_id")
      .eq("id", user.id)
      .single();

    if (
      profileError ||
      !profile?.school_id ||
      !["director", "admin", "academic_master"].includes(profile.role)
    ) {
      return NextResponse.json(
        { error: "Huna ruhusa ya kuunda akaunti za watumishi." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const {
      employeeId,
      name,
      gender,
      department,
      position,
      phone,
      employmentType,
      dateJoined,
      status,
      accountRole,
      email,
      password,
    } = body;

    if (
      typeof employeeId !== "string" ||
      !employeeId.trim() ||
      typeof name !== "string" ||
      !name.trim() ||
      typeof dateJoined !== "string" ||
      !dateJoined ||
      !["teacher", "accountant", "academic_master", "admin"].includes(accountRole)
    ) {
      return NextResponse.json(
        { error: "Jaza Employee ID, jina, tarehe na role sahihi." },
        { status: 400 }
      );
    }

    if (
      profile.role === "academic_master" &&
      accountRole !== "teacher"
    ) {
      return NextResponse.json(
        { error: "Academic Master anaweza kuunda akaunti za walimu pekee." },
        { status: 403 }
      );
    }
    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return NextResponse.json(
        { error: "Weka email sahihi na password yenye angalau herufi 8." },
        { status: 400 }
      );
    }

    if (
      !["Full Time", "Part Time", "Contract"].includes(employmentType) ||
      !["Active", "Inactive"].includes(status)
    ) {
      return NextResponse.json(
        { error: "Employment Type au Status si sahihi." },
        { status: 400 }
      );
    }

    const admin = getAdminClient();

    const { data: existingStaff, error: staffCheckError } = await admin
      .from("staff")
      .select("id")
      .eq("school_id", profile.school_id)
      .eq("employee_number", employeeId.trim())
      .maybeSingle();

    if (staffCheckError) {
      throw new Error(`Staff duplicate check failed: ${staffCheckError.message}`);
    }

    if (existingStaff) {
      return NextResponse.json(
        { error: "Employee ID hii tayari imetumika kwenye shule hii." },
        { status: 409 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    const { data: authData, error: createError } =
      await admin.auth.admin.createUser({
        email: normalizedEmail,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: name.trim(),
        },
      });

    if (createError || !authData.user) {
      return NextResponse.json(
        {
          error: `Supabase Auth: ${
            createError?.message || "Imeshindikana kuunda akaunti."
          }`,
        },
        { status: 400 }
      );
    }

    createdUserId = authData.user.id;

    // Trigger ya Auth inatarajiwa kuwa imetengeneza profiles row.
    // select() inathibitisha kuwa rekodi imepatikana na kusasishwa.
    const { data: updatedProfiles, error: updateProfileError } = await admin
      .from("profiles")
      .update({
        full_name: name.trim(),
        role: accountRole,
        school_id: profile.school_id,
      })
      .eq("id", createdUserId)
      .select("id");

    if (updateProfileError) {
      throw new Error(`Updating profile failed: ${updateProfileError.message}`);
    }

    if (!updatedProfiles || updatedProfiles.length === 0) {
      throw new Error(
        "Hakuna rekodi ya profiles iliyopatikana kwa mtumiaji mpya. Kagua trigger ya handle_new_user()."
      );
    }

    const { error: userRoleError } = await admin
      .from("user_roles")
      .insert({
        user_id: createdUserId,
        role_id: ROLE_IDS[accountRole as keyof typeof ROLE_IDS],
      });

    if (userRoleError) {
      throw new Error(`Saving user role failed: ${userRoleError.message}`);
    }

    const { data: savedStaff, error: saveStaffError } = await admin
      .from("staff")
      .insert({
        school_id: profile.school_id,
        user_id: createdUserId,
        employee_number: employeeId.trim(),
        full_name: name.trim(),
        gender: gender || null,
        department: department || null,
        position: typeof position === "string" ? position.trim() || null : null,
        phone: typeof phone === "string" ? phone.trim() || null : null,
        employment_type: employmentType,
        date_joined: dateJoined,
        status,
      })
      .select("id, user_id, employee_number, full_name")
      .single();

    if (saveStaffError) {
      throw new Error(`Saving staff record failed: ${saveStaffError.message}`);
    }

    createdUserId = null;

    return NextResponse.json(
      {
        success: true,
        staff: savedStaff,
        message: "Mtumishi na akaunti yake wamehifadhiwa kikamilifu.",
      },
      { status: 201 }
    );
  } catch (error) {
    const details = errorMessage(error);
    console.error("Staff account creation failed:", details);

    if (createdUserId) {
      try {
        const admin = getAdminClient();
        const { error: deleteError } = await admin.auth.admin.deleteUser(
          createdUserId
        );

        if (deleteError) {
          console.error(
            "Rollback: deleting newly created auth user failed:",
            deleteError.message
          );
        }
      } catch (rollbackError) {
        console.error(
          "Rollback failed:",
          errorMessage(rollbackError)
        );
      }
    }

    return NextResponse.json(
      {
        error: `Imeshindikana kuhifadhi mtumishi na akaunti yake. Sababu: ${details}`,
      },
      { status: 500 }
    );
  }
}


