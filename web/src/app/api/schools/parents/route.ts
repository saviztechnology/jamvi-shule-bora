
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient, type SupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let createdUserId: string | null = null;
  let admin: SupabaseClient | null = null;

  try {
    // 1. Thibitisha mtumiaji aliyeingia
    const supabase = await createServerClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Lazima uingie kwenye mfumo kwanza." },
        { status: 401 }
      );
    }

    // 2. Pata role na shule ya mtumiaji
    const { data: actor, error: actorError } = await supabase
      .from("profiles")
      .select("id, role, school_id")
      .eq("id", user.id)
      .single();

    if (
      actorError ||
      !actor ||
      !["admin", "director", "academic_master"].includes(actor.role)
    ) {
      return NextResponse.json(
        { error: "Huna ruhusa ya kuunda akaunti ya mzazi." },
        { status: 403 }
      );
    }

    // 3. Soma na hakiki taarifa
    const body = await request.json();

    const fullName =
      typeof body.fullName === "string" ? body.fullName.trim() : "";

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : "";

    const password =
      typeof body.password === "string" ? body.password : "";

    const schoolId =
      typeof body.schoolId === "string" ? body.schoolId.trim() : "";

    if (
      fullName.length < 2 ||
      fullName.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 ||
      password.length > 128 ||
      !UUID_PATTERN.test(schoolId)
    ) {
      return NextResponse.json(
        {
          error:
            "Jina, email, password au kitambulisho cha shule si sahihi. Password iwe na angalau herufi 8.",
        },
        { status: 400 }
      );
    }

    // 4. Zuia admin/director kutumia shule nyingine
    if (actor.school_id !== schoolId) {
      return NextResponse.json(
        { error: "Unaweza kuunda mzazi ndani ya shule yako tu." },
        { status: 403 }
      );
    }

    // 5. Tengeneza admin client upande wa server pekee
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: "Mipangilio ya Supabase server haijakamilika." },
        { status: 500 }
      );
    }

    admin = createAdminClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 6. Hakikisha shule ipo
    const { data: school, error: schoolError } = await admin
      .from("schools")
      .select("id")
      .eq("id", schoolId)
      .maybeSingle();

    if (schoolError) {
      console.error("Parent school lookup failed:", schoolError);

      return NextResponse.json(
        { error: "Imeshindikana kuthibitisha shule." },
        { status: 500 }
      );
    }

    if (!school) {
      return NextResponse.json(
        { error: "Shule iliyochaguliwa haipo." },
        { status: 404 }
      );
    }

    // 7. Unda akaunti ya mzazi.
    // Trigger on_auth_user_created itaunda profile moja kwa moja.
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
        },
      });

    if (createError || !created.user) {
      console.error(
        "Parent Auth user creation failed:",
        createError?.message
      );

      return NextResponse.json(
        {
          error:
            createError?.message ||
            "Imeshindikana kutengeneza akaunti ya mzazi.",
        },
        { status: 400 }
      );
    }

    createdUserId = created.user.id;

    // 8. Sasisha profile iliyoundwa na trigger; usiingize profile ya pili.
    const { data: savedProfile, error: profileError } = await admin
      .from("profiles")
      .update({
        full_name: fullName,
        role: "parent",
        school_id: schoolId,
      })
      .eq("id", created.user.id)
      .select("id")
      .maybeSingle();

    if (profileError || !savedProfile) {
      console.error("Parent profile update failed:", {
        message: profileError?.message ?? "Profile haikupatikana.",
        code: profileError?.code ?? null,
        details: profileError?.details ?? null,
        hint: profileError?.hint ?? null,
      });

      // Safisha profile iliyoundwa na trigger kabla ya kufuta akaunti.
      const { error: profileCleanupError } = await admin
        .from("profiles")
        .delete()
        .eq("id", created.user.id);

      if (profileCleanupError) {
        console.error(
          "Parent profile cleanup failed:",
          profileCleanupError.message
        );
      }

      const { error: deleteError } =
        await admin.auth.admin.deleteUser(created.user.id);

      if (deleteError) {
        console.error(
          "Failed to roll back parent Auth user:",
          deleteError.message
        );
      } else {
        createdUserId = null;
      }

      return NextResponse.json(
        {
          error:
            "Imeshindikana kuhifadhi profile ya mzazi. " +
            (deleteError
              ? "Akaunti ya Auth haikuweza kufutwa kiotomatiki; kagua Supabase Auth."
              : "Akaunti mpya imeondolewa."),
        },
        { status: 500 }
      );
    }

    // 9. Mafanikio
    createdUserId = null;

    return NextResponse.json(
      {
        message:
          "Akaunti ya mzazi imeundwa. Mzazi atahitaji kuthibitisha email yake.",
        user: {
          id: created.user.id,
          email: created.user.email,
          fullName,
          role: "parent",
          schoolId,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create parent account failed:", error);

    // Safisha akaunti ikiwa hitilafu imetokea baada ya kuundwa.
    if (admin && createdUserId) {
      const { error: profileCleanupError } = await admin
        .from("profiles")
        .delete()
        .eq("id", createdUserId);

      if (profileCleanupError) {
        console.error(
          "Parent profile cleanup failed:",
          profileCleanupError.message
        );
      }

      const { error: cleanupError } =
        await admin.auth.admin.deleteUser(createdUserId);

      if (cleanupError) {
        console.error(
          "Parent account cleanup failed:",
          cleanupError.message
        );
      }
    }

    return NextResponse.json(
      { error: "Ombi halijakamilika. Hakiki taarifa ulizotuma." },
      { status: 500 }
    );
  }
}
