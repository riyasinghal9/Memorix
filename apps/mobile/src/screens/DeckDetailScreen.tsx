import React, { useEffect, useState } from "react";
import {
  Alert, KeyboardAvoidingView, Platform,
  SafeAreaView, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api } from "../api";
import { ChevronLeft } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { usePreventScreenshots } from "../hooks/usePreventScreenshots";
import { useTheme } from "../hooks/useTheme";
import { MemoryGraphSection } from "../components/deck/MemoryGraphSection";
import { CardListSection } from "../components/deck/CardListSection";
import { AddCardSection } from "../components/deck/AddCardSection";
import { ShareSection } from "../components/deck/ShareSection";
import type { Card, DeckStats } from "../components/deck/DeckTypes";

type Props = NativeStackScreenProps<RootStackParamList, "DeckDetail">;

export function DeckDetailScreen({ route, navigation }: Props) {
  const { deckId, title } = route.params;
  const { typography: t, contentMaxWidth, horizontalPadding, chartWidth } = useResponsive();
  const { colors } = useTheme();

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
          <View style={s.hero}>
            <View style={s.heroOverlay}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={s.heroBackBtn}>
                <ChevronLeft size={22} color="#FFF" strokeWidth={2.5} />
              </TouchableOpacity>
              <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: "#FFF" }}>{title}</Text>
              <View style={s.heroStats}>
                <View style={s.heroStat}>
                  <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: "#FFF" }}>
                    {cards.length}
                  </Text>
                  <Text style={{ fontSize: t.tiny, color: "rgba(255,255,255,0.8)", marginTop: 1 }}>Cards</Text>
                </View>
                <View style={s.heroDivider} />
                <View style={s.heroStat}>
                  <Text style={{ fontSize: t.cardQuestion, fontWeight: "800", color: "#FFF" }}>
                    {isOwner ? "Owner" : "Shared"}
                  </Text>
                  <Text style={{ fontSize: t.tiny, color: "rgba(255,255,255,0.8)", marginTop: 1 }}>Access</Text>
                </View>
              </View>
            </View>
          </View>

          {/* ── Action buttons ── */}
          <View style={s.actionRow}>
            <TouchableOpacity
              style={[s.actionBtn, s.studyBtn]}
              onPress={() => navigation.navigate("Study", { deckId, title })}
            >
              <Text style={{ fontSize: t.caption, fontWeight: "700", color: "#FFF" }}>Study</Text>
            </TouchableOpacity>
            {isOwner && (
              <TouchableOpacity
                style={[s.actionBtn, s.editBtn]}
                onPress={() => navigation.navigate("EditDeck", { deckId })}
              >
                <Text style={{ fontSize: t.caption, fontWeight: "700", color: "#FFF" }}>Edit</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[s.actionBtn, { backgroundColor: colors.bgCard, borderWidth: 1, borderColor: colors.border }]}
              onPress={handleRefresh}
            >
              <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.textSecondary }}>Refresh</Text>
            </TouchableOpacity>
            {isOwner && (
              <TouchableOpacity
                style={[s.actionBtn, { backgroundColor: "#FF4757" }]}
                onPress={confirmDeleteDeck}
              >
                <Text style={{ fontSize: t.caption, fontWeight: "700", color: "#FFF" }}>Delete</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Memory Graph ── */}
          <View style={[s.sectionBox, { backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 14 }}>
              Memory Graph
            </Text>
            <MemoryGraphSection stats={deckStats} loading={statsLoading} chartWidth={cw} />
          </View>

          {/* ── Card List ── */}
          <View style={[s.sectionBox, { backgroundColor: colors.bgCard }]}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 14 }}>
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
            <View style={[s.sectionBox, { backgroundColor: colors.bgCard }]}>
              <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 14 }}>
                Add New Card
              </Text>
              <AddCardSection deckId={deckId} onCardAdded={handleRefresh} />
            </View>
          )}

          {/* ── Share Deck (owner only) ── */}
          {isOwner && (
            <View style={[s.sectionBox, { backgroundColor: colors.bgCard }]}>
              <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 14 }}>
                Share Deck
              </Text>
              <ShareSection deckId={deckId} />
            </View>
          )}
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
    borderRadius: 20,
    overflow: "hidden",
    marginTop: 16,
    backgroundColor: "#FF6B6B",
  },
  heroOverlay: {
    padding: 24,
    paddingBottom: 20,
  },
  heroBackBtn: {
    alignSelf: "flex-start",
    marginBottom: 10,
    padding: 2,
  },
  heroStats: {
    flexDirection: "row",
    marginTop: 16,
    alignItems: "center",
  },
  heroStat: {
    alignItems: "center",
  },
  heroDivider: {
    width: 1,
    height: 32,
    backgroundColor: "rgba(255,255,255,0.3)",
    marginHorizontal: 24,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  actionBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  studyBtn: {
    backgroundColor: "#FF6B6B",
  },
  editBtn: {
    backgroundColor: "#00B894",
  },
  sectionBox: {
    borderRadius: 16,
    padding: 18,
    marginTop: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
});
