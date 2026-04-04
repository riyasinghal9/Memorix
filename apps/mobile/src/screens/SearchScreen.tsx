import React, { useEffect, useState } from "react";
import {
  SafeAreaView, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View, ActivityIndicator,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api } from "../api";
import { ChevronLeft, X, Search } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { RichText } from "../components/RichText";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "Search">;

type SearchResult = {
  id: string;
  front: string;
  back: string;
  cardType: string;
  category: string;
  deckId: string;
  deckTitle: string;
  isDirectMatch?: boolean;
};

/** True when the query looks like a 6-char card ID (e.g. "A7K3Q9") */
function isCardIdQuery(q: string) {
  return /^[A-Z0-9]{6}$/i.test(q.trim());
}

export function SearchScreen({ navigation }: Props) {
  const { typography: t, contentMaxWidth, horizontalPadding } = useResponsive();
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  async function search() {
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);
    try {
      const res = await api.searchCards(query.trim());
      setResults(res);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  // Debounced search
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    const timer = setTimeout(search, 500);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={[s.header, { paddingHorizontal: hPad }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={[s.backBtn, { backgroundColor: colors.bgInput }]}>
          <ChevronLeft size={22} color={colors.text} strokeWidth={2.5} />
        </TouchableOpacity>
        <View style={[s.searchBarContainer, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
          <TextInput
            style={[s.searchBar, { fontSize: t.body, color: colors.text }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search all cards..."
            placeholderTextColor={colors.textMuted}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={search}
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => { setQuery(""); setResults([]); setSearched(false); }} style={s.clearBtn}>
              <X size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Card ID search hint */}
      {isCardIdQuery(query) && (
        <View style={[s.idHint, { paddingHorizontal: hPad }]}>
          <Text style={{ fontSize: t.tiny, color: "#6C63FF", fontWeight: "600" }}>
            # Searching by Card ID
          </Text>
        </View>
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 32 }}
      >
        {loading ? (
          <View style={s.centered}>
            <ActivityIndicator color="#E8646A" />
          </View>
        ) : results.length === 0 && searched ? (
          <View style={s.centered}>
            <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.textMuted }}>No results</Text>
            <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 8 }}>Try a different search term</Text>
          </View>
        ) : results.length === 0 && !searched ? (
          <View style={s.centered}>
            <Search size={40} color={colors.textMuted} strokeWidth={1.5} />
            <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 12 }}>
              Search across all your cards
            </Text>
          </View>
        ) : (
          <>
            <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 12, marginTop: 8 }}>
              {results.length} result{results.length !== 1 ? "s" : ""}
            </Text>
            {results.map((card) => {
              const isExpanded = expandedCard === card.id;
              return (
                <TouchableOpacity
                  key={card.id}
                  style={[s.resultCard, { backgroundColor: colors.bgCard }]}
                  activeOpacity={0.85}
                  onPress={() => setExpandedCard(isExpanded ? null : card.id)}
                >
                  <View style={s.resultHeader}>
                    <View style={{ flex: 1 }}>
                      <RichText style={{ fontSize: t.label, fontWeight: "600", color: colors.text }}>
                        {card.front}
                      </RichText>
                    </View>
                    <View style={s.resultMeta}>
                      <View style={[s.categoryPill, { backgroundColor: card.category === "conceptual" ? "#E8F5E9" : "#E3F2FD" }]}>
                        <Text style={{ fontSize: t.tiny, fontWeight: "600", color: card.category === "conceptual" ? "#2E7D32" : "#1565C0" }}>
                          {card.category === "conceptual" ? "C" : "F"}
                        </Text>
                      </View>
                      <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>{isExpanded ? "▲" : "▼"}</Text>
                    </View>
                  </View>

                  {/* Deck tag + direct match badge */}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <View style={s.deckTag}>
                      <Text style={{ fontSize: t.tiny, color: "#6C63FF", fontWeight: "600" }}>{card.deckTitle}</Text>
                    </View>
                    {card.isDirectMatch && (
                      <View style={s.directMatchBadge}>
                        <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FFF" }}>DIRECT MATCH</Text>
                      </View>
                    )}
                  </View>

                  {/* Expanded: show answer */}
                  {isExpanded && (
                    <View style={s.answerSection}>
                      <View style={[s.answerDivider, { backgroundColor: colors.borderLight }]} />
                      <RichText style={{ fontSize: t.caption, color: colors.textSecondary, lineHeight: 20, marginTop: 8 }}>
                        {card.back}
                      </RichText>
                      <TouchableOpacity
                        style={s.goToDeckBtn}
                        onPress={() => navigation.navigate("DeckDetail", { deckId: card.deckId, title: card.deckTitle })}
                      >
                        <Text style={{ fontSize: t.small, fontWeight: "600", color: "#E8646A" }}>Go to Deck →</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F0EB" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  searchBarContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  searchBar: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: "#1A1A2E",
  },
  clearBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  centered: {
    alignItems: "center",
    paddingTop: 80,
  },
  resultCard: {
    backgroundColor: "#FFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  resultMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginLeft: 8,
  },
  categoryPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  deckTag: {
    marginTop: 6,
    backgroundColor: "rgba(108,99,255,0.08)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  answerSection: {
    marginTop: 8,
  },
  answerDivider: {
    height: 1,
    backgroundColor: "#F0F0F0",
    marginVertical: 4,
  },
  goToDeckBtn: {
    marginTop: 12,
    alignSelf: "flex-end",
  },
  idHint: {
    paddingVertical: 4,
    paddingBottom: 6,
  },
  directMatchBadge: {
    backgroundColor: "#E8646A",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
});
