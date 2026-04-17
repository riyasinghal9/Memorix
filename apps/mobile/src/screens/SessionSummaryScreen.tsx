import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "SessionSummary">;

type SessionData = {
  totalCards: number;
  grades: { again: number; hard: number; good: number; easy: number };
  accuracy: number;
  avgResponseTime: number | null;
  durationMinutes: number;
  struggled: Array<{ id: string; front: string }>;
};

export function SessionSummaryScreen({ route, navigation }: Props) {
  const { typography: t, contentMaxWidth, horizontalPadding } = useResponsive();
  const { colors } = useTheme();
  const params = (route.params ?? {}) as { summary?: SessionData; deckTitle?: string; deckId?: string };
  const summary = params.summary;
  const deckTitle = params.deckTitle ?? "Session";
  const deckId = params.deckId;
  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  if (!summary || summary.totalCards === 0) {
    return (
      <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
        <View style={s.centered}>
          <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text }}>No cards reviewed</Text>
          <Text style={{ fontSize: t.body, color: colors.textMuted, marginTop: 8 }}>You didn't review anything this session.</Text>
          <TouchableOpacity style={[s.doneBtn, { backgroundColor: colors.accent }]} onPress={() => navigation.goBack()} accessibilityLabel="Go back" accessibilityRole="button">
            <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const gradeData = [
    { label: "Again", count: summary.grades.again, color: colors.gradeAgain, emoji: "1" },
    { label: "Hard", count: summary.grades.hard, color: colors.gradeHard, emoji: "2" },
    { label: "Good", count: summary.grades.good, color: colors.gradeGood, emoji: "3" },
    { label: "Easy", count: summary.grades.easy, color: colors.gradeEasy, emoji: "4" },
  ];

  const accuracyColor = summary.accuracy >= 80 ? colors.gradeGood : summary.accuracy >= 60 ? colors.gradeHard : colors.gradeAgain;

  // Semi-arc gauge helpers
  const arcRadius = 90;
  const arcStroke = 12;
  const arcCenter = arcRadius + arcStroke;
  const svgW = (arcRadius + arcStroke) * 2;
  const svgH = arcRadius + arcStroke + 20;
  const pct = Math.min(summary.accuracy, 100) / 100;

  const describeArc = (startAngle: number, endAngle: number) => {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const x1 = arcCenter + arcRadius * Math.cos(toRad(startAngle));
    const y1 = arcCenter + arcRadius * Math.sin(toRad(startAngle));
    const x2 = arcCenter + arcRadius * Math.cos(toRad(endAngle));
    const y2 = arcCenter + arcRadius * Math.sin(toRad(endAngle));
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return `M ${x1} ${y1} A ${arcRadius} ${arcRadius} 0 ${largeArc} 1 ${x2} ${y2}`;
  };

  // Arc goes from 180° (left) to 0° (right) — a top semi-circle
  const bgArcPath = describeArc(180, 360);
  const filledEnd = 180 + pct * 180;
  const filledArcPath = pct > 0 ? describeArc(180, filledEnd) : "";

  const knownCards = summary.grades.good + summary.grades.easy;
  const unknownCards = summary.grades.again + summary.grades.hard;

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 40 }}>
        {/* Header */}
        <View style={s.headerSection}>
          <Text style={{ fontSize: t.pageTitle + 4, fontWeight: "800", color: colors.text, letterSpacing: -0.5 }}>
            Congratulations! 🎉
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 6 }}>{deckTitle}</Text>
        </View>

        {/* Semi-arc gauge */}
        <View style={s.arcContainer}>
          <Svg width={svgW} height={svgH}>
            <Path
              d={bgArcPath}
              stroke={colors.border}
              strokeWidth={arcStroke}
              fill="none"
              strokeLinecap="round"
            />
            {pct > 0 && (
              <Path
                d={filledArcPath}
                stroke={accuracyColor}
                strokeWidth={arcStroke}
                fill="none"
                strokeLinecap="round"
              />
            )}
          </Svg>
          <View style={s.arcLabel}>
            <Text style={{ fontSize: t.heroTitle + 4, fontWeight: "900", color: accuracyColor }}>
              {summary.accuracy}%
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted, marginTop: 2 }}>Score</Text>
          </View>
        </View>

        {/* Fanned stat cards */}
        <View style={s.fannedRow}>
          {/* Unknown */}
          <View style={[s.fannedCard, s.fannedLeft, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Text style={{ fontSize: 28 }}>😟</Text>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.gradeAgain, marginTop: 6 }}>
              {unknownCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Unknown</Text>
          </View>
          {/* Known */}
          <View style={[s.fannedCard, s.fannedCenter, { backgroundColor: colors.bgCard, ...colors.cardShadowLg }]}>
            <Text style={{ fontSize: 32 }}>😊</Text>
            <Text style={{ fontSize: t.cardQuestion + 2, fontWeight: "800", color: colors.gradeGood, marginTop: 6 }}>
              {knownCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Known</Text>
          </View>
          {/* Streak / Total */}
          <View style={[s.fannedCard, s.fannedRight, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Text style={{ fontSize: 28 }}>🔥</Text>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.warning, marginTop: 6 }}>
              {summary.totalCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Total</Text>
          </View>
        </View>

        {/* Quick stats */}
        <View style={s.quickStatsRow}>
          <View style={[s.quickStat, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Text style={{ fontSize: 20 }}>⏱</Text>
            <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.text, marginTop: 4 }}>{summary.durationMinutes}m</Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Duration</Text>
          </View>
          <View style={[s.quickStat, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Text style={{ fontSize: 20 }}>⚡</Text>
            <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.text, marginTop: 4 }}>
              {summary.avgResponseTime ? `${(summary.avgResponseTime / 1000).toFixed(1)}s` : "—"}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Avg Time</Text>
          </View>
        </View>

        {/* Grade Breakdown */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 16 }}>
            Grade Breakdown
          </Text>

          {/* Grade bar */}
          <View style={s.gradeBar}>
            {gradeData.map((g) => (
              g.count > 0 ? (
                <View
                  key={g.label}
                  style={{
                    flex: g.count / summary.totalCards,
                    backgroundColor: g.color,
                    height: 24,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  {g.count / summary.totalCards > 0.1 && (
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.textInverse }}>{g.count}</Text>
                  )}
                </View>
              ) : null
            ))}
          </View>

          {/* Legend */}
          <View style={s.gradeLegend}>
            {gradeData.map((g) => (
              <View key={g.label} style={s.gradeLegendItem}>
                <View style={[s.gradeDot, { backgroundColor: g.color }]} />
                <Text style={{ fontSize: t.small, color: colors.textSecondary }}>
                  {g.label}: {g.count}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Struggled Cards */}
        {summary.struggled.length > 0 && (
          <View style={[s.sectionCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.danger, marginBottom: 4 }}>
              Needs Review ({summary.struggled.length})
            </Text>
            <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 12 }}>
              Cards you got wrong this session
            </Text>
            {summary.struggled.map((card, i) => (
              <View key={card.id} style={[s.struggledRow, { borderBottomColor: colors.borderLight }]}>
                <View style={[s.struggledDot, { backgroundColor: colors.danger }]}>
                  <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.textInverse }}>{i + 1}</Text>
                </View>
                <Text style={{ fontSize: t.label, color: colors.text, flex: 1 }} numberOfLines={2}>
                  {card.front}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Action buttons */}
        {deckId && unknownCards > 0 && (
          <TouchableOpacity
            style={[s.studyAgainBtn, { borderColor: colors.accent, ...colors.cardShadow }]}
            onPress={() => navigation.replace("Study", { deckId, title: deckTitle })}
            accessibilityLabel="Study again"
            accessibilityRole="button"
          >
            <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.accent }}>
              Study Again ({unknownCards} failed)
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[s.doneBtn, { overflow: "hidden", ...colors.cardShadowLg }]} onPress={() => navigation.goBack()} accessibilityLabel="Continue" accessibilityRole="button">
          <LinearGradient
            colors={[colors.accent, colors.accentGradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ paddingVertical: 18, alignItems: "center", borderRadius: 16 }}
          >
            <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Continue</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  headerSection: { alignItems: "center", paddingTop: 28, paddingBottom: 8 },

  // ── Semi-arc gauge ──
  arcContainer: {
    alignItems: "center",
    marginBottom: 24,
  },
  arcLabel: {
    position: "absolute",
    bottom: 16,
    alignItems: "center",
  },

  // ── Fanned stat cards ──
  fannedRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-end",
    marginBottom: 24,
    paddingHorizontal: 16,
    gap: -12,
  },
  fannedCard: {
    alignItems: "center",
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 18,
    width: 110,
  },
  fannedLeft: {
    transform: [{ rotate: "-8deg" }, { translateY: 6 }],
    zIndex: 1,
  },
  fannedCenter: {
    transform: [{ scale: 1.08 }],
    zIndex: 3,
    paddingVertical: 20,
  },
  fannedRight: {
    transform: [{ rotate: "8deg" }, { translateY: 6 }],
    zIndex: 1,
  },

  // ── Quick stats ──
  quickStatsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 20,
  },
  quickStat: {
    flex: 1,
    alignItems: "center",
    borderRadius: 16,
    paddingVertical: 14,
  },

  sectionCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
  },
  gradeBar: {
    flexDirection: "row",
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 16,
  },
  gradeLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  gradeLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  gradeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  struggledRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  struggledDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtn: {
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
    marginTop: 12,
  },
  studyAgainBtn: {
    borderRadius: 16,
    borderWidth: 2,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 12,
  },
});
