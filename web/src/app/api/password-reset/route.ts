
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase Admin configuration is missing.");
  }

  return createAdminClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function getAuthorizedUser() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Hujaingia kwenye mfumo.", status: 401 as const };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role, school_id")
    .eq("id", user.id)
    .single();

  if (error || !profile) {
    return { error: "Taarifa za akaunti hazijapatikana.", status: 403 as const };
  }

  if (!["director", "admin"].includes(profile.role)) {
    return { error: "Huna ruhusa ya kutumia huduma hii.", status: 403 as const };
  }

  if (!profile.school_id) {
    return { error: "Akaunti yako haijahusishwa na shule.", status: 403 as const };
  }

  return { user, profile };
}

function allowedTargetRoles(actorRole: string) {
  if (actorRole === "admin") {
    return ["director", "academic_master", "accountant", "teacher", "parent"];
  }

  return ["academic_master", "accountant", "teacher", "parent"];
}

// GET: Orodhesha watumiaji wa shule husika.
export async function GET() {
  try {
    const auth = await getAuthorizedUser();

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const admin = getSupabaseAdmin();

    const { data, error } = await admin
      .from("profiles")
      .select("id, full_name, role")
      .eq("school_id", auth.profile.school_id)
      .in("role", allowedTargetRoles(auth.profile.role))
      .neq("id", auth.user.id)
      .order("full_name", { ascending: true });

    if (error) {
      console.error("Password reset users query failed:", error.message);

      return NextResponse.json(
        { error: "Imeshindwa kupata orodha ya watumiaji." },
        { status: 500 }
      );
    }

    return NextResponse.json({ users: data ?? [] });
  } catch (error) {
    console.error("Password reset GET error:", error);

    return NextResponse.json(
      { error: "Hitilafu imetokea kwenye seva." },
      { status: 500 }
    );
  }
}

// POST: Badilisha password ya mtumiaji aliyechaguliwa.
export async function POST(request: Request) {
  try {
    const auth = await getAuthorizedUser();

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const targetUserId =
      typeof body.targetUserId === "string" ? body.targetUserId : "";

    const newPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";

    if (!targetUserId || !newPassword) {
      return NextResponse.json(
        { error: "Chagua mtumiaji na weka password mpya." },
        { status: 400 }
      );
    }

    if (targetUserId === auth.user.id) {
      return NextResponse.json(
        { error: "Tumia ukurasa wa kubadilisha password yako mwenyewe." },
        { status: 400 }
      );
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        { error: "Password lazima iwe na herufi angalau 8 na isizidi 128." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdmin();

    // Hakikisha mtumiaji yupo kwenye shule ya aliyeingia.
    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id, role, school_id")
      .eq("id", targetUserId)
      .eq("school_id", auth.profile.school_id)
      .single();

    if (targetError || !target) {
      return NextResponse.json(
        { error: "Mtumiaji hakupatikana kwenye shule yako." },
        { status: 404 }
      );
    }

    if (!allowedTargetRoles(auth.profile.role).includes(target.role)) {
      return NextResponse.json(
        { error: "Huna ruhusa ya kubadilisha password ya akaunti hii." },
        { status: 403 }
      );
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(
  targetUserId,
  {
    password: newPassword,
    email_confirm: true,
  }
);

    if (updateError) {
      console.error("Password update failed:", updateError.message);

      return NextResponse.json(
        { error: "Imeshindwa kubadilisha password. Hakikisha akaunti ipo." },
        { status: 500 }
      );
    }

    // Rekodi tukio bila kuhifadhi password.
    const { error: logError } = await admin
      .from("password_reset_logs")
      .insert({
        actor_user_id: auth.user.id,
        target_user_id: targetUserId,
        school_id: auth.profile.school_id,
      });

    if (logError) {
      console.error("Password reset log insert failed:", logError.message);
    }

    return NextResponse.json({
      success: true,
      message: "Password imebadilishwa kikamilifu.",
      logSaved: !logError,
    });
  } catch (error) {
    console.error("Password reset POST error:", error);

    return NextResponse.json(
      { error: "Hitilafu imetokea kwenye seva." },
      { status: 500 }
    );
  }
}
