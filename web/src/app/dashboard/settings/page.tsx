
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Settings = {
  schoolName: string;
  schoolEmail: string;
  schoolPhone: string;
  schoolAddress: string;
  language: "sw" | "en";
  theme: "light" | "dark";
  notifications: boolean;
};

const defaultSettings: Settings = {
  schoolName: "Jamvi Shule Bora",
  schoolEmail: "",
  schoolPhone: "",
  schoolAddress: "",
  language: "sw",
  theme: "light",
  notifications: true,
};

export default function DirectorSettingsPage() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadSettings() {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (authError || !user) {
        setMessage("Tafadhali ingia kwenye mfumo tena.");
        return;
      }

      const { data, error } = await supabase
        .from("user_settings")
        .select("theme, language, notifications_enabled")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error(error.message);
        setMessage("Imeshindwa kusoma mipangilio.");
        return;
      }

      if (data) {
        const theme = data.theme === "dark" ? "dark" : "light";

        setSettings((current) => ({
          ...current,
          theme,
          language: data.language === "en" ? "en" : "sw",
          notifications: data.notifications_enabled ?? true,
        }));

        document.documentElement.classList.toggle(
          "dark",
          theme === "dark"
        );
        document.documentElement.style.colorScheme = theme;
      }
    }

    loadSettings();

    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof Settings>(
    key: K,
    value: Settings[K]
  ) {
    setSettings((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setMessage("");
  }

  async function saveSettings() {
    setSaving(true);
    setSaved(false);
    setMessage("");

    const supabase = createClient();

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setMessage("Hujaingia kwenye mfumo. Ingia tena.");
        return;
      }

      const { error } = await supabase
        .from("user_settings")
        .upsert(
          {
            user_id: user.id,
            theme: settings.theme,
            language: settings.language,
            notifications_enabled: settings.notifications,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" }
        );

      if (error) {
        console.error("Save settings:", error.message);
        setMessage("Imeshindwa kuhifadhi: " + error.message);
        return;
      }

      document.documentElement.classList.toggle(
        "dark",
        settings.theme === "dark"
      );
      document.documentElement.style.colorScheme = settings.theme;

      setSaved(true);
      setMessage("Mipangilio imehifadhiwa kikamilifu.");
    } catch (error) {
      console.error(error);
      setMessage("Hitilafu imetokea wakati wa kuhifadhi.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100";

  const labelClass = "space-y-1 text-sm text-gray-700 dark:text-gray-300";
  const sectionClass =
    "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900";
  const headingClass = "font-semibold text-gray-900 dark:text-gray-100";

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 text-gray-900 dark:text-gray-100 md:p-6">
      <header>
        <h1 className="text-2xl font-bold">System Settings</h1>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
          Manage school information and your dashboard preferences.
        </p>
      </header>

      <section className={sectionClass}>
        <h2 className={`mb-4 text-lg ${headingClass}`}>
          School Information
        </h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className={labelClass}>
            <span className="font-medium">School Name</span>
            <input
              className={inputClass}
              value={settings.schoolName}
              onChange={(e) => update("schoolName", e.target.value)}
              placeholder="Enter school name"
            />
          </label>

          <label className={labelClass}>
            <span className="font-medium">School Email</span>
            <input
              type="email"
              className={inputClass}
              value={settings.schoolEmail}
              onChange={(e) => update("schoolEmail", e.target.value)}
              placeholder="school@example.com"
            />
          </label>

          <label className={labelClass}>
            <span className="font-medium">Phone Number</span>
            <input
              className={inputClass}
              value={settings.schoolPhone}
              onChange={(e) => update("schoolPhone", e.target.value)}
              placeholder="Enter phone number"
            />
          </label>

          <label className={labelClass}>
            <span className="font-medium">School Address</span>
            <input
              className={inputClass}
              value={settings.schoolAddress}
              onChange={(e) => update("schoolAddress", e.target.value)}
              placeholder="Enter school address"
            />
          </label>
        </div>
      </section>

      <section className={sectionClass}>
        <h2 className={`mb-4 text-lg ${headingClass}`}>
          Preferences
        </h2>

        <div className="grid gap-5 md:grid-cols-2">
          <label className={labelClass}>
            <span className="font-medium">Preferred Language</span>
            <select
              className={inputClass}
              value={settings.language}
              onChange={(e) =>
                update("language", e.target.value as "sw" | "en")
              }
            >
              <option value="sw">Kiswahili</option>
              <option value="en">English</option>
            </select>
          </label>

          <label className={labelClass}>
            <span className="font-medium">Dashboard Theme</span>
            <select
              className={inputClass}
              value={settings.theme}
              onChange={(e) =>
                update("theme", e.target.value as "light" | "dark")
              }
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
          <input
            type="checkbox"
            checked={settings.notifications}
            onChange={(e) =>
              update("notifications", e.target.checked)
            }
            className="h-4 w-4"
          />
          Enable notification preference
        </label>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={saveSettings}
          disabled={saving}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Settings"}
        </button>

        {saved && (
          <p role="status" className="text-sm font-medium text-green-700 dark:text-green-400">
            {message}
          </p>
        )}

        {!saved && message && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {message}
          </p>
        )}
      </div>

      <p className="text-sm text-gray-500 dark:text-gray-400">
        Theme and preferences are saved to your user account.
      </p>
    </main>
  );
}
