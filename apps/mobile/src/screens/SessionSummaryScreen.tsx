import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { X, Check, BarChart2, Clock, Timer } from "lucide-react-native";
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

  const knownCards = summary.grades.good + summary.grades.easy;
  const unknownCards = summary.grades.again + summary.grades.hard;

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 40 }}>
        {/* Header */}
        <View style={s.headerSection}>
          <Text style={{ fontSize: t.pageTitle + 4, fontWeight: "800", color: colors.text, letterSpacing: -0.5 }}>
            Session Complete
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 6 }}>{deckTitle}</Text>
        </View>

        {/* Accuracy display */}
        <View style={s.accuracyContainer}>
          <Text style={{ fontSize: t.heroTitle + 12, fontWeight: "900", color: accuracyColor }}>
            {summary.accuracy}%
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 4 }}>Accuracy</Text>
        </View>

        {/* Stats row */}
        <View style={s.statsRow}>
          <View style={[s.statCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <X size={22} color={colors.gradeAgain} />
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.gradeAgain, marginTop: 6 }}>
              {unknownCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Missed</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Check size={22} color={colors.gradeGood} />
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.gradeGood, marginTop: 6 }}>
              {knownCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Correct</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <BarChart2 size={22} color={colors.warning} />
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.warning, marginTop: 6 }}>
              {summary.totalCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Total</Text>
          </View>
        </View>

        {/* Quick stats */}
        <View style={s.quickStatsRow}>
          <View style={[s.quickStat, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Clock size={20} color={colors.text} />
            <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.text, marginTop: 4 }}>{summary.durationMinutes}m</Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Duration</Text>
          </View>
          <View style={[s.quickStat, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
            <Timer size={20} color={colors.text} />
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
        <TouchableOpacity style={[s.doneBtn, { backgroundColor: colors.accent }]} onPress={() => navigation.goBack()} accessibilityLabel="Continue" accessibilityRole="button">
          <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Continue</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  headerSection: { alignItems: "center", paddingTop: 28, paddingBottom: 8 },

  // ── Accuracy display ──
  accuracyContainer: {
    alignItems: "center",
    marginBottom: 24,
    paddingVertical: 20,
  },

  // ── Stat cards ──
  statsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  statCard: {
    alignItems: "center",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    flex: 1,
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
