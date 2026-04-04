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

type Props = {
  cards: Card[];
  loading: boolean;
  isOwner: boolean;
  onRefresh: () => void;
};

export function CardListSection({ cards, loading, isOwner, onRefresh }: Props) {
  const { typography: t, scale, gridColumns } = useResponsive();
  const { colors } = useTheme();

  const [flippedCard, setFlippedCard]   = useState<string | null>(null);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editFront, setEditFront]       = useState("");
  const [editBack, setEditBack]         = useState("");
  const [editCategory, setEditCategory] = useState<"factual" | "conceptual">("factual");

  const cols = gridColumns(1, 2, 3);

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
          style={[s.cardItem, { flexDirection: "column", borderColor: "#6C63FF", backgroundColor: colors.bgInput }]}
        >
          <TextInput
            value={editFront}
            onChangeText={setEditFront}
            style={[s.input, { fontSize: t.label, marginBottom: 8, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
            placeholder="Front (question)"
            placeholderTextColor={colors.textMuted}
            multiline
          />
          <TextInput
            value={editBack}
            onChangeText={setEditBack}
            style={[s.input, { fontSize: t.label, marginBottom: 8, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
            placeholder="Back (answer)"
            placeholderTextColor={colors.textMuted}
            multiline
          />
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 8 }}>
            <TouchableOpacity
              style={[s.categoryBtn, { flex: 1 }, editCategory === "factual" && s.categoryFactualActive]}
              onPress={() => setEditCategory("factual")}
            >
              <Text style={{ fontSize: t.tiny, fontWeight: "600", color: editCategory === "factual" ? "#1565C0" : "#888" }}>
                Factual
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.categoryBtn, { flex: 1 }, editCategory === "conceptual" && s.categoryConceptualActive]}
              onPress={() => setEditCategory("conceptual")}
            >
              <Text style={{ fontSize: t.tiny, fontWeight: "600", color: editCategory === "conceptual" ? "#2E7D32" : "#888" }}>
                Conceptual
              </Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity
              style={{ flex: 1, backgroundColor: "#00B894", borderRadius: 10, paddingVertical: 10, alignItems: "center" }}
              onPress={saveEdit}
            >
              <Text style={{ fontSize: t.label, fontWeight: "700", color: "#FFF" }}>Save</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flex: 1, backgroundColor: colors.bgInput, borderRadius: 10, paddingVertical: 10, alignItems: "center" }}
              onPress={() => setEditingCardId(null)}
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
      >
        <View style={s.cardNumber}>
          <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FFF" }}>{idx + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 4 }}>
            <RichText style={{ fontSize: t.label, fontWeight: "600", color: colors.text, flex: 1 }}>
              {card.front}
            </RichText>
            <View style={{ flexDirection: "row", marginLeft: 8, gap: 4 }}>
              {card.category && (
                <View style={{
                  backgroundColor: card.category === "conceptual" ? "#E8F5E9" : "#E3F2FD",
                  borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
                }}>
                  <Text style={{ fontSize: t.tiny, fontWeight: "600", color: card.category === "conceptual" ? "#2E7D32" : "#1565C0" }}>
                    {card.category === "conceptual" ? "C" : "F"}
                  </Text>
                </View>
              )}
              {hasMedia && (
                <>
                  {card.imageUrl && <Text style={{ fontSize: t.tiny, color: "#6C63FF", fontWeight: "600" }}>IMG</Text>}
                  {card.audioUrl && <Text style={{ fontSize: t.tiny, color: "#FF6B6B", fontWeight: "600" }}>AUD</Text>}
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
                  <TouchableOpacity onPress={() => startEdit(card)}>
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#6C63FF" }}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => confirmDelete(card.id)}>
                    <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FF4757" }}>Delete</Text>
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
        <ActivityIndicator color="#FF6B6B" />
      </View>
    );
  }

  if (cards.length === 0) {
    return (
      <View style={{ alignItems: "center", paddingVertical: 24 }}>
        <Text style={{ fontSize: t.body, color: "#888" }}>
          {isOwner ? "No cards yet — add one below!" : "This deck is empty."}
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
    backgroundColor: "#FF6B6B",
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
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
  },
  categoryBtn: {
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: "#F5F6FA",
    borderWidth: 2,
    borderColor: "#ECECF0",
  },
  categoryFactualActive: {
    backgroundColor: "#E3F2FD",
    borderColor: "#1565C0",
  },
  categoryConceptualActive: {
    backgroundColor: "#E8F5E9",
    borderColor: "#2E7D32",
  },
});
