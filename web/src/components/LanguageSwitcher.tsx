
"use client";

import { useLanguage } from "@/lib/language";

export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();

  const nextLanguage = language === "sw" ? "en" : "sw";

  return (
    <button
      type="button"
      onClick={() => setLanguage(nextLanguage)}
      className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
      title={language === "sw" ? "Change language" : "Badilisha lugha"}
      aria-label={language === "sw" ? "Switch to English" : "Badilisha kwenda Kiswahili"}
    >
      <span className="text-base">
        {language === "sw" ? "🇹🇿" : "🇬🇧"}
      </span>

      <span>{language === "sw" ? "Kiswahili" : "English"}</span>

      <span className="text-xs text-slate-400">⌄</span>
    </button>
  );
}