import React, { useState, useEffect, useCallback } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../App";
import { MenuModal } from "../components/MenuModal";
import { LineChart } from "react-native-chart-kit";
import {
  Menu,
  Flame,
  BookOpen,
  Search as SearchIcon,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Brain,
  AlertTriangle,
  Bookmark,
  Play,
  Target,
  WifiOff,
  Check,
  X,
  Trophy,
  Zap,
} from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { api } from "../api";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";
import { COURSES } from "../constants";

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, "Home">,
  NativeStackScreenProps<RootStackParamList>
>;

type VolatileCard = {
  cardId: string;
  front: string;
  deckTitle: string;
  volatilityScore: number;
  priority: "high" | "moderate" | "low";
  recallProbability: number;
  forgettingFrequency: number;
  examRepeatProbability: number;
};

type ExpectedVolatilityPoint = { day: number; expectedRecall: number };

type UserStats = {
  currentStreak: number;
  dailyTimeSpent: number;
  todayReviewsCount?: number;
  todayAccuracy?: number | null;
  avgSecondsPerCard?: number;
  newCardsReviewed: number;
  oldCardsMastered: number;
  weeklyCardsReviewed: number;
  monthlyCardsReviewed: number;
  weeklyActivity: number[];
  cardStatus?: { newCards: number; learning: number; reviewing: number; mastered: number };
  memoryHealthScore: number;
  volatileCards: { high: number; moderate: number; low: number };
  highYieldFadingCount?: number;
  upcomingForecast?: { tomorrowDue: number; next3DaysDue: number };
  nextMilestone?: { label: string; current: number; target: number; unit: string };
  unlockedAchievementsCount?: number;
  top40VolatileCards: VolatileCard[];
  expectedVolatility: ExpectedVolatilityPoint[];
  remainingMemory: number;
};

type RecentDeck = {
  id: string;
  title: string;
  cardCount?: number;
  _count?: { cards?: number };
};

const STORAGE_DAILY_GOAL = "@memorix_daily_goal";
const STORAGE_EXAM_DATE = "@memorix_exam_date";
const STORAGE_COURSE = "@memorix_selected_course";

function getGreetingPrefix() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function getDaysRemaining(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const diff = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff >= 0 ? diff : 0;
}

/* ── Memory Health Bar ── */
function MemoryHealthCircle({ score, t, colors }: { score: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  const color = score >= 80 ? colors.gradeGood : score >= 60 ? colors.gradeHard : colors.accent;

  return (
    <View style={{ width: "100%" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <Text style={{ fontSize: t.label, fontWeight: "700", color }}>Memory Health</Text>
        <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color }}>{score}%</Text>
      </View>
      <View style={{ height: 8, backgroundColor: colors.bgInput, borderRadius: 4 }}>
        <View style={{ height: 8, width: `${Math.min(100, Math.max(0, score))}%`, backgroundColor: color, borderRadius: 4 }} />
      </View>
    </View>
  );
}

/* ── Volatile Topics Stats ── */
function VolatileTopicsCircle({ high, moderate, low, t, colors }: { high: number; moderate: number; low: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  const total = high + moderate + low;

  return (
    <View style={[styles.volatileContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
      <Text style={[styles.volatileSectionTitle, { fontSize: t.sectionTitle, color: colors.text }]}>Volatile Topics</Text>
      <Text style={[styles.volatileSubtitle, { fontSize: t.small, color: colors.textMuted }]}>Based on Recall Probability, Forgetting Frequency & Exam Repeat Probability</Text>
      {total === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: 16 }}>
          <Text style={{ fontSize: t.small, color: colors.textMuted }}>No volatile cards yet. Start studying!</Text>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", justifyContent: "space-around", paddingVertical: 12 }}>
            <View style={{ alignItems: "center" }}>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.accent }}>{high}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted, marginTop: 2 }}>High Priority</Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.gradeHard }}>{moderate}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted, marginTop: 2 }}>Moderate</Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.gradeGood }}>{low}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted, marginTop: 2 }}>Low Priority</Text>
            </View>
          </View>
          <View style={{ height: 8, backgroundColor: colors.bgInput, borderRadius: 4, flexDirection: "row", overflow: "hidden" }}>
            {high > 0 && <View style={{ flex: high, backgroundColor: colors.accent, height: 8 }} />}
            {moderate > 0 && <View style={{ flex: moderate, backgroundColor: colors.gradeHard, height: 8 }} />}
            {low > 0 && <View style={{ flex: low, backgroundColor: colors.gradeGood, height: 8 }} />}
          </View>
        </>
      )}
    </View>
  );
}

