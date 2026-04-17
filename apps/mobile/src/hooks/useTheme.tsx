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
  bgGradientEnd: "#E8E8F4",
  border: "rgba(0,0,0,0.06)",
  borderLight: "rgba(0,0,0,0.04)",
  text: "#1A1A2E",
  textSecondary: "#44446A",
  textMuted: "#8888A4",
  textInverse: "#FFF",
  accent: "#FF6B6B",
  accentLight: "#FFF0F0",
  accentGradientStart: "#FF6B6B",
  accentGradientEnd: "#FF8E8E",
  gradeAgain: "#FF5252",
  gradeHard: "#FFB74D",
  gradeGood: "#4CAF50",
  gradeEasy: "#42A5F5",
  success: "#00C853",
  danger: "#FF5252",
  warning: "#FFB74D",
  purple: "#7C4DFF",
  gold: "#FFC107",
  highlight: "#FF9800",
  categoryFactual: "#2979FF",
  categoryConceptual: "#00C853",
  categoryFactualBg: "rgba(41,121,255,0.08)",
  categoryConceptualBg: "rgba(0,200,83,0.08)",
  chartNew: "#7C4DFF",
  chartLearning: "#FFB74D",
  chartReview: "#42A5F5",
  chartMastered: "#4CAF50",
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
  bgGradientEnd: "#14142E",
  border: "rgba(255,255,255,0.08)",
  borderLight: "rgba(255,255,255,0.05)",
  text: "#F0F0F8",
  textSecondary: "#B8B8D0",
  textMuted: "#6A6A88",
  textInverse: "#0C0C1E",
  accent: "#FF6B6B",
  accentLight: "#2A1525",
  accentGradientStart: "#FF6B6B",
  accentGradientEnd: "#FF8E8E",
  gradeAgain: "#FF5252",
  gradeHard: "#FFB74D",
  gradeGood: "#66BB6A",
  gradeEasy: "#42A5F5",
  success: "#66BB6A",
  danger: "#FF5252",
  warning: "#FFB74D",
  purple: "#B388FF",
  gold: "#FFD54F",
  highlight: "#FFB74D",
  categoryFactual: "#82B1FF",
  categoryConceptual: "#69F0AE",
  categoryFactualBg: "rgba(130,177,255,0.12)",
  categoryConceptualBg: "rgba(105,240,174,0.12)",
  chartNew: "#B388FF",
  chartLearning: "#FFB74D",
  chartReview: "#42A5F5",
  chartMastered: "#66BB6A",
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
