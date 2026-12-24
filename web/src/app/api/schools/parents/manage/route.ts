import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function GET() {
  try {
    // 1. Hakiki mtumiaji aliyeingia.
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

    // 2. Hakiki role na shule ya mtumiaji.
    const { data: actor, error: actorError } = await supabase
      .from("profiles")
      .select("id, role, school_id")
      .eq("id", user.id)
      .single();

    if (
      actorError ||
      !actor ||
      !["owner", "admin", "director", "academic_master"].includes(actor.role)
    ) {
      return NextResponse.json(
        { error: "Huna ruhusa ya kuona taarifa za wazazi." },
        { status: 403 }
      );
    }

    if (actor.role !== "owner" && !actor.school_id) {
      return NextResponse.json(
        { error: "Akaunti yako haijaunganishwa na shule." },
        { status: 403 }
      );
    }

    // 3. Service role inatumika upande wa server pekee.
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { error: "Mipangilio ya Supabase server haijakamilika." },
        { status: 500 }
      );
    }

    const admin = createAdminClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // 4. Owner anaweza kuona shule zote.
    // Admin/director wanaona shule yao pekee.
    let schoolsQuery = admin
      .from("schools")
      .select("id, name")
      .order("name");

    if (actor.role !== "owner") {
      schoolsQuery = schoolsQuery.eq("id", actor.school_id);
    }

    const { data: schools, error: schoolsError } =
      await schoolsQuery;

    if (schoolsError) {
      console.error("Load schools failed:", schoolsError.message);

      return NextResponse.json(
        { error: "Imeshindikana kupata orodha ya shule." },
        { status: 500 }
      );
    }

    const schoolIds = (schools ?? []).map(
      (school: { id: string }) => school.id
    );

    if (schoolIds.length === 0) {
      return NextResponse.json({
        schools: [],
        parents: [],
        students: [],
        links: [],
      });
    }

    // 5. Pata akaunti za wazazi wa shule zinazoruhusiwa.
    const { data: parents, error: parentsError } = await admin
      .from("profiles")
      .select("id, full_name, school_id, created_at")
      .eq("role", "parent")
      .in("school_id", schoolIds)
      .order("full_name");

    if (parentsError) {
      console.error("Load parents failed:", parentsError.message);

      return NextResponse.json(
        { error: "Imeshindikana kupata akaunti za wazazi." },
        { status: 500 }
      );
    }

    // 6. Pata wanafunzi wa shule hizo.
    const { data: students, error: studentsError } = await admin
      .from("students")
      .select(
        "id, school_id, full_name, admission_number, class_name, status"
      )
      .in("school_id", schoolIds)
      .order("full_name");

    if (studentsError) {
      console.error(
        "Load students failed:",
        studentsError.message
      );

      return NextResponse.json(
        { error: "Imeshindikana kupata orodha ya wanafunzi." },
        { status: 500 }
      );
    }

    // 7. Pata mahusiano yaliyopo kati ya wazazi na wanafunzi.
    const { data: links, error: linksError } = await admin
      .from("parent_students")
      .select(
        "id, parent_id, student_id, school_id, created_at"
      )
      .in("school_id", schoolIds);

    if (linksError) {
      console.error("Load parent links failed:", linksError.message);

      return NextResponse.json(
        { error: "Imeshindikana kupata mahusiano ya wazazi." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      schools: schools ?? [],
      parents: parents ?? [],
      students: students ?? [],
      links: links ?? [],
    });
  } catch (error) {
    console.error("Parent management GET failed:", error);

    return NextResponse.json(
      { error: "Ombi halijakamilika. Jaribu tena." },
      { status: 500 }
    );
  }
}