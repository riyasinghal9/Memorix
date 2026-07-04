import React, { useEffect, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Platform,
  ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api } from "../api";
import { ChevronLeft, Play, Edit3, Share2 } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useResponsive } from "../hooks/useResponsive";
import { usePreventScreenshots } from "../hooks/usePreventScreenshots";
import { useTheme } from "../hooks/useTheme";
import { MemoryGraphSection } from "../components/deck/MemoryGraphSection";
import { CardListSection } from "../components/deck/CardListSection";
import { AddCardSection } from "../components/deck/AddCardSection";
import { ShareSection } from "../components/deck/ShareSection";
import { CommentsSection } from "../components/deck/CommentsSection";
import { TagsSection } from "../components/deck/TagsSection";
import type { Card, DeckStats } from "../components/deck/DeckTypes";

type Props = NativeStackScreenProps<RootStackParamList, "DeckDetail">;

export function DeckDetailScreen({ route, navigation }: Props) {
  const { deckId, title } = route.params ?? ({} as any);
  const { typography: t, contentMaxWidth, horizontalPadding, chartWidth } = useResponsive();
  const { colors } = useTheme();

  if (!deckId) {
    navigation.goBack();
    return null;
  }

  const [cards, setCards]           = useState<Card[]>([]);
  const [isOwner, setIsOwner]       = useState(false);
  const [loading, setLoading]       = useState(true);
  const [deckStats, setDeckStats]   = useState<DeckStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  usePreventScreenshots();

  // ── Data loaders ──

  async function loadCards() {
    try {
      setLoading(true);
      setCards(await api.deckCards(deckId));
    } catch (e: any) {
      Alert.alert("Failed to load cards", e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  async function loadStats() {
    try {
      setStatsLoading(true);
      setDeckStats(await api.getDeckStats(deckId));
    } catch {
      // Stats are optional — silently skip
    } finally {
      setStatsLoading(false);
    }
  }

  async function checkOwnership() {
    try {
      const myDecks = await api.myDecks();
      setIsOwner(myDecks.some((d: any) => d.id === deckId));
    } catch {
      setIsOwner(false);
    }
  }

  function handleRefresh() {
    loadCards();
    loadStats();
  }

  useEffect(() => {
    loadCards();
    loadStats();
    checkOwnership();
  }, [deckId]);

  // ── Deck-level actions ──

  function confirmDeleteDeck() {
    Alert.alert(
      "Delete Deck",
      `This will permanently delete "${title}" and all its cards. Are you sure?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: handleDeleteDeck },
      ]
    );
  }

  async function handleDeleteDeck() {
    try {
      await api.deleteDeck(deckId);
      navigation.goBack();
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    }
  }

  const hPad = horizontalPadding();
  const maxW  = contentMaxWidth();
  const cw    = chartWidth(56);

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={80}
      >
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: hPad,
            alignSelf: "center",
            width: "100%",
            maxWidth: maxW,
            paddingBottom: 32,
          }}
        >
          {/* ── Hero ── */}
          <View style={[s.hero, { backgroundColor: colors.accent }]}>
            <View style={s.heroOverlay}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={s.heroBackBtn} accessibilityLabel="Go back" accessibilityRole="button">
                <ChevronLeft size={22} color={colors.textInverse} strokeWidth={2.5} />
              </TouchableOpacity>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.textInverse, letterSpacing: -0.5 }} numberOfLines={2}>{title}</Text>
              <View style={s.heroStats}>
                <View style={s.heroStat}>
                  <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.textInverse }}>
                    {cards.length}
                  </Text>
                  <Text style={{ fontSize: t.tiny, color: colors.textInverse, opacity: 0.8, marginTop: 1 }}>Cards</Text>
                </View>
                <View style={s.heroDivider} />
                <View style={s.heroStat}>
                  <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: colors.textInverse }}>
                    {isOwner ? "Owner" : "Shared"}
                  </Text>
                  <Text style={{ fontSize: t.tiny, color: colors.textInverse, opacity: 0.8, marginTop: 1 }}>Access</Text>
                </View>
              </View>
            </View>
          </View>

          {/* ── Action buttons ── */}
          <View style={s.actionRow}>
            <TouchableOpacity
              style={[s.actionBtn, { overflow: "hidden" }]}
              onPress={() => navigation.navigate("Study", { deckId, title })}
              accessibilityLabel="Study this deck"
              accessibilityRole="button"
            >
              <LinearGradient
                colors={[colors.accent, colors.accentGradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, paddingHorizontal: 16, borderRadius: 14 }}
              >
                <Play size={14} color={colors.textInverse} fill={colors.textInverse} style={{ marginRight: 6 }} />
                <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.textInverse }}>Study</Text>
              </LinearGradient>
            </TouchableOpacity>
            {isOwner && (
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: colors.success + "12", borderWidth: 0 }]}
                onPress={() => navigation.navigate("EditDeck", { deckId })}
                accessibilityLabel="Edit deck"
                accessibilityRole="button"
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 12, paddingHorizontal: 16 }}>
                  <Edit3 size={14} color={colors.success} style={{ marginRight: 6 }} />
                  <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.success }}>Edit</Text>
                </View>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[s.actionBtn, { backgroundColor: colors.purple + "12" }]}
              onPress={handleRefresh}
              accessibilityLabel="Refresh deck"
              accessibilityRole="button"
            >
              <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.purple }}>Refresh</Text>
            </TouchableOpacity>
            {isOwner && (
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: "transparent", borderRadius: 4 }]}
                onPress={confirmDeleteDeck}
                accessibilityLabel="Delete deck"
                accessibilityRole="button"
              >
                <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.danger }}>Delete</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Tags ── */}
          <View style={[s.sectionBox, { borderLeftColor: colors.gradeEasy }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 14 }}>
              Tags
            </Text>
            <TagsSection deckId={deckId} isOwner={isOwner} />
          </View>

          {/* ── Memory Graph ── */}
          <View style={[s.sectionBox, { borderLeftColor: colors.accent }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 14 }}>
              Memory Graph
            </Text>
            <MemoryGraphSection stats={deckStats} loading={statsLoading} chartWidth={cw} />
          </View>

          {/* ── Card List ── */}
          <View style={[s.sectionBox, { borderLeftColor: colors.purple }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 14 }}>
              Flashcards
            </Text>
            <CardListSection
              cards={cards}
              loading={loading}
              isOwner={isOwner}
              onRefresh={handleRefresh}
            />
          </View>

          {/* ── Add Card (owner only) ── */}
          {isOwner && (
            <View style={[s.sectionBox, { borderLeftColor: colors.gradeGood }]}>
              <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 14 }}>
                Add New Card
              </Text>
              <AddCardSection deckId={deckId} onCardAdded={handleRefresh} />
            </View>
          )}

          {/* ── Share Deck (owner only) ── */}
          {isOwner && (
            <View style={[s.sectionBox, { borderLeftColor: colors.warning }]}>
              <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 14 }}>
                Share Deck
              </Text>
              <ShareSection deckId={deckId} />
            </View>
          )}

          {/* ── Comments ── */}
          <View style={[s.sectionBox, { borderLeftColor: colors.gold }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 14 }}>
              Comments
            </Text>
            <CommentsSection deckId={deckId} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    borderRadius: 24,
    overflow: "hidden",
    marginTop: 16,
  },
  heroOverlay: {
    padding: 28,
    paddingBottom: 24,
  },
  heroBackBtn: {
    alignSelf: "flex-start",
    marginBottom: 12,
    padding: 4,
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroStats: {
    flexDirection: "row",
    marginTop: 20,
    alignItems: "center",
  },
  heroStat: {
    alignItems: "center",
  },
  heroDivider: {
    width: 1,
    height: 32,
    backgroundColor: "rgba(255,255,255,0.25)",
    marginHorizontal: 28,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 18,
  },
  actionBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  sectionBox: {
    borderLeftWidth: 3,
    paddingLeft: 18,
    paddingVertical: 18,
    marginTop: 28,
  },
});
