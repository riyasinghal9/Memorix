import React, { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from "react-native";
import { api } from "../../api";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";

type Tag = { id: string; name: string };

type Props = {
  deckId: string;
  isOwner: boolean;
};

export function TagsSection({ deckId, isOwner }: Props) {
  const { typography: t } = useResponsive();
  const { colors } = useTheme();

  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [tagInput, setTagInput] = useState("");
  const [adding, setAdding] = useState(false);

  async function loadTags() {
    try {
      setLoading(true);
      const data = await api.getDeckTags(deckId);
      setTags(Array.isArray(data) ? data : []);
    } catch {
      setTags([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadTags(); }, [deckId]);

  async function handleAdd() {
    const name = tagInput.trim();
    if (!name) return;
    try {
      setAdding(true);
      await api.addDeckTag(deckId, name);
      setTagInput("");
      await loadTags();
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Could not add tag");
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(tagId: string) {
    try {
      await api.removeDeckTag(deckId, tagId);
      setTags((prev) => prev.filter((t) => t.id !== tagId));
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Could not remove tag");
    }
  }

  if (loading) {
    return <ActivityIndicator size="small" color={colors.accent} style={{ marginVertical: 12 }} />;
  }

  return (
    <View>
      {/* Tag chips */}
      <View style={s.chipRow}>
        {tags.length === 0 && (
          <Text style={{ fontSize: t.caption, color: colors.textMuted }}>No tags yet</Text>
        )}
        {tags.map((tag) => (
          <View key={tag.id} style={[s.chip, { backgroundColor: colors.accent + "15", borderColor: colors.accent + "30" }]}>
            <Text style={{ fontSize: t.small, color: colors.accent, fontWeight: "600" }}>{tag.name}</Text>
            {isOwner && (
              <TouchableOpacity
                onPress={() => handleRemove(tag.id)}
                hitSlop={8}
                style={s.chipRemove}
                accessibilityLabel={`Remove tag ${tag.name}`}
                accessibilityRole="button"
              >
                <Text style={{ fontSize: t.tiny, color: colors.accent, fontWeight: "700" }}>✕</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
      </View>

      {/* Add tag input (owner only) */}
      {isOwner && (
        <View style={[s.addRow, { borderColor: colors.borderLight }]}>
          <TextInput
            style={[s.input, { fontSize: t.body, color: colors.text, backgroundColor: colors.bgInput }]}
            placeholder="Add a tag..."
            placeholderTextColor={colors.textMuted}
            value={tagInput}
            onChangeText={setTagInput}
            editable={!adding}
            maxLength={30}
            onSubmitEditing={handleAdd}
            returnKeyType="done"
            accessibilityLabel="Tag name"
          />
          <TouchableOpacity
            style={[s.addBtn, { backgroundColor: tagInput.trim() ? colors.accent : colors.border }]}
            onPress={handleAdd}
            disabled={adding || !tagInput.trim()}
            accessibilityLabel="Add tag"
            accessibilityRole="button"
          >
            <Text style={{ fontSize: t.small, fontWeight: "700", color: tagInput.trim() ? colors.textInverse : colors.textMuted }}>
              {adding ? "..." : "+ Add"}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  chipRemove: {
    marginLeft: 2,
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    gap: 8,
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
});