/* ── Expected Volatility Graph ── */
function ExpectedVolatilityGraph({ data, chartW, t, colors }: { data: ExpectedVolatilityPoint[]; chartW: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  if (!data || data.length === 0) {
    return (
      <View style={[styles.volatilityGraphContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
        <Text style={[styles.volatilityGraphTitle, { fontSize: t.heading, color: colors.text }]}>Expected Volatility</Text>
        <Text style={{ fontSize: t.small, color: colors.textMuted, marginTop: 4 }}>
          Complete a review session to project your 7-day retention curve.
        </Text>
      </View>
    );
  }
  const chartData = { labels: data.map((d) => `D${d.day}`), datasets: [{ data: data.map((d) => d.expectedRecall), color: (o = 1) => `rgba(129,199,132,${o})`, strokeWidth: 2 }] };
  const cfg = { backgroundGradientFrom: colors.bgCard, backgroundGradientTo: colors.bgCard, color: (o = 1) => `rgba(129,199,132,${o})`, strokeWidth: 2, decimalPlaces: 0, propsForDots: { r: "4", strokeWidth: "2", stroke: colors.accent }, labelColor: () => colors.textMuted };

  return (
    <View style={[styles.volatilityGraphContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
      <Text style={[styles.volatilityGraphTitle, { fontSize: t.heading, color: colors.text }]}>Expected Volatility</Text>
      <Text style={[styles.volatilityGraphSubtitle, { fontSize: t.small, color: colors.textMuted }]}>Projected memory retention over next 7 days</Text>
      <View style={styles.volatilityChartCard}>
        <LineChart data={chartData} width={chartW} height={180} chartConfig={cfg} bezier fromZero style={styles.volatilityChart} withVerticalLines={false} withHorizontalLabels yAxisSuffix="%" />
      </View>
    </View>
  );
}

/* ── Remaining Memory Bar ── */
function RemainingMemoryBar({ percentage, t, colors }: { percentage: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  const color = percentage >= 70 ? colors.gradeGood : percentage >= 40 ? colors.gradeHard : colors.accent;
  return (
    <View style={[styles.remainingMemoryContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
      <View style={styles.remainingMemoryHeader}>
        <Text style={[styles.remainingMemoryTitle, { fontSize: t.heading, color: colors.text }]}>Remaining Memory</Text>
        <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color }}>{percentage}%</Text>
      </View>
      <View style={[styles.remainingMemoryBarBackground, { backgroundColor: colors.bgInput }]}>
        <View style={[styles.remainingMemoryBarFill, { width: `${Math.min(100, Math.max(0, percentage))}%`, backgroundColor: color }]} />
      </View>
      <Text style={[styles.remainingMemoryHint, { fontSize: t.small, color: colors.textMuted }]}>
        {percentage >= 70 ? "Great retention! Keep reviewing regularly." : percentage >= 40 ? "Review your volatile cards to improve." : "Memory fading fast. Review soon!"}
      </Text>
    </View>
  );
}

/* ── Skeleton Loader ── */
function HomeSkeleton({ colors }: { colors: ReturnType<typeof useTheme>["colors"] }) {
  const bg = colors.bgInput;
  return (
    <View style={{ gap: 14, paddingTop: 4 }}>
      <View style={{ height: 170, borderRadius: 22, backgroundColor: bg, opacity: 0.7 }} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: bg, opacity: 0.65 }} />
        <View style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: bg, opacity: 0.65 }} />
        <View style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: bg, opacity: 0.65 }} />
      </View>
      <View style={{ height: 62, borderRadius: 16, backgroundColor: bg, opacity: 0.6 }} />
      <View style={{ height: 86, borderRadius: 16, backgroundColor: bg, opacity: 0.55 }} />
    </View>
  );
}

