"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

type Audience = "all" | "staff" | "teachers" | "parents" | "students";

type Announcement = {
  id: string;
  title: string;
  message: string;
  audience: Audience;
  created_at: string;
  expires_at: string | null;
};

const audienceOptions: { value: Audience; label: string }[] = [
  { value: "all", label: "Everyone â€“ Staff and Parents" },
  { value: "staff", label: "Staff â€“ All School Staff" },
  { value: "teachers", label: "Teachers Only" },
  { value: "parents", label: "Parents Only" },
  { value: "students", label: "Students (Future Use)" },
];

function audienceLabel(audience: string) {
  return (
    audienceOptions.find((option) => option.value === audience)?.label ??
    "General"
  );
}

function getLocalDateTimeMin() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [schoolName, setSchoolName] = useState("School Announcements");
  const [schoolId, setSchoolId] = useState("");
  const [profileRole, setProfileRole] = useState("");
  const [now, setNow] = useState(0);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<Audience>("all");
  const [expiresAt, setExpiresAt] = useState("");

  const canPublish =
  profileRole === "accountant" ||
  profileRole === "academic_officer" ||
  profileRole === "academic_master";

  const visibleAnnouncements = announcements.filter(
    (announcement) =>
      !announcement.expires_at ||
      new Date(announcement.expires_at).getTime() > now
  );

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();

      const {
  data: { session },
  error: sessionError,
} = await supabase.auth.getSession();

if (sessionError) {
  throw new Error(
    `Failed to read login session: ${sessionError.message}`
  );
}

const user = session?.user;

