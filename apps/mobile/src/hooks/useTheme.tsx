import React, { createContext, useContext, useState, useEffect, useMemo } from "react";
import { Appearance } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const THEME_PREF_KEY = "memorix_theme_pref";

/* ── Color tokens ── */
export type ThemeColors = {
  mode: "light" | "dark";
  // Backgrounds
  bg: string;
  bgSecondary: string;
  bgCard: string;
  bgInput: string;
  bgOverlay: string;
  bgGradientStart: string;
  bgGradientEnd: string;
  // Borders
  border: string;
  borderLight: string;
  // Text
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  // Accent
  accent: string;
  accentLight: string;
  accentGradientStart: string;
  accentGradientEnd: string;
  // Semantic — grades
  gradeAgain: string;
  gradeHard: string;
  gradeGood: string;
  gradeEasy: string;
  // Semantic — status
  success: string;
  danger: string;
  warning: string;
  purple: string;
  gold: string;
  highlight: string;
  // Semantic — categories
  categoryFactual: string;
  categoryConceptual: string;
  categoryFactualBg: string;
  categoryConceptualBg: string;
  // Semantic — chart
  chartNew: string;
  chartLearning: string;
  chartReview: string;
  chartMastered: string;
  // Card shadows & depth
  shadowColor: string;
  cardShadow: { shadowColor: string; shadowOffset: { width: number; height: number }; shadowOpacity: number; shadowRadius: number; elevation: number };
  cardShadowLg: { shadowColor: string; shadowOffset: { width: number; height: number }; shadowOpacity: number; shadowRadius: number; elevation: number };
  // Status bar
  statusBar: "dark-content" | "light-content";
};

const lightColors: ThemeColors = {
  mode: "light",
  bg: "#F5F5FA",
  bgSecondary: "#EEEEF5",
  bgCard: "#FFFFFF",
  bgInput: "#F0F0F8",
  bgOverlay: "rgba(0,0,0,0.03)",
  bgGradientStart: "#F5F5FA",
  bgGradientEnd: "#EEEEF5",
  border: "rgba(0,0,0,0.06)",
  borderLight: "rgba(0,0,0,0.04)",
  text: "#1A1A2E",
  textSecondary: "#44446A",
  textMuted: "#8888A4",
  textInverse: "#FFF",
  accent: "#81C784",
  accentLight: "#E8F5E9",
  accentGradientStart: "#81C784",
  accentGradientEnd: "#81C784",
  gradeAgain: "#81C784",
  gradeHard: "#81C784",
  gradeGood: "#81C784",
  gradeEasy: "#81C784",
  success: "#81C784",
  danger: "#81C784",
  warning: "#81C784",
  purple: "#81C784",
  gold: "#81C784",
  highlight: "#81C784",
  categoryFactual: "#81C784",
  categoryConceptual: "#81C784",
  categoryFactualBg: "rgba(129,199,132,0.08)",
  categoryConceptualBg: "rgba(129,199,132,0.08)",
  chartNew: "#81C784",
  chartLearning: "#81C784",
  chartReview: "#81C784",
  chartMastered: "#81C784",
  shadowColor: "#000",
  cardShadow: { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 3 },
  cardShadowLg: { shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.1, shadowRadius: 24, elevation: 8 },
  statusBar: "dark-content",
};

const darkColors: ThemeColors = {
  mode: "dark",
  bg: "#0C0C1E",
  bgSecondary: "#12122A",
  bgCard: "#1A1A38",
  bgInput: "#222248",
  bgOverlay: "rgba(255,255,255,0.06)",
  bgGradientStart: "#0C0C1E",
  bgGradientEnd: "#12122A",
  border: "rgba(255,255,255,0.08)",
  borderLight: "rgba(255,255,255,0.05)",
  text: "#F0F0F8",
  textSecondary: "#B8B8D0",
  textMuted: "#6A6A88",
  textInverse: "#0C0C1E",
  accent: "#A5D6A7",
  accentLight: "#1B2E1C",
  accentGradientStart: "#A5D6A7",
  accentGradientEnd: "#A5D6A7",
  gradeAgain: "#A5D6A7",
  gradeHard: "#A5D6A7",
  gradeGood: "#A5D6A7",
  gradeEasy: "#A5D6A7",
  success: "#A5D6A7",
  danger: "#A5D6A7",
  warning: "#A5D6A7",
  purple: "#A5D6A7",
  gold: "#A5D6A7",
  highlight: "#A5D6A7",
  categoryFactual: "#A5D6A7",
  categoryConceptual: "#A5D6A7",
  categoryFactualBg: "rgba(165,214,167,0.12)",
  categoryConceptualBg: "rgba(165,214,167,0.12)",
  chartNew: "#A5D6A7",
  chartLearning: "#A5D6A7",
  chartReview: "#A5D6A7",
  chartMastered: "#A5D6A7",
  shadowColor: "#000",
  cardShadow: { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 3 },
  cardShadowLg: { shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 24, elevation: 8 },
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

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<"auto" | "light" | "dark">("auto");
  const [ready, setReady] = useState(false);
  const [systemScheme, setSystemScheme] = useState<"light" | "dark">(
    Appearance.getColorScheme() === "dark" ? "dark" : "light"
  );

  // Load persisted preference before first render
  useEffect(() => {
    AsyncStorage.getItem(THEME_PREF_KEY).then((val) => {
      if (val === "light" || val === "dark" || val === "auto") setPreferenceState(val);
    }).catch(() => {}).finally(() => setReady(true));
  }, []);

  // Listen for system theme changes
  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme === "dark" ? "dark" : "light");
    });
    return () => sub.remove();
  }, []);

  const setPreference = (p: "auto" | "light" | "dark") => {
    setPreferenceState(p);
    AsyncStorage.setItem(THEME_PREF_KEY, p).catch(() => {});
  };

  const isDark = useMemo(() => {
    if (preference === "dark") return true;
    if (preference === "light") return false;
    return systemScheme === "dark"; // auto: follow system
  }, [preference, systemScheme]);

  const colors = isDark ? darkColors : lightColors;

  const value = useMemo<ThemeContextValue>(
    () => ({ colors, isDark, preference, setPreference }),
    [colors, isDark, preference],
  );

  // Prevent theme flash: don't render until preference is loaded
  if (!ready) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
