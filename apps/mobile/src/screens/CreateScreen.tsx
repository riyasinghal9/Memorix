import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View, TouchableOpacity, TextInput, Alert, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, TabParamList } from "../App";
import { api } from "../api";
import { FolderOpen, ChevronDown, Layers, BookOpen } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { FormattingToolbar } from "../components/FormattingToolbar";
import { useTheme } from "../hooks/useTheme";
import { useSopConfiguration } from "../hooks/useSopConfiguration";
import { checkSopGuidelines } from "@flashcards/shared";

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, "Create">, NativeStackScreenProps<RootStackParamList>>;
type Flashcard = { id: string; front: string; back: string; category: "factual" | "conceptual" };
type Deck = { id: string; title: string };

export function CreateScreen({ navigation }: Props) {
  const { typography: t, scale, contentMaxWidth, horizontalPadding } = useResponsive();
  const { colors } = useTheme();
  const { settings: sopSettings, shouldEnforce: enforceSop } = useSopConfiguration();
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
    const writingWarnings = enforceSop
      ? valid.flatMap((fc) => checkSopGuidelines(fc.front, fc.back, "", sopSettings))
      : [];
    if (writingWarnings.length > 0) {
      Alert.alert("Writing Check", [...new Set(writingWarnings)].join("\n"));
      return;
    }
    setIsCreating(true);
    try {
      const results = await Promise.allSettled(
        valid.map((fc) => api.addCard(selectedDeckId, fc.front.trim(), fc.back.trim(), fc.category))
      );
      const successCount = results.filter((r) => r.status === "fulfilled").length;
      const failCount = results.filter((r) => r.status === "rejected").length;
      if (failCount > 0) {
        Alert.alert("Partial Save", `${successCount} card(s) saved, ${failCount} failed.`);
      } else {
        Alert.alert("Saved!", `${successCount} card(s) added.`, [{ text: "OK", onPress: () => setFlashcards([{ id: "1", front: "", back: "", category: "factual" }]) }]);
      }
    } catch (e: any) { Alert.alert("Failed", e?.message ?? "Unknown error"); } finally { setIsCreating(false); }
  }

  const selectedDeckTitle = myDecks.find((d) => d.id === selectedDeckId)?.title ?? "Select a deck";
  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {/* Header */}
        <View style={[styles.header, { paddingHorizontal: hPad, backgroundColor: colors.bg }]}>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text }}>Create</Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 2 }}>Build your own decks and flashcards</Text>
        </View>

        {/* Tab Switcher */}
        <View style={[styles.tabContainer, { marginHorizontal: hPad, maxWidth: maxW ? maxW - hPad * 2 : undefined, backgroundColor: colors.bgInput }]}>
          {(["deck", "flashcard"] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && [styles.tabActive, { backgroundColor: colors.accent, shadowColor: colors.accent }]]}
              onPress={() => setActiveTab(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === tab }}
              accessibilityLabel={tab === "deck" ? "New Deck tab" : "Flashcards tab"}
            >
              {tab === "deck"
                ? <Layers size={20} color={activeTab === tab ? colors.textInverse : colors.textSecondary} style={{ marginBottom: 2 }} />
                : <BookOpen size={20} color={activeTab === tab ? colors.textInverse : colors.textSecondary} style={{ marginBottom: 2 }} />}
              <Text style={{ fontSize: t.small, fontWeight: activeTab === tab ? "700" : "500", color: activeTab === tab ? colors.textInverse : colors.textSecondary }}>
                {tab === "deck" ? "New Deck" : "Flashcards"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 120 }}>
          {activeTab === "deck" ? (
            <View style={styles.formSection}>
              <View style={[styles.formCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                <Text style={[styles.fieldLabel, { fontSize: t.label, color: colors.text }]}>Deck Title *</Text>
                <TextInput
                  style={[styles.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
                  placeholder="e.g., Anatomy — Upper Limb"
                  placeholderTextColor={colors.textMuted}
                  value={deckTitle}
                  onChangeText={setDeckTitle}
                  accessibilityLabel="Deck title"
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
                  accessibilityLabel="Deck description"
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.purple, shadowColor: colors.purple }, isCreating && styles.btnDisabled]}
                onPress={createDeck}
                disabled={isCreating}
                activeOpacity={0.85}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>{isCreating ? "Creating..." : "Create Deck"}</Text>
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
                      <Text style={{ fontSize: t.body, fontWeight: "500", color: colors.text, flex: 1 }} numberOfLines={1}>{selectedDeckTitle}</Text>
                      <ChevronDown size={14} color={colors.textMuted} />
                    </TouchableOpacity>
                    {showDeckPicker && (
                      <View style={[styles.selectorDropdown, { backgroundColor: colors.bgCard, borderColor: colors.borderLight }]}>
                        <ScrollView nestedScrollEnabled style={{ maxHeight: 180 }}>
                          {myDecks.map((deck) => (
                            <TouchableOpacity
                              key={deck.id}
                              style={[styles.selectorItem, { borderBottomColor: colors.borderLight }, selectedDeckId === deck.id && { backgroundColor: colors.accentLight }]}
                              onPress={() => { setSelectedDeckId(deck.id); setShowDeckPicker(false); }}
                            >
                              <Text style={{ fontSize: t.label, fontWeight: selectedDeckId === deck.id ? "700" : "400", color: selectedDeckId === deck.id ? colors.accent : colors.text }} numberOfLines={1}>{deck.title}</Text>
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
                <View key={fc.id} style={[styles.flashcardCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
                  <View style={styles.flashcardHeader}>
                    <View style={[styles.flashcardNumberBadge, { backgroundColor: colors.accent }]}>
                      <Text style={{ fontSize: t.small, fontWeight: "800", color: colors.textInverse }}>{idx + 1}</Text>
                    </View>
                    <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.text, flex: 1 }}>Card {idx + 1}</Text>
                    <TouchableOpacity onPress={() => removeFlashcard(fc.id)}>
                      <Text style={{ fontSize: t.caption, color: colors.accent, fontWeight: "600" }}>Remove</Text>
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
                    maxLength={enforceSop ? sopSettings.questionMaxChars : undefined}
                    onChangeText={(v) => updateFlashcard(fc.id, "front", v)}
                    onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setActiveSelection((prev) => ({ ...prev, [fc.id]: { ...prev[fc.id], front: sel } })); }}
                    multiline
                    accessibilityLabel="Card front question"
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
                    maxLength={enforceSop ? sopSettings.answerMaxChars : undefined}
                    onChangeText={(v) => updateFlashcard(fc.id, "back", v)}
                    onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setActiveSelection((prev) => ({ ...prev, [fc.id]: { ...prev[fc.id], back: sel } })); }}
                    multiline
                    accessibilityLabel="Card back answer"
                  />
                  {/* Category Selector */}
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                    <TouchableOpacity
                      style={[styles.categoryBtn, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }, fc.category === "factual" && { backgroundColor: colors.categoryFactualBg, borderColor: colors.categoryFactual }]}
                      onPress={() => updateFlashcard(fc.id, "category", "factual")}
                    >
                      <Text style={{ fontSize: t.tiny, fontWeight: "600", color: fc.category === "factual" ? colors.categoryFactual : colors.textMuted }}>Factual</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.categoryBtn, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }, fc.category === "conceptual" && { backgroundColor: colors.categoryConceptualBg, borderColor: colors.categoryConceptual }]}
                      onPress={() => updateFlashcard(fc.id, "category", "conceptual")}
                    >
                      <Text style={{ fontSize: t.tiny, fontWeight: "600", color: fc.category === "conceptual" ? colors.categoryConceptual : colors.textMuted }}>Conceptual</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <TouchableOpacity style={[styles.addCardBtn, { borderColor: colors.accent }]} onPress={addFlashcard}>
                <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.accent }}>+ Add Another Card</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: colors.purple, shadowColor: colors.purple }, isCreating && styles.btnDisabled]}
                onPress={saveFlashcards}
                disabled={isCreating}
                activeOpacity={0.85}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>{isCreating ? "Saving..." : "Save Flashcards"}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingTop: 20, paddingBottom: 12 },
  tabContainer: { flexDirection: "row", borderRadius: 14, padding: 4, marginTop: 16, marginBottom: 16, alignSelf: "center", width: "100%" },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderRadius: 12 },
  tabActive: { shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4, elevation: 3 },
  formSection: { paddingTop: 4 },
  formCard: { borderRadius: 20, padding: 20 },
  fieldLabel: { fontWeight: "600", marginBottom: 8 },
  input: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1 },
  textArea: { minHeight: 90, paddingTop: 14 },
  cardInput: { marginBottom: 10, minHeight: 60, paddingTop: 14 },
  primaryBtn: { borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 20, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 6, elevation: 4 },
  btnDisabled: { opacity: 0.5, shadowOpacity: 0 },
  selector: { flexDirection: "row", alignItems: "center", borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1 },
  selectorDropdown: { position: "absolute", top: 66, left: 0, right: 0, borderRadius: 12, borderWidth: 1, shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 10, elevation: 6, zIndex: 1001 },
  selectorItem: { paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1 },
  noDeckBanner: { borderRadius: 20, padding: 24, alignItems: "center" },
  flashcardCard: { borderRadius: 20, padding: 18, marginBottom: 14 },
  flashcardHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  flashcardNumberBadge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  addCardBtn: { borderWidth: 2, borderStyle: "dashed", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginTop: 4 },
  categoryBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center", borderWidth: 1.5 },
});
