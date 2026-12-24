import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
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

    // 2. Ruhusu Platform Owner pekee
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || profile?.role !== "owner") {
      return NextResponse.json(
        { error: "Huna ruhusa ya kuona ripoti za mfumo." },
        { status: 403 }
      );
    }

    // 3. Hakiki mipangilio ya Supabase ya server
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

    // 4. Soma shule na profiles kwa ruhusa ya server
    const [schoolsResult, profilesResult] = await Promise.all([
      admin.from("schools").select("id, name, created_at").order("name"),
      admin.from("profiles").select("id, school_id, role"),
    ]);

    if (schoolsResult.error || profilesResult.error) {
      return NextResponse.json(
        { error: "Imeshindikana kusoma taarifa za ripoti." },
        { status: 500 }
      );
    }

    const schools = schoolsResult.data ?? [];
    const profiles = profilesResult.data ?? [];

    // 5. Chuja kwa shule ikiwa schoolId imetumwa
    const schoolId = new URL(request.url).searchParams.get("schoolId");

    if (schoolId && !uuidPattern.test(schoolId)) {
      return NextResponse.json(
        { error: "Kitambulisho cha shule si sahihi." },
        { status: 400 }
      );
    }

    if (schoolId && !schools.some((school) => school.id === schoolId)) {
      return NextResponse.json(
        { error: "Shule iliyochaguliwa haipo." },
        { status: 404 }
      );
    }

    const filteredProfiles = schoolId
      ? profiles.filter((item) => item.school_id === schoolId)
      : profiles;

    // 6. Hesabu watumiaji kwa role
    const roleCounts: Record<string, number> = {};

    for (const item of filteredProfiles) {
      const role = item.role || "unknown";
      roleCounts[role] = (roleCounts[role] ?? 0) + 1;
    }

    // 7. Hesabu watumiaji wa kila shule
    const schoolReports = schools.map((school) => ({
      id: school.id,
      name: school.name,
      createdAt: school.created_at,
      userCount: profiles.filter(
        (item) => item.school_id === school.id
      ).length,
    }));

    const visibleSchools = schoolId
      ? schoolReports.filter((school) => school.id === schoolId)
      : schoolReports;

    return NextResponse.json({
      summary: {
        totalSchools: schools.length,
        totalUsers: filteredProfiles.length,
        roleCounts,
      },
      schools: visibleSchools,
      filter: {
        schoolId: schoolId ?? null,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Hitilafu imetokea wakati wa kutengeneza ripoti." },
      { status: 500 }
    );
  }
}
