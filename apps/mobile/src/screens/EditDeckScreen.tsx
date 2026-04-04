import React, { useState, useEffect } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Alert, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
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
  const { deckId } = route.params;
  const { typography: t, horizontalPadding, contentMaxWidth } = useResponsive();
  const { colors } = useTheme();
  const [deck, setDeck] = useState<Deck | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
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
              <Text style={[styles.label, { fontSize: t.label, fontWeight: "600", color: colors.text }]}>Deck Title</Text>
              <TextInput
                style={[styles.input, { fontSize: t.body, paddingVertical: 14, backgroundColor: colors.bgCard, borderColor: colors.borderLight, color: colors.text }] as any}
                placeholder="Enter deck title"
                placeholderTextColor={colors.textMuted}
                value={title}
                onChangeText={setTitle}
              />
            </View>

            {/* Description Input */}
            <View style={styles.formGroup}>
              <Text style={[styles.label, { fontSize: t.label, fontWeight: "600", color: colors.text }]}>Description</Text>
              <TextInput
                style={[styles.input, styles.descriptionInput, { fontSize: t.body, paddingVertical: 12, backgroundColor: colors.bgCard, borderColor: colors.borderLight, color: colors.text }] as any}
                placeholder="Enter deck description (optional)"
                placeholderTextColor={colors.textMuted}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
              />
            </View>

            {/* Buttons */}
            <View style={styles.buttonContainer}>
              <TouchableOpacity style={[styles.button, styles.cancelButton, { backgroundColor: colors.bgInput }]} onPress={() => navigation.goBack()} disabled={saving}>
                <Text style={[styles.buttonText, { fontSize: t.body, fontWeight: "600", color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[styles.button, styles.saveButton]} onPress={saveDeck} disabled={saving}>
                {saving ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={[styles.buttonText, { fontSize: t.body, fontWeight: "600", color: "#FFF" }]}>Save Changes</Text>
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
    backgroundColor: "#F8F9FC",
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
    color: "#1A1A2E",
    marginBottom: 8,
  },
  input: {
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#ECECF0",
    borderRadius: 12,
    paddingHorizontal: 14,
    color: "#1A1A2E",
  },
  descriptionInput: {
    textAlignVertical: "top",
    paddingTop: 14,
  },
  buttonContainer: {
    flexDirection: "row",
    gap: 12,
    marginTop: 32,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButton: {
    backgroundColor: "#F2F2F5",
  },
  saveButton: {
    backgroundColor: "#FF6B6B",
  },
  buttonText: {
    textAlign: "center",
  },
});
