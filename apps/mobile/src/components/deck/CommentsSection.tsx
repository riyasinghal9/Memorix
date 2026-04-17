import React, { useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from "react-native";
import { api } from "../../api";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";

type Comment = {
  id: string;
  content: string;
  userId: string;
  userDisplayName: string | null;
  userEmail: string;
  createdAt: string;
};

type Props = {
  deckId: string;
};

export function CommentsSection({ deckId }: Props) {
  const { typography: t } = useResponsive();
  const { colors } = useTheme();

  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);

  async function loadComments() {
    try {
      setLoading(true);
      const data = await api.getDeckComments(deckId);
      setComments(Array.isArray(data) ? data : []);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadComments(); }, [deckId]);

  async function handlePost() {
    const trimmed = text.trim();
    if (!trimmed) return;
    try {
      setPosting(true);
      await api.addDeckComment(deckId, trimmed);
      setText("");
      await loadComments();
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Could not post comment");
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(commentId: string) {
    Alert.alert("Delete Comment", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.deleteComment(commentId);
            setComments((prev) => prev.filter((c) => c.id !== commentId));
          } catch (e: any) {
            Alert.alert("Failed", e?.message ?? "Could not delete");
          }
        },
      },
    ]);
  }

  function timeAgo(dateStr: string) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  if (loading) {
    return <ActivityIndicator size="small" color={colors.accent} style={{ marginVertical: 16 }} />;
  }

  return (
    <View>
      {/* Post input */}
      <View style={[s.inputRow, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }]}>
        <TextInput
          style={[s.input, { fontSize: t.body, color: colors.text }]}
          placeholder="Add a comment..."
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={setText}
          editable={!posting}
          multiline
          maxLength={500}
          accessibilityLabel="Comment text"
        />
        <TouchableOpacity
          style={[s.postBtn, { backgroundColor: text.trim() ? colors.accent : colors.border }]}
          onPress={handlePost}
          disabled={posting || !text.trim()}
          accessibilityLabel="Post comment"
          accessibilityRole="button"
        >
          <Text style={{ fontSize: t.small, fontWeight: "700", color: text.trim() ? colors.textInverse : colors.textMuted }}>
            {posting ? "..." : "Post"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Comment list */}
      {comments.length === 0 ? (
        <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 12, textAlign: "center" }}>
          No comments yet. Be the first!
        </Text>
      ) : (
        comments.map((c) => (
          <View key={c.id} style={[s.commentCard, { backgroundColor: colors.bgCard, borderColor: colors.borderLight }]}>
            <View style={s.commentHeader}>
              <View style={[s.avatar, { backgroundColor: colors.accent + "20" }]}>
                <Text style={{ fontSize: t.small, fontWeight: "700", color: colors.accent }}>
                  {(c.userDisplayName || c.userEmail || "U").charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.text }} numberOfLines={1}>
                  {c.userDisplayName || c.userEmail?.split("@")[0] || "User"}
                </Text>
                <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>{timeAgo(c.createdAt)}</Text>
              </View>
              <TouchableOpacity
                onPress={() => handleDelete(c.id)}
                hitSlop={8}
                accessibilityLabel="Delete comment"
                accessibilityRole="button"
              >
                <Text style={{ fontSize: t.small, color: colors.textMuted }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: t.body, color: colors.textSecondary, marginTop: 8, lineHeight: t.body * 1.5 }}>
              {c.content}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

const s = StyleSheet.create({
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 14,
    borderWidth: 1,
    padding: 8,
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    paddingHorizontal: 8,
  },
  postBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  commentCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  commentHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
