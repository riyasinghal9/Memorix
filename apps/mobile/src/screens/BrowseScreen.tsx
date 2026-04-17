import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, TouchableOpacity, Alert, TextInput, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../App";
import { MenuModal } from "../components/MenuModal";
import { api } from "../api";
import Svg, { Circle } from "react-native-svg";
import { Menu } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";
import { COURSES_WITH_ALL } from "../constants";

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, "Browse">, NativeStackScreenProps<RootStackParamList>>;
type Deck = { id: string; title: string; description?: string | null; tierRequired: "FREE" | "STARTER" | "PRO"; isPublicCatalog: boolean; cardCount?: number };

const courses = COURSES_WITH_ALL;

function StreakCircle({ current, total, size, fontSize }: { current: number; total: number; size: number; fontSize: number }) {
  const { colors } = useTheme();
  const sw = 3.5;
  const r = (size - sw) / 2;
  const circ = r * 2 * Math.PI;
  const progress = Math.min(current / Math.max(total, 1), 1) * circ;
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={sw} fill="transparent" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.accent} strokeWidth={sw} fill="transparent" strokeDasharray={`${progress} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <Text style={{ fontSize: fontSize * 1.2, fontWeight: "800", color: colors.accent }}>{current}</Text>
        <Text style={{ fontSize: fontSize * 0.6, fontWeight: "600", color: colors.textMuted, marginTop: -2 }}>day</Text>
      </View>
    </View>
  );
}

export function BrowseScreen({ navigation }: Props) {
  const { typography: t, scale, contentMaxWidth, horizontalPadding, gridColumns } = useResponsive();
  const { colors } = useTheme();

  const [decks, setDecks] = useState<Deck[]>([]);
  const [selectedCourse, setSelectedCourse] = useState(courses[0]);
  const [showMenu, setShowMenu] = useState(false);
  const [showCourseDropdown, setShowCourseDropdown] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [streakData, setStreakData] = useState({ currentStreak: 0, totalDays: 7 });
  const [addingDeck, setAddingDeck] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function loadStreakData() {
    try { const d = await api.getStreak(); setStreakData({ currentStreak: d.currentStreak || 0, totalDays: d.totalDays || 7 }); } catch { /* defaults */ }
  }

  async function loadDecks() {
    try { setLoading(true); setLoadError(false); setDecks(await api.catalogDecks()); } catch { setDecks([]); setLoadError(true); } finally { setLoading(false); }
  }

  useEffect(() => { loadStreakData(); loadDecks(); }, []);
  useEffect(() => { const u = navigation.addListener("focus", () => { loadStreakData(); loadDecks(); }); return u; }, [navigation]);

  const filtered = decks.filter((d) => d.title.toLowerCase().includes(searchQuery.toLowerCase()) && (selectedCourse === "All Courses" || d.title.toLowerCase().includes(selectedCourse.toLowerCase())));

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();
  const cols = gridColumns(1, 2, 2);

  function renderDeckCard(deck: Deck) {
    const tierColor = { FREE: colors.success, STARTER: colors.purple, PRO: colors.accent }[deck.tierRequired] || colors.textMuted;
    const count = deck.cardCount ?? 0;
    return (
      <TouchableOpacity
        key={deck.id}
        activeOpacity={0.88}
        style={[styles.deckCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}
        onPress={() => navigation.navigate("DeckDetail", { deckId: deck.id, title: deck.title })}
        accessibilityLabel={`${deck.title}, ${count} cards`}
        accessibilityRole="button"
      >
        <View style={[styles.deckAccent, { backgroundColor: tierColor }]} />
        <View style={{ padding: 16, flex: 1 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
            <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text, flex: 1, marginRight: 8 }} numberOfLines={2}>{deck.title}</Text>
            <View style={[styles.tierBadge, { backgroundColor: tierColor + "18" }]}>
              <Text style={{ fontSize: t.tiny, fontWeight: "700", color: tierColor }}>{deck.tierRequired}</Text>
            </View>
          </View>
          {deck.description ? (
            <Text style={{ fontSize: t.caption, color: colors.textMuted, lineHeight: 18, marginBottom: 12 }} numberOfLines={2}>{deck.description}</Text>
          ) : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <View style={[styles.cardCountBadge, { backgroundColor: colors.bgInput }]}>
              <Text style={{ fontSize: t.small, fontWeight: "700", color: colors.textSecondary }}>{count.toLocaleString()} cards</Text>
            </View>
            <Text style={{ fontSize: t.caption, fontWeight: "700", color: colors.accent }}>View →</Text>
          </View>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[styles.addToDeckBtn, { backgroundColor: colors.accent }, addingDeck === deck.id && { opacity: 0.6 }]}
            disabled={addingDeck === deck.id}
            accessibilityLabel={`Add ${deck.title} to my decks`}
            accessibilityRole="button"
            onPress={async () => {
              setAddingDeck(deck.id);
              try {
                await api.cloneDeck(deck.id);
                Alert.alert("Added!", `"${deck.title}" has been added to your decks.`);
              } catch (err: any) {
                Alert.alert("Info", err?.message ?? "Could not add deck.");
              } finally { setAddingDeck(null); }
            }}
          >
            <Text style={{ fontSize: t.small, fontWeight: "700", color: colors.textInverse }}>{addingDeck === deck.id ? "Adding..." : "+ Add to My Decks"}</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  }

  function renderDeckList() {
    if (cols <= 1) return filtered.map(renderDeckCard);
    const rows: Deck[][] = [];
    for (let i = 0; i < filtered.length; i += cols) rows.push(filtered.slice(i, i + cols));
    return rows.map((row, ri) => (
      <View key={ri} style={{ flexDirection: "row", gap: scale(12) }}>
        {row.map((d) => <View key={d.id} style={{ flex: 1 }}>{renderDeckCard(d)}</View>)}
        {row.length < cols && Array.from({ length: cols - row.length }).map((_, i) => <View key={`e-${i}`} style={{ flex: 1 }} />)}
      </View>
    ));
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={[styles.header, { paddingHorizontal: hPad, backgroundColor: colors.bg }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => setShowMenu(true)} style={{ marginRight: 12 }} accessibilityLabel="Open menu" accessibilityRole="button">
            <Menu size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={{ fontSize: t.logoText, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 }}>Memorix</Text>
        </View>
        <StreakCircle current={streakData.currentStreak} total={streakData.totalDays} size={44} fontSize={t.small} />
      </View>

      {/* Course Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: hPad, paddingVertical: 12, gap: 8 }} style={{ flexGrow: 0 }}>
        {courses.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.coursePill, { backgroundColor: colors.bgInput }, selectedCourse === c && { backgroundColor: colors.accent }]}
            onPress={() => setSelectedCourse(c)}
            accessibilityLabel={`Filter by ${c}`}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedCourse === c }}
          >
            <Text style={{ fontSize: t.small, fontWeight: selectedCourse === c ? "700" : "500", color: selectedCourse === c ? colors.textInverse : colors.textSecondary }}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Search */}
      <View style={{ paddingHorizontal: hPad, marginBottom: 8 }}>
        <View style={[styles.searchBar, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
          <Text style={{ fontSize: t.label, marginRight: 8, color: colors.textMuted }}>Search</Text>
          <TextInput style={{ flex: 1, fontSize: t.label, color: colors.text, paddingVertical: 0 }} placeholder="Search decks..." placeholderTextColor={colors.textMuted} value={searchQuery} onChangeText={setSearchQuery} accessibilityLabel="Search decks" />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")} accessibilityLabel="Clear search" accessibilityRole="button"><Text style={{ fontSize: t.label, color: colors.textMuted, fontWeight: "700" }}>X</Text></TouchableOpacity>
          )}
        </View>
      </View>

      {/* Deck Count */}
      <View style={{ paddingHorizontal: hPad, marginBottom: 4 }}>
        <Text style={{ fontSize: t.caption, color: colors.textMuted }}>{filtered.length} {filtered.length === 1 ? "deck" : "decks"} available</Text>
      </View>

      {/* List */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingTop: 8, paddingBottom: 120 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await loadDecks(); setRefreshing(false); }} tintColor={colors.accent} />}>
        {loading ? (
          <View style={styles.emptyContainer}><ActivityIndicator size="large" color={colors.accent} /><Text style={{ fontSize: t.body, color: colors.textMuted, marginTop: 16 }}>Loading catalog...</Text></View>
        ) : loadError ? (
          <View style={styles.emptyContainer}>
            <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.textMuted, marginBottom: 8 }}>Couldn't load decks</Text>
            <TouchableOpacity onPress={loadDecks} style={{ paddingVertical: 10, paddingHorizontal: 24, borderRadius: 10, backgroundColor: colors.accent }} accessibilityLabel="Retry loading decks" accessibilityRole="button">
              <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : filtered.length === 0 ? (
          <View style={{ paddingVertical: 40, alignItems: "center" }}>
            <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text, marginBottom: 6 }}>No matches</Text>
            <Text style={{ fontSize: t.body, color: colors.textMuted }}>Try adjusting your search or filter</Text>
          </View>
        ) : renderDeckList()}
      </ScrollView>

      <MenuModal visible={showMenu} onClose={() => setShowMenu(false)} onLogout={() => { (navigation as any).reset({ index: 0, routes: [{ name: "Login" }] }); }} selectedCourse={selectedCourse} onCourseChange={setSelectedCourse} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14 },
  headerLeft: { flexDirection: "row", alignItems: "center" },
  coursePill: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  searchBar: { flexDirection: "row", alignItems: "center", borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  emptyContainer: { alignItems: "center", justifyContent: "center", paddingVertical: 60 },
  deckCard: { borderRadius: 20, marginBottom: 14, overflow: "hidden", flexDirection: "row" },
  deckAccent: { width: 5 },
  tierBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  cardCountBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  addToDeckBtn: { borderRadius: 10, paddingVertical: 10, alignItems: "center" },
});
