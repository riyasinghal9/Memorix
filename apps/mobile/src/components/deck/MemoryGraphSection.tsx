import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { LineChart } from "react-native-chart-kit";
import Svg, { Circle, G } from "react-native-svg";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";
import type { DeckStats } from "./DeckTypes";

type Props = {
  stats: DeckStats | null;
  loading: boolean;
  chartWidth: number;
};

/* ── Memory Health Circle ── */
function MemoryHealthCircle({ score, size, fontSize }: { score: number; size: number; fontSize: number }) {
  const { colors } = useTheme();
  const sw = Math.round(size * 0.083);
  const r  = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const filled = (score / 100) * circ;
  const color = score >= 80 ? colors.chartMastered : score >= 60 ? colors.highlight : colors.accent;

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={sw} fill="transparent" />
        <Circle
          cx={size / 2} cy={size / 2} r={r}
          stroke={color} strokeWidth={sw} fill="transparent"
          strokeDasharray={`${filled} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ fontSize: fontSize * 1.5, fontWeight: "700", color }}>{score}%</Text>
        <Text style={{ fontSize: fontSize * 0.7, color: colors.textSecondary }}>Memory</Text>
      </View>
    </View>
  );
}

/* ── Card Status Distribution Bar ── */
function CardStatusBar({ status, total, fontSize }: { status: DeckStats["cardStatus"]; total: number; fontSize: number }) {
  const { colors } = useTheme();
  const safeTotal = total || 1;
  const segments = [
    { label: "New",      count: status.newCards,   color: colors.chartNew },
    { label: "Learning", count: status.learning,   color: colors.chartLearning },
    { label: "Review",   count: status.reviewing,  color: colors.chartReview },
    { label: "Mastered", count: status.mastered,   color: colors.chartMastered },
  ];

  return (
    <View style={s.statusContainer}>
      <View style={[s.statusBar, { backgroundColor: colors.border }]}>
        {segments.map((seg) => (
          <View key={seg.label} style={{ flex: seg.count / safeTotal, backgroundColor: seg.color, height: 12 }} />
        ))}
      </View>
      <View style={s.statusLegend}>
        {segments.map((seg) => (
          <View key={seg.label} style={s.legendItem}>
            <View style={[s.legendDot, { backgroundColor: seg.color }]} />
            <Text style={{ fontSize, color: colors.textSecondary }}>{seg.label}: {seg.count}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/* ── Volatile Cards Donut ── */
function VolatileCardsCircle({ high, moderate, low, size, fontSize }: { high: number; moderate: number; low: number; size: number; fontSize: number }) {
  const { colors } = useTheme();
  const total = high + moderate + low;
  const safeTotal = total || 1;
  const sw = Math.round(size * 0.125);
  const r  = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const hA = (high / safeTotal) * 360;
  const mA = (moderate / safeTotal) * 360;

  if (total === 0) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 16 }}>
        <Text style={{ fontSize: fontSize * 1.2, fontWeight: "700", color: colors.chartMastered }}>OK</Text>
        <Text style={{ fontSize, color: colors.textMuted, marginTop: 4 }}>No volatile cards!</Text>
      </View>
    );
  }

  return (
    <View style={{ alignItems: "center" }}>
      <Svg width={size} height={size}>
        <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accent} strokeWidth={sw} fill="transparent"
            strokeDasharray={`${(hA / 360) * circ} ${circ}`} strokeDashoffset={0} />
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.chartLearning} strokeWidth={sw} fill="transparent"
            strokeDasharray={`${(mA / 360) * circ} ${circ}`} strokeDashoffset={-((hA / 360) * circ)} />
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.chartMastered} strokeWidth={sw} fill="transparent"
            strokeDasharray={`${(((safeTotal - high - moderate) / safeTotal) * 360 / 360) * circ} ${circ}`}
            strokeDashoffset={-(((hA + mA) / 360) * circ)} />
        </G>
      </Svg>
      <View style={{ position: "absolute", alignItems: "center", top: size / 2 - fontSize }}>
        <Text style={{ fontSize: fontSize * 1.3, fontWeight: "700", color: colors.text }}>{total}</Text>
        <Text style={{ fontSize: fontSize * 0.7, color: colors.textMuted }}>Volatile</Text>
      </View>
    </View>
  );
}

/* ── Memory Graph Section ── */
export function MemoryGraphSection({ stats, loading, chartWidth }: Props) {
  const { typography: t } = useResponsive();
  const { colors } = useTheme();

  if (loading) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!stats) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <Text style={{ fontSize: t.body, color: colors.textMuted }}>Start studying to see memory stats</Text>
      </View>
    );
  }

  const chartConfig = {
    backgroundGradientFrom: colors.bgCard,
    backgroundGradientTo: colors.bgCard,
    color: (opacity = 1) => `rgba(129,199,132,${opacity})`,
    labelColor: () => colors.textMuted,
    strokeWidth: 2,
    decimalPlaces: 0,
    propsForDots: { r: "4", strokeWidth: "2", stroke: colors.accent },
  };

  const decayChartData = stats.expectedDecay?.length
    ? {
        labels: stats.expectedDecay.map((d) => `D${d.day}`),
        datasets: [{ data: stats.expectedDecay.map((d) => d.expectedRecall), color: (opacity = 1) => `rgba(129,199,132,${opacity})`, strokeWidth: 2 }],
      }
    : null;

  return (
    <View>
      {/* Health score + recall stats */}
      <View style={s.statsRow}>
        <View style={{ alignItems: "center" }}>
          <MemoryHealthCircle score={stats.memoryHealthScore} size={100} fontSize={t.label} />
        </View>
        <View style={s.statsSection}>
          <View style={s.statItem}>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.accent }}>{stats.reviewedCards}</Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Reviewed</Text>
          </View>
          <View style={s.statItem}>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.chartMastered }}>{stats.avgRecallProbability}%</Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Recall</Text>
          </View>
        </View>
      </View>

      {/* Card progress distribution */}
      <View style={{ marginTop: 16 }}>
        <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.text, marginBottom: 8 }}>Card Progress</Text>
        <CardStatusBar status={stats.cardStatus} total={stats.totalCards} fontSize={t.tiny} />
      </View>

      {/* Volatile cards donut */}
      <View style={{ marginTop: 20 }}>
        <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.text, marginBottom: 12 }}>Volatile Cards</Text>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <VolatileCardsCircle
            high={stats.volatileCards.high}
            moderate={stats.volatileCards.moderate}
            low={stats.volatileCards.low}
            size={80}
            fontSize={t.small}
          />
          <View style={{ marginLeft: 16, flex: 1 }}>
            <View style={s.volatileRow}>
              <View style={[s.legendDot, { backgroundColor: colors.accent }]} />
              <Text style={{ fontSize: t.tiny, color: colors.textSecondary }}>High: {stats.volatileCards.high}</Text>
            </View>
            <View style={s.volatileRow}>
              <View style={[s.legendDot, { backgroundColor: colors.chartLearning }]} />
              <Text style={{ fontSize: t.tiny, color: colors.textSecondary }}>Moderate: {stats.volatileCards.moderate}</Text>
            </View>
            <View style={s.volatileRow}>
              <View style={[s.legendDot, { backgroundColor: colors.chartMastered }]} />
              <Text style={{ fontSize: t.tiny, color: colors.textSecondary }}>Low: {stats.volatileCards.low}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Expected memory decay chart */}
      {decayChartData && stats.reviewedCards > 0 && (
        <View style={{ marginTop: 20 }}>
          <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.text, marginBottom: 4 }}>Expected Memory Decay</Text>
          <Text style={{ fontSize: t.tiny, color: colors.textMuted, marginBottom: 12 }}>Projected retention over next 7 days</Text>
          <View style={[s.chartContainer, { backgroundColor: colors.bgInput }]}>
            <LineChart
              data={decayChartData}
              width={chartWidth}
              height={160}
              chartConfig={chartConfig}
              bezier
              fromZero
              style={{ borderRadius: 12 }}
              withVerticalLines={false}
              withHorizontalLabels
              yAxisSuffix="%"
            />
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  statsSection: {
    flexDirection: "row",
    gap: 24,
  },
  statItem: {
    alignItems: "center",
  },
  statusContainer: {
    marginTop: 8,
  },
  statusBar: {
    flexDirection: "row",
    height: 12,
    borderRadius: 6,
    overflow: "hidden",
  },
  statusLegend: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 10,
    gap: 12,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  volatileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  chartContainer: {
    alignItems: "center",
    borderRadius: 12,
    padding: 8,
  },
});
