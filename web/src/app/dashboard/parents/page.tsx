"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type School = {
  id: string;
  name: string;
};

type Parent = {
  id: string;
  full_name: string;
  school_id: string;
  created_at?: string;
};

type Student = {
  id: string;
  school_id: string;
  full_name: string;
  admission_number: string | null;
  class_name: string | null;
  status: string | null;
};

type ParentStudentLink = {
  id: string;
  parent_id: string;
  student_id: string;
  school_id: string;
  created_at?: string;
};

type ManageData = {
  schools: School[];
  parents: Parent[];
  students: Student[];
  links: ParentStudentLink[];
};

const emptyData: ManageData = {
  schools: [],
  parents: [],
  students: [],
  links: [],
};

export default function ParentsPage() {
  const [data, setData] = useState<ManageData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [schoolId, setSchoolId] = useState("");

  const [selectedParentId, setSelectedParentId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");

  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/schools/parents/manage", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Imeshindikana kupata taarifa za wazazi."
        );
      }

      const nextData: ManageData = {
        schools: result.schools ?? [],
        parents: result.parents ?? [],
        students: result.students ?? [],
        links: result.links ?? [],
      };

      setData(nextData);

      setSchoolId((current) => {
        if (current && nextData.schools.some((s) => s.id === current)) {
          return current;
        }

        return nextData.schools[0]?.id ?? "";
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Hitilafu imetokea wakati wa kupata taarifa."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  const schoolParents = data.parents.filter(
    (parent) => parent.school_id === schoolId
  );

  const schoolStudents = data.students.filter(
    (student) => student.school_id === schoolId
  );

  const schoolLinks = data.links.filter(
    (link) => link.school_id === schoolId
  );

  const linkedParentIds = new Set(
    schoolLinks.map((link) => link.parent_id)
  );


  const filteredParents = schoolParents.filter((parent) => {
    const query = search.trim().toLowerCase();

    if (!query) return true;

    return parent.full_name.toLowerCase().includes(query);
  });

  const availableStudents = schoolStudents.filter(
    (student) =>
      !schoolLinks.some(
        (link) =>
          link.parent_id === selectedParentId &&
          link.student_id === student.id
      )
  );

  const schoolName =
    data.schools.find((school) => school.id === schoolId)?.name ?? "";

  async function createParent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!schoolId) {
      setError("Chagua shule kwanza.");
      return;
    }

    if (password.length < 8) {
      setError("Password lazima iwe na angalau herufi au namba 8.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/schools/parents", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          schoolId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Imeshindikana kuunda akaunti ya mzazi."
        );
      }

      setFullName("");
      setEmail("");
      setPassword("");

      await loadData();

      setMessage(
        result.message ||
          "Akaunti ya mzazi imeundwa kikamilifu."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kuunda akaunti."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function linkStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!schoolId || !selectedParentId || !selectedStudentId) {
      setError("Chagua shule, mzazi na mwanafunzi.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/schools/parents/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          parentId: selectedParentId,
          studentId: selectedStudentId,
          schoolId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Imeshindikana kuunganisha mwanafunzi."
        );
      }

      setSelectedStudentId("");

      await loadData();

      setMessage(
        result.message ||
          "Mwanafunzi ameunganishwa na mzazi."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Imeshindikana kuunganisha mwanafunzi."
      );
    } finally {
      setSubmitting(false);
    }
  }


  if (loading) {
    return (
      <main className="mx-auto max-w-7xl p-6">
        <div className="rounded-xl border border-gray-200 bg-white p-8 text-center dark:border-gray-700 dark:bg-gray-900">
          Inapakia taarifa za wazazi kutoka Supabase...
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Usimamizi wa Wazazi
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Unda akaunti za wazazi na uwaunganishe na wanafunzi wao.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800"
        >
          Sasisha taarifa
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
        >
          {message}
        </div>
      )}

      {data.schools.length > 1 && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <label
            htmlFor="school"
            className="mb-2 block text-sm font-semibold"
          >
            Chagua shule
          </label>

          <select
            id="school"
            value={schoolId}
            onChange={(event) => {
              setSchoolId(event.target.value);
              setSelectedParentId("");
              setSelectedStudentId("");
              setMessage("");
              setError("");
            }}
            className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white sm:max-w-md"
          >
            {data.schools.map((school) => (
              <option key={school.id} value={school.id}>
                {school.name}
              </option>
            ))}
          </select>
        </section>
      )}

      {schoolName && (
        <div className="text-sm text-gray-600 dark:text-gray-300">
          Shule inayosimamiwa:{" "}
          <span className="font-semibold">{schoolName}</span>
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Akaunti za wazazi"
          value={schoolParents.length}
        />
        <StatCard
          title="Wanafunzi"
          value={schoolStudents.length}
        />
        <StatCard
          title="Wazazi waliounganishwa"
          value={linkedParentIds.size}
        />
        <StatCard
          title="Mahusiano ya mzazi na mwanafunzi"
          value={schoolLinks.length}
        />
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <h2 className="text-lg font-bold">
            Unda Akaunti ya Mzazi
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Taarifa zitahifadhiwa kwenye mfumo wa Supabase.
          </p>

          <form onSubmit={createParent} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="parent-name"
                className="mb-1 block text-sm font-medium"
              >
                Jina kamili
              </label>

              <input
                id="parent-name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                className="w-full rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-600 dark:bg-gray-800"
                placeholder="Mfano: John Mayige"
              />
            </div>

            <div>
              <label
                htmlFor="parent-email"
                className="mb-1 block text-sm font-medium"
              >
                Barua pepe
              </label>

              <input
                id="parent-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                className="w-full rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-600 dark:bg-gray-800"
                placeholder="mzazi@example.com"
              />
            </div>

            <div>
              <label
                htmlFor="parent-password"
                className="mb-1 block text-sm font-medium"
              >
                Password ya mwanzo
              </label>

              <input
                id="parent-password"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                className="w-full rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-600 dark:bg-gray-800"
                placeholder="Angalau herufi au namba 8"
              />

              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Mzazi anaweza kuhitajika kuthibitisha barua pepe kabla ya kuingia.
                Usishiriki password kupitia njia zisizo salama.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting || !schoolId}
              className="w-full rounded-lg bg-green-700 px-4 py-3 font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Inahifadhi..." : "Unda akaunti ya mzazi"}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
          <h2 className="text-lg font-bold">
            Unganisha Mzazi na Mwanafunzi
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Mzazi ataona taarifa za wanafunzi waliounganishwa na akaunti yake.
          </p>

          <form onSubmit={linkStudent} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="parent-select"
                className="mb-1 block text-sm font-medium"
              >
                Chagua mzazi
              </label>

              <select
                id="parent-select"
                required
                value={selectedParentId}
                onChange={(event) => {
                  setSelectedParentId(event.target.value);
                  setSelectedStudentId("");
                }}
                className="w-full rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-600 dark:bg-gray-800"
              >
                <option value="">-- Chagua mzazi --</option>

                {schoolParents.map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    {parent.full_name}
                  </option>
                ))}
              </select>

              {schoolParents.length === 0 && (
                <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                  Hakuna akaunti ya mzazi katika shule hii. Unda akaunti kwanza.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="student-select"
                className="mb-1 block text-sm font-medium"
              >
                Chagua mwanafunzi
              </label>

              <select
                id="student-select"
                required
                value={selectedStudentId}
                onChange={(event) =>
                  setSelectedStudentId(event.target.value)
                }
                disabled={!selectedParentId}
                className="w-full rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-600 dark:bg-gray-800 disabled:opacity-50"
              >
                <option value="">-- Chagua mwanafunzi --</option>

                {availableStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.full_name}
                    {student.admission_number
                      ? ` â€” ${student.admission_number}`
                      : ""}
                    {student.class_name
                      ? ` (${student.class_name})`
                      : ""}
                  </option>
                ))}
              </select>

              {selectedParentId && availableStudents.length === 0 && (
                <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                  Hakuna mwanafunzi mwingine wa shule hii wa kuunganisha na mzazi huyu.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={
                submitting ||
                !selectedParentId ||
                !selectedStudentId
              }
              className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? "Inahifadhi..."
                : "Unganisha mwanafunzi"}
            </button>
          </form>
        </div>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold">
              Orodha ya Wazazi
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Taarifa halisi kutoka Supabase.
            </p>
          </div>

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tafuta mzazi..."
            aria-label="Tafuta mzazi"
            className="rounded-lg border border-gray-300 bg-white p-3 dark:border-gray-600 dark:bg-gray-800 sm:max-w-xs"
          />
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500 dark:border-gray-700 dark:text-gray-400">
                <th className="px-3 py-3 font-semibold">Mzazi</th>
                <th className="px-3 py-3 font-semibold">Shule</th>
                <th className="px-3 py-3 font-semibold">Wanafunzi</th>
                <th className="px-3 py-3 font-semibold">Hali</th>
              </tr>
            </thead>

            <tbody>
              {filteredParents.map((parent) => {
                const parentLinks = schoolLinks.filter(
                  (link) => link.parent_id === parent.id
                );

                const childNames = parentLinks
                  .map((link) =>
                    schoolStudents.find(
                      (student) => student.id === link.student_id
                    )
                  )
                  .filter(
                    (student): student is Student => Boolean(student)
                  )
                  .map((student) => student.full_name);

                return (
                  <tr
                    key={parent.id}
                    className="border-b border-gray-100 last:border-0 dark:border-gray-800"
                  >
                    <td className="px-3 py-4 font-medium">
                      {parent.full_name}
                    </td>

                    <td className="px-3 py-4">{schoolName || "â€”"}</td>

                    <td className="px-3 py-4">
                      {childNames.length > 0
                        ? childNames.join(", ")
                        : "Bado hajaunganishwa"}
                    </td>

                    <td className="px-3 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                          parentLinks.length > 0
                            ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        }`}
                      >
                        {parentLinks.length > 0
                          ? "Ameunganishwa"
                          : "Hajaunganishwa"}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {filteredParents.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-10 text-center text-gray-500 dark:text-gray-400"
                  >
                    {search
                      ? "Hakuna mzazi anayelingana na utafutaji wako."
                      : "Hakuna akaunti za wazazi zilizopatikana."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function StatCard({
  title,
  value,
}: {
  title: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        {title}
      </p>

      <p className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">
        {value}
      </p>
    </div>
  );
}
