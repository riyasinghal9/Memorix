import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { api, clearToken } from "../api";
import type { RootStackParamList, TabParamList } from "../App";
import { Settings, Layers, BookOpen, ChevronRight } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, "Deck">, NativeStackScreenProps<RootStackParamList>>;
type Deck = { id: string; title: string; description?: string | null; tierRequired: "FREE" | "STARTER" | "PRO"; isPublicCatalog: boolean; cardCount?: number };

export function DecksScreen({ navigation }: Props) {
  const { typography: t, scale, contentMaxWidth, horizontalPadding, gridColumns } = useResponsive();
  const { colors, isDark } = useTheme();

  const DECK_ACCENT_COLORS = [colors.accent, colors.purple, colors.gradeEasy, colors.gradeGood, colors.warning, colors.gold];
  const [myDecks, setMyDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try { setLoading(true); setMyDecks(await api.myDecks()); } catch (e: any) { Alert.alert("Failed to load decks", e?.message ?? "Unknown error"); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { const u = navigation.addListener("focus", load); return u; }, [navigation]);

  async function logout() { await api.logout().catch(() => {}); await clearToken(); navigation.getParent()?.reset({ index: 0, routes: [{ name: "Login" }] }); }

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();
  const cols = gridColumns(1, 2, 3);

  function renderDeckCard(deck: Deck, idx: number = 0) {
    const count = deck.cardCount || 0;
    const accentColor = DECK_ACCENT_COLORS[idx % DECK_ACCENT_COLORS.length];
    return (
      <TouchableOpacity
        key={deck.id}
        activeOpacity={0.7}
        style={[styles.deckCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
        onPress={() => navigation.navigate("DeckDetail", { deckId: deck.id, title: deck.title })}
        accessibilityLabel={`${deck.title}, ${count} cards`}
        accessibilityRole="button"
      >
        {/* Colored accent strip */}
        <LinearGradient
          colors={[accentColor, accentColor + "60"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.deckAccentStrip}
        />
        <View style={styles.deckMain}>
          <View style={{ flex: 1, marginRight: 16 }}>
            <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text, marginBottom: 6, letterSpacing: -0.2 }} numberOfLines={2}>{deck.title}</Text>
            {deck.description ? (
              <Text style={{ fontSize: t.caption, color: colors.textMuted, lineHeight: 18 }} numberOfLines={2}>{deck.description}</Text>
            ) : null}
          </View>
          <View style={{ alignItems: "center", gap: 8 }}>
            <LinearGradient
              colors={[accentColor + "25", accentColor + "10"]}
              style={styles.deckMeta}
            >
              <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: accentColor }}>{count}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted, fontWeight: "600" }}>cards</Text>
            </LinearGradient>
            <ChevronRight size={16} color={colors.textMuted} />
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  function renderDeckList() {
    if (cols <= 1) return myDecks.map((d, i) => renderDeckCard(d, i));
    const rows: Deck[][] = [];
    for (let i = 0; i < myDecks.length; i += cols) rows.push(myDecks.slice(i, i + cols));
    return rows.map((row, ri) => (
      <View key={ri} style={{ flexDirection: "row", gap: scale(12) }}>
        {row.map((deck, ci) => <View key={deck.id} style={{ flex: 1 }}>{renderDeckCard(deck, ri * cols + ci)}</View>)}
        {row.length < cols && Array.from({ length: cols - row.length }).map((_, i) => <View key={`e-${i}`} style={{ flex: 1 }} />)}
      </View>
    ));
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { paddingHorizontal: hPad, backgroundColor: colors.bg }]}>
        <View>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text, letterSpacing: -0.3 }}>My Decks</Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 4 }}>{myDecks.length} {myDecks.length === 1 ? "deck" : "decks"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <TouchableOpacity style={[styles.headerBtn, { backgroundColor: colors.bgCard, ...colors.cardShadow }]} onPress={() => navigation.navigate("Search")} accessibilityLabel="Search cards" accessibilityRole="button">
            <Text style={{ fontSize: 16 }}>🔍</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.headerBtn, { backgroundColor: colors.bgCard, ...colors.cardShadow }]} onPress={() => navigation.navigate("Settings")} accessibilityLabel="Settings" accessibilityRole="button">
            <Settings size={18} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.logoutButton, { backgroundColor: colors.bgCard, ...colors.cardShadow }]} onPress={logout} accessibilityLabel="Logout" accessibilityRole="button">
            <Text style={{ fontSize: t.small, color: colors.textMuted, fontWeight: "600" }}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingTop: 16, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.accent} />}>
        {loading ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={{ fontSize: t.body, color: colors.textMuted, marginTop: 16 }}>Loading decks...</Text>
          </View>
        ) : myDecks.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.accentLight }]}>
            <View style={{ flex: 1, marginRight: 16 }}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.text, marginBottom: 6 }}>Your library is empty</Text>
              <Text style={{ fontSize: t.caption, color: colors.textSecondary, lineHeight: 20 }}>Add decks from the catalog to start building your study collection.</Text>
              <TouchableOpacity style={{ marginTop: 14, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8, backgroundColor: colors.accent, alignSelf: "flex-start" }} onPress={() => navigation.navigate("Browse" as any)} accessibilityLabel="Browse catalog" accessibilityRole="button">
                <Text style={{ fontSize: t.small, fontWeight: "700", color: colors.textInverse }}>Browse Catalog</Text>
              </TouchableOpacity>
            </View>
            <Layers size={48} color={colors.accent} strokeWidth={1.2} />
          </View>
        ) : renderDeckList()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 20, paddingBottom: 16 },
  headerBtn: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  logoutButton: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
  content: { flex: 1 },
  emptyContainer: { alignItems: "center", justifyContent: "center", paddingVertical: 80 },
  emptyCard: { flexDirection: "row", alignItems: "center", padding: 24, borderRadius: 24, marginTop: 32 },
  deckCard: { borderRadius: 20, marginBottom: 14, padding: 20, paddingLeft: 24, overflow: "hidden" },
  deckAccentStrip: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4, borderTopLeftRadius: 20, borderBottomLeftRadius: 20 },
  deckMain: { flexDirection: "row", alignItems: "center" },
  deckMeta: { alignItems: "center", minWidth: 56, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16 },
});
