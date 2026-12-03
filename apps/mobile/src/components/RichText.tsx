import React from "react";
import { Text, type TextStyle, type StyleProp } from "react-native";
import { useTheme } from "../hooks/useTheme";

/**
 * Lightweight Markdown-lite renderer for flashcard content.
 * Supports:
 *   **bold**        → bold text
 *   *italic*        → italic text
 *   __underline__   → underlined text
 *   ==highlight==   → highlighted (yellow bg) text
 *   ~~strikethrough~~ → strikethrough text
 *   `code`          → monospace with subtle bg
 *   \n              → line breaks preserved
 *
 * Inspired by Marrow's rich text card rendering.
 */

type Token =
  | { type: "bold"; content: string }
  | { type: "italic"; content: string }
  | { type: "underline"; content: string }
  | { type: "highlight"; content: string }
  | { type: "strikethrough"; content: string }
  | { type: "code"; content: string }
  | { type: "text"; content: string };

// Order matters — longer/more specific markers first to avoid greedy overlap
const PATTERNS: { type: Token["type"]; regex: RegExp }[] = [
  { type: "bold", regex: /\*\*(.+?)\*\*/ },
  { type: "highlight", regex: /==(.+?)==/ },
  { type: "underline", regex: /__(.+?)__/ },
  { type: "strikethrough", regex: /~~(.+?)~~/ },
  { type: "italic", regex: /\*(.+?)\*/ },
  { type: "code", regex: /`(.+?)`/ },
];

function tokenize(text: string): Token[] {
  if (!text) return [];

  // Find the earliest match among all patterns
  let earliest: { idx: number; len: number; type: Token["type"]; content: string } | null = null;

  for (const { type, regex } of PATTERNS) {
    const m = regex.exec(text);
    if (m && (earliest === null || m.index < earliest.idx)) {
      earliest = { idx: m.index, len: m[0].length, type, content: m[1] };
    }
  }

  if (!earliest) {
    return [{ type: "text", content: text }];
  }

  const tokens: Token[] = [];
  if (earliest.idx > 0) {
    tokens.push({ type: "text", content: text.slice(0, earliest.idx) });
  }
  tokens.push({ type: earliest.type, content: earliest.content });

  const rest = text.slice(earliest.idx + earliest.len);
  if (rest) {
    tokens.push(...tokenize(rest));
  }
  return tokens;
}

const TOKEN_STYLES: Record<Token["type"], TextStyle> = {
  bold: { fontWeight: "800" },
  italic: { fontStyle: "italic" },
  underline: { textDecorationLine: "underline" },
  highlight: { backgroundColor: "rgba(129,199,132,0.2)", borderRadius: 3, paddingHorizontal: 2 },
  strikethrough: { textDecorationLine: "line-through", opacity: 0.6 },
  code: { fontFamily: "Courier", backgroundColor: "rgba(128,128,128,0.12)", borderRadius: 3, paddingHorizontal: 3 },
  text: {},
};

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  /** Override colors for specific token types */
  highlightColor?: string;
  numberOfLines?: number;
};

export function RichText({ children, style, highlightColor, numberOfLines }: Props) {
  const { colors } = useTheme();
  const isDark = colors.mode === "dark";
  const tokens = tokenize(children ?? "");

  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {tokens.map((tok, i) => {
        const tokenStyle: TextStyle = { ...TOKEN_STYLES[tok.type] };

        if (tok.type === "highlight") {
          tokenStyle.backgroundColor = highlightColor ?? (isDark ? "rgba(165,214,167,0.25)" : "rgba(129,199,132,0.2)");
        }
        if (tok.type === "code") {
          tokenStyle.backgroundColor = isDark ? "rgba(255,255,255,0.12)" : "rgba(128,128,128,0.12)";
        }

        return (
          <Text key={i} style={tokenStyle}>
            {tok.content}
          </Text>
        );
      })}
    </Text>
  );
}

export default RichText;
