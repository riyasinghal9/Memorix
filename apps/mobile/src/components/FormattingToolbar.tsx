import React from "react";
import { View, TouchableOpacity, Text, StyleSheet } from "react-native";
import { Highlighter } from "lucide-react-native";

/**
 * Marrow-style formatting toolbar for flashcard text inputs.
 * Inserts markdown-lite syntax around selected text or at cursor.
 *
 * Props:
 *  - onFormat: callback with the wrapper strings to insert
 */

type FormatAction = {
  label: string;
  icon: string;
  prefix: string;
  suffix: string;
  description: string;
};

const ACTIONS: FormatAction[] = [
  { label: "B", icon: "B", prefix: "**", suffix: "**", description: "Bold" },
  { label: "I", icon: "I", prefix: "*", suffix: "*", description: "Italic" },
  { label: "U", icon: "U", prefix: "__", suffix: "__", description: "Underline" },
  { label: "H", icon: "H", prefix: "==", suffix: "==", description: "Highlight" },
  { label: "S", icon: "S̶", prefix: "~~", suffix: "~~", description: "Strikethrough" },
  { label: "<>", icon: "<>", prefix: "`", suffix: "`", description: "Code" },
];

type Props = {
  /** Current text value of the input */
  value: string;
  /** Callback to update the text */
  onChangeText: (text: string) => void;
  /** Current selection {start, end} from the TextInput */
  selection?: { start: number; end: number };
  /** Compact mode for smaller spaces */
  compact?: boolean;
};

export function FormattingToolbar({ value, onChangeText, selection, compact }: Props) {
  function applyFormat(prefix: string, suffix: string) {
    const start = selection?.start ?? value.length;
    const end = selection?.end ?? value.length;

    if (start !== end) {
      // Wrap selected text
      const before = value.slice(0, start);
      const selected = value.slice(start, end);
      const after = value.slice(end);
      onChangeText(`${before}${prefix}${selected}${suffix}${after}`);
    } else {
      // Insert placeholder at cursor
      const before = value.slice(0, start);
      const after = value.slice(start);
      const placeholder = "text";
      onChangeText(`${before}${prefix}${placeholder}${suffix}${after}`);
    }
  }

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      {ACTIONS.map((action) => (
        <TouchableOpacity
          key={action.label}
          style={[styles.btn, compact && styles.btnCompact]}
          onPress={() => applyFormat(action.prefix, action.suffix)}
          activeOpacity={0.6}
        >
          {action.label === "H" ? (
            <Highlighter size={compact ? 13 : 15} color="#FF9800" />
          ) : (
            <Text style={[
              styles.btnText,
              compact && styles.btnTextCompact,
              action.label === "B" && styles.btnBold,
              action.label === "I" && styles.btnItalic,
              action.label === "U" && styles.btnUnderline,
            ]}>
              {action.icon}
            </Text>
          )}
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 4,
    backgroundColor: "#F5F6FA",
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#ECECF0",
  },
  containerCompact: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    gap: 4,
    marginBottom: 6,
  },
  btn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#E8E8EC",
    minWidth: 36,
  },
  btnCompact: {
    paddingVertical: 5,
    minWidth: 28,
  },
  btnText: {
    fontSize: 15,
    color: "#555",
    fontWeight: "600",
  },
  btnTextCompact: {
    fontSize: 13,
  },
  btnBold: {
    fontWeight: "900",
    color: "#1A1A2E",
  },
  btnItalic: {
    fontStyle: "italic",
    color: "#6C63FF",
  },
  btnUnderline: {
    textDecorationLine: "underline",
    color: "#FF6B6B",
  },
});

export default FormattingToolbar;