if (!user) {
  throw new Error("Please sign in to view announcements.");
}

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("school_id, role")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.school_id) {
        throw new Error("Your account is not linked to a school.");
      }

      setSchoolId(profile.school_id);
      setProfileRole(profile.role ?? "");

      const { data: school } = await supabase
        .from("schools")
        .select("name")
        .eq("id", profile.school_id)
        .maybeSingle();

      if (school?.name) {
        setSchoolName(school.name);
      }

      const { data, error: announcementsError } = await supabase
        .from("school_announcements")
        .select(
          "id, title, message, audience, created_at, expires_at"
        )
        .eq("school_id", profile.school_id)
        .order("created_at", { ascending: false });

      if (announcementsError) throw announcementsError;

      setAnnouncements((data ?? []) as Announcement[]);
      setNow(Date.now());
    } catch (err) {
      console.error("Failed to load announcements:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load announcements."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadAnnouncements());
  }, [loadAnnouncements]);

  // Refresh the page data and expiry check every 30 seconds.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      void loadAnnouncements();
    }, 30000);

    return () => window.clearInterval(timer);
  }, [loadAnnouncements]);

  const handlePublish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!title.trim() || !message.trim()) {
      setError("Please enter both announcement title and message.");
      return;
    }

    if (!expiresAt) {
      setError("Please select the announcement expiry date and time.");
      return;
    }

    const expiryDate = new Date(expiresAt);

    if (Number.isNaN(expiryDate.getTime())) {
      setError("Please enter a valid expiry date and time.");
      return;
    }

    if (expiryDate.getTime() <= Date.now()) {
      setError("Expiry date and time must be in the future.");
      return;
    }

    if (!schoolId) {
      setError("School information is missing. Please refresh the page.");
      return;
    }

    if (!canPublish) {
      setError("You do not have permission to publish announcements.");
      return;
    }

    setSaving(true);

    try {
      const supabase = createClient();

      const {
  data: { session },
  error: sessionError,
} = await supabase.auth.getSession();

if (sessionError) {
  throw new Error(`Failed to read login session: ${sessionError.message}`);
}

const user = session?.user;

if (!user) {
  throw new Error("Please sign in to view announcements.");
}

      const { error: insertError } = await supabase
        .from("school_announcements")
        .insert({
          school_id: schoolId,
          title: title.trim(),
          message: message.trim(),
          audience,
          created_by: user.id,
          expires_at: expiryDate.toISOString(),
        });

      if (insertError) throw insertError;

      setTitle("");
      setMessage("");
      setAudience("all");
      setExpiresAt("");

      await loadAnnouncements();

      setSuccess("Announcement published successfully.");
    } catch (err) {
      console.error("Failed to publish announcement:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to publish announcement."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Announcements
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            {schoolName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAnnouncements()}
          disabled={loading}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {/* Publish announcement */}
      {canPublish && (
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <h2 className="mb-4 text-lg font-bold text-gray-900 dark:text-white">
            ðŸ“¢ Create New Announcement
          </h2>

          <form onSubmit={handlePublish} className="space-y-4">
            <div>
              <label
                htmlFor="announcement-title"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Announcement Title
              </label>

              <input
                id="announcement-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                required
                placeholder="Enter announcement title"
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="announcement-message"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Announcement Message
              </label>

              <textarea
                id="announcement-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                rows={5}
                placeholder="Write your announcement here..."
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="announcement-audience"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Select Announcement Audience
              </label>

              <select
                id="announcement-audience"
                value={audience}
                onChange={(e) =>
                  setAudience(e.target.value as Audience)
                }
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              >
                {audienceOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                Choose who should receive this announcement.
                Students are not currently using individual accounts.
              </p>
            </div>

            {/* Announcement expiry */}
            <div>
              <label
                htmlFor="announcement-expiry"
                className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                Announcement Valid Until
              </label>

              <input
                id="announcement-expiry"
                type="datetime-local"
                value={expiresAt}
                min={getLocalDateTimeMin()}
                onChange={(e) => setExpiresAt(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-900 outline-none focus:border-green-600 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
              />

              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                The announcement will automatically disappear after this
                date and time.
              </p>
            </div>

            <button
              type="submit"
              disabled={saving || loading || !schoolId}
              className="rounded-lg bg-green-700 px-6 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Publishing..." : "Publish Announcement"}
            </button>
          </form>
        </section>
      )}

      {!canPublish && !loading && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
          You can view announcements published for your audience.
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900 dark:bg-green-950/30 dark:text-green-300">
          {success}
        </div>
      )}

      {/* Moving announcements ticker */}
      {!loading && !error && visibleAnnouncements.length > 0 && (
        <section
          aria-label="Latest school announcements"
          className="overflow-hidden rounded-xl border border-green-200 bg-green-50 shadow-sm dark:border-green-900 dark:bg-green-950/30"
        >
          <div className="flex items-center">
            <div className="z-10 flex shrink-0 items-center gap-2 bg-green-700 px-4 py-3 text-sm font-bold text-white dark:bg-green-800">
              <span>ðŸ“¢</span>
              <span>ANNOUNCEMENTS</span>
            </div>

            <div className="ticker-window min-w-0 flex-1 py-3">
              <div className="ticker-track">
                {[0, 1].map((copy) => (
                  <div
                    key={copy}
                    className="ticker-group"
                    aria-hidden={copy === 1}
                  >
                    {visibleAnnouncements.map((announcement) => (
                      <div
                        key={`${copy}-${announcement.id}`}
                        className="flex shrink-0 items-center gap-3 px-5 text-sm text-green-950 dark:text-green-100"
                      >
                        <span className="font-bold">
                          {announcement.title}
                        </span>

                        <span className="text-green-700 dark:text-green-300">
                          {announcement.message}
                        </span>

                        <span className="font-bold text-green-600 dark:text-green-400">
                          â€¢
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-gray-200 p-8 text-center text-gray-500 dark:border-gray-700">
          Loading announcements...
        </div>
      ) : visibleAnnouncements.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 p-10 text-center dark:border-gray-700">
          <div className="mb-3 text-4xl">ðŸ“¢</div>
          <h2 className="font-semibold text-gray-800 dark:text-white">
            No announcements yet
          </h2>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
            School announcements will appear here when published.
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {visibleAnnouncements.map((announcement) => (
            <article
              key={announcement.id}
              className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {announcement.title}
                </h2>

                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  {audienceLabel(announcement.audience)}
                </span>
              </div>

              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-700 dark:text-gray-300">
                {announcement.message}
              </p>

              <div className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <p>
                  Published: {new Date(announcement.created_at).toLocaleString()}
                </p>

                {announcement.expires_at && (
                  <p className="mt-1">
                    Valid until:{" "}
                    {new Date(announcement.expires_at).toLocaleString()}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <style jsx>{`
        .ticker-window {
          overflow: hidden;
        }

        .ticker-track {
          display: flex;
          width: max-content;
          animation: announcement-scroll 35s linear infinite;
        }

        .ticker-group {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          width: max-content;
        }

        .ticker-window:hover .ticker-track {
          animation-play-state: paused;
        }

        @keyframes announcement-scroll {
          from {
            transform: translateX(0);
          }
          to {
            transform: translateX(-50%);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .ticker-track {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
}
