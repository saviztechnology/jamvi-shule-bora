
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";

export type Language = "sw" | "en";

type LanguageContextType = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (sw: string, en: string) => string;
};

type SettingsUpdatedDetail = {
  language?: Language;
};

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined
);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("sw");

  useEffect(() => {
    let active = true;

    function applyLanguage(next: Language) {
      setLanguageState(next);
      document.documentElement.lang = next;

      try {
        localStorage.setItem("jamvi_language", next);
      } catch {
        // Endelea hata localStorage isipopatikana.
      }
    }

    async function loadLanguage() {
      let fallback: Language = "sw";

      try {
        const saved = localStorage.getItem("jamvi_language");
        if (saved === "sw" || saved === "en") {
          fallback = saved;
        }
      } catch {
        // Tumia Kiswahili kama lugha ya kawaida.
      }

      if (active) applyLanguage(fallback);

      try {
        const supabase = createClient();
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (!active || authError || !user) return;

        const { data, error } = await supabase
          .from("user_settings")
          .select("language")
          .eq("user_id", user.id)
          .maybeSingle();

        if (!active || error || !data) return;

        if (data.language === "sw" || data.language === "en") {
          applyLanguage(data.language);
        }
      } catch (error) {
        console.error("Imeshindwa kusoma lugha:", error);
      }
    }

    function handleSettingsUpdated(event: Event) {
      const customEvent =
        event as CustomEvent<SettingsUpdatedDetail>;
      const next = customEvent.detail?.language;

      if (next === "sw" || next === "en") {
        applyLanguage(next);
      }
    }

    window.addEventListener(
      "jamvi-settings-updated",
      handleSettingsUpdated
    );

    void loadLanguage();

    return () => {
      active = false;
      window.removeEventListener(
        "jamvi-settings-updated",
        handleSettingsUpdated
      );
    };
  }, []);

  function setLanguage(nextLanguage: Language) {
    setLanguageState(nextLanguage);
    document.documentElement.lang = nextLanguage;

    try {
      localStorage.setItem("jamvi_language", nextLanguage);
    } catch {
      // Lugha itaendelea kufanya kazi kwenye session hii.
    }

    window.dispatchEvent(
      new CustomEvent("jamvi-settings-updated", {
        detail: { language: nextLanguage },
      })
    );

    void (async () => {
      try {
        const supabase = createClient();
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) return;

        const { error } = await supabase
          .from("user_settings")
          .upsert(
            {
              user_id: user.id,
              language: nextLanguage,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
          );

        if (error) {
          console.error("Imeshindwa kuhifadhi lugha:", error.message);
        }
      } catch (error) {
        console.error("Hitilafu ya kuhifadhi lugha:", error);
      }
    })();
  }

  function t(sw: string, en: string) {
    return language === "sw" ? sw : en;
  }

  return (
    <LanguageContext.Provider
      value={{ language, setLanguage, t }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }

  return context;
}
