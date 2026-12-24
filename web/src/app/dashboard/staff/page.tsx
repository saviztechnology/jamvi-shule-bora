
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type StaffStatus = "Active" | "Inactive";
type EmploymentType = "Full Time" | "Part Time" | "Contract";
type Gender = "Male" | "Female" | "";
type AccountRole = "none" | "teacher" | "accountant" | "academic_master" | "admin";

type StaffMember = {
  id: string;
  employeeId: string;
  name: string;
  gender: string;
  department: string;
  position: string;
  phone: string;
  employmentType: EmploymentType;
  dateJoined: string;
  status: StaffStatus;
};

type StaffForm = {
  employeeId: string;
  name: string;
  gender: Gender;
  department: string;
  position: string;
  phone: string;
  employmentType: EmploymentType;
  dateJoined: string;
  status: StaffStatus;
  accountRole: AccountRole;
  email: string;
  password: string;
};

const departments = [
  "Academic",
  "Finance",
  "Administration",
  "Transport",
  "Kitchen",
  "Security",
];

const emptyForm = (): StaffForm => ({
  employeeId: "",
  name: "",
  gender: "",
  department: "Academic",
  position: "",
  phone: "",
  employmentType: "Full Time",
  dateJoined: new Date().toISOString().slice(0, 10),
  status: "Active",
  accountRole: "none",
  email: "",
  password: "",
});

