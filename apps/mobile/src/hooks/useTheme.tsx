import React, { createContext, useContext, useState, useEffect, useMemo } from "react";

/* ── Color tokens ── */
export type ThemeColors = {
  mode: "light" | "dark";
  // Backgrounds
  bg: string;
  bgSecondary: string;
  bgCard: string;
  bgInput: string;
  bgOverlay: string;
  // Borders
  border: string;
  borderLight: string;
  // Text
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  // Accent (stays the same)
  accent: string;
  accentLight: string;
  // Status bar
  statusBar: "dark-content" | "light-content";
};

const lightColors: ThemeColors = {
  mode: "light",
  bg: "#F8F8F8",
  bgSecondary: "#F2F2F7",
  bgCard: "#FFFFFF",
  bgInput: "#F2F2F7",
  bgOverlay: "rgba(0,0,0,0.04)",
  border: "#E5E5EA",
  borderLight: "#EBEBF0",
  text: "#1C1C1E",
  textSecondary: "#3C3C43",
  textMuted: "#8E8E93",
  textInverse: "#FFF",
  accent: "#FF6B6B",
  accentLight: "#FFF2F2",
  statusBar: "dark-content",
};

const darkColors: ThemeColors = {
  mode: "dark",
  bg: "#0D0D1A",
  bgSecondary: "#141425",
  bgCard: "#1E1E35",
  bgInput: "#252540",
  bgOverlay: "rgba(255,255,255,0.08)",
  border: "#2A2A45",
  borderLight: "#222240",
  text: "#EAEAF2",
  textSecondary: "#B0B0C8",
  textMuted: "#6E6E8A",
  textInverse: "#0D0D1A",
  accent: "#FF6B6B",
  accentLight: "#2E1820",
  statusBar: "light-content",
};

type ThemeContextValue = {
  colors: ThemeColors;
  isDark: boolean;
  /** "auto" = follow time of day, "light" / "dark" = manual override */
  preference: "auto" | "light" | "dark";
  setPreference: (p: "auto" | "light" | "dark") => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  colors: lightColors,
  isDark: false,
  preference: "auto",
  setPreference: () => {},
});

function isDaytime(): boolean {
  const h = new Date().getHours();
  return h >= 6 && h < 18; // 6 AM – 6 PM = day
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<"auto" | "light" | "dark">("auto");
  const [isDayNow, setIsDayNow] = useState(isDaytime());

  // Re-check every minute for seamless transition at 6am / 6pm
  useEffect(() => {
    setIsDayNow(isDaytime());
    const interval = setInterval(() => setIsDayNow(isDaytime()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const isDark = useMemo(() => {
    if (preference === "dark") return true;
    if (preference === "light") return false;
    return !isDayNow; // auto: dark at night
  }, [preference, isDayNow]);

  const colors = isDark ? darkColors : lightColors;

  const value = useMemo<ThemeContextValue>(
    () => ({ colors, isDark, preference, setPreference }),
    [colors, isDark, preference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
