import React from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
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
  const { summary, deckTitle } = route.params as { summary: SessionData; deckTitle: string };
  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  if (!summary || summary.totalCards === 0) {
    return (
      <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
        <View style={s.centered}>
          <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text }}>No Reviews</Text>
          <Text style={{ fontSize: t.body, color: colors.textMuted, marginTop: 8 }}>This session had no reviews.</Text>
          <TouchableOpacity style={s.doneBtn} onPress={() => navigation.goBack()}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const gradeData = [
    { label: "Again", count: summary.grades.again, color: "#FF4757", emoji: "1" },
    { label: "Hard", count: summary.grades.hard, color: "#FFA502", emoji: "2" },
    { label: "Good", count: summary.grades.good, color: "#2ED573", emoji: "3" },
    { label: "Easy", count: summary.grades.easy, color: "#1E90FF", emoji: "4" },
  ];

  const accuracyColor = summary.accuracy >= 80 ? "#2ED573" : summary.accuracy >= 60 ? "#FFA502" : "#FF4757";

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 40 }}>
        {/* Header */}
        <View style={s.headerSection}>
          <Text style={{ fontSize: t.logoText, fontWeight: "800", color: colors.text }}>Session Complete!</Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 4 }}>{deckTitle}</Text>
        </View>

        {/* Accuracy Circle */}
        <View style={s.accuracyCard}>
          <View style={[s.accuracyCircle, { borderColor: accuracyColor, backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.heroTitle, fontWeight: "800", color: accuracyColor }}>
              {summary.accuracy}%
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Accuracy</Text>
          </View>
        </View>

        {/* Stats Row */}
        <View style={s.statsRow}>
          <View style={[s.statCard, { backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#6C63FF" }}>
              {summary.totalCards}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Cards</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#E8646A" }}>
              {summary.durationMinutes}m
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Duration</Text>
          </View>
          <View style={[s.statCard, { backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#FFA502" }}>
              {summary.avgResponseTime ? `${(summary.avgResponseTime / 1000).toFixed(1)}s` : "-"}
            </Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Avg Time</Text>
          </View>
        </View>

        {/* Grade Breakdown */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 16 }}>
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
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FFF" }}>{g.count}</Text>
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
          <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: "#FF4757", marginBottom: 4 }}>
              Needs Review ({summary.struggled.length})
            </Text>
            <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 12 }}>
              Cards you got wrong this session
            </Text>
            {summary.struggled.map((card, i) => (
              <View key={card.id} style={[s.struggledRow, { borderBottomColor: colors.borderLight }]}>
                <View style={s.struggledDot}>
                  <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FFF" }}>{i + 1}</Text>
                </View>
                <Text style={{ fontSize: t.label, color: colors.text, flex: 1 }} numberOfLines={2}>
                  {card.front}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Done Button */}
        <TouchableOpacity style={s.doneBtn} onPress={() => navigation.goBack()}>
          <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Done</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F0EB" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center", padding: 32 },
  headerSection: { alignItems: "center", paddingVertical: 28 },
  accuracyCard: { alignItems: "center", marginBottom: 20 },
  accuracyCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF",
  },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  statCard: {
    flex: 1,
    backgroundColor: "#FFF",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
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
    borderBottomColor: "#F5F0EB",
    gap: 12,
  },
  struggledDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#FF4757",
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtn: {
    backgroundColor: "#E8646A",
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8,
  },
});