export default function StaffPage() {
  const supabase = useMemo(() => createClient(), []);

  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [schoolId, setSchoolId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] =
    useState("All Departments");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newStaff, setNewStaff] = useState<StaffForm>(emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setStaffMembers([]);
        setSchoolId(null);
        setError("Hujaingia kwenye akaunti. Tafadhali ingia tena.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        setStaffMembers([]);
        setSchoolId(null);
        setError("Imeshindikana kupata taarifa za akaunti yako.");
        return;
      }

      if (!profile.school_id) {
        setStaffMembers([]);
        setSchoolId(null);
        setError(
          profile.role === "owner"
            ? "Akaunti ya owner haina shule iliyochaguliwa."
            : "Akaunti hii haijaunganishwa na shule. Wasiliana na msimamizi."
        );
        return;
      }

      if (!["director", "admin"].includes(profile.role)) {
        setStaffMembers([]);
        setSchoolId(null);
        setError("Akaunti hii haina ruhusa ya kusimamia watumishi.");
        return;
      }

      const currentSchoolId = profile.school_id as string;
      setSchoolId(currentSchoolId);

      const { data, error: staffError } = await supabase
        .from("staff")
        .select(
          "id, school_id, employee_number, full_name, gender, department, position, phone, employment_type, date_joined, status"
        )
        .eq("school_id", currentSchoolId)
        .order("full_name");

      if (staffError) {
        setStaffMembers([]);
        setError(`Imeshindikana kusoma watumishi: ${staffError.message}`);
        return;
      }

      const rows: StaffMember[] = (data ?? []).map((item) => ({
        id: item.id,
        employeeId: item.employee_number,
        name: item.full_name,
        gender: item.gender ?? "",
        department: item.department ?? "",
        position: item.position ?? "",
        phone: item.phone ?? "",
        employmentType: item.employment_type as EmploymentType,
        dateJoined: item.date_joined ?? "",
        status: item.status as StaffStatus,
      }));

      setStaffMembers(rows);
    } catch {
      setStaffMembers([]);
      setError("Hitilafu imetokea wakati wa kuwasiliana na Supabase.");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const filteredStaff = useMemo(() => {
    const searchText = search.trim().toLowerCase();

    return staffMembers.filter((staff) => {
      const matchesSearch =
        staff.name.toLowerCase().includes(searchText) ||
        staff.employeeId.toLowerCase().includes(searchText) ||
        staff.position.toLowerCase().includes(searchText) ||
        staff.department.toLowerCase().includes(searchText);

      const matchesDepartment =
        departmentFilter === "All Departments" ||
        staff.department === departmentFilter;

      const matchesStatus =
        statusFilter === "All" || staff.status === statusFilter;

      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [staffMembers, search, departmentFilter, statusFilter]);

  const totalStaff = staffMembers.length;
  const activeStaff = staffMembers.filter(
    (staff) => staff.status === "Active"
  ).length;
  const teachers = staffMembers.filter(
    (staff) => staff.position.toLowerCase() === "teacher"
  ).length;
  const departmentsCount = new Set(
    staffMembers.map((staff) => staff.department).filter(Boolean)
  ).size;

  const openAddModal = () => {
    setNewStaff(emptyForm());
    setError("");
    setNotice("");
    setShowAddModal(true);
  };

  const handleSaveStaff = async () => {
    if (!schoolId) {
      setError("Hakuna shule iliyounganishwa na akaunti hii.");
      return;
    }

    if (!newStaff.employeeId.trim() || !newStaff.name.trim()) {
      setError("Employee ID na jina kamili ni lazima.");
      return;
    }

    if (!newStaff.dateJoined) {
      setError("Tafadhali chagua tarehe ya kuanza kazi.");
      return;
    }

    if (
      newStaff.accountRole !== "none" &&
      (!newStaff.email.trim() || newStaff.password.length < 8)
    ) {
      setError("Weka email na password yenye angalau herufi 8.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Session imeisha. Tafadhali ingia tena.");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (
        profileError ||
        !profile ||
        profile.school_id !== schoolId ||
        !["director", "admin"].includes(profile.role)
      ) {
        setError("Akaunti haina ruhusa ya kuhifadhi mtumishi wa shule hii.");
        return;
      }

      if (newStaff.accountRole !== "none") {
        const response = await fetch("/api/staff/create-account", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            employeeId: newStaff.employeeId,
            name: newStaff.name,
            gender: newStaff.gender,
            department: newStaff.department,
            position: newStaff.position,
            phone: newStaff.phone,
            employmentType: newStaff.employmentType,
            dateJoined: newStaff.dateJoined,
            status: newStaff.status,
            accountRole: newStaff.accountRole,
            email: newStaff.email,
            password: newStaff.password,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          setError(
            result.error || "Imeshindikana kuunda akaunti ya mtumishi."
          );
          return;
        }

        setShowAddModal(false);
        setNewStaff(emptyForm());
        setNotice(
          result.message || "Mtumishi na akaunti yake wamehifadhiwa."
        );
        await loadData();
        return;
      }

      // Njia ya kawaida imehifadhiwa kwa watumishi wasiokuwa na akaunti.
      const { error: insertError } = await supabase.from("staff").insert({
        school_id: schoolId,
        employee_number: newStaff.employeeId.trim(),
        full_name: newStaff.name.trim(),
        gender: newStaff.gender || null,
        department: newStaff.department || null,
        position: newStaff.position.trim() || null,
        phone: newStaff.phone.trim() || null,
        employment_type: newStaff.employmentType,
        date_joined: newStaff.dateJoined,
        status: newStaff.status,
      });

      if (insertError) {
        setError(
          insertError.code === "23505"
            ? "Employee ID hiyo tayari imetumika kwenye shule hii."
            : `Imeshindikana kuhifadhi mtumishi: ${insertError.message}`
        );
        return;
      }

      setShowAddModal(false);
      setNewStaff(emptyForm());
      setNotice("Mtumishi amehifadhiwa kikamilifu.");
      await loadData();
    } catch {
      setError("Hitilafu imetokea wakati wa kuhifadhi mtumishi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-emerald-600">
            School Management
          </p>
          <h1 className="mt-1 text-3xl font-black text-slate-900">Staff</h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage all employees and staff members in the school.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            disabled={!schoolId || loading}
            className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Add Staff
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          {notice}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Staff</p>
          <p className="mt-2 text-3xl font-black text-slate-900">
            {loading ? "â€”" : totalStaff}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Active Staff</p>
          <p className="mt-2 text-3xl font-black text-emerald-600">
            {loading ? "â€”" : activeStaff}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Teachers</p>
          <p className="mt-2 text-3xl font-black text-slate-900">
            {loading ? "â€”" : teachers}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Departments</p>
          <p className="mt-2 text-3xl font-black text-slate-900">
            {loading ? "â€”" : departmentsCount}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">
              Search
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, position..."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">
              Department
            </label>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
            >
              <option value="All Departments">All Departments</option>
              {departments.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-bold text-slate-900">Staff List</h2>
          <p className="mt-1 text-xs text-slate-400">
            {filteredStaff.length} staff member(s) found
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px]">
            <thead className="bg-slate-50">
              <tr>
                {[
                  "Employee ID",
                  "Employee",
                  "Department",
                  "Position",
                  "Employment",
                  "Phone",
                  "Status",
                  "Action",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wide text-slate-400"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStaff.map((staff) => (
                <tr key={staff.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4 text-sm font-semibold text-slate-700">
                    {staff.employeeId}
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-sm font-bold text-slate-900">
                      {staff.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {staff.gender || "â€”"}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">
                    {staff.department || "â€”"}
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-slate-700">
                    {staff.position || "â€”"}
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">
                    {staff.employmentType}
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">
                    {staff.phone || "â€”"}
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        staff.status === "Active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {staff.status}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedStaff(staff)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {loading && (
          <p className="p-8 text-center text-sm text-slate-500">
            Inapakia watumishi kutoka Supabase...
          </p>
        )}

        {!loading && filteredStaff.length === 0 && (
          <div className="p-10 text-center">
            <p className="font-semibold text-slate-700">No staff found</p>
            <p className="mt-1 text-sm text-slate-400">
              {staffMembers.length === 0
                ? "Hakuna watumishi waliohifadhiwa kwenye shule hii."
                : "Try changing your search or filters."}
            </p>
          </div>
        )}
      </div>

      {selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Staff Profile
                </p>
                <h2 className="mt-1 text-2xl font-black text-slate-900">
                  {selectedStaff.name}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {selectedStaff.employeeId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStaff(null)}
                aria-label="Close profile"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                Ã—
              </button>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {[
                ["Department", selectedStaff.department || "â€”"],
                ["Position", selectedStaff.position || "â€”"],
                ["Gender", selectedStaff.gender || "â€”"],
                ["Employment Type", selectedStaff.employmentType],
                ["Phone", selectedStaff.phone || "â€”"],
                ["Date Joined", selectedStaff.dateJoined || "â€”"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">{label}</p>
                  <p className="mt-1 font-bold text-slate-800">{value}</p>
                </div>
              ))}
              <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2">
                <p className="text-xs text-slate-400">Status</p>
                <p
                  className={`mt-1 font-bold ${
                    selectedStaff.status === "Active"
                      ? "text-emerald-700"
                      : "text-slate-500"
                  }`}
                >
                  {selectedStaff.status}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedStaff(null)}
                className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-6 w-full max-w-2xl rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                  Staff Management
                </p>
                <h2 className="mt-1 text-2xl font-black text-slate-900">
                  Add New Staff
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Ingiza taarifa za mtumishi mpya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                disabled={saving}
                aria-label="Close form"
                className="text-2xl text-slate-400 hover:text-slate-700 disabled:opacity-50"
              >
                Ã—
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Employee ID *
                </label>
                <input
                  value={newStaff.employeeId}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, employeeId: e.target.value })
                  }
                  placeholder="e.g. EMP001"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Full Name *
                </label>
                <input
                  value={newStaff.name}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, name: e.target.value })
                  }
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Gender
                </label>
                <select
                  value={newStaff.gender}
                  onChange={(e) =>
                    setNewStaff({
                      ...newStaff,
                      gender: e.target.value as Gender,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Department
                </label>
                <select
                  value={newStaff.department}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, department: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                >
                  {departments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Position
                </label>
                <input
                  value={newStaff.position}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, position: e.target.value })
                  }
                  placeholder="e.g. Teacher"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Phone
                </label>
                <input
                  type="tel"
                  value={newStaff.phone}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, phone: e.target.value })
                  }
                  placeholder="e.g. 07XXXXXXXX"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Employment Type
                </label>
                <select
                  value={newStaff.employmentType}
                  onChange={(e) =>
                    setNewStaff({
                      ...newStaff,
                      employmentType: e.target.value as EmploymentType,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="Full Time">Full Time</option>
                  <option value="Part Time">Part Time</option>
                  <option value="Contract">Contract</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Date Joined *
                </label>
                <input
                  type="date"
                  value={newStaff.dateJoined}
                  onChange={(e) =>
                    setNewStaff({ ...newStaff, dateJoined: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Status
                </label>
                <select
                  value={newStaff.status}
                  onChange={(e) =>
                    setNewStaff({
                      ...newStaff,
                      status: e.target.value as StaffStatus,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>

            {/* Login account settings */}
            <div className="mt-5 rounded-2xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900">
                Login Account (Optional)
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Unaweza kumfungulia mtumishi akaunti ya kuingia kwenye mfumo.
              </p>

              <div className="mt-4">
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Account Role
                </label>
                <select
                  value={newStaff.accountRole}
                  onChange={(e) =>
                    setNewStaff({
                      ...newStaff,
                      accountRole: e.target.value as AccountRole,
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="none">No login account</option>
<option value="teacher">Teacher</option>
<option value="accountant">Accountant</option>
<option value="academic_master">Academic Master</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              {newStaff.accountRole !== "none" && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-sm font-semibold text-slate-700">
                      Login Email *
                    </label>
                    <input
                      type="email"
                      autoComplete="off"
                      value={newStaff.email}
                      onChange={(e) =>
                        setNewStaff({
                          ...newStaff,
                          email: e.target.value,
                        })
                      }
                      placeholder="teacher@school.com"
                      required
                      className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-sm font-semibold text-slate-700">
                      Initial Password *
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={newStaff.password}
                      onChange={(e) =>
                        setNewStaff({
                          ...newStaff,
                          password: e.target.value,
                        })
                      }
                      placeholder="At least 8 characters"
                      required
                      className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-emerald-500"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Tumia password ya muda salama. Mshirikishe mtumishi
                      kwa njia salama na amwelekeze abadilishe password yake.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              * Employee ID na Full Name ni lazima. Employee ID lazima iwe
              ya kipekee ndani ya shule hii.
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                disabled={saving}
                className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveStaff()}
                disabled={saving}
                className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Staff"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



