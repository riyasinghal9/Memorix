import React, { useEffect, useState } from "react";
import {
  Alert, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from "react-native";
import { api } from "../../api";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";
import type { SharedUser } from "./DeckTypes";

type Props = {
  deckId: string;
};

export function ShareSection({ deckId }: Props) {
  const { typography: t } = useResponsive();
  const { colors } = useTheme();

  const [sharedUsers, setSharedUsers] = useState<SharedUser[]>([]);
  const [shareEmail, setShareEmail]   = useState("");

  async function loadSharedUsers() {
    try {
      setSharedUsers(await api.getSharedUsers(deckId));
    } catch {
      // Optional — silently skip
    }
  }

  async function handleShare() {
    if (!shareEmail.trim()) {
      Alert.alert("Missing Info", "Email is required.");
      return;
    }
    try {
      await api.shareDeck(deckId, shareEmail.trim());
      setShareEmail("");
      await loadSharedUsers();
      Alert.alert("Shared!", "Deck shared successfully.");
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    }
  }

  useEffect(() => { loadSharedUsers(); }, [deckId]);

  return (
    <View>
      {sharedUsers.length > 0 && (
        <View style={{ marginBottom: 14 }}>
          {sharedUsers.map((u) => (
            <View key={u.id} style={s.userRow}>
              <View style={[s.avatar, { backgroundColor: colors.accentLight }]}>
                <Text style={{ fontSize: t.small, fontWeight: "700", color: colors.purple }}>
                  {u.email[0].toUpperCase()}
                </Text>
              </View>
              <Text style={{ fontSize: t.label, color: colors.text, flex: 1 }}>{u.email}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={{ flexDirection: "row", gap: 10 }}>
        <TextInput
          placeholder="friend@email.com"
          value={shareEmail}
          onChangeText={setShareEmail}
          style={[s.input, { fontSize: t.label, flex: 1, marginBottom: 0, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
          placeholderTextColor={colors.textMuted}
          keyboardType="email-address"
          autoCapitalize="none"
          accessibilityLabel="Email to share with"
        />
        <TouchableOpacity style={[s.shareBtn, { backgroundColor: colors.purple }]} onPress={handleShare}>
          <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Share</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 10,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
  },
  shareBtn: {
    borderRadius: 12,
    paddingHorizontal: 20,
    justifyContent: "center",
  },
});
