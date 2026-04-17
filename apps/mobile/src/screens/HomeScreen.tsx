import React, { useState, useEffect } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../App";
import { MenuModal } from "../components/MenuModal";
import { LineChart } from "react-native-chart-kit";
import Svg, { Circle, G } from "react-native-svg";
import { Menu, Settings, ChevronDown, Flame, Clock, BookOpen, CheckCircle, TrendingUp, Zap } from "lucide-react-native";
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
  newCardsReviewed: number;
  oldCardsMastered: number;
  weeklyCardsReviewed: number;
  monthlyCardsReviewed: number;
  weeklyActivity: number[];
  memoryHealthScore: number;
  volatileCards: { high: number; moderate: number; low: number };
  top40VolatileCards: VolatileCard[];
  expectedVolatility: ExpectedVolatilityPoint[];
  remainingMemory: number;
};

const courses = COURSES;

/* ── Memory Health Score Circle ── */
function MemoryHealthCircle({ score, size, t, colors }: { score: number; size: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  const sw = Math.round(size * 0.083);
  const r = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const progress = (score / 100) * circ;
  const color = score >= 80 ? colors.gradeGood : score >= 60 ? colors.gradeHard : colors.accent;

  return (
    <View style={{ position: "relative", alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={sw} fill="transparent" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="transparent" strokeDasharray={`${progress} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color }}>{score}%</Text>
        <Text style={{ fontSize: t.tiny, color: colors.textMuted, fontWeight: "500" }}>Memory Health</Text>
      </View>
    </View>
  );
}

/* ── Volatile Topics Circle ── */
function VolatileTopicsCircle({ high, moderate, low, size, t, colors }: { high: number; moderate: number; low: number; size: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  const total = high + moderate + low;
  const safeTotal = total || 1; // only for division, not for display
  const sw = Math.round(size * 0.125);
  const r = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const hA = (high / safeTotal) * 360, mA = (moderate / safeTotal) * 360;

  return (
    <View style={[styles.volatileContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
      <Text style={[styles.volatileSectionTitle, { fontSize: t.sectionTitle, color: colors.text }]}>Volatile Topics</Text>
      <Text style={[styles.volatileSubtitle, { fontSize: t.small, color: colors.textMuted }]}>Based on Recall Probability, Forgetting Frequency & Exam Repeat Probability</Text>
      {total === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.textMuted }}>0</Text>
          <Text style={{ fontSize: t.small, color: colors.textMuted, marginTop: 4 }}>No volatile cards yet. Start studying!</Text>
        </View>
      ) : (
        <>
          <View style={styles.volatileCircleWrapper}>
            <Svg width={size} height={size}>
              <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
                <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accent} strokeWidth={sw} fill="transparent" strokeDasharray={`${(hA / 360) * circ} ${circ}`} strokeDashoffset={0} />
                <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.gradeHard} strokeWidth={sw} fill="transparent" strokeDasharray={`${(mA / 360) * circ} ${circ}`} strokeDashoffset={-((hA / 360) * circ)} />
                <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.gradeGood} strokeWidth={sw} fill="transparent" strokeDasharray={`${(((safeTotal - high - moderate) / safeTotal) * 360 / 360) * circ} ${circ}`} strokeDashoffset={-(((hA + mA) / 360) * circ)} />
              </G>
            </Svg>
            <View style={styles.volatileCenterText}>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text }}>{total}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted, fontWeight: "500" }}>Cards</Text>
            </View>
          </View>
          <View style={styles.volatileLegend}>
            {[
              { color: colors.accent, label: `High Priority (${high})` },
              { color: colors.gradeHard, label: `Moderate (${moderate})` },
              { color: colors.gradeGood, label: `Low Priority (${low})` },
            ].map((item) => (
              <View key={item.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                <Text style={{ fontSize: t.caption, color: colors.textSecondary }}>{item.label}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/* ── Expected Volatility Graph ── */
function ExpectedVolatilityGraph({ data, chartW, t, colors }: { data: ExpectedVolatilityPoint[]; chartW: number; t: ReturnType<typeof useResponsive>["typography"]; colors: ReturnType<typeof useTheme>["colors"] }) {
  if (!data || data.length === 0) return null;
  const chartData = { labels: data.map((d) => `D${d.day}`), datasets: [{ data: data.map((d) => d.expectedRecall), color: (o = 1) => `rgba(255,107,107,${o})`, strokeWidth: 2 }] };
  const cfg = { backgroundGradientFrom: colors.bgCard, backgroundGradientTo: colors.bgCard, color: (o = 1) => `rgba(255,107,107,${o})`, strokeWidth: 2, decimalPlaces: 0, propsForDots: { r: "4", strokeWidth: "2", stroke: colors.accent }, labelColor: () => colors.textMuted };

  return (
    <View style={[styles.volatilityGraphContainer, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
      <Text style={[styles.volatilityGraphTitle, { fontSize: t.heading, color: colors.text }]}>Expected Volatility</Text>
      <Text style={[styles.volatilityGraphSubtitle, { fontSize: t.small, color: colors.textMuted }]}>Projected memory retention over next 7 days</Text>
      <View style={styles.volatilityChartCard}>
        <LineChart data={chartData} width={chartW} height={200} chartConfig={cfg} bezier fromZero style={styles.volatilityChart} withVerticalLines={false} withHorizontalLabels yAxisSuffix="%" />
      </View>
    </View>
  );
}

/* ── Remaining Memory Bar ── */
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
        <View style={[styles.remainingMemoryBarFill, { width: `${percentage}%`, backgroundColor: color }]} />
      </View>
      <Text style={[styles.remainingMemoryHint, { fontSize: t.small, color: colors.textMuted }]}>
        {percentage >= 70 ? "Great retention! Keep reviewing regularly." : percentage >= 40 ? "Review your volatile cards to improve." : "Memory fading fast. Review soon!"}
      </Text>
    </View>
  );
}

/* ═══════════ HOME SCREEN ═══════════ */
export function HomeScreen({ navigation }: Props) {
  const { typography: t, scale, chartWidth, contentMaxWidth, horizontalPadding, isTablet, isLargeTablet } = useResponsive();
  const { colors, isDark } = useTheme();

  const [selectedCourse, setSelectedCourse] = useState(courses[0]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [stats, setStats] = useState<UserStats>({
    currentStreak: 0, dailyTimeSpent: 0, newCardsReviewed: 0, oldCardsMastered: 0,
    weeklyCardsReviewed: 0, monthlyCardsReviewed: 0, weeklyActivity: [0, 0, 0, 0, 0, 0, 0],
    memoryHealthScore: 0, volatileCards: { high: 0, moderate: 0, low: 0 },
    top40VolatileCards: [], expectedVolatility: [], remainingMemory: 100,
  });

  async function loadStats() {
    try {
      setLoading(true);
      setLoadError(false);
      const d = await api.getUserStats();
      setStats({
        currentStreak: d.currentStreak || 0, dailyTimeSpent: d.dailyTimeSpent || 0,
        newCardsReviewed: d.newCardsReviewed || 0, oldCardsMastered: d.oldCardsMastered || 0,
        weeklyCardsReviewed: d.weeklyCardsReviewed || 0, monthlyCardsReviewed: d.monthlyCardsReviewed || 0,
        weeklyActivity: d.weeklyActivity || [0, 0, 0, 0, 0, 0, 0], memoryHealthScore: d.memoryHealthScore ?? 0,
        volatileCards: d.volatileCards ?? { high: 0, moderate: 0, low: 0 },
        top40VolatileCards: d.top40VolatileCards ?? [], expectedVolatility: d.expectedVolatility ?? [],
        remainingMemory: d.remainingMemory ?? 100,
      });
    } catch {
      setLoadError(true);
    } finally { setLoading(false); }
  }

  useEffect(() => { loadStats(); }, []);
  useEffect(() => { const u = navigation.addListener("focus", loadStats); return u; }, [navigation]);

  const weeklyStudyData = {
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    datasets: [{ data: stats.weeklyActivity.length === 7 ? stats.weeklyActivity : [0, 0, 0, 0, 0, 0, 0], color: (o = 1) => `rgba(255,107,107,${o})`, strokeWidth: 2 }],
  };
  const chartCfg = { backgroundGradientFrom: colors.bgCard, backgroundGradientTo: colors.bgCard, color: (o = 1) => `rgba(255,107,107,${o})`, strokeWidth: 2, barPercentage: 0.5, useShadowColorFromDataset: false, decimalPlaces: 0, labelColor: () => colors.textMuted };

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();
  const cw = chartWidth(56);
  const vCw = chartWidth(72);
  const statCols = isLargeTablet ? 4 : 2;
  const healthSize = isTablet ? 150 : 120;
  const volatileSize = isTablet ? 200 : 160;

  function StatCard({ value, label, icon, valueColor, gradientColors }: { value: number; label: string; icon: any; valueColor: string; gradientColors?: [string, string] }) {
    return (
      <View style={[styles.statCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
        <LinearGradient
          colors={gradientColors || [valueColor + "20", valueColor + "08"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.statIconBg}
        >
          <View>{icon}</View>
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <Text style={[styles.statValue, { fontSize: t.statValue, color: valueColor }]}>{value}</Text>
          <Text style={[styles.statLabel, { fontSize: t.small, color: colors.textMuted }]}>{label}</Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Gradient Hero Header */}
      <LinearGradient
        colors={isDark ? [colors.accent + "18", colors.bg] : [colors.accent + "12", colors.bg]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{ paddingHorizontal: hPad, paddingTop: 8, paddingBottom: 20 }}
      >
        {/* Top bar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity style={[styles.menuButton, { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.8)", ...colors.cardShadow }]} onPress={() => setShowMenu(true)} accessibilityLabel="Open menu" accessibilityRole="button">
              <Menu size={20} color={colors.text} />
            </TouchableOpacity>
            <View>
              <Text style={{ fontSize: t.logoText, fontWeight: "800", color: colors.text, letterSpacing: -0.3 }}>
                Memor<Text style={{ color: colors.accent }}>ix</Text>
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <TouchableOpacity style={[styles.headerIconBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.8)", ...colors.cardShadow }]} onPress={() => navigation.navigate("Search")} accessibilityLabel="Search cards" accessibilityRole="button">
              <Text style={{ fontSize: 16 }}>🔍</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.headerIconBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.8)", ...colors.cardShadow }]} onPress={() => navigation.navigate("Settings")} accessibilityLabel="Settings" accessibilityRole="button">
              <Settings size={18} color={colors.textSecondary} />
            </TouchableOpacity>
            <View style={styles.dropdownContainer}>
              <TouchableOpacity style={[styles.dropdownButton, { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.8)", ...colors.cardShadow }]} onPress={() => setShowDropdown(!showDropdown)} accessibilityLabel="Select course" accessibilityRole="button">
                <Text style={{ fontSize: t.small, fontWeight: "700", color: colors.accent, marginRight: 6 }} numberOfLines={1}>{selectedCourse}</Text>
                <ChevronDown size={14} color={colors.accent} />
              </TouchableOpacity>
              {showDropdown && (
                <View style={[styles.dropdownMenu, { backgroundColor: colors.bgCard, ...colors.cardShadowLg }]}>
                  {courses.map((c) => (
                    <TouchableOpacity key={c} style={[styles.dropdownItem, { borderBottomColor: colors.borderLight }]} onPress={() => { setSelectedCourse(c); setShowDropdown(false); }}>
                      <Text style={{ fontSize: t.small, color: c === selectedCourse ? colors.accent : colors.text, fontWeight: c === selectedCourse ? "700" : "500" }} numberOfLines={1}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Hero greeting */}
        <View style={{ marginTop: 16 }}>
          <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.accent, letterSpacing: 2, textTransform: "uppercase", marginBottom: 8 }}>
            YOUR DASHBOARD
          </Text>
          <Text style={{ fontSize: t.pageTitle + 2, fontWeight: "900", color: colors.text, letterSpacing: -0.5 }}>
            Keep the streak{"\n"}alive 🔥
          </Text>
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingHorizontal: hPad, paddingTop: 20, paddingBottom: 120, alignSelf: "center", width: "100%", maxWidth: maxW }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await loadStats(); setRefreshing(false); }} tintColor={colors.accent} />}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={{ fontSize: t.body, color: colors.textMuted, marginTop: 16 }}>Loading your stats...</Text>
          </View>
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

            {/* Stats Grid */}
            {statCols === 4 ? (
              <View style={[styles.statsRow, { gap: scale(12), marginBottom: scale(24) }]}>
                <StatCard value={stats.currentStreak} label="Day Streak" icon={<Flame size={20} color={colors.warning} />} valueColor={colors.warning} gradientColors={[colors.warning + "30", colors.warning + "08"]} />
                <StatCard value={stats.dailyTimeSpent} label="Minutes Today" icon={<Clock size={20} color={colors.purple} />} valueColor={colors.purple} gradientColors={[colors.purple + "30", colors.purple + "08"]} />
                <StatCard value={stats.newCardsReviewed} label="New Cards" icon={<BookOpen size={20} color={colors.gradeEasy} />} valueColor={colors.gradeEasy} gradientColors={[colors.gradeEasy + "30", colors.gradeEasy + "08"]} />
                <StatCard value={stats.oldCardsMastered} label="Mastered" icon={<CheckCircle size={20} color={colors.gradeGood} />} valueColor={colors.gradeGood} gradientColors={[colors.gradeGood + "30", colors.gradeGood + "08"]} />
              </View>
            ) : (
              <>
                <View style={[styles.statsRow, { gap: scale(12), marginBottom: scale(12) }]}>
                  <StatCard value={stats.currentStreak} label="Day Streak" icon={<Flame size={20} color={colors.warning} />} valueColor={colors.warning} gradientColors={[colors.warning + "30", colors.warning + "08"]} />
                  <StatCard value={stats.dailyTimeSpent} label="Minutes Today" icon={<Clock size={20} color={colors.purple} />} valueColor={colors.purple} gradientColors={[colors.purple + "30", colors.purple + "08"]} />
                </View>
                <View style={[styles.statsRow, { gap: scale(12), marginBottom: scale(24) }]}>
                  <StatCard value={stats.newCardsReviewed} label="New Cards" icon={<BookOpen size={20} color={colors.gradeEasy} />} valueColor={colors.gradeEasy} gradientColors={[colors.gradeEasy + "30", colors.gradeEasy + "08"]} />
                  <StatCard value={stats.oldCardsMastered} label="Mastered" icon={<CheckCircle size={20} color={colors.gradeGood} />} valueColor={colors.gradeGood} gradientColors={[colors.gradeGood + "30", colors.gradeGood + "08"]} />
                </View>
              </>
            )}

            {/* Weekly Activity */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { fontSize: t.sectionTitle, color: colors.text }]}>Weekly Activity</Text>
              <Text style={[styles.sectionSubtitle, { fontSize: t.caption, color: colors.textMuted }]}>
                {stats.weeklyCardsReviewed} this week · {stats.monthlyCardsReviewed} this month
              </Text>
              <View style={[styles.chartCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <LineChart data={weeklyStudyData} width={cw} height={isTablet ? 240 : 200} chartConfig={chartCfg} bezier fromZero style={styles.chart} withVerticalLines={false} />
              </View>
            </View>

            {/* Memory Health */}
            <View style={styles.section}>
              <View style={[styles.healthCard, isTablet && { padding: scale(24) }, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <MemoryHealthCircle score={stats.memoryHealthScore} size={healthSize} t={t} colors={colors} />
                <View style={styles.healthInfo}>
                  <Text style={{ fontSize: t.label, color: colors.textSecondary, fontWeight: "600", marginBottom: 4 }}>
                    {stats.memoryHealthScore >= 80 ? "Excellent retention!" : stats.memoryHealthScore >= 60 ? "Good, keep going!" : "Needs improvement"}
                  </Text>
                  <Text style={{ fontSize: t.small, color: colors.textMuted, lineHeight: t.small * 1.5 }}>Review volatile cards to boost your score.</Text>
                </View>
              </View>
            </View>

            {/* Volatile Topics */}
            <View style={styles.section}>
              <VolatileTopicsCircle high={stats.volatileCards.high} moderate={stats.volatileCards.moderate} low={stats.volatileCards.low} size={volatileSize} t={t} colors={colors} />
            </View>

            {/* Expected Volatility */}
            <View style={styles.section}>
              <ExpectedVolatilityGraph data={stats.expectedVolatility} chartW={vCw} t={t} colors={colors} />
            </View>

            {/* Remaining Memory */}
            <View style={styles.section}>
              <RemainingMemoryBar percentage={stats.remainingMemory} t={t} colors={colors} />
            </View>

            {/* CTA */}
            <TouchableOpacity
              style={[styles.startButton, { ...colors.cardShadowLg }]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate("Study", { title: "Quick Study" })}
              accessibilityLabel="Start studying"
              accessibilityRole="button"
            >
              <LinearGradient
                colors={[colors.accent, colors.accentGradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaGradient}
              >
                <Zap size={20} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={{ fontSize: t.body, fontWeight: "800", color: "#FFF", letterSpacing: 0.5 }}>Start Studying</Text>
                <TrendingUp size={18} color="#FFF" style={{ marginLeft: 8 }} />
              </LinearGradient>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      <MenuModal visible={showMenu} onClose={() => setShowMenu(false)} onLogout={() => { (navigation as any).reset({ index: 0, routes: [{ name: "Login" }] }); }} onNavigate={(screen) => (navigation as any).navigate(screen)} selectedCourse={selectedCourse} onCourseChange={setSelectedCourse} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerIconBtn: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  menuButton: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  dropdownContainer: { position: "relative", zIndex: 1000 },
  dropdownButton: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14 },
  dropdownMenu: { position: "absolute", top: 46, right: 0, borderRadius: 16, minWidth: 140, overflow: "hidden" },
  dropdownItem: { paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1 },
  content: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 80 },
  errorBanner: { flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 16, padding: 16, marginBottom: 20, borderWidth: 1 },
  statsRow: { flexDirection: "row" },
  statCard: { flex: 1, flexDirection: "row", alignItems: "center", padding: 16, borderRadius: 20 },
  statIconBg: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
  statValue: { fontWeight: "900", marginBottom: 2, letterSpacing: -0.5 },
  statLabel: { fontWeight: "600" },
  section: { marginBottom: 28 },
  sectionTitle: { fontWeight: "800", marginBottom: 4, letterSpacing: -0.3 },
  sectionSubtitle: { marginBottom: 14 },
  chartCard: { borderRadius: 20, paddingTop: 14, paddingHorizontal: 8, paddingBottom: 6, alignItems: "center", overflow: "hidden" },
  chart: { borderRadius: 16 },
  healthCard: { borderRadius: 20, padding: 20, flexDirection: "row", alignItems: "center" },
  healthInfo: { flex: 1, marginLeft: 20 },
  volatileContainer: { borderRadius: 20, padding: 20 },
  volatileSectionTitle: { fontWeight: "800", marginBottom: 4 },
  volatileSubtitle: { marginBottom: 16, lineHeight: 18 },
  volatileCircleWrapper: { alignItems: "center", justifyContent: "center", position: "relative", marginBottom: 16 },
  volatileCenterText: { position: "absolute", alignItems: "center" },
  volatileLegend: { gap: 10 },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  startButton: { marginTop: 32, marginBottom: 40, borderRadius: 20, overflow: "hidden" },
  ctaGradient: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 18, paddingHorizontal: 32, borderRadius: 20 },
  volatilityGraphContainer: { borderRadius: 20, padding: 20 },
  volatilityGraphTitle: { fontWeight: "800", marginBottom: 4 },
  volatilityGraphSubtitle: { marginBottom: 14 },
  volatilityChartCard: { alignItems: "center", overflow: "hidden" },
  volatilityChart: { borderRadius: 12 },
  remainingMemoryContainer: { borderRadius: 20, padding: 20 },
  remainingMemoryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  remainingMemoryTitle: { fontWeight: "800" },
  remainingMemoryBarBackground: { height: 10, borderRadius: 5, overflow: "hidden" },
  remainingMemoryBarFill: { height: "100%", borderRadius: 5 },
  remainingMemoryHint: { marginTop: 10, textAlign: "center" },
});
