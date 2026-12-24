
"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Notification = {
  id: string;
  sender_id: string | null;
  recipient_id: string;
  title: string;
  message: string;
  type: string;
  related_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

type NotificationItem = Notification & {
  sender_name: string;
};

export default function NotificationsPage() {
  const supabase = createClient();

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (userId: string) => {
      const { data, error: fetchError } = await supabase
        .from("notifications")
        .select(
          "id, sender_id, recipient_id, title, message, type, related_url, is_read, read_at, created_at"
        )
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false });

      if (fetchError) {
        setError(fetchError.message);
        return;
      }

      const rows = (data ?? []) as Notification[];

      const senderIds = [
        ...new Set(
          rows
            .map((item) => item.sender_id)
            .filter((id): id is string => Boolean(id))
        ),
      ];

      let senderNames: Record<string, string> = {};

      if (senderIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", senderIds);

        if (!profilesError && profiles) {
          senderNames = Object.fromEntries(
            profiles.map((profile) => [
              profile.id,
              profile.full_name || "Mtumiaji",
            ])
          );
        }
      }

      setNotifications(
        rows.map((item) => ({
          ...item,
          sender_name: item.sender_id
            ? senderNames[item.sender_id] || "Mtumiaji"
            : "Mfumo",
        }))
      );

      setError("");
    },
    [supabase]
  );

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const initialize = async () => {
      const {
        data: authData,
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !authData.user) {
        setError("Hujaingia kwenye mfumo. Tafadhali ingia tena.");
        setLoading(false);
        return;
      }

      const userId = authData.user.id;

      await loadNotifications(userId);

      if (!active) return;

      channel = supabase
        .channel(`notifications-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `recipient_id=eq.${userId}`,
          },
          () => {
            void loadNotifications(userId);
          }
        )
        .subscribe();

      setLoading(false);
    };

    void initialize();

    return () => {
      active = false;

      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [supabase, loadNotifications]);

  const markAsRead = async (notificationId: string) => {
    setUpdatingId(notificationId);
    setError("");

    const {
      data: authData,
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authData.user) {
      setError("Hujaingia kwenye mfumo. Tafadhali ingia tena.");
      setUpdatingId(null);
      return false;
    }

    const readAt = new Date().toISOString();

    const { data, error: updateError } = await supabase
      .from("notifications")
      .update({
        is_read: true,
        read_at: readAt,
      })
      .eq("id", notificationId)
      .eq("recipient_id", authData.user.id)
      .eq("is_read", false)
      .select("id");

    if (updateError) {
      setError(updateError.message);
      setUpdatingId(null);
      return false;
    }

    if (!data || data.length === 0) {
      // Inawezekana notification tayari imesomwa.
      // Hakikisha state ya ukurasa inalingana na database.
      await loadNotifications(authData.user.id);
    } else {
      setNotifications((current) =>
        current.map((item) =>
          item.id === notificationId
            ? {
                ...item,
                is_read: true,
                read_at: readAt,
              }
            : item
        )
      );
    }

    setUpdatingId(null);
    return true;
  };

  const handleOpen = async (item: NotificationItem) => {
    if (updatingId === item.id) return;

    if (item.is_read) {
      if (item.related_url) {
        window.location.assign(item.related_url);
      }
      return;
    }

    const success = await markAsRead(item.id);

    if (success && item.related_url) {
      window.location.assign(item.related_url);
    }
  };

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  return (
    <main className="space-y-6 p-4 md:p-8">
      <div>
        <p className="text-sm text-gray-500">
          Accountant & Director
        </p>

        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Notifications
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          Arifa na taarifa zinazoingia kwenye akaunti yako.
        </p>
      </div>

      <section className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-semibold text-gray-900 dark:text-white">
            Notification Centre
          </h2>

          <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-medium text-green-800 dark:bg-green-900 dark:text-green-200">
            {unreadCount} Unread
          </span>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">
            Loading notifications...
          </p>
        ) : error ? (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            {error}
          </div>
        ) : notifications.length === 0 ? (
          <div className="rounded-lg bg-gray-50 p-8 text-center dark:bg-gray-800">
            <p className="text-3xl">🔔</p>

            <p className="mt-3 font-medium text-gray-700 dark:text-gray-200">
              Hakuna arifa kwa sasa.
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Arifa mpya zitaonekana hapa zitakapotumwa.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((item) => (
              <article
                key={item.id}
                className={`rounded-lg border p-4 ${
                  item.is_read
                    ? "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
                    : "border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-950/30"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-gray-900 dark:text-white">
                        {item.title}
                      </h3>

                      {!item.is_read && (
                        <span className="rounded-full bg-green-600 px-2 py-0.5 text-xs text-white">
                          New
                        </span>
                      )}
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300">
                      {item.message}
                    </p>

                    <p className="mt-3 text-xs text-gray-500">
                      From: {item.sender_name} ·{" "}
                      {new Date(item.created_at).toLocaleString()}
                    </p>

                    {item.is_read && item.read_at && (
                      <p className="mt-1 text-xs text-gray-500">
                        Imesomwa:{" "}
                        {new Date(item.read_at).toLocaleString()}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-3">
                    {item.related_url ? (
                      <button
                        type="button"
                        onClick={() => void handleOpen(item)}
                        disabled={updatingId === item.id}
                        className="text-sm font-medium text-blue-600 hover:underline disabled:opacity-50 dark:text-blue-400"
                      >
                        {updatingId === item.id
                          ? "Opening..."
                          : "Open"}
                      </button>
                    ) : (
                      !item.is_read && (
                        <button
                          type="button"
                          onClick={() => void markAsRead(item.id)}
                          disabled={updatingId === item.id}
                          className="text-sm font-medium text-green-700 hover:underline disabled:opacity-50 dark:text-green-400"
                        >
                          {updatingId === item.id
                            ? "Saving..."
                            : "Mark as read"}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
