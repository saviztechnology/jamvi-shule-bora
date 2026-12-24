
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // 1. Hakikisha kuna mtumiaji aliyeingia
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

    // 2. Hakikisha mtumiaji ni Platform Owner
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.role !== "owner") {
      return NextResponse.json(
        { error: "Huna ruhusa ya kutengeneza akaunti." },
        { status: 403 }
      );
    }

    // 3. Soma na hakiki taarifa zilizotumwa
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
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        schoolId
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Jina, email, password au kitambulisho cha shule si sahihi. Password iwe na angalau herufi 8.",
        },
        { status: 400 }
      );
    }

    // 4. Unda client ya siri inayotumika server pekee
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: "Mipangilio ya Supabase server haijakamilika." },
        { status: 500 }
      );
    }

    const admin = createAdminClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 5. Hakikisha shule ipo
    const { data: school, error: schoolError } = await admin
      .from("schools")
      .select("id")
      .eq("id", schoolId)
      .maybeSingle();

    if (schoolError) {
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

    // 6. Tengeneza akaunti ya mkurugenzi
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: false,
        user_metadata: {
          full_name: fullName,
        },
      });

    if (createError || !created.user) {
      return NextResponse.json(
        {
          error:
            createError?.message || "Imeshindikana kutengeneza akaunti.",
        },
        { status: 400 }
      );
    }

    // 7. Weka role na shule kwenye profile
    const { error: saveProfileError } = await admin
      .from("profiles")
      .upsert(
        {
          id: created.user.id,
          full_name: fullName,
          role: "director",
          school_id: schoolId,
        },
        { onConflict: "id" }
      );

    if (saveProfileError) {
      // Ondoa akaunti ikiwa profile haikuweza kuhifadhiwa
      await admin.auth.admin.deleteUser(created.user.id);

      return NextResponse.json(
        { error: "Akaunti imeshindikana kuunganishwa na shule." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message:
          "Akaunti ya mkurugenzi imetengenezwa. Mkurugenzi atahitaji kuthibitisha email yake.",
        user: {
          id: created.user.id,
          email: created.user.email,
          fullName,
          role: "director",
          schoolId,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Ombi halijakamilika. Hakiki taarifa ulizotuma." },
      { status: 400 }
    );
  }
}