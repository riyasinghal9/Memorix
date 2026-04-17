import React, { useState, useEffect } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Alert, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api } from "../api";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "EditDeck">;

type Deck = {
  id: string;
  title: string;
  description?: string | null;
};

export function EditDeckScreen({ route, navigation }: Props) {
  const { deckId } = route.params ?? ({} as any);
  const { typography: t, horizontalPadding, contentMaxWidth } = useResponsive();
  const { colors } = useTheme();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!deckId) { navigation.goBack(); return; }
    loadDeckDetails();
  }, []);

  async function loadDeckDetails() {
    try {
      setLoading(true);
      const found = await api.getDeck(deckId) as Deck;
      setDeck(found);
      setTitle(found.title);
      setDescription(found.description || "");
    } catch (e: any) {
      Alert.alert("Failed to load deck", e?.message ?? "Unknown error");
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  }

  async function saveDeck() {
    if (!title.trim()) {
      Alert.alert("Missing Info", "Please enter a deck title.");
      return;
    }

    setSaving(true);
    try {
      await api.updateDeck(deckId, title, description);
      Alert.alert("Success!", "Deck updated successfully.", [
        {
          text: "OK",
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    } finally {
      setSaving(false);
    }
  }

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingVertical: 24 }}>
          <View style={styles.formSection}>
            {/* Title Input */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { fontSize: t.caption, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" }]}>Deck Title</Text>
              <TextInput
                style={[styles.input, { fontSize: t.body, paddingVertical: 14, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }] as any}
                placeholder="Enter deck title"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={setTitle}
                accessibilityLabel="Deck title"
              />
            </View>

            {/* Description Input */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { fontSize: t.caption, fontWeight: "700", color: colors.textSecondary, letterSpacing: 0.5, textTransform: "uppercase" }]}>Description</Text>
              <TextInput
                style={[styles.input, styles.descriptionInput, { fontSize: t.body, paddingVertical: 12, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }] as any}
                placeholder="Enter deck description (optional)"
                placeholderTextColor={colors.textMuted}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                accessibilityLabel="Deck description"
              />
            </View>

            {/* Buttons */}
            <View style={styles.buttonContainer}>
              <TouchableOpacity style={[styles.button, styles.cancelButton, { backgroundColor: colors.bgInput }]} onPress={() => navigation.goBack()} disabled={saving} accessibilityLabel="Cancel editing" accessibilityRole="button">
                <Text style={[styles.buttonText, { fontSize: t.body, fontWeight: "600", color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.button, styles.saveButton, { backgroundColor: colors.accent }]} onPress={saveDeck} disabled={saving} accessibilityLabel="Save changes" accessibilityRole="button">
                {saving ? (
                  <ActivityIndicator size="small" color={colors.textInverse} />
                ) : (
                  <Text style={[styles.buttonText, { fontSize: t.body, fontWeight: "600", color: colors.textInverse }]}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  formSection: {
    flex: 1,
  },
  formGroup: {
    marginBottom: 24,
  },
  label: {
    marginBottom: 8,
  },
  input: {
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  descriptionInput: {
    textAlignVertical: "top",
    paddingTop: 14,
    minHeight: 120,
  },
  buttonContainer: {
    flexDirection: "row",
    gap: 12,
    marginTop: 32,
  },
  button: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {
  },
  saveButton: {
  },
  buttonText: {
    textAlign: "center",
  },
});
