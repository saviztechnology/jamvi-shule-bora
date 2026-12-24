"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Announcement = {
  id: string;
  title: string;
  message: string;
  audience: string;
  created_at: string;
};

export default function AnnouncementsTicker() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    let active = true;

    async function loadAnnouncements() {
      const supabase = createClient();

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) return;

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("school_id, role")
          .eq("id", user.id)
          .single();

        if (profileError || !profile) {
          console.error("Imeshindwa kupata profile ya matangazo:", profileError);
          return;
        }

        let query = supabase
          .from("school_announcements")
          .select("id, title, message, audience, created_at")
          .order("created_at", { ascending: false });

        // Watumiaji wa shule waone matangazo ya shule yao pekee.
        // Platform Owner anaweza kuona matangazo ya shule zote,
        // kulingana na ruhusa za RLS zilizowekwa Supabase.
        if (profile.role !== "owner") {
          if (!profile.school_id) return;

          query = query.eq("school_id", profile.school_id);
        }

        const { data, error } = await query;

        if (error) {
          console.error("Imeshindwa kupakia matangazo:", error);
          return;
        }

        if (active) {
          setAnnouncements(data ?? []);
        }
      } catch (error) {
        console.error("Hitilafu ya matangazo:", error);
      }
    }

    loadAnnouncements();

    return () => {
      active = false;
    };
  }, []);

  const hasAnnouncements = announcements.length > 0;

  return (
    <section
      aria-label="School announcements"
      className="mb-6 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex min-w-0 items-center">
        <div className="flex shrink-0 items-center gap-2 self-stretch bg-emerald-700 px-3 py-4 text-xs font-bold text-white sm:px-4 sm:text-sm">
          <span className="text-lg">📢</span>
          <span>ANNOUNCEMENTS</span>
        </div>

        <div className="announcement-window min-w-0 flex-1 py-4">
          <div
            className={`announcement-track ${
              hasAnnouncements ? "" : "announcement-track-empty"
            }`}
          >
            {[0, 1].map((copy) => (
              <div
                key={copy}
                className="announcement-group"
                aria-hidden={copy === 1}
              >
                {hasAnnouncements ? (
                  announcements.map((announcement) => (
                    <div
                      key={`${copy}-${announcement.id}`}
                      className="flex shrink-0 items-center gap-3 px-8 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {announcement.title}
                      </span>

                      <span>{announcement.message}</span>

                      <span className="font-bold text-emerald-500">◆</span>
                    </div>
                  ))
                ) : (
                  <div className="flex shrink-0 items-center gap-3 px-8 text-sm text-slate-500 dark:text-slate-300">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      No announcements yet
                    </span>

                    <span>
                      School announcements will appear here when published.
                    </span>

                    <span className="font-bold text-emerald-500">◆</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <a
          href="/dashboard/announcements"
          className="hidden shrink-0 px-4 text-sm font-semibold text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 sm:block"
        >
          View All →
        </a>
      </div>

      <style jsx>{`
        .announcement-window {
          overflow: hidden;
        }

        .announcement-track {
          display: flex;
          width: max-content;
          animation: announcement-scroll 35s linear infinite;
          will-change: transform;
        }

        .announcement-track-empty {
          animation-duration: 20s;
        }

        .announcement-group {
          display: flex;
          flex-shrink: 0;
          align-items: center;
          width: max-content;
        }

        .announcement-window:hover .announcement-track {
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
          .announcement-track {
            animation: none;
          }
        }
      `}</style>
    </section>
  );
}