import React, { useState } from "react";
import {
  ActivityIndicator, Alert, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from "react-native";
import { api } from "../../api";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";
import { RichText } from "../RichText";
import type { Card } from "./DeckTypes";
import { useSopConfiguration } from "../../hooks/useSopConfiguration";
import { checkSopGuidelines } from "@flashcards/shared";

type Props = {
  cards: Card[];
  loading: boolean;
  isOwner: boolean;
  onRefresh: () => void;
};

export function CardListSection({ cards, loading, isOwner, onRefresh }: Props) {
  const { typography: t, scale, gridColumns } = useResponsive();
  const { colors } = useTheme();
  const { settings: sopSettings, shouldEnforce: enforceSop } = useSopConfiguration();

  const [flippedCard, setFlippedCard]   = useState<string | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editFront, setEditFront]       = useState("");
  const [editBack, setEditBack]         = useState("");
  const [editCategory, setEditCategory] = useState<"factual" | "conceptual">("factual");
  const [progressLoading, setProgressLoading] = useState<string | null>(null);

  const cols = gridColumns(1, 2, 3);

  async function showProgress(cardId: string) {
    try {
      setProgressLoading(cardId);
      const p = await api.getProgress(cardId);
      const lines = [
        `Easiness: ${p.easiness?.toFixed(2) ?? "—"}`,
        `Interval: ${p.interval ?? 0} days`,
        `Repetitions: ${p.repetitions ?? 0}`,
        `Next review: ${p.nextReview ? new Date(p.nextReview).toLocaleDateString() : "Not scheduled"}`,
        `Total reviews: ${p.totalReviews ?? 0}`,
        `Correct: ${p.correctReviews ?? 0}`,
      ];
      Alert.alert("Card Progress", lines.join("\n"));
    } catch {
      Alert.alert("Progress", "No progress data available for this card yet.");
    } finally {
      setProgressLoading(null);
    }
  }

  function startEdit(card: Card) {
    setEditingCardId(card.id);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditCategory((card.category as "factual" | "conceptual") ?? "factual");
  }

  async function saveEdit() {
    if (!editingCardId) return;
    if (!editFront.trim() || !editBack.trim()) {
      Alert.alert("Missing Info", "Front and back are required.");
      return;
    }
    const writingWarnings = enforceSop
      ? checkSopGuidelines(editFront, editBack, "", sopSettings)
      : [];
    if (writingWarnings.length > 0) {
      Alert.alert("Writing Check", [...new Set(writingWarnings)].join("\n"));
      return;
    }
    try {
      await api.updateCard(editingCardId, {
        front: editFront.trim(),
        back: editBack.trim(),
        category: editCategory,
      });
      setEditingCardId(null);
      onRefresh();
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    }
  }

  function confirmDelete(cardId: string) {
    Alert.alert("Delete Card", "Are you sure? This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => doDelete(cardId) },
    ]);
  }

  async function doDelete(cardId: string) {
    try {
      await api.deleteCard(cardId);
      onRefresh();
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    }
  }

  function onLongPress(card: Card) {
    if (!isOwner) return;
    Alert.alert(card.front.slice(0, 40), "Choose an action", [
      { text: "Edit",   onPress: () => startEdit(card) },
      { text: "Delete", style: "destructive", onPress: () => confirmDelete(card.id) },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  function renderItem(card: Card, idx: number) {
    const isFlipped  = flippedCard === card.id;
    const isEditing  = editingCardId === card.id;
    const hasMedia   = card.imageUrl || card.audioUrl;

    if (isEditing) {
      return (
        <View
          key={card.id}
          style={[s.cardItem, { flexDirection: "column", borderColor: colors.purple, backgroundColor: colors.bgInput }]}
        >
          <TextInput
            value={editFront}
            maxLength={enforceSop ? sopSettings.questionMaxChars : undefined}
            onChangeText={setEditFront}
            style={[s.input, { fontSize: t.label, marginBottom: 8, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
            placeholder="Front (question)"
            placeholderTextColor={colors.textMuted}
            multiline
            accessibilityLabel="Edit card front"
          />
          <TextInput
            value={editBack}
            maxLength={enforceSop ? sopSettings.answerMaxChars : undefined}
            onChangeText={setEditBack}
            style={[s.input, { fontSize: t.label, marginBottom: 8, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
            placeholder="Back (answer)"
            placeholderTextColor={colors.textMuted}
            multiline
            accessibilityLabel="Edit card back"
          />
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
            <TouchableOpacity
              style={[s.categoryBtn, { flex: 1, backgroundColor: colors.bgInput, borderColor: colors.borderLight }, editCategory === "factual" && { backgroundColor: colors.categoryFactualBg, borderColor: colors.categoryFactual }]}
              onPress={() => setEditCategory("factual")}
              accessibilityLabel="Factual category"
              accessibilityRole="radio"
              accessibilityState={{ selected: editCategory === "factual" }}
            >
              <Text style={{ fontSize: t.tiny, fontWeight: "600", color: editCategory === "factual" ? colors.categoryFactual : colors.textMuted }}>
                Factual
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.categoryBtn, { flex: 1, backgroundColor: colors.bgInput, borderColor: colors.borderLight }, editCategory === "conceptual" && { backgroundColor: colors.categoryConceptualBg, borderColor: colors.categoryConceptual }]}
              onPress={() => setEditCategory("conceptual")}
              accessibilityLabel="Conceptual category"
              accessibilityRole="radio"
              accessibilityState={{ selected: editCategory === "conceptual" }}
            >
              <Text style={{ fontSize: t.tiny, fontWeight: "600", color: editCategory === "conceptual" ? colors.categoryConceptual : colors.textMuted }}>
                Conceptual
              </Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              style={{ flex: 1, backgroundColor: colors.success, borderRadius: 10, paddingVertical: 10, alignItems: "center" }}
              onPress={saveEdit}
              accessibilityLabel="Save card edit"
              accessibilityRole="button"
            >
              <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.textInverse }}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flex: 1, backgroundColor: colors.bgInput, borderRadius: 10, paddingVertical: 10, alignItems: "center" }}
              onPress={() => setEditingCardId(null)}
              accessibilityLabel="Cancel editing"
              accessibilityRole="button"
            >
              <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textSecondary }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return (
      <TouchableOpacity
        key={card.id}
        activeOpacity={0.9}
        style={[s.cardItem, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
        onPress={() => setFlippedCard(isFlipped ? null : card.id)}
        onLongPress={() => onLongPress(card)}
        accessibilityLabel={`Card ${idx + 1}: ${card.front.slice(0, 40)}`}
        accessibilityRole="button"
        accessibilityHint="Tap to flip, long press for actions"
      >
        <View style={[s.cardNumber, { backgroundColor: colors.accent }]}>
          <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.textInverse }}>{idx + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
            <RichText style={{ fontSize: t.label, fontWeight: "600", color: colors.text, flex: 1 }} numberOfLines={2}>
              {card.front}
            </RichText>
            <View style={{ flexDirection: "row", marginLeft: 8, gap: 4 }}>
              {card.category && (
                <View style={{
                  backgroundColor: card.category === "conceptual" ? colors.categoryConceptualBg : colors.categoryFactualBg,
                  borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
                }}>
                  <Text style={{ fontSize: t.tiny, fontWeight: "600", color: card.category === "conceptual" ? colors.categoryConceptual : colors.categoryFactual }}>
                    {card.category === "conceptual" ? "C" : "F"}
                  </Text>
                </View>
              )}
              {hasMedia && (
                <>
                  {card.imageUrl && <Text style={{ fontSize: t.tiny, color: colors.purple, fontWeight: "600" }}>IMG</Text>}
                  {card.audioUrl && <Text style={{ fontSize: t.tiny, color: colors.accent, fontWeight: "600" }}>AUD</Text>}
                </>
              )}
            </View>
          </View>
          {isFlipped && (
            <View style={[s.answerDivider, { borderTopColor: colors.border }]}>
              <RichText style={{ fontSize: t.caption, color: colors.textSecondary, lineHeight: 20 }}>
                {card.back}
              </RichText>
              {isOwner && (
                <View style={{ flexDirection: "row", gap: 12, marginTop: 10 }}>
                  <TouchableOpacity onPress={() => startEdit(card)} accessibilityLabel="Edit card" accessibilityRole="button">
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.purple }}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => confirmDelete(card.id)} accessibilityLabel="Delete card" accessibilityRole="button">
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.danger }}>Delete</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => showProgress(card.id)} disabled={progressLoading === card.id} accessibilityLabel="View progress" accessibilityRole="button">
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.gradeEasy }}>{progressLoading === card.id ? "..." : "Progress"}</Text>
                  </TouchableOpacity>
                </View>
              )}
              {!isOwner && (
                <View style={{ flexDirection: "row", gap: 12, marginTop: 10 }}>
                  <TouchableOpacity onPress={() => showProgress(card.id)} disabled={progressLoading === card.id} accessibilityLabel="View progress" accessibilityRole="button">
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.gradeEasy }}>{progressLoading === card.id ? "..." : "Progress"}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>
        <View style={{ justifyContent: "center", marginLeft: 8 }}>
          {isFlipped ? <ChevronUp size={16} color={colors.textMuted} /> : <ChevronDown size={16} color={colors.textMuted} />}
        </View>
      </TouchableOpacity>
    );
  }

  function renderGrid() {
    if (cols <= 1) return cards.map((c, i) => renderItem(c, i));
    const rows: { card: Card; idx: number }[][] = [];
    for (let i = 0; i < cards.length; i += cols) {
      rows.push(cards.slice(i, i + cols).map((c, j) => ({ card: c, idx: i + j })));
    }
    return rows.map((row, ri) => (
      <View key={ri} style={{ flexDirection: "row", gap: scale(12) }}>
        {row.map(({ card, idx }) => (
          <View key={card.id} style={{ flex: 1 }}>{renderItem(card, idx)}</View>
        ))}
        {row.length < cols &&
          Array.from({ length: cols - row.length }).map((_, i) => (
            <View key={`e-${i}`} style={{ flex: 1 }} />
          ))}
      </View>
    ));
  }

  if (loading) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (cards.length === 0) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <Text style={{ fontSize: t.body, color: colors.textMuted }}>
          {isOwner ? "Add your first card below to get started." : "This deck has no cards yet."}
        </Text>
      </View>
    );
  }

  return <View>{renderGrid()}</View>;
}

const s = StyleSheet.create({
  cardItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
  },
  cardNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    marginTop: 2,
  },
  answerDivider: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  input: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
  },
  categoryBtn: {
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 2,
  },
});
