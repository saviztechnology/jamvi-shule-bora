
export type Role =
  | "owner"
  | "admin"
  | "director"
  | "academic_master"
  | "accountant"
  | "teacher"
  | "parent";

const permissions: Record<Role, string[]> = {
  owner: [
    "/dashboard/account-information",
    "/dashboard",
    "/dashboard/schools",
    "/dashboard/reports",
    "/dashboard/notifications",
    "/dashboard/messages",
    "/dashboard/settings",
  ],

  admin: [
    "/dashboard/account-information",
    "/dashboard",
    "/dashboard/students",
    "/dashboard/parents",
    "/dashboard/staff",
    "/dashboard/classes",
    "/dashboard/attendance",
    "/dashboard/results",
    "/dashboard/academic-results",
    "/dashboard/exams",
    "/dashboard/accounts",
    "/dashboard/notifications",
    "/dashboard/messages",
    "/dashboard/school-reports",
    "/dashboard/settings",
    "/dashboard/password-reset",
    "/dashboard/users",
  ],

  director: [
    "/dashboard/account-information",
    "/dashboard",
    "/dashboard/students",
    "/dashboard/parents",
    "/dashboard/staff",
    "/dashboard/password-reset",
    "/dashboard/classes",
    "/dashboard/attendance",
    "/dashboard/results",
    "/dashboard/academic-results",
    "/dashboard/exams",
    "/dashboard/accounts",
    "/dashboard/accounts/students",
    "/dashboard/accounts/fees",
    "/dashboard/accounts/payments",
    "/dashboard/accounts/outstanding",
    "/dashboard/accounts/receipts",
    "/dashboard/accounts/payroll",
    "/dashboard/accounts/expenses",
    "/dashboard/accounts/income",
    "/dashboard/accounts/reports",
    "/dashboard/accounts/settings",
    "/dashboard/school-reports",
    "/dashboard/settings",
    "/dashboard/notifications",
  ],

    academic_master: [
    "/dashboard/account-information",
    "/dashboard",
    "/dashboard/students",
    "/dashboard/parents",
    "/dashboard/teachers",
    "/dashboard/classes",
    "/dashboard/subjects",
    "/dashboard/attendance",
    "/dashboard/results",
    "/dashboard/academic-results",
    "/dashboard/timetable",
    "/dashboard/exams",
    "/dashboard/announcements",
    "/dashboard/messages",
    "/dashboard/notifications",
    "/dashboard/settings",
  ],

  accountant: [
    "/dashboard/account-information",
    "/dashboard/accounts",
    "/dashboard/accounts/students",
    "/dashboard/accounts/fees",
    "/dashboard/accounts/payments",
    "/dashboard/accounts/outstanding",
    "/dashboard/accounts/receipts",
    "/dashboard/accounts/payroll",
    "/dashboard/accounts/expenses",
    "/dashboard/accounts/income",
    "/dashboard/accounts/reports",
    "/dashboard/accounts/settings",
    "/dashboard/announcements",
    "/dashboard/notifications",
  ],

  teacher: [
    "/dashboard/account-information",
    "/dashboard",
    "/dashboard/classes",
    "/dashboard/students",
    "/dashboard/attendance",
    "/dashboard/results",
    "/dashboard/exams",
    "/dashboard/academic-results",
        "/dashboard/timetable",
    "/dashboard/messages",
    "/dashboard/settings",
  ],

  parent: [
    "/dashboard/account-information",
    "/dashboard",
    "/dashboard/children",
    "/dashboard/attendance",
    "/dashboard/results",
    "/dashboard/fees",
    "/dashboard/fees/payments",
    "/dashboard/fees/receipts",
  ],
};

export function canAccessRoute(
  role: Role,
  pathname: string,
): boolean {
  const allowedRoutes = permissions[role];

  return allowedRoutes.some((route) => {
    if (pathname === route) {
      return true;
    }

    const allowSubRoutes = [
      "/dashboard/children",
      "/dashboard/fees",
      "/dashboard/accounts/payments",
      "/dashboard/accounts/payroll",
      "/dashboard/timetable",
      "/dashboard/exams",
    ];

    return (
      allowSubRoutes.includes(route) &&
      pathname.startsWith(`${route}/`)
    );
  });
}

export function getAllowedRoutes(role: Role): string[] {
  return [...permissions[role]];
}

/**
 * Maps existing dashboard routes to Supabase permission keys.
 * Routes not listed here continue using the legacy role rules temporarily.
 */
export function getRequiredPermission(
  pathname: string
): string | null {
  const routePermissions: Array<[string, string]> = [
    ["/dashboard/accounts/payroll", "payroll.view"],
    ["/dashboard/accounts/fees", "fees.view"],
    ["/dashboard/accounts/payments", "fees.view"],
    ["/dashboard/accounts/outstanding", "fees.view"],
    ["/dashboard/accounts/receipts", "fees.view"],
    ["/dashboard/accounts/students", "students.view"],
    ["/dashboard/accounts/reports", "reports.view"],
    ["/dashboard/accounts/settings", "settings.manage"],
    ["/dashboard/accounts", "dashboard.view"],
    ["/dashboard/schools", "schools.view"],
    ["/dashboard/students", "students.view"],
    ["/dashboard/parents", "parents.view"],
    ["/dashboard/staff", "staff.view"],
    ["/dashboard/classes", "classes.view"],
    ["/dashboard/attendance", "attendance.view"],
    ["/dashboard/academic-results", "results.view"],
    ["/dashboard/results", "results.view"],
    ["/dashboard/school-reports", "reports.view"],
    ["/dashboard/reports", "reports.view"],
    ["/dashboard/messages", "messages.view"],
    ["/dashboard/settings", "settings.manage"],
    ["/dashboard/fees", "fees.view"],
    ["/dashboard", "dashboard.view"],
  ];

  const matchingRoute = routePermissions
    .filter(([route]) =>
      pathname === route || pathname.startsWith(`${route}/`)
    )
    .sort(([a], [b]) => b.length - a.length)[0];

  return matchingRoute?.[1] ?? null;
}

/**
 * Uses Supabase permissions for mapped routes.
 * Unmapped routes retain the existing access rules until migration is complete.
 */
export function canAccessRouteWithPermissions(
  role: Role,
  pathname: string,
  permissionKeys: string[]
): boolean {
  // Change Password inapatikana kwa roles zote.
  if (pathname === "/dashboard/change-password" || pathname === "/dashboard/account-information") {
    return true;
  }
  if (
    role === "parent" &&
    (
      pathname === "/dashboard/settings" ||
      pathname.startsWith("/dashboard/settings/")
    )
  ) {
    return false;
  }

  if (
    role === "parent" &&
    (
      pathname === "/dashboard/notifications" ||
      pathname.startsWith("/dashboard/notifications/") ||
      pathname === "/dashboard/messages" ||
      pathname.startsWith("/dashboard/messages/")
    )
  ) {
    return false;
  }

  if (role === "parent") {
    return canAccessRoute(role, pathname);
  }

  // Academic Master uses the academic role routes.
  // Finance and payroll routes are not included in this role.
  if (role === "academic_master") {
    return canAccessRoute(role, pathname);
  }

  const requiredPermission = getRequiredPermission(pathname);

  if (requiredPermission === null) {
    return canAccessRoute(role, pathname);
  }

  return permissionKeys.includes(requiredPermission);
}




