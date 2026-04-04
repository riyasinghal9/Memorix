import React, { useState, useEffect } from "react";
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
} from "react-native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../App";
import { MenuModal } from "../components/MenuModal";
import { LineChart } from "react-native-chart-kit";
import Svg, { Circle, G } from "react-native-svg";
import { Menu, Settings, ChevronDown, Play } from "lucide-react-native";
import { api } from "../api";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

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

const courses = ["INICET", "NEET PG", "FMGE", "INI CET", "NEXT"];

/* ── Memory Health Score Circle ── */
function MemoryHealthCircle({ score, size, t }: { score: number; size: number; t: ReturnType<typeof useResponsive>["typography"] }) {
  const sw = Math.round(size * 0.083);
  const r = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const progress = (score / 100) * circ;
  const color = score >= 80 ? "#4CAF50" : score >= 60 ? "#FF9800" : "#FF6B6B";

  return (
    <View style={{ position: "relative", alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E0E0E0" strokeWidth={sw} fill="transparent" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="transparent" strokeDasharray={`${progress} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ fontSize: t.pageTitle, fontWeight: "700", color }}>{score}%</Text>
        <Text style={{ fontSize: t.tiny, color: "#666" }}>Memory Health</Text>
      </View>
    </View>
  );
}

/* ── Volatile Topics Circle ── */
function VolatileTopicsCircle({ high, moderate, low, size, t }: { high: number; moderate: number; low: number; size: number; t: ReturnType<typeof useResponsive>["typography"] }) {
  const total = high + moderate + low;
  const safeTotal = total || 1; // only for division, not for display
  const sw = Math.round(size * 0.125);
  const r = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const hA = (high / safeTotal) * 360, mA = (moderate / safeTotal) * 360;

  return (
    <View style={styles.volatileContainer}>
      <Text style={[styles.volatileSectionTitle, { fontSize: t.sectionTitle }]}>Volatile Topics</Text>
      <Text style={[styles.volatileSubtitle, { fontSize: t.small }]}>Based on Recall Probability, Forgetting Frequency & Exam Repeat Probability</Text>
      {total === 0 ? (
        <View style={{ alignItems: "center", paddingVertical: 24 }}>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "700", color: "#CCC" }}>0</Text>
          <Text style={{ fontSize: t.small, color: "#888", marginTop: 4 }}>No volatile cards yet. Start studying!</Text>
        </View>
      ) : (
        <>
          <View style={styles.volatileCircleWrapper}>
            <Svg width={size} height={size}>
              <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
                <Circle cx={size / 2} cy={size / 2} r={r} stroke="#FF6B6B" strokeWidth={sw} fill="transparent" strokeDasharray={`${(hA / 360) * circ} ${circ}`} strokeDashoffset={0} />
                <Circle cx={size / 2} cy={size / 2} r={r} stroke="#FFB347" strokeWidth={sw} fill="transparent" strokeDasharray={`${(mA / 360) * circ} ${circ}`} strokeDashoffset={-((hA / 360) * circ)} />
                <Circle cx={size / 2} cy={size / 2} r={r} stroke="#4CAF50" strokeWidth={sw} fill="transparent" strokeDasharray={`${(((safeTotal - high - moderate) / safeTotal) * 360 / 360) * circ} ${circ}`} strokeDashoffset={-(((hA + mA) / 360) * circ)} />
              </G>
            </Svg>
            <View style={styles.volatileCenterText}>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "700", color: "#333" }}>{total}</Text>
              <Text style={{ fontSize: t.tiny, color: "#888" }}>Cards</Text>
            </View>
          </View>
          <View style={styles.volatileLegend}>
            {[
              { color: "#FF6B6B", label: `High Priority (${high})` },
              { color: "#FFB347", label: `Moderate (${moderate})` },
              { color: "#4CAF50", label: `Low Priority (${low})` },
            ].map((item) => (
              <View key={item.label} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                <Text style={{ fontSize: t.caption, color: "#555" }}>{item.label}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

/* ── Expected Volatility Graph ── */
function ExpectedVolatilityGraph({ data, chartW, t }: { data: ExpectedVolatilityPoint[]; chartW: number; t: ReturnType<typeof useResponsive>["typography"] }) {
  if (!data || data.length === 0) return null;
  const chartData = { labels: data.map((d) => `D${d.day}`), datasets: [{ data: data.map((d) => d.expectedRecall), color: (o = 1) => `rgba(255,107,107,${o})`, strokeWidth: 2 }] };
  const cfg = { backgroundGradientFrom: "#FFF", backgroundGradientTo: "#FFF", color: (o = 1) => `rgba(255,107,107,${o})`, strokeWidth: 2, decimalPlaces: 0, propsForDots: { r: "4", strokeWidth: "2", stroke: "#FF6B6B" } };

  return (
    <View style={styles.volatilityGraphContainer}>
      <Text style={[styles.volatilityGraphTitle, { fontSize: t.heading }]}>Expected Volatility</Text>
      <Text style={[styles.volatilityGraphSubtitle, { fontSize: t.small }]}>Projected memory retention over next 7 days</Text>
      <View style={styles.volatilityChartCard}>
        <LineChart data={chartData} width={chartW} height={200} chartConfig={cfg} bezier fromZero style={styles.volatilityChart} withVerticalLines={false} withHorizontalLabels yAxisSuffix="%" />
      </View>
    </View>
  );
}

/* ── Remaining Memory Bar ── */
function RemainingMemoryBar({ percentage, t }: { percentage: number; t: ReturnType<typeof useResponsive>["typography"] }) {
  const color = percentage >= 70 ? "#4CAF50" : percentage >= 40 ? "#FF9800" : "#FF6B6B";
  return (
    <View style={styles.remainingMemoryContainer}>
      <View style={styles.remainingMemoryHeader}>
        <Text style={[styles.remainingMemoryTitle, { fontSize: t.heading }]}>Remaining Memory</Text>
        <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color }}>{percentage}%</Text>
      </View>
      <View style={styles.remainingMemoryBarBackground}>
        <View style={[styles.remainingMemoryBarFill, { width: `${percentage}%`, backgroundColor: color }]} />
      </View>
      <Text style={[styles.remainingMemoryHint, { fontSize: t.small }]}>
        {percentage >= 70 ? "Great retention! Keep reviewing regularly." : percentage >= 40 ? "Review your volatile cards to improve." : "Memory fading fast. Review soon!"}
      </Text>
    </View>
  );
}

/* ═══════════ HOME SCREEN ═══════════ */
export function HomeScreen({ navigation }: Props) {
  const { typography: t, scale, chartWidth, contentMaxWidth, horizontalPadding, isTablet, isLargeTablet } = useResponsive();
  const { colors } = useTheme();

  const [selectedCourse, setSelectedCourse] = useState(courses[0]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<UserStats>({
    currentStreak: 0, dailyTimeSpent: 0, newCardsReviewed: 0, oldCardsMastered: 0,
    weeklyCardsReviewed: 0, monthlyCardsReviewed: 0, weeklyActivity: [0, 0, 0, 0, 0, 0, 0],
    memoryHealthScore: 0, volatileCards: { high: 0, moderate: 0, low: 0 },
    top40VolatileCards: [], expectedVolatility: [], remainingMemory: 100,
  });

  async function loadStats() {
    try {
      setLoading(true);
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
      // Keep defaults — show empty state, not fake data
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

  function StatCard({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
    return (
      <View style={[styles.statCard, { backgroundColor: colors.bgInput, borderColor: colors.border }, accent && { backgroundColor: colors.accentLight, borderColor: colors.accent }]}>
        <Text style={[styles.statValue, { fontSize: t.statValue }]}>{value}</Text>
        <Text style={[styles.statLabel, { fontSize: t.small, color: colors.textSecondary }]}>{label}</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={[styles.header, { paddingHorizontal: hPad, borderBottomColor: colors.border, backgroundColor: colors.bgCard }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity style={styles.menuButton} onPress={() => setShowMenu(true)}>
            <Menu size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={{ fontSize: t.logoText, fontWeight: "600", color: "#FF6B6B", letterSpacing: 1 }}>Memorix</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.bgInput }} onPress={() => navigation.navigate("Search")}>
            <Text style={{ fontSize: t.label, color: colors.textSecondary, fontWeight: "600" }}>Search</Text>
          </TouchableOpacity>
          <TouchableOpacity style={{ padding: 6, borderRadius: 16, backgroundColor: colors.bgInput }} onPress={() => navigation.navigate("Settings")}>
            <Settings size={18} color={colors.textSecondary} />
          </TouchableOpacity>
          <View style={styles.dropdownContainer}>
            <TouchableOpacity style={[styles.dropdownButton, { backgroundColor: colors.bgInput, borderColor: colors.border }]} onPress={() => setShowDropdown(!showDropdown)}>
              <Text style={{ fontSize: t.label, fontWeight: "500", color: colors.text, marginRight: 6 }}>{selectedCourse}</Text>
              <ChevronDown size={14} color={colors.textMuted} />
            </TouchableOpacity>
            {showDropdown && (
              <View style={[styles.dropdownMenu, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
                {courses.map((c) => (
                  <TouchableOpacity key={c} style={[styles.dropdownItem, { borderBottomColor: colors.borderLight }]} onPress={() => { setSelectedCourse(c); setShowDropdown(false); }}>
                    <Text style={{ fontSize: t.label, color: colors.text }}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingHorizontal: hPad, paddingTop: 16, paddingBottom: 16, alignSelf: "center", width: "100%", maxWidth: maxW }}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#FF6B6B" />
            <Text style={{ fontSize: t.body, color: "#666", marginTop: 12 }}>Loading your stats...</Text>
          </View>
        ) : (
          <>
            {/* Stats */}
            {statCols === 4 ? (
              <View style={[styles.statsRow, { gap: scale(12), marginBottom: scale(12) }]}>
                <StatCard value={stats.currentStreak} label="Day Streak" accent />
                <StatCard value={stats.dailyTimeSpent} label="Minutes Today" />
                <StatCard value={stats.newCardsReviewed} label="New Cards" />
                <StatCard value={stats.oldCardsMastered} label="Cards Mastered" />
              </View>
            ) : (
              <>
                <View style={[styles.statsRow, { gap: scale(12), marginBottom: scale(12) }]}>
                  <StatCard value={stats.currentStreak} label="Day Streak" accent />
                  <StatCard value={stats.dailyTimeSpent} label="Minutes Today" />
                </View>
                <View style={[styles.statsRow, { gap: scale(12), marginBottom: scale(12) }]}>
                  <StatCard value={stats.newCardsReviewed} label="New Cards" />
                  <StatCard value={stats.oldCardsMastered} label="Cards Mastered" />
                </View>
              </>
            )}

            {/* Weekly Activity */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { fontSize: t.sectionTitle, color: colors.text }]}>Weekly Activity</Text>
              <Text style={[styles.sectionSubtitle, { fontSize: t.caption, color: colors.textMuted }]}>Cards reviewed: {stats.weeklyCardsReviewed} this week | {stats.monthlyCardsReviewed} this month</Text>
              <View style={[styles.chartCard, { backgroundColor: colors.bgCard, borderColor: colors.border }]}><LineChart data={weeklyStudyData} width={cw} height={isTablet ? 240 : 210} chartConfig={chartCfg} bezier fromZero style={styles.chart} /></View>
            </View>

            {/* Memory Health */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { fontSize: t.sectionTitle, color: colors.text }]}>Memory Health Score</Text>
              <View style={[styles.healthCard, isTablet && { padding: scale(24) }, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
                <MemoryHealthCircle score={stats.memoryHealthScore} size={healthSize} t={t} />
                <View style={styles.healthInfo}>
                  <Text style={{ fontSize: t.label, color: colors.textSecondary, fontWeight: "500", marginBottom: 4 }}>
                    Your memory retention is {stats.memoryHealthScore >= 80 ? "excellent!" : stats.memoryHealthScore >= 60 ? "good, keep practicing!" : "needs improvement."}
                  </Text>
                  <Text style={{ fontSize: t.small, color: colors.textMuted }}>Review volatile cards to improve your score.</Text>
                </View>
              </View>
            </View>

            {/* Volatile Topics */}
            <View style={styles.section}><VolatileTopicsCircle high={stats.volatileCards.high} moderate={stats.volatileCards.moderate} low={stats.volatileCards.low} size={volatileSize} t={t} /></View>

            {/* Expected Volatility */}
            <View style={styles.section}><ExpectedVolatilityGraph data={stats.expectedVolatility} chartW={vCw} t={t} /></View>

            {/* Remaining Memory */}
            <View style={styles.section}><RemainingMemoryBar percentage={stats.remainingMemory} t={t} /></View>

            {/* YouTube */}
            <View style={styles.section}>
              <TouchableOpacity style={styles.youtubeCard} onPress={() => Linking.openURL("https://www.youtube.com/watch?v=your_tutorial_video_id")}>
                <View style={[styles.youtubeIcon, { width: scale(50), height: scale(50), borderRadius: scale(25) }]}>
                  <Play size={20} color="#FFF" fill="#FFF" />
                </View>
                <View style={styles.youtubeInfo}>
                  <Text style={{ fontSize: t.heading, fontWeight: "600", color: "#333", marginBottom: 2 }}>How to Use Memorix</Text>
                  <Text style={{ fontSize: t.small, color: "#888" }}>Watch our tutorial to get the most out of the app</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* CTA */}
            <TouchableOpacity style={[styles.startButton, { paddingVertical: scale(16), borderRadius: scale(12) }]} onPress={() => navigation.navigate("Deck" as any)}>
              <Text style={{ fontSize: t.body, fontWeight: "600", color: "#FFF" }}>Start Studying</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      <MenuModal visible={showMenu} onClose={() => setShowMenu(false)} onLogout={() => { (navigation as any).reset({ index: 0, routes: [{ name: "Login" }] }); }} selectedCourse={selectedCourse} onCourseChange={setSelectedCourse} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1 },
  headerLeft: { flexDirection: "row", alignItems: "center" },
  menuButton: { marginRight: 12 },
  dropdownContainer: { position: "relative", zIndex: 1000 },
  dropdownButton: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  dropdownMenu: { position: "absolute", top: 40, right: 0, borderRadius: 12, borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 5, minWidth: 120 },
  dropdownItem: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1 },
  content: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 60 },
  statsRow: { flexDirection: "row" },
  statCard: { flex: 1, padding: 18, borderRadius: 14, alignItems: "center", borderWidth: 1 },
  streakCard: {},
  statValue: { fontWeight: "700", color: "#FF6B6B", marginBottom: 4 },
  statLabel: { color: "#666", textAlign: "center" },
  section: { marginBottom: 20 },
  sectionTitle: { fontWeight: "500", color: "#333", marginBottom: 4 },
  sectionSubtitle: { color: "#888", marginBottom: 14 },
  chartCard: { borderRadius: 14, borderWidth: 1, paddingTop: 12, paddingHorizontal: 8, paddingBottom: 4, alignItems: "center", overflow: "hidden" },
  chart: { borderRadius: 12 },
  healthCard: { borderRadius: 14, borderWidth: 1, padding: 20, flexDirection: "row", alignItems: "center" },
  healthInfo: { flex: 1, marginLeft: 16 },
  volatileContainer: { backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E5E5EA", padding: 20 },
  volatileSectionTitle: { fontWeight: "500", color: "#333", marginBottom: 4 },
  volatileSubtitle: { color: "#888", marginBottom: 16, lineHeight: 18 },
  volatileCircleWrapper: { alignItems: "center", justifyContent: "center", position: "relative", marginBottom: 16 },
  volatileCenterText: { position: "absolute", alignItems: "center" },
  volatileLegend: { gap: 8 },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  youtubeCard: { borderRadius: 14, borderWidth: 1, borderColor: "#FF6B6B", padding: 16, flexDirection: "row", alignItems: "center", backgroundColor: "#FFF9F9" },
  youtubeIcon: { backgroundColor: "#FF6B6B", alignItems: "center", justifyContent: "center", marginRight: 12 },
  youtubeInfo: { flex: 1 },
  startButton: { backgroundColor: "#FF6B6B", alignItems: "center", marginTop: 8, marginBottom: 32, borderRadius: 14 },
  volatilityGraphContainer: { backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E5E5EA", padding: 16 },
  volatilityGraphTitle: { fontWeight: "500", color: "#333", marginBottom: 4 },
  volatilityGraphSubtitle: { color: "#888", marginBottom: 12 },
  volatilityChartCard: { alignItems: "center", overflow: "hidden" },
  volatilityChart: { borderRadius: 8 },
  remainingMemoryContainer: { backgroundColor: "#FFFFFF", borderRadius: 14, borderWidth: 1, borderColor: "#E5E5EA", padding: 16 },
  remainingMemoryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  remainingMemoryTitle: { fontWeight: "500", color: "#333" },
  remainingMemoryBarBackground: { height: 8, backgroundColor: "#E5E5EA", borderRadius: 4, overflow: "hidden" },
  remainingMemoryBarFill: { height: "100%", borderRadius: 4 },
  remainingMemoryHint: { color: "#888", marginTop: 8, textAlign: "center" },
});
