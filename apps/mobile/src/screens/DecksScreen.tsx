import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { api, clearToken } from "../api";
import type { RootStackParamList, TabParamList } from "../App";
import { Settings, Layers } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, "Deck">, NativeStackScreenProps<RootStackParamList>>;
type Deck = { id: string; title: string; description?: string | null; tierRequired: "FREE" | "STARTER" | "PRO"; isPublicCatalog: boolean; cardCount?: number };

export function DecksScreen({ navigation }: Props) {
  const { typography: t, scale, contentMaxWidth, horizontalPadding, gridColumns } = useResponsive();
  const { colors } = useTheme();
  const [myDecks, setMyDecks] = useState<Deck[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try { setLoading(true); setMyDecks(await api.myDecks()); } catch (e: any) { Alert.alert("Failed to load decks", e?.message ?? "Unknown error"); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { const u = navigation.addListener("focus", load); return u; }, [navigation]);

  async function logout() { await clearToken(); navigation.getParent()?.reset({ index: 0, routes: [{ name: "Login" }] }); }

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();
  const cols = gridColumns(1, 2, 3);

  function renderDeckCard(deck: Deck) {
    const count = deck.cardCount || 0;
    return (
      <TouchableOpacity
        key={deck.id}
        activeOpacity={0.7}
        style={[styles.deckCard, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
        onPress={() => navigation.navigate("DeckDetail", { deckId: deck.id, title: deck.title })}
      >
        <View style={styles.deckMain}>
          <View style={{ flex: 1, marginRight: 16 }}>
            <Text style={{ fontSize: t.heading, fontWeight: "600", color: colors.text, marginBottom: 3 }} numberOfLines={2}>{deck.title}</Text>
            {deck.description ? (
              <Text style={{ fontSize: t.caption, color: colors.textMuted, lineHeight: 18 }} numberOfLines={2}>{deck.description}</Text>
            ) : null}
          </View>
          <View style={styles.deckMeta}>
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text }}>{count}</Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>cards</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  function renderDeckList() {
    if (cols <= 1) return myDecks.map((d) => renderDeckCard(d));
    const rows: Deck[][] = [];
    for (let i = 0; i < myDecks.length; i += cols) rows.push(myDecks.slice(i, i + cols));
    return rows.map((row, ri) => (
      <View key={ri} style={{ flexDirection: "row", gap: scale(12) }}>
        {row.map((deck) => <View key={deck.id} style={{ flex: 1 }}>{renderDeckCard(deck)}</View>)}
        {row.length < cols && Array.from({ length: cols - row.length }).map((_, i) => <View key={`e-${i}`} style={{ flex: 1 }} />)}
      </View>
    ));
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { paddingHorizontal: hPad, backgroundColor: colors.bgCard, borderBottomColor: colors.border }]}>
        <View>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text }}>My Decks</Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 2 }}>{myDecks.length} {myDecks.length === 1 ? "deck" : "decks"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: colors.bgInput }} onPress={() => navigation.navigate("Search")}>
            <Text style={{ fontSize: t.small, color: colors.textSecondary, fontWeight: "600" }}>Search</Text>
          </TouchableOpacity>
          <TouchableOpacity style={{ padding: 6, borderRadius: 16, backgroundColor: colors.bgInput }} onPress={() => navigation.navigate("Settings")}>
            <Settings size={18} color={colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.logoutButton, { backgroundColor: colors.bgInput }]} onPress={logout}>
            <Text style={{ fontSize: t.small, color: colors.textMuted, fontWeight: "600" }}>Logout</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingTop: 16, paddingBottom: 32 }}>
        {loading ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="large" color="#FF6B6B" />
            <Text style={{ fontSize: t.body, color: colors.textMuted, marginTop: 16 }}>Loading decks...</Text>
          </View>
        ) : myDecks.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.bgInput }]}>
              <Layers size={36} color={colors.textMuted} />
            </View>
            <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.text, marginBottom: 8, marginTop: 16 }}>No Decks Yet</Text>
            <Text style={{ fontSize: t.label, color: colors.textMuted, textAlign: "center", lineHeight: 22, paddingHorizontal: 32 }}>Browse the catalog or create your own deck to start learning!</Text>
            <TouchableOpacity style={styles.emptyButton} onPress={() => navigation.navigate("Browse" as any)}>
              <Text style={{ fontSize: t.body, fontWeight: "600", color: "#FFF" }}>Browse Catalog</Text>
            </TouchableOpacity>
          </View>
        ) : renderDeckList()}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingTop: 20, paddingBottom: 16, borderBottomWidth: 1 },
  logoutButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  content: { flex: 1 },
  emptyContainer: { alignItems: "center", justifyContent: "center", paddingVertical: 80 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  emptyButton: { marginTop: 24, backgroundColor: "#FF6B6B", paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12 },
  deckCard: { borderRadius: 14, marginBottom: 10, padding: 18, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1, borderWidth: 1 },
  deckMain: { flexDirection: "row", alignItems: "center" },
  deckMeta: { alignItems: "center", minWidth: 44 },
});
