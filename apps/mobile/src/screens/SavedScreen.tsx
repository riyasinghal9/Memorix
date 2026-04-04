import React, { useEffect, useState, useCallback } from "react";
import {
  ActivityIndicator, Alert, SafeAreaView, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import { Bookmark } from "lucide-react-native";
import { useTheme } from "../hooks/useTheme";
import { useResponsive } from "../hooks/useResponsive";
import { api } from "../api";

type BookmarkItem = {
  id:        string;
  cardId:    string;
  front:     string;
  back:      string;
  clozeText: string | null;
  cardType:  string;
  deckId:    string;
  deckTitle: string;
  savedAt:   string;
};

export function SavedScreen() {
  const { colors } = useTheme();
  const { typography: t, contentMaxWidth, horizontalPadding } = useResponsive();

  const [items, setItems]     = useState<BookmarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setItems(await api.getBookmarks());
    } catch (e: any) {
      Alert.alert("Failed to load", e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, []);

  async function handleRemove(cardId: string) {
    setRemoving(cardId);
    try {
      await api.unbookmarkCard(cardId);
      setItems((prev) => prev.filter((i) => i.cardId !== cardId));
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    } finally {
      setRemoving(null);
    }
  }

  const hPad = horizontalPadding();
  const maxW  = contentMaxWidth();

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: hPad,
          paddingTop: 20,
          paddingBottom: 32,
          alignSelf: "center",
          width: "100%",
          maxWidth: maxW,
        }}
      >
        {/* Header */}
        <View style={s.headerRow}>
          <Bookmark size={22} color="#F9CA24" fill="#F9CA24" />
          <Text style={[s.headerTitle, { fontSize: t.pageTitle, color: colors.text }]}>
            Saved Cards
          </Text>
          {items.length > 0 && (
            <View style={[s.countBadge, { backgroundColor: colors.bgInput }]}>
              <Text style={[s.countText, { fontSize: t.tiny, color: colors.textMuted }]}>
                {items.length}
              </Text>
            </View>
          )}
        </View>

        {/* Body */}
        {loading ? (
          <ActivityIndicator style={{ marginTop: 60 }} color={colors.accent} />
        ) : items.length === 0 ? (
          <View style={s.emptyState}>
            <Bookmark size={48} color={colors.textMuted} strokeWidth={1.5} />
            <Text style={[s.emptyTitle, { fontSize: t.sectionTitle, color: colors.text }]}>
              No saved cards yet
            </Text>
            <Text style={[s.emptySubtitle, { fontSize: t.body, color: colors.textMuted }]}>
              Swipe down on any card while{"\n"}studying to save it here.
            </Text>
          </View>
        ) : (
          items.map((item) => (
            <View
              key={item.id}
              style={[s.card, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
            >
              {/* Deck label */}
              <Text style={[s.deckLabel, { fontSize: t.tiny, color: "#F9CA24" }]}>
                {item.deckTitle.toUpperCase()}
              </Text>

              {/* Card front */}
              <Text
                style={[s.cardFront, { fontSize: t.body, color: colors.text }]}
                numberOfLines={3}
              >
                {item.cardType === "cloze" && item.clozeText
                  ? item.clozeText.replace(/\{\{blank\}\}/g, "_____")
                  : item.front}
              </Text>

              {/* Divider + back */}
              <View style={[s.divider, { backgroundColor: colors.border }]} />
              <Text
                style={[s.cardBack, { fontSize: t.small, color: colors.textSecondary }]}
                numberOfLines={2}
              >
                {item.back}
              </Text>

              {/* Remove button */}
              <TouchableOpacity
                style={[s.removeBtn, { backgroundColor: colors.bgInput }]}
                onPress={() => handleRemove(item.cardId)}
                disabled={removing === item.cardId}
              >
                <Text style={[s.removeBtnText, { fontSize: t.tiny, color: colors.textSecondary }]}>
                  {removing === item.cardId ? "..." : "✕ Remove"}
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
  },
  headerTitle: {
    fontWeight: "800",
    flex: 1,
  },
  countBadge: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  countText: {
    fontWeight: "700",
  },
  emptyState: {
    alignItems: "center",
    marginTop: 80,
    gap: 12,
  },
  emptyTitle: {
    fontWeight: "700",
    marginTop: 8,
  },
  emptySubtitle: {
    textAlign: "center",
    lineHeight: 22,
    opacity: 0.7,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  deckLabel: {
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 8,
  },
  cardFront: {
    fontWeight: "600",
    lineHeight: 22,
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  cardBack: {
    lineHeight: 20,
    opacity: 0.8,
  },
  removeBtn: {
    alignSelf: "flex-end",
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  removeBtnText: {
    fontWeight: "600",
  },
});
