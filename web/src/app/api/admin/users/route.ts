import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

const ROLE_IDS = {
  academic_master: "2065e895-ad60-4013-9618-b73a454b8880",
  teacher: "2cdf9a4e-137d-438c-8ccf-eed9011006e3",
  parent: "30c76bb7-6650-4100-a446-26ec48c03f0a",
  accountant: "c66aaa18-7469-4597-b4b2-f914692e936e",
} as const;

type ManagedRole = keyof typeof ROLE_IDS;

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase Admin configuration is missing.");
  }

  return createAdminClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function authorizeAdmin() {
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

  if (error || !profile || profile.role !== "admin" || !profile.school_id) {
    return {
      error: "Huna ruhusa ya kusimamia watumiaji.",
      status: 403 as const,
    };
  }

  return { user, profile };
}

function isManagedRole(role: string): role is ManagedRole {
  return Object.prototype.hasOwnProperty.call(ROLE_IDS, role);
}

export async function GET() {
  try {
    const auth = await authorizeAdmin();

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const admin = getAdminClient();

    const { data, error } = await admin
      .from("profiles")
      .select("id, full_name, role, created_at")
      .eq("school_id", auth.profile.school_id)
      .neq("role", "owner")
      .order("full_name", { ascending: true });

    if (error) {
      console.error("Admin users GET:", error.message);
      return NextResponse.json(
        { error: "Imeshindwa kupata watumiaji." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      users: (data ?? []).map((item) => ({
        ...item,
        canChangeRole:
          item.id !== auth.user.id &&
          item.role !== "admin" &&
          item.role !== "director",
      })),
    });
  } catch (error) {
    console.error("Admin users GET error:", error);
    return NextResponse.json(
      { error: "Hitilafu imetokea kwenye seva." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await authorizeAdmin();

    if ("error" in auth) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const body = await request.json();
    const targetUserId =
      typeof body.targetUserId === "string" ? body.targetUserId : "";
    const newRole =
      typeof body.newRole === "string" ? body.newRole : "";

    if (!targetUserId || !isManagedRole(newRole)) {
      return NextResponse.json(
        { error: "Chagua mtumiaji na role inayoruhusiwa." },
        { status: 400 }
      );
    }

    if (targetUserId === auth.user.id) {
      return NextResponse.json(
        { error: "Huwezi kubadilisha role ya akaunti yako mwenyewe." },
        { status: 403 }
      );
    }

    const admin = getAdminClient();

    const { data: target, error: targetError } = await admin
      .from("profiles")
      .select("id, role, school_id")
      .eq("id", targetUserId)
      .eq("school_id", auth.profile.school_id)
      .single();

    if (targetError || !target) {
      return NextResponse.json(
        { error: "Mtumiaji hajapatikana kwenye shule yako." },
        { status: 404 }
      );
    }

    if (["owner", "admin", "director"].includes(target.role)) {
      return NextResponse.json(
        { error: "Huruhusiwi kubadilisha role ya akaunti hii." },
        { status: 403 }
      );
    }

    const newRoleId = ROLE_IDS[newRole];

    const { data: assignments, error: assignmentsError } = await admin
      .from("user_roles")
      .select("role_id")
      .eq("user_id", targetUserId);

    if (assignmentsError) {
      console.error("Read user roles:", assignmentsError.message);
      return NextResponse.json(
        { error: "Imeshindwa kusoma role assignments." },
        { status: 500 }
      );
    }

    const oldRole = target.role;
    const alreadyAssigned = (assignments ?? []).some(
      (item) => item.role_id === newRoleId
    );

    if (!alreadyAssigned) {
      const { error: insertError } = await admin
        .from("user_roles")
        .insert({
          user_id: targetUserId,
          role_id: newRoleId,
        });

      if (insertError) {
        console.error("Insert user role:", insertError.message);
        return NextResponse.json(
          { error: "Imeshindwa kuweka role mpya." },
          { status: 500 }
        );
      }
    }

    const { error: profileUpdateError } = await admin
      .from("profiles")
      .update({ role: newRole })
      .eq("id", targetUserId)
      .eq("school_id", auth.profile.school_id);

    if (profileUpdateError) {
      if (!alreadyAssigned) {
        await admin
          .from("user_roles")
          .delete()
          .eq("user_id", targetUserId)
          .eq("role_id", newRoleId);
      }

      console.error("Update profile role:", profileUpdateError.message);
      return NextResponse.json(
        { error: "Imeshindwa kusasisha role ya profile." },
        { status: 500 }
      );
    }

    const { error: cleanupError } = await admin
      .from("user_roles")
      .delete()
      .eq("user_id", targetUserId)
      .neq("role_id", newRoleId);

    if (cleanupError) {
      await admin
        .from("profiles")
        .update({ role: oldRole })
        .eq("id", targetUserId)
        .eq("school_id", auth.profile.school_id);

      if (!alreadyAssigned) {
        await admin
          .from("user_roles")
          .delete()
          .eq("user_id", targetUserId)
          .eq("role_id", newRoleId);
      }

      console.error("Cleanup old roles:", cleanupError.message);
      return NextResponse.json(
        { error: "Imeshindwa kukamilisha mabadiliko ya role." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Role imebadilishwa kikamilifu.",
      user: {
        id: targetUserId,
        role: newRole,
      },
    });
  } catch (error) {
    console.error("Admin users PATCH error:", error);
    return NextResponse.json(
      { error: "Hitilafu imetokea kwenye seva." },
      { status: 500 }
    );
  }
}
