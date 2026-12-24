
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = await createClient();

    // 1. Thibitisha mtumiaji aliyeingia.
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

    // 2. Pata role na shule ya mtumiaji kutoka profile.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, role, school_id")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: "Profile ya mtumiaji haijapatikana." },
        { status: 403 }
      );
    }

    // 3. Pata role assignments za mtumiaji.
    const { data: assignments, error: assignmentsError } =
      await supabase
        .from("user_roles")
        .select(`
          role_id,
          roles (
            id,
            name,
            description,
            school_id,
            is_system
          )
        `)
        .eq("user_id", user.id);

    if (assignmentsError) {
      console.error("Permission assignments error:", assignmentsError);

      return NextResponse.json(
        { error: "Imeshindikana kusoma role assignments." },
        { status: 500 }
      );
    }

    // 4. Ruhusu global roles na roles za shule ya mtumiaji tu.
    const validAssignments = (assignments ?? []).filter((assignment) => {
      const role = assignment.roles as unknown as {
        id: string;
        name: string;
        description: string | null;
        school_id: string | null;
        is_system: boolean;
      } | null;

      if (!role) return false;

      if (profile.role === "owner") {
        return role.school_id === null;
      }

      return (
        profile.school_id !== null &&
        role.school_id === profile.school_id
      ) || role.school_id === null;
    });

    const roleIds = validAssignments.map(
      (assignment) => assignment.role_id
    );

    // 5. Pata permissions za role zilizohusishwa na mtumiaji.
    let permissionKeys: string[] = [];

    if (roleIds.length > 0) {
      const { data: rolePermissionRows, error: rolePermissionsError } =
        await supabase
          .from("role_permissions")
          .select(`
            role_id,
            permissions (
              permission_key
            )
          `)
          .in("role_id", roleIds);

      if (rolePermissionsError) {
        console.error("Role permissions error:", rolePermissionsError);

        return NextResponse.json(
          { error: "Imeshindikana kusoma permissions." },
          { status: 500 }
        );
      }

      permissionKeys = [
        ...new Set(
          (rolePermissionRows ?? [])
            .map((row) => {
              const permission = row.permissions as unknown as {
                permission_key: string;
              } | null;

              return permission?.permission_key;
            })
            .filter((key): key is string => Boolean(key))
        ),
      ];
    }

    return NextResponse.json(
      {
        userId: user.id,
        profileRole: profile.role,
        schoolId: profile.school_id,
        roles: validAssignments.map((assignment) => {
          const role = assignment.roles as unknown as {
            id: string;
            name: string;
            description: string | null;
            school_id: string | null;
            is_system: boolean;
          };

          return {
            id: role.id,
            name: role.name,
            description: role.description,
            schoolId: role.school_id,
            isSystem: role.is_system,
          };
        }),
        permissions: permissionKeys,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch (error) {
    console.error("Current permissions API error:", error);

    return NextResponse.json(
      { error: "Ombi halijakamilika." },
      { status: 500 }
    );
  }
}
