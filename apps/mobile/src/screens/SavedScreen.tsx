import React, { useEffect, useState, useCallback } from "react";
import {
  ActivityIndicator, Alert, ScrollView,
  StyleSheet, Text, TouchableOpacity, View, RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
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
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      setItems(await api.getBookmarks());
    } catch (e: any) {
      Alert.alert("Failed to load", e?.message ?? "Unknown error");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, []);

  const navigation = useNavigation();
  useEffect(() => { const u = navigation.addListener("focus", () => load(true)); return u; }, [navigation, load]);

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
          paddingBottom: 120,
          alignSelf: "center",
          width: "100%",
          maxWidth: maxW,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); try { await load(true); } finally { setRefreshing(false); } }} tintColor={colors.accent} />}
      >
        {/* Header */}
        <View style={s.headerRow}>
          <Bookmark size={22} color={colors.gold} fill={colors.gold} />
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
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 6 }}>
              Nothing saved yet
            </Text>
            <Text style={{ fontSize: t.body, color: colors.textMuted, lineHeight: t.body * 1.5 }}>
              Swipe down on a card while studying to bookmark it for later review.
            </Text>
          </View>
        ) : (
          items.map((item) => (
            <View
              key={item.id}
              style={[s.card, { backgroundColor: colors.bgCard, ...colors.cardShadow, borderLeftWidth: 3, borderLeftColor: colors.gold }]}
            >
              {/* Deck label */}
              <Text style={[s.deckLabel, { fontSize: t.tiny, color: colors.gold }]}>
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
                accessibilityLabel="Remove bookmark"
                accessibilityRole="button"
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
    paddingTop: 48,
    paddingHorizontal: 8,
  },
  card: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  deckLabel: {
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 8,
  },
  cardFront: {
    fontWeight: "600",
  },
  divider: {
    height: 1,
    marginVertical: 10,
  },
  cardBack: {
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
