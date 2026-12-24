
import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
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

    // 2. Thibitisha role ya mtumiaji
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
        { error: "Huna ruhusa ya kuunganisha mzazi na mwanafunzi." },
        { status: 403 }
      );
    }

    // 3. Pokea na hakiki taarifa
    const body = await request.json();

    const parentId =
      typeof body.parentId === "string" ? body.parentId.trim() : "";
    const studentId =
      typeof body.studentId === "string" ? body.studentId.trim() : "";
    const schoolId =
      typeof body.schoolId === "string" ? body.schoolId.trim() : "";

    if (
      !UUID_PATTERN.test(parentId) ||
      !UUID_PATTERN.test(studentId) ||
      !UUID_PATTERN.test(schoolId)
    ) {
      return NextResponse.json(
        { error: "Parent ID, Student ID au School ID si sahihi." },
        { status: 400 }
      );
    }

    // 4. Admin/director anaweza kufanya kazi ndani ya shule yake tu.
    // Owner anaweza kuchagua shule yoyote iliyopo.
    if (actor.role !== "owner" && actor.school_id !== schoolId) {
      return NextResponse.json(
        { error: "Unaweza kuunganisha akaunti ndani ya shule yako tu." },
        { status: 403 }
      );
    }

    // 5. Tumia service role upande wa server pekee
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

    // 6. Hakiki kuwa shule ipo
    const { data: school, error: schoolError } = await admin
      .from("schools")
      .select("id")
      .eq("id", schoolId)
      .maybeSingle();

    if (schoolError) {
      console.error("Verify school failed:", schoolError.message);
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

    // 7. Hakiki kuwa akaunti ni ya mzazi wa shule hiyo
    const { data: parent, error: parentError } = await admin
      .from("profiles")
      .select("id, role, school_id")
      .eq("id", parentId)
      .maybeSingle();

    if (parentError) {
      console.error("Verify parent failed:", parentError.message);
      return NextResponse.json(
        { error: "Imeshindikana kuthibitisha akaunti ya mzazi." },
        { status: 500 }
      );
    }

    if (
      !parent ||
      parent.role !== "parent" ||
      parent.school_id !== schoolId
    ) {
      return NextResponse.json(
        { error: "Akaunti ya mzazi haipo au haijasajiliwa katika shule hii." },
        { status: 400 }
      );
    }

    // 8. Hakiki kuwa mwanafunzi yuko katika shule hiyo hiyo
    const { data: student, error: studentError } = await admin
      .from("students")
      .select("id, school_id")
      .eq("id", studentId)
      .maybeSingle();

    if (studentError) {
      console.error("Verify student failed:", studentError.message);
      return NextResponse.json(
        { error: "Imeshindikana kuthibitisha mwanafunzi." },
        { status: 500 }
      );
    }

    if (!student || student.school_id !== schoolId) {
      return NextResponse.json(
        { error: "Mwanafunzi hayupo katika shule iliyochaguliwa." },
        { status: 400 }
      );
    }

    // 9. Hifadhi uhusiano wa mzazi na mwanafunzi
    const { data: link, error: linkError } = await admin
      .from("parent_students")
      .insert({
        parent_id: parentId,
        student_id: studentId,
        school_id: schoolId,
      })
      .select("id, parent_id, student_id, school_id, created_at")
      .single();

    if (linkError) {
      if (linkError.code === "23505") {
        return NextResponse.json(
          { error: "Mzazi huyu tayari ameunganishwa na mwanafunzi huyu." },
          { status: 409 }
        );
      }

      console.error("Create parent-student link failed:", linkError.message);

      return NextResponse.json(
        { error: "Imeshindikana kuhifadhi uhusiano wa mzazi na mwanafunzi." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: "Mzazi ameunganishwa na mwanafunzi kikamilifu.",
        link,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Parent-student link API failed:", error);

    return NextResponse.json(
      { error: "Ombi halijakamilika. Hakiki taarifa ulizotuma." },
      { status: 500 }
    );
  }
}