/* ═══════════ HOME SCREEN ═══════════ */
export function HomeScreen({ navigation }: Props) {
  const { typography: t, chartWidth, contentMaxWidth, horizontalPadding } = useResponsive();
  const { colors } = useTheme();

  const [selectedCourse, setSelectedCourse] = useState(COURSES[0]);
  const [dailyGoal, setDailyGoal] = useState(30);
  const [examDate, setExamDate] = useState("");
  const [goalInput, setGoalInput] = useState("30");
  const [examDateInput, setExamDateInput] = useState("");
  const [showGoalModal, setShowGoalModal] = useState(false);

  const [showMenu, setShowMenu] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const [userName, setUserName] = useState<string>("");
  const [dueCount, setDueCount] = useState(0);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [recentDeck, setRecentDeck] = useState<RecentDeck | null>(null);
  const [urgencySummary, setUrgencySummary] = useState<{
    high: number;
    moderate: number;
    low: number;
    topHighCards: Array<{ id: string; front: string; masterRank: number }>;
  }>({ high: 0, moderate: 0, low: 0, topHighCards: [] });
  const [stats, setStats] = useState<UserStats>({
    currentStreak: 0, dailyTimeSpent: 0, newCardsReviewed: 0, oldCardsMastered: 0,
    weeklyCardsReviewed: 0, monthlyCardsReviewed: 0, weeklyActivity: [0, 0, 0, 0, 0, 0, 0],
    memoryHealthScore: 0, volatileCards: { high: 0, moderate: 0, low: 0 },
    top40VolatileCards: [], expectedVolatility: [], remainingMemory: 100,
  });

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(STORAGE_DAILY_GOAL),
      AsyncStorage.getItem(STORAGE_EXAM_DATE),
      AsyncStorage.getItem(STORAGE_COURSE),
    ]).then(([g, ed, c]) => {
      if (g && Number(g) > 0) { setDailyGoal(Number(g)); setGoalInput(g); }
      if (ed) { setExamDate(ed); setExamDateInput(ed); }
      if (c && COURSES.includes(c)) setSelectedCourse(c);
    }).catch(() => {});

    const unsubNet = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsubNet();
  }, []);

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(false);
      const [d, queueRes, profileRes, bookmarksRes, decksRes] = await Promise.all([
        api.getUserStats(),
        api.reviewQueue(undefined, 100).catch(() => []),
        api.getUserProfile().catch(() => null),
        api.getBookmarks().catch(() => []),
        api.myDecks().catch(() => []),
      ]);
      setStats({
        currentStreak: d.currentStreak || 0,
        dailyTimeSpent: d.dailyTimeSpent || 0,
        todayReviewsCount: d.todayReviewsCount ?? ((d.newCardsReviewed || 0) + (d.oldCardsMastered || 0)),
        todayAccuracy: d.todayAccuracy ?? null,
        avgSecondsPerCard: d.avgSecondsPerCard ?? 30,
        newCardsReviewed: d.newCardsReviewed || 0,
        oldCardsMastered: d.oldCardsMastered || 0,
        weeklyCardsReviewed: d.weeklyCardsReviewed || 0,
        monthlyCardsReviewed: d.monthlyCardsReviewed || 0,
        weeklyActivity: d.weeklyActivity || [0, 0, 0, 0, 0, 0, 0],
        cardStatus: d.cardStatus,
        memoryHealthScore: d.memoryHealthScore ?? 0,
        volatileCards: d.volatileCards ?? { high: 0, moderate: 0, low: 0 },
        highYieldFadingCount: d.highYieldFadingCount ?? 0,
        upcomingForecast: d.upcomingForecast ?? { tomorrowDue: 0, next3DaysDue: 0 },
        nextMilestone: d.nextMilestone,
        unlockedAchievementsCount: d.unlockedAchievementsCount ?? 0,
        top40VolatileCards: d.top40VolatileCards ?? [],
        expectedVolatility: d.expectedVolatility ?? [],
        remainingMemory: d.remainingMemory ?? 100,
      });
      const qList = Array.isArray(queueRes) ? queueRes : queueRes?.cards ?? [];
      setDueCount(qList.length);
      const highItems = qList.filter((item: any) => item.urgencyLevel === "high");
      const moderateItems = qList.filter((item: any) => item.urgencyLevel === "moderate");
      const lowItems = qList.filter((item: any) => item.urgencyLevel === "low");
      setUrgencySummary({
        high: highItems.length,
        moderate: moderateItems.length,
        low: lowItems.length,
        topHighCards: highItems.slice(0, 3).map((item: any, idx: number) => ({
          id: item.card?.id ?? String(idx),
          front: item.card?.front ?? "Card",
          masterRank: item.masterRank ?? idx + 1,
        })),
      });
      if (profileRes?.displayName) setUserName(String(profileRes.displayName).split(" ")[0]);
      setBookmarkCount(Array.isArray(bookmarksRes) ? bookmarksRes.length : 0);
      const deckList = Array.isArray(decksRes) ? decksRes : [];
      setRecentDeck(deckList.length > 0 ? deckList[0] : null);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
    const u = navigation.addListener("focus", loadStats);
    return u;
  }, [navigation, loadStats]);

  async function savePreferences() {
    const parsedGoal = Math.max(1, Math.min(500, parseInt(goalInput, 10) || 30));
    setDailyGoal(parsedGoal);
    setGoalInput(String(parsedGoal));
    setExamDate(examDateInput.trim());
    await AsyncStorage.multiSet([
      [STORAGE_DAILY_GOAL, String(parsedGoal)],
      [STORAGE_EXAM_DATE, examDateInput.trim()],
      [STORAGE_COURSE, selectedCourse],
    ]).catch(() => {});
    setShowGoalModal(false);
  }

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();
  const cw = chartWidth(56);
  const vCw = chartWidth(72);

  const totalVolatile = stats.volatileCards.high + stats.volatileCards.moderate + stats.volatileCards.low;
  const healthColor = stats.memoryHealthScore >= 80 ? colors.gradeGood : stats.memoryHealthScore >= 60 ? colors.gradeHard : colors.accent;
  const todayReviewed = stats.todayReviewsCount ?? (stats.newCardsReviewed + stats.oldCardsMastered);
  const goalPct = Math.min(100, Math.round((todayReviewed / Math.max(1, dailyGoal)) * 100));
  const secPerCard = stats.avgSecondsPerCard ?? 30;
  const estMinutes = dueCount > 0 ? Math.max(1, Math.round((dueCount * secPerCard) / 60)) : 0;
  const daysToExam = getDaysRemaining(examDate);
  const streakAtRisk = stats.currentStreak > 0 && todayReviewed === 0 && new Date().getHours() >= 19;
  const cardFunnel = stats.cardStatus ?? { newCards: 0, learning: 0, reviewing: 0, mastered: 0 };
  const funnelTotal = cardFunnel.newCards + cardFunnel.learning + cardFunnel.reviewing + cardFunnel.mastered;

  const toPct = (v: number) => Math.round(v <= 1 ? v * 100 : v);

  // Weakest subjects / decks grouped from top40VolatileCards
  const weakSubjects = (() => {
    const byDeck = new Map<string, { deckTitle: string; totalRecall: number; count: number }>();
    for (const c of stats.top40VolatileCards) {
      const key = c.deckTitle || "General";
      const cur = byDeck.get(key) ?? { deckTitle: key, totalRecall: 0, count: 0 };
      cur.totalRecall += toPct(c.recallProbability ?? 0);
      cur.count += 1;
      byDeck.set(key, cur);
    }
    return Array.from(byDeck.values())
      .map((s) => ({ deckTitle: s.deckTitle, avgRecall: Math.round(s.totalRecall / s.count), count: s.count }))
      .sort((a, b) => a.avgRecall - b.avgRecall)
      .slice(0, 3);
  })();

  const dayLabels = ["M", "T", "W", "T", "F", "S", "S"];
  const weeklyArr = stats.weeklyActivity.length === 7 ? stats.weeklyActivity : [0, 0, 0, 0, 0, 0, 0];
  const weeklyStudyData = {
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    datasets: [{ data: weeklyArr, color: (o = 1) => `rgba(129,199,132,${o})`, strokeWidth: 2 }],
  };
  const chartCfg = { backgroundGradientFrom: colors.bgCard, backgroundGradientTo: colors.bgCard, color: (o = 1) => `rgba(129,199,132,${o})`, strokeWidth: 2, barPercentage: 0.5, useShadowColorFromDataset: false, decimalPlaces: 0, labelColor: () => colors.textMuted };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Compact Header with Course Pill */}
      <View style={[styles.header, { paddingHorizontal: hPad }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={[styles.menuButton, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
            onPress={() => setShowMenu(true)}
            accessibilityLabel="Open menu"
            accessibilityRole="button"
          >
            <Menu size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={{ fontSize: t.logoText, fontWeight: "800", color: colors.text, letterSpacing: -0.3 }}>
            Memor<Text style={{ color: colors.accent }}>ix</Text>
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity
            style={[styles.coursePill, { backgroundColor: colors.bgCard, borderColor: colors.border, ...colors.cardShadow }]}
            onPress={() => setShowGoalModal(true)}
            accessibilityLabel="Change exam track and daily goal"
            accessibilityRole="button"
          >
            <Target size={13} color={colors.accent} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.text }}>
              {selectedCourse}{daysToExam !== null ? ` · ${daysToExam}d` : ""}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.headerIconBtn, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
            onPress={() => navigation.navigate("Search")}
            accessibilityLabel="Search cards"
            accessibilityRole="button"
          >
            <SearchIcon size={17} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={{ paddingHorizontal: hPad, paddingTop: 4, paddingBottom: 110, alignSelf: "center", width: "100%", maxWidth: maxW }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); try { await loadStats(); } finally { setRefreshing(false); } }} tintColor={colors.accent} />}
      >
        {isOffline && (
          <View style={[styles.offlinePill, { backgroundColor: colors.warning + "18", borderColor: colors.warning + "40" }]}>
            <WifiOff size={14} color={colors.warning} />
            <Text style={{ fontSize: 12, fontWeight: "600", color: colors.warning, marginLeft: 6 }}>
              Offline mode — reviews will sync when reconnected
            </Text>
          </View>
        )}

        {loading ? (
          <HomeSkeleton colors={colors} />
        ) : (
          <>
            {loadError && (
              <TouchableOpacity
                style={[styles.errorBanner, { backgroundColor: colors.danger + "10", borderColor: colors.danger + "20" }]}
                onPress={loadStats}
                accessibilityLabel="Retry loading stats"
                accessibilityRole="button"
              >
                <Text style={{ fontSize: t.caption, color: colors.textMuted }}>Failed to load stats.  </Text>
                <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.accent }}>Tap to retry</Text>
              </TouchableOpacity>
            )}

            {/* Personalized Hero Card with Due Count, Daily Goal Bar & Est. Time */}
            <LinearGradient
              colors={[colors.accent, colors.accentGradientEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.heroCard, { ...colors.cardShadowLg }]}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <View style={styles.streakPill}>
                  <Flame size={13} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12, marginLeft: 4 }}>
                    {stats.currentStreak} day streak
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setShowGoalModal(true)} activeOpacity={0.8}>
                  <Text style={{ color: "rgba(255,255,255,0.92)", fontSize: 12, fontWeight: "700" }}>
                    {todayReviewed} / {dailyGoal} today · {stats.dailyTimeSpent}m
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={{ fontSize: 21, fontWeight: "800", color: "#fff", letterSpacing: -0.4 }}>
                {getGreetingPrefix()}{userName ? `, ${userName}` : ""}
              </Text>
              <Text style={{ fontSize: 13, color: "rgba(255,255,255,0.9)", marginTop: 3 }}>
                {dueCount > 0 ? `${dueCount} cards due today` : "All caught up on due reviews"}
                {stats.todayAccuracy !== null && stats.todayAccuracy !== undefined ? ` · ${stats.todayAccuracy}% accuracy` : ""}
                {daysToExam !== null ? ` · ${daysToExam}d to ${selectedCourse}` : ""}
              </Text>

              {/* Daily Goal Progress Bar */}
              <View style={{ height: 6, backgroundColor: "rgba(255,255,255,0.25)", borderRadius: 3, marginTop: 10, marginBottom: 14, overflow: "hidden" }}>
                <View style={{ height: 6, width: `${goalPct}%`, backgroundColor: "#fff", borderRadius: 3 }} />
              </View>

              <TouchableOpacity
                style={styles.heroButton}
                activeOpacity={0.88}
                onPress={() => navigation.navigate("Study", { title: dueCount > 0 ? "Due Today" : "Quick Study" })}
                accessibilityLabel="Start studying"
                accessibilityRole="button"
              >
                <Text style={{ fontSize: 15, fontWeight: "800", color: colors.accent }}>
                  Start Studying{estMinutes > 0 ? ` · ~${estMinutes} min` : ""}
                </Text>
                <ArrowRight size={17} color={colors.accent} style={{ marginLeft: 6 }} />
              </TouchableOpacity>
            </LinearGradient>

            {/* 1-Tap Smart Study Mode Chips */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
              <TouchableOpacity
                style={[styles.modeChip, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
                onPress={() => navigation.navigate("Study", { title: "Due Today" })}
              >
                <BookOpen size={14} color={colors.accent} />
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: colors.text }}>Due ({dueCount})</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeChip, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
                onPress={() => navigation.navigate("Study", { title: "Volatile Cards" })}
              >
                <AlertTriangle size={14} color={totalVolatile > 0 ? colors.warning : colors.gradeGood} />
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: colors.text }}>Weak ({totalVolatile})</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeChip, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
                onPress={() => (navigation as any).navigate("Saved")}
              >
                <Bookmark size={14} color={colors.purple} />
                <Text style={{ fontSize: 12.5, fontWeight: "700", color: colors.text }}>Saved ({bookmarkCount})</Text>
              </TouchableOpacity>
            </View>

            {/* Today's Priority Tiers (from Master Rank List) */}
            {(urgencySummary.high + urgencySummary.moderate + urgencySummary.low) > 0 && (
              <View style={[styles.habitCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <View>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: colors.text }}>Today&apos;s Priority Tiers</Text>
                    <Text style={{ fontSize: 11.5, color: colors.textMuted }}>Master rank split · tap any tier to study</Text>
                  </View>
                </View>

                <View style={{ flexDirection: "row", gap: 8 }}>
                  {[
                    { key: "high" as const, label: "High", sub: "Do first", count: urgencySummary.high, color: "#EF4444" },
                    { key: "moderate" as const, label: "Moderate", sub: "Do next", count: urgencySummary.moderate, color: "#F59E0B" },
                    { key: "low" as const, label: "Low", sub: "If time", count: urgencySummary.low, color: "#10B981" },
                  ].map((tier) => (
                    <TouchableOpacity
                      key={tier.key}
                      activeOpacity={tier.count > 0 ? 0.8 : 1}
                      disabled={tier.count === 0}
                      onPress={() => navigation.navigate("Study", { title: `${tier.label} Urgency`, urgency: tier.key } as any)}
                      style={{
                        flex: 1,
                        borderRadius: 12,
                        paddingVertical: 10,
                        paddingHorizontal: 10,
                        borderWidth: 1,
                        borderColor: tier.count > 0 ? tier.color + "45" : colors.border,
                        backgroundColor: tier.count > 0 ? tier.color + "12" : colors.bg,
                        opacity: tier.count > 0 ? 1 : 0.5,
                      }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tier.color }} />
                        <Text style={{ fontSize: 12, fontWeight: "800", color: colors.text }}>{tier.label}</Text>
                      </View>
                      <Text style={{ fontSize: 18, fontWeight: "900", color: tier.color, marginTop: 4 }}>{tier.count}</Text>
                      <Text style={{ fontSize: 10.5, fontWeight: "600", color: colors.textMuted }}>{tier.sub}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {urgencySummary.topHighCards.length > 0 && (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {urgencySummary.topHighCards.map((item) => (
                      <TouchableOpacity
                        key={item.id}
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate("Study", { title: "High Urgency", urgency: "high" } as any)}
                        style={[styles.weakRow, { borderColor: colors.border, paddingVertical: 8 }]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "800", color: "#EF4444", marginRight: 8 }}>#{item.masterRank}</Text>
                        <Text numberOfLines={1} style={{ flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.text }}>{item.front}</Text>
                        <ArrowRight size={13} color={colors.textMuted} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* Streak-at-Risk 2-Min Saver */}
            {streakAtRisk && (
              <TouchableOpacity
                style={[styles.alertCard, { backgroundColor: colors.warning + "14", borderColor: colors.warning + "45" }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate("Study", { title: "Streak Saver" })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Flame size={18} color={colors.warning} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: colors.text }}>Keep your {stats.currentStreak}-day streak alive</Text>
                    <Text style={{ fontSize: 11.5, color: colors.textMuted }}>5 quick cards (~2 min) saves today</Text>
                  </View>
                </View>
                <ArrowRight size={16} color={colors.warning} />
              </TouchableOpacity>
            )}

            {/* High-Yield Fading PYQs Nudge */}
            {(stats.highYieldFadingCount ?? 0) > 0 && (
              <TouchableOpacity
                style={[styles.alertCard, { backgroundColor: colors.accent + "12", borderColor: colors.accent + "35" }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate("Study", { title: "High-Yield PYQs" })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <Zap size={17} color={colors.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: "800", color: colors.text }}>
                      {stats.highYieldFadingCount} High-Yield {stats.highYieldFadingCount === 1 ? "PYQ" : "PYQs"} Fading
                    </Text>
                    <Text style={{ fontSize: 11.5, color: colors.textMuted }}>High exam-repeat cards below 60% recall</Text>
                  </View>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "800", color: colors.accent }}>Review →</Text>
              </TouchableOpacity>
            )}

            {/* Continue Recent Deck Shortcut */}
            {recentDeck && (
              <TouchableOpacity
                style={[styles.continueCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
                activeOpacity={0.85}
                onPress={() => navigation.navigate("DeckDetail", { deckId: recentDeck.id, title: recentDeck.title })}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                  <View style={[styles.playIconWrap, { backgroundColor: colors.accent + "18" }]}>
                    <Play size={14} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase" }}>
                      Continue Studying
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 1 }}>
                      {recentDeck.title}
                    </Text>
                  </View>
                </View>
                <ArrowRight size={16} color={colors.textMuted} />
              </TouchableOpacity>
            )}

            {/* 7-Day Habit Consistency Strip */}
            <View style={[styles.habitCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text }}>This Week</Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, fontWeight: "600" }}>
                  {stats.weeklyCardsReviewed} cards · Health {stats.memoryHealthScore}%
                </Text>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                {dayLabels.map((lbl, idx) => {
                  const active = (weeklyArr[idx] ?? 0) > 0;
                  return (
                    <View key={`${lbl}-${idx}`} style={{ alignItems: "center", gap: 5 }}>
                      <View
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 14,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: active ? colors.accent : colors.bgInput,
                        }}
                      >
                        {active ? <Check size={14} color="#fff" /> : <Text style={{ fontSize: 11, color: colors.textMuted, fontWeight: "600" }}>0</Text>}
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: "600", color: active ? colors.text : colors.textMuted }}>{lbl}</Text>
                    </View>
                  );
                })}
              </View>
              {stats.upcomingForecast && (
                <Text style={{ fontSize: 11.5, color: colors.textMuted, marginTop: 10 }}>
                  Tomorrow: {stats.upcomingForecast.tomorrowDue} due · Next 3 days: {stats.upcomingForecast.next3DaysDue} due
                </Text>
              )}
            </View>

            {/* Mastery Funnel (New -> Learning -> Reviewing -> Mastered) */}
            {funnelTotal > 0 && (
              <View style={[styles.habitCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text }}>Mastery Funnel</Text>
                  <Text style={{ fontSize: 12, color: colors.textMuted, fontWeight: "600" }}>{funnelTotal} studied</Text>
                </View>
                <View style={{ height: 8, backgroundColor: colors.bgInput, borderRadius: 4, flexDirection: "row", overflow: "hidden", marginBottom: 10 }}>
                  {cardFunnel.mastered > 0 && <View style={{ flex: cardFunnel.mastered, backgroundColor: colors.gradeGood }} />}
                  {cardFunnel.reviewing > 0 && <View style={{ flex: cardFunnel.reviewing, backgroundColor: colors.gradeEasy }} />}
                  {cardFunnel.learning > 0 && <View style={{ flex: cardFunnel.learning, backgroundColor: colors.warning }} />}
                  {cardFunnel.newCards > 0 && <View style={{ flex: cardFunnel.newCards, backgroundColor: colors.textMuted }} />}
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                  <Text style={{ fontSize: 11.5, color: colors.gradeGood, fontWeight: "700" }}>{cardFunnel.mastered} Mastered</Text>
                  <Text style={{ fontSize: 11.5, color: colors.gradeEasy, fontWeight: "700" }}>{cardFunnel.reviewing} Reviewing</Text>
                  <Text style={{ fontSize: 11.5, color: colors.warning, fontWeight: "700" }}>{cardFunnel.learning} Learning</Text>
                  <Text style={{ fontSize: 11.5, color: colors.textMuted, fontWeight: "600" }}>{cardFunnel.newCards} New</Text>
                </View>
              </View>
            )}

            {/* Next Milestone Card */}
            {stats.nextMilestone && (
              <View style={[styles.habitCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Trophy size={15} color={colors.warning} />
                    <Text style={{ fontSize: 13.5, fontWeight: "800", color: colors.text }}>Next: {stats.nextMilestone.label}</Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textMuted }}>
                    {stats.nextMilestone.current} / {stats.nextMilestone.target} {stats.nextMilestone.unit}
                  </Text>
                </View>
                <View style={{ height: 6, backgroundColor: colors.bgInput, borderRadius: 3, overflow: "hidden" }}>
                  <View
                    style={{
                      height: 6,
                      width: `${Math.min(100, Math.round((stats.nextMilestone.current / Math.max(1, stats.nextMilestone.target)) * 100))}%`,
                      backgroundColor: colors.warning,
                      borderRadius: 3,
                    }}
                  />
                </View>
              </View>
            )}

            {/* Weakest Subjects Quick-Drill */}
            {weakSubjects.length > 0 && (
              <View style={[styles.habitCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text, marginBottom: 10 }}>Weakest Topics</Text>
                <View style={{ gap: 8 }}>
                  {weakSubjects.map((subj) => (
                    <TouchableOpacity
                      key={subj.deckTitle}
                      onPress={() => navigation.navigate("Study", { title: subj.deckTitle })}
                      style={[styles.weakRow, { borderColor: colors.border }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", color: colors.text }}>{subj.deckTitle}</Text>
                        <Text style={{ fontSize: 11.5, color: colors.textMuted }}>{subj.count} volatile {subj.count === 1 ? "card" : "cards"}</Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "800", color: subj.avgRecall >= 60 ? colors.gradeHard : colors.accent }}>
                          {subj.avgRecall}% recall
                        </Text>
                        <ArrowRight size={14} color={colors.textMuted} />
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Collapsible Detailed Insights */}
            <TouchableOpacity
              onPress={() => setShowInsights((v) => !v)}
              activeOpacity={0.8}
              style={[styles.insightsToggle, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
              accessibilityRole="button"
              accessibilityLabel={showInsights ? "Hide detailed insights" : "Show detailed insights"}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Brain size={16} color={healthColor} />
                <Text style={{ fontSize: 14, fontWeight: "700", color: colors.text }}>
                  Detailed Memory Insights
                </Text>
              </View>
              {showInsights ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
            </TouchableOpacity>

            {showInsights && (
              <View style={{ marginTop: 14, gap: 14 }}>
                {/* Weekly Activity Chart with Smart Empty State */}
                <View style={[styles.chartCard, { backgroundColor: colors.bgCard, ...colors.cardShadow, padding: 16 }]}>
                  <View style={{ width: "100%", flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
                    <Text style={{ fontSize: t.heading, fontWeight: "800", color: colors.text }}>Weekly Activity</Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted }}>{stats.monthlyCardsReviewed} this month</Text>
                  </View>
                  {stats.weeklyCardsReviewed === 0 ? (
                    <Text style={{ fontSize: t.small, color: colors.textMuted, paddingVertical: 12 }}>
                      Complete your first study session to see your weekly trend.
                    </Text>
                  ) : (
                    <LineChart data={weeklyStudyData} width={cw} height={155} chartConfig={chartCfg} bezier fromZero style={styles.chart} withVerticalLines={false} />
                  )}
                </View>

                <View style={[styles.healthCard, { backgroundColor: colors.bgCard, ...colors.cardShadow, flexDirection: "column", alignItems: "stretch" }]}>
                  <MemoryHealthCircle score={stats.memoryHealthScore} t={t} colors={colors} />
                  <Text style={{ fontSize: t.small, color: colors.textMuted, marginTop: 10 }}>
                    {stats.memoryHealthScore >= 80 ? "Excellent retention! Keep it up." : stats.memoryHealthScore >= 60 ? "Good, keep going! Review volatile cards to boost your score." : "Review volatile cards to improve your score."}
                  </Text>
                </View>

                <VolatileTopicsCircle high={stats.volatileCards.high} moderate={stats.volatileCards.moderate} low={stats.volatileCards.low} t={t} colors={colors} />

                {/* Actionable Top Volatile Cards */}
                {stats.top40VolatileCards.length > 0 && (
                  <View style={[styles.volatileContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <Text style={{ fontSize: t.heading, fontWeight: "800", color: colors.text }}>Cards to Review</Text>
                      <TouchableOpacity onPress={() => navigation.navigate("Study", { title: "Volatile Cards" })}>
                        <Text style={{ fontSize: 12.5, fontWeight: "700", color: colors.accent }}>Review Now →</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={{ gap: 8 }}>
                      {stats.top40VolatileCards.slice(0, 3).map((vc) => (
                        <View key={vc.cardId} style={[styles.weakRow, { borderColor: colors.border }]}>
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: colors.text }}>{vc.front}</Text>
                            <Text numberOfLines={1} style={{ fontSize: 11, color: colors.textMuted }}>{vc.deckTitle}</Text>
                          </View>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: colors.accent }}>{toPct(vc.recallProbability)}%</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                <ExpectedVolatilityGraph data={stats.expectedVolatility} chartW={vCw} t={t} colors={colors} />

                <RemainingMemoryBar percentage={stats.remainingMemory} t={t} colors={colors} />
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Exam Track & Daily Goal Modal */}
      <Modal visible={showGoalModal} transparent animationType="fade" onRequestClose={() => setShowGoalModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.bgCard }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <Text style={{ fontSize: 18, fontWeight: "800", color: colors.text }}>Exam &amp; Daily Goal</Text>
              <TouchableOpacity onPress={() => setShowGoalModal(false)} accessibilityLabel="Close">
                <X size={20} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textMuted, marginBottom: 8 }}>EXAM TRACK</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {COURSES.map((c) => {
                const active = selectedCourse === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setSelectedCourse(c)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: active ? colors.accent : colors.border,
                      backgroundColor: active ? colors.accent + "18" : "transparent",
                    }}
                  >
                    <Text style={{ fontSize: 12.5, fontWeight: "700", color: active ? colors.accent : colors.text }}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textMuted, marginBottom: 6 }}>DAILY CARD GOAL</Text>
            <TextInput
              value={goalInput}
              onChangeText={setGoalInput}
              keyboardType="number-pad"
              placeholder="30"
              placeholderTextColor={colors.textMuted}
              style={[styles.modalInput, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
            />

            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.textMuted, marginBottom: 6, marginTop: 12 }}>EXAM DATE (YYYY-MM-DD, OPTIONAL)</Text>
            <TextInput
              value={examDateInput}
              onChangeText={setExamDateInput}
              placeholder="2026-06-15"
              placeholderTextColor={colors.textMuted}
              style={[styles.modalInput, { backgroundColor: colors.bgInput, color: colors.text, borderColor: colors.border }]}
            />

            <TouchableOpacity
              onPress={savePreferences}
              style={{ backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 13, alignItems: "center", marginTop: 18 }}
            >
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 15 }}>Save Preferences</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <MenuModal visible={showMenu} onClose={() => setShowMenu(false)} onLogout={() => { (navigation as any).reset({ index: 0, routes: [{ name: "Login" }] }); }} onNavigate={(screen) => (navigation as any).navigate(screen)} selectedCourse={selectedCourse} onCourseChange={setSelectedCourse} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerIconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  menuButton: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  coursePill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, borderWidth: 1 },
  content: { flex: 1 },
  offlinePill: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, marginBottom: 12 },
  errorBanner: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 16, padding: 14, marginBottom: 14, borderWidth: 1 },
  heroCard: { borderRadius: 22, padding: 18, marginBottom: 12 },
  streakPill: { flexDirection: "row", alignItems: "center", backgroundColor: "rgba(255,255,255,0.22)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  heroButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderRadius: 14, paddingVertical: 12 },
  modeChip: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 11, paddingHorizontal: 8, borderRadius: 14 },
  continueCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14, borderRadius: 16, marginBottom: 12 },
  playIconWrap: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  habitCard: { borderRadius: 18, padding: 16, marginBottom: 12 },
  alertCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 12 },
  weakRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 10, borderRadius: 12, borderWidth: 1 },
  insightsToggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  chartCard: { borderRadius: 20, paddingTop: 14, paddingHorizontal: 8, paddingBottom: 6, alignItems: "center", overflow: "hidden" },
  chart: { borderRadius: 16 },
  healthCard: { borderRadius: 20, padding: 18 },
  volatileContainer: { borderRadius: 20, padding: 18 },
  volatileSectionTitle: { fontWeight: "800", marginBottom: 4 },
  volatileSubtitle: { marginBottom: 12 },
  volatilityGraphContainer: { borderRadius: 20, padding: 18 },
  volatilityGraphTitle: { fontWeight: "800", marginBottom: 4 },
  volatilityGraphSubtitle: { marginBottom: 12 },
  volatilityChartCard: { alignItems: "center", overflow: "hidden" },
  volatilityChart: { borderRadius: 12 },
  remainingMemoryContainer: { borderRadius: 20, padding: 18 },
  remainingMemoryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  remainingMemoryTitle: { fontWeight: "800" },
  remainingMemoryBarBackground: { height: 10, borderRadius: 5, overflow: "hidden" },
  remainingMemoryBarFill: { height: "100%", borderRadius: 5 },
  remainingMemoryHint: { marginTop: 10, textAlign: "center" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 },
  modalCard: { borderRadius: 20, padding: 20 },
  modalInput: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
});
