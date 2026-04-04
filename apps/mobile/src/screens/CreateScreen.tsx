import React, { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View, TouchableOpacity, TextInput, Alert, KeyboardAvoidingView, Platform } from "react-native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../App";
import { api } from "../api";
import { FolderOpen, ChevronDown, Layers, BookOpen } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { FormattingToolbar } from "../components/FormattingToolbar";
import { useTheme } from "../hooks/useTheme";

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, "Create">, NativeStackScreenProps<RootStackParamList>>;
type Flashcard = { id: string; front: string; back: string; category: "factual" | "conceptual" };
type Deck = { id: string; title: string };

export function CreateScreen({ navigation }: Props) {
  const { typography: t, scale, contentMaxWidth, horizontalPadding } = useResponsive();
  const { colors } = useTheme();
  const [activeTab, setActiveTab] = useState<"deck" | "flashcard">("deck");
  const [deckTitle, setDeckTitle] = useState("");
  const [deckDescription, setDeckDescription] = useState("");
  const [flashcards, setFlashcards] = useState<Flashcard[]>([{ id: "1", front: "", back: "", category: "factual" }]);
  const [isCreating, setIsCreating] = useState(false);
  const [activeSelection, setActiveSelection] = useState<Record<string, { front: { start: number; end: number }; back: { start: number; end: number } }>>({});

  const [myDecks, setMyDecks] = useState<Deck[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [showDeckPicker, setShowDeckPicker] = useState(false);

  async function loadMyDecks() {
    try {
      const decks = await api.myDecks();
      setMyDecks(decks);
      if (decks.length > 0 && !selectedDeckId) setSelectedDeckId(decks[0].id);
    } catch { /* keep empty */ }
  }

  useEffect(() => { loadMyDecks(); }, []);
  useEffect(() => { const u = navigation.addListener("focus", loadMyDecks); return u; }, [navigation]);

  async function createDeck() {
    if (!deckTitle.trim()) { Alert.alert("Missing Info", "Please enter a deck title."); return; }
    setIsCreating(true);
    try {
      const newDeck = await api.createDeck(deckTitle, deckDescription);
      Alert.alert("Success!", `"${deckTitle}" created.`, [{
        text: "OK",
        onPress: () => {
          setDeckTitle(""); setDeckDescription("");
          setMyDecks((prev) => [{ id: newDeck.id, title: newDeck.title }, ...prev]);
          setSelectedDeckId(newDeck.id);
        },
      }]);
    } catch (e: any) { Alert.alert("Failed", e?.message ?? "Unknown error"); } finally { setIsCreating(false); }
  }

  function addFlashcard() { setFlashcards([...flashcards, { id: Date.now().toString(), front: "", back: "", category: "factual" }]); }
  function removeFlashcard(id: string) { if (flashcards.length === 1) { Alert.alert("Cannot remove", "You need at least one card."); return; } setFlashcards(flashcards.filter((f) => f.id !== id)); }
  function updateFlashcard(id: string, field: "front" | "back" | "category", value: string) { setFlashcards(flashcards.map((f) => (f.id === id ? { ...f, [field]: value } : f))); }

  async function saveFlashcards() {
    if (!selectedDeckId) { Alert.alert("No Deck", "Create a deck first in the 'New Deck' tab."); return; }
    const valid = flashcards.filter((f) => f.front.trim() && f.back.trim());
    if (valid.length === 0) { Alert.alert("Empty Cards", "Fill in at least one card."); return; }
    setIsCreating(true);
    try {
      for (const fc of valid) await api.addCard(selectedDeckId, fc.front.trim(), fc.back.trim(), fc.category);
      Alert.alert("Saved!", `${valid.length} card(s) added.`, [{ text: "OK", onPress: () => setFlashcards([{ id: "1", front: "", back: "", category: "factual" }]) }]);
    } catch (e: any) { Alert.alert("Failed", e?.message ?? "Unknown error"); } finally { setIsCreating(false); }
  }

  const selectedDeckTitle = myDecks.find((d) => d.id === selectedDeckId)?.title ?? "Select a deck";
  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {/* Header */}
        <View style={[styles.header, { paddingHorizontal: hPad, backgroundColor: colors.bgCard, borderBottomColor: colors.border }]}>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text }}>Create</Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 2 }}>Build your own decks and flashcards</Text>
        </View>

        {/* Tab Switcher */}
        <View style={[styles.tabContainer, { marginHorizontal: hPad, maxWidth: maxW ? maxW - hPad * 2 : undefined, backgroundColor: colors.bgInput }]}>
          {(["deck", "flashcard"] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
            >
              {tab === "deck"
                ? <Layers size={20} color={activeTab === tab ? "#FFF" : colors.textSecondary} style={{ marginBottom: 2 }} />
                : <BookOpen size={20} color={activeTab === tab ? "#FFF" : colors.textSecondary} style={{ marginBottom: 2 }} />}
              <Text style={{ fontSize: t.small, fontWeight: activeTab === tab ? "700" : "500", color: activeTab === tab ? "#FFF" : colors.textSecondary }}>
                {tab === "deck" ? "New Deck" : "Flashcards"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 40 }}>
          {activeTab === "deck" ? (
            <View style={styles.formSection}>
              <View style={[styles.formCard, { backgroundColor: colors.bgCard }]}>
                <Text style={[styles.fieldLabel, { fontSize: t.label, color: colors.text }]}>Deck Title *</Text>
                <TextInput
                  style={[styles.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
                  placeholder="e.g., Anatomy — Upper Limb"
                  placeholderTextColor={colors.textMuted}
                  value={deckTitle}
                  onChangeText={setDeckTitle}
                />

                <Text style={[styles.fieldLabel, { fontSize: t.label, marginTop: 16, color: colors.text }]}>Description</Text>
                <TextInput
                  style={[styles.input, styles.textArea, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
                  placeholder="Optional description..."
                  placeholderTextColor={colors.textMuted}
                  value={deckDescription}
                  onChangeText={setDeckDescription}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, isCreating && styles.btnDisabled]}
                onPress={createDeck}
                disabled={isCreating}
                activeOpacity={0.85}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>{isCreating ? "Creating..." : "Create Deck"}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.formSection}>
              {/* Deck Selector */}
              <View style={{ zIndex: 1000, marginBottom: 16 }}>
                {myDecks.length === 0 ? (
                  <View style={[styles.noDeckBanner, { backgroundColor: colors.bgCard, borderColor: colors.accent + '40' }]}>
                    <FolderOpen size={32} color={colors.accent} style={{ marginBottom: 8 }} />
                    <Text style={{ fontSize: t.body, fontWeight: "600", color: colors.accent }}>No decks yet</Text>
                    <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 4 }}>Create a deck first in the "New Deck" tab.</Text>
                  </View>
                ) : (
                  <View>
                    <Text style={[styles.fieldLabel, { fontSize: t.label, color: colors.text }]}>Target Deck *</Text>
                    <TouchableOpacity style={[styles.selector, { backgroundColor: colors.bgCard, borderColor: colors.borderLight }]} onPress={() => setShowDeckPicker(!showDeckPicker)}>
                      <Text style={{ fontSize: t.body, fontWeight: "500", color: colors.text, flex: 1 }}>{selectedDeckTitle}</Text>
                      <ChevronDown size={14} color={colors.textMuted} />
                    </TouchableOpacity>
                    {showDeckPicker && (
                      <View style={[styles.selectorDropdown, { backgroundColor: colors.bgCard, borderColor: colors.borderLight }]}>
                        <ScrollView nestedScrollEnabled style={{ maxHeight: 180 }}>
                          {myDecks.map((deck) => (
                            <TouchableOpacity
                              key={deck.id}
                              style={[styles.selectorItem, selectedDeckId === deck.id && styles.selectorItemActive]}
                              onPress={() => { setSelectedDeckId(deck.id); setShowDeckPicker(false); }}
                            >
                              <Text style={{ fontSize: t.label, fontWeight: selectedDeckId === deck.id ? "700" : "400", color: selectedDeckId === deck.id ? colors.accent : colors.text }}>{deck.title}</Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      </View>
                    )}
                  </View>
                )}
              </View>

              {/* Flashcard Forms */}
              {flashcards.map((fc, idx) => (
                <View key={fc.id} style={[styles.flashcardCard, { backgroundColor: colors.bgCard }]}>
                  <View style={styles.flashcardHeader}>
                    <View style={styles.flashcardNumberBadge}>
                      <Text style={{ fontSize: t.small, fontWeight: "800", color: "#FFF" }}>{idx + 1}</Text>
                    </View>
                    <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.text, flex: 1 }}>Card {idx + 1}</Text>
                    <TouchableOpacity onPress={() => removeFlashcard(fc.id)}>
                      <Text style={{ fontSize: t.caption, color: "#FF6B6B", fontWeight: "600" }}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                  <FormattingToolbar
                    value={fc.front}
                    onChangeText={(v) => updateFlashcard(fc.id, "front", v)}
                    selection={activeSelection[fc.id]?.front}
                    compact
                  />
                  <TextInput
                    style={[styles.input, styles.cardInput, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
                    placeholder="Front (question)..."
                    placeholderTextColor={colors.textMuted}
                    value={fc.front}
                    onChangeText={(v) => updateFlashcard(fc.id, "front", v)}
                    onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setActiveSelection((prev) => ({ ...prev, [fc.id]: { ...prev[fc.id], front: sel } })); }}
                    multiline
                  />
                  <FormattingToolbar
                    value={fc.back}
                    onChangeText={(v) => updateFlashcard(fc.id, "back", v)}
                    selection={activeSelection[fc.id]?.back}
                    compact
                  />
                  <TextInput
                    style={[styles.input, styles.cardInput, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
                    placeholder="Back (answer)..."
                    placeholderTextColor={colors.textMuted}
                    value={fc.back}
                    onChangeText={(v) => updateFlashcard(fc.id, "back", v)}
                    onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setActiveSelection((prev) => ({ ...prev, [fc.id]: { ...prev[fc.id], back: sel } })); }}
                    multiline
                  />
                  {/* Category Selector */}
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                    <TouchableOpacity
                      style={[styles.categoryBtn, fc.category === "factual" && styles.categoryFactualActive]}
                      onPress={() => updateFlashcard(fc.id, "category", "factual")}
                    >
                      <Text style={{ fontSize: t.tiny, fontWeight: "600", color: fc.category === "factual" ? "#1565C0" : "#AAA" }}>Factual</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.categoryBtn, fc.category === "conceptual" && styles.categoryConceptualActive]}
                      onPress={() => updateFlashcard(fc.id, "category", "conceptual")}
                    >
                      <Text style={{ fontSize: t.tiny, fontWeight: "600", color: fc.category === "conceptual" ? "#2E7D32" : "#AAA" }}>Conceptual</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <TouchableOpacity style={styles.addCardBtn} onPress={addFlashcard}>
                <Text style={{ fontSize: t.label, fontWeight: "700", color: "#FF6B6B" }}>+ Add Another Card</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryBtn, isCreating && styles.btnDisabled]}
                onPress={saveFlashcards}
                disabled={isCreating}
                activeOpacity={0.85}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>{isCreating ? "Saving..." : "Save Flashcards"}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F9FC" },
  header: { paddingTop: 20, paddingBottom: 12, backgroundColor: "#FFF", borderBottomWidth: 1, borderBottomColor: "#ECECF0" },
  tabContainer: { flexDirection: "row", backgroundColor: "#ECECF0", borderRadius: 14, padding: 4, marginTop: 16, marginBottom: 16, alignSelf: "center", width: "100%" },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderRadius: 12 },
  tabActive: { backgroundColor: "#FF6B6B", shadowColor: "#FF6B6B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 3 },
  formSection: { paddingTop: 4 },
  formCard: { backgroundColor: "#FFF", borderRadius: 16, padding: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  fieldLabel: { fontWeight: "600", color: "#1A1A2E", marginBottom: 8 },
  input: { backgroundColor: "#F5F6FA", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: "#ECECF0", color: "#333" },
  textArea: { minHeight: 90, paddingTop: 14 },
  cardInput: { marginBottom: 10, minHeight: 60, paddingTop: 14 },
  primaryBtn: { backgroundColor: "#FF6B6B", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 20, shadowColor: "#FF6B6B", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 6, elevation: 4 },
  btnDisabled: { backgroundColor: "#FFB5B5", shadowOpacity: 0 },
  selector: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFF", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: "#ECECF0" },
  selectorDropdown: { position: "absolute", top: 66, left: 0, right: 0, backgroundColor: "#FFF", borderRadius: 12, borderWidth: 1, borderColor: "#ECECF0", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 6, zIndex: 1001 },
  selectorItem: { paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: "#F5F5F5" },
  selectorItemActive: { backgroundColor: "#FFF5F5" },
  noDeckBanner: { backgroundColor: "#FFF", borderRadius: 16, padding: 24, alignItems: "center", borderWidth: 1, borderColor: "#FFD5D5" },
  flashcardCard: { backgroundColor: "#FFF", borderRadius: 16, padding: 16, marginBottom: 14, shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  flashcardHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  flashcardNumberBadge: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#FF6B6B", alignItems: "center", justifyContent: "center" },
  addCardBtn: { borderWidth: 2, borderColor: "#FF6B6B", borderStyle: "dashed", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 4 },
  categoryBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center", backgroundColor: "#F5F6FA", borderWidth: 1.5, borderColor: "#ECECF0" },
  categoryFactualActive: { backgroundColor: "#E3F2FD", borderColor: "#1565C0" },
  categoryConceptualActive: { backgroundColor: "#E8F5E9", borderColor: "#2E7D32" },
});
