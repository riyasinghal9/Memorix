import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  Alert, Animated, Image, PanResponder, Platform, Share,
  ScrollView, StatusBar, StyleSheet,
  Text, TouchableOpacity, View, useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import NetInfo from "@react-native-community/netinfo";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api, API_BASE_URL } from "../api";
import { queueGrade, useOfflineSync } from "../offlineQueue";
import { ChevronLeft, Play, Pause, Bookmark, RotateCcw, ArrowRight, X, AlertTriangle, Check, CheckCheck, Star, Info } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { useSopConfiguration } from "../hooks/useSopConfiguration";
import { useTheme } from "../hooks/useTheme";
import { useShake } from "../hooks/useShake";
import { usePreventScreenshots } from "../hooks/usePreventScreenshots";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { RichText } from "../components/RichText";
import * as SecureStore from "expo-secure-store";
import { normalizeCardTypeSopRules, normalizeCardVisualStyle, type CardTypeData, type ImageOcclusionBox, type TableCardData } from "@flashcards/shared";

// Swipe thresholds
const SWIPE_THRESHOLD      = 80;  // min horizontal drag to commit a grade
const SWIPE_UP_THRESHOLD   = 80;  // min upward drag to trigger undo
const SWIPE_DOWN_THRESHOLD = 80;  // min downward drag to bookmark
const HINT_CARD_LIMIT      = 25;  // stop showing gesture hints after this many cards

// Double-tap timing
const DOUBLE_TAP_DELAY = 300; // ms

type Props = NativeStackScreenProps<RootStackParamList, "Study">;

type QueueItem = {
  card: {
    id: string;
    front: string;
    back: string;
    cardType?: string;
    category?: string;
    clozeText?: string | null;
    caseStem?: string | null;
    cardData?: CardTypeData | null;
    imageUrl?: string | null;
    audioUrl?: string | null;
  };
  progress: any | null;
};

function flowchartLabel(label: string, reveal: boolean) {
  return label.replace(/\[([^\]]+)\]/g, (_match, hidden: string) => reveal ? hidden : "_______");
}

function getStudyTableLayout(table: TableCardData) {
  const gridRows = [table.columns, ...table.rows];
  const cellWidth = 110;
  const merges = table.merges ?? [];
  const rowHeights = gridRows.map((row, rowIndex) => {
    let maxLines = 1;
    row.forEach((text, columnIndex) => {
      const merge = merges.find((item) => item.rowIndex === rowIndex && item.columnIndex === columnIndex);
      const availableWidth = cellWidth * (merge?.columnSpan ?? 1) - 18;
      const charactersPerLine = Math.max(8, Math.floor(availableWidth / 7));
      maxLines = Math.max(maxLines, Math.ceil(text.length / charactersPerLine));
    });
    return Math.max(48, maxLines * 18 + 18);
  });
  const rowTops = rowHeights.map((_, rowIndex) =>
    rowHeights.slice(0, rowIndex).reduce((total, height) => total + height, 0)
  );
  return {
    gridRows,
    merges,
    rowHeights,
    rowTops,
    cellWidth,
    width: table.columns.length * cellWidth,
    height: rowHeights.reduce((total, height) => total + height, 0),
  };
}

// grade: 1=Again, 3=Hard, 4=Good, 5=Easy
// Zone: left/right from swipe direction · top/bottom from where finger starts
type SwipeLabel = {
  text: "AGAIN" | "HARD" | "GOOD" | "EASY" | "UNDO" | "SAVE";
  color: string;
  side: "left" | "right" | "top" | "bottom";
  zone: "top" | "bottom";
};

export function StudyScreen({ route, navigation }: Props) {
  const { deckId, title } = route.params ?? ({} as any);
  const { typography: t, isTablet } = useResponsive();
  const { colors, isDark } = useTheme();

  if (!deckId) {
    navigation.goBack();
    return null;
  }

  const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = useWindowDimensions();

  const GRADE_COLORS = {
    AGAIN: colors.gradeAgain,
    HARD:  colors.gradeHard,
    GOOD:  colors.gradeGood,
    EASY:  colors.gradeEasy,
  };

  const [queue, setQueue]       = useState<QueueItem[]>([]);
  const [index, setIndex]       = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [revealedMaskIds, setRevealedMaskIds] = useState<string[]>([]);
  const [imageAspectRatio, setImageAspectRatio] = useState<number | null>(null);
  const [grading, setGrading]   = useState(false);
  const [audioSource, setAudioSource] = useState<string | null>(null);
  const [swipeLabel, setSwipeLabel]   = useState<SwipeLabel | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [showHint, setShowHint]         = useState(false);

  const { settings: sopSettings } = useSopConfiguration();
  const visualStyle = normalizeCardVisualStyle(sopSettings.builderConfig?.visualStyle);
  const cardTypeRules = normalizeCardTypeSopRules(sopSettings.builderConfig?.cardTypeRules);
  const sopFontFamily = visualStyle.fontFamily === "serif"
    ? Platform.select({ ios: "Georgia", android: "serif", default: "serif" })
    : visualStyle.fontFamily === "mono"
      ? Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" })
      : undefined;

  const player       = useAudioPlayer(audioSource ? { uri: audioSource } : undefined);
  const playerStatus = useAudioPlayerStatus(player);
  const isPlayingAudio = playerStatus.playing;
  const current = useMemo(() => queue[index]?.card ?? null, [queue, index]);
  const currentOcclusions: ImageOcclusionBox[] = current?.cardData?.image?.occlusions ?? [];
  const currentTable = current?.cardData?.table ?? null;
  const currentTableLayout = currentTable ? getStudyTableLayout(currentTable) : null;

  // Session tracking
  const sessionIdRef    = useRef<string>(Date.now().toString());
  const cardShownAtRef  = useRef<number>(Date.now());
  const [lastGradedCardId, setLastGradedCardId] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  // Double-tap detection
  const lastTapRef  = useRef<number>(0);
  const showBackRef = useRef(false);

  // Animated values for Tinder card
  const translateX  = useRef(new Animated.Value(0)).current;
  const translateY  = useRef(new Animated.Value(0)).current;
  const savedAnim   = useRef(new Animated.Value(0)).current;  // "Saved" flash
  const hintAnim    = useRef(new Animated.Value(0)).current;  // hint overlay fade

  // Hint tracking: persisted with SecureStore across sessions
  const hintCountRef       = useRef(0);
  const hintShownForCard   = useRef(false);

  // Stable refs — fix stale closures inside PanResponder
  const submitGradeRef      = useRef<(grade: number) => Promise<void>>(async () => {});
  const handleUndoRef       = useRef<() => Promise<void>>(async () => {});
  const lastGradedCardIdRef = useRef<string | null>(null);
  const isBookmarkedRef     = useRef(false);
  const currentRef          = useRef(current);

  // Keep refs in sync with state (needed inside PanResponder closures)
  useEffect(() => { showBackRef.current        = showBack;        }, [showBack]);
  useEffect(() => { lastGradedCardIdRef.current = lastGradedCardId; }, [lastGradedCardId]);
  useEffect(() => { isBookmarkedRef.current     = isBookmarked;    }, [isBookmarked]);
  useEffect(() => { currentRef.current          = current;         }, [current]);

  // Load persisted hint count on mount
  useEffect(() => {
    SecureStore.getItemAsync("study_hint_count")
      .then((v) => { hintCountRef.current = parseInt(v ?? "0", 10); })
      .catch(() => {});
  }, []);

  // Reset bookmark & occlusion state on each new card
  useEffect(() => {
    setIsBookmarked(false);
    setRevealedMaskIds([]);
    setImageAspectRatio(null);
    hintShownForCard.current = false;
  }, [index]);

  // Show onboarding hint when answer is first revealed for this card
  useEffect(() => {
    if (!showBack || hintShownForCard.current || hintCountRef.current >= HINT_CARD_LIMIT) return;
    hintShownForCard.current = true;
    hintCountRef.current += 1;
    SecureStore.setItemAsync("study_hint_count", String(hintCountRef.current)).catch(() => {});

    hintAnim.setValue(1);
    setShowHint(true);
    const t = setTimeout(() => {
      Animated.timing(hintAnim, { toValue: 0, duration: 400, useNativeDriver: true })
        .start(() => setShowHint(false));
    }, 2500);
    return () => clearTimeout(t);
  }, [showBack]);

  // ── Derived animation ──
  const cardRotation = translateX.interpolate({
    inputRange: [-SCREEN_WIDTH / 2, 0, SCREEN_WIDTH / 2],
    outputRange: ["-8deg", "0deg", "8deg"],
    extrapolate: "clamp",
  });

  // ── PanResponder (4-zone Tinder swipe + swipe-up undo + swipe-down bookmark) ──
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => {
        if (!showBackRef.current) return false;
        const isHorizontal = Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy);
        const isUpward     = g.dy < -15 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2 && lastGradedCardIdRef.current !== null;
        const isDownward   = g.dy > 15  && Math.abs(g.dy) > Math.abs(g.dx) * 1.2;
        return isHorizontal || isUpward || isDownward;
      },

      onPanResponderGrant: () => {
        // Dismiss hint as soon as a swipe starts
        setShowHint(false);
      },

      onPanResponderMove: (_, g) => {
        const absDx    = Math.abs(g.dx);
        const isUpward   = g.dy < -15 && Math.abs(g.dy) > absDx * 1.2;
        const isDownward = g.dy > 15  && Math.abs(g.dy) > absDx * 1.2;

        if (isUpward) {
          translateX.setValue(0);
          translateY.setValue(g.dy);
          setSwipeLabel(Math.abs(g.dy) > 40
            ? { text: "UNDO", color: colors.purple, side: "top", zone: "top" }
            : null
          );
          return;
        }

        if (isDownward) {
          translateX.setValue(0);
          translateY.setValue(g.dy);
          setSwipeLabel(g.dy > 40
            ? { text: "SAVE", color: colors.gold, side: "bottom", zone: "bottom" }
            : null
          );
          return;
        }

        translateX.setValue(g.dx);
        translateY.setValue(0);

        if (absDx < 40) { setSwipeLabel(null); return; }

        // Top half of screen = stronger grade (Easy/Hard), bottom = weaker (Good/Again)
        const isTopHalf = g.y0 < SCREEN_HEIGHT / 2;

        if (g.dx > 0) {
          setSwipeLabel(isTopHalf
            ? { text: "EASY",  color: GRADE_COLORS.EASY,  side: "right", zone: "top" }
            : { text: "GOOD",  color: GRADE_COLORS.GOOD,  side: "right", zone: "bottom" }
          );
        } else {
          setSwipeLabel(isTopHalf
            ? { text: "HARD",  color: GRADE_COLORS.HARD,  side: "left",  zone: "top" }
            : { text: "AGAIN", color: GRADE_COLORS.AGAIN, side: "left",  zone: "bottom" }
          );
        }
      },

      onPanResponderRelease: (_, g) => {
        const absDx    = Math.abs(g.dx);
        const absDy    = Math.abs(g.dy);
        const isUpward   = g.dy < -SWIPE_UP_THRESHOLD   && absDy > absDx * 1.2;
        const isDownward = g.dy >  SWIPE_DOWN_THRESHOLD  && absDy > absDx * 1.2;

        // ── Swipe up → undo ──
        if (isUpward && lastGradedCardIdRef.current) {
          Animated.timing(translateY, {
            toValue: -SCREEN_HEIGHT * 1.5,
            duration: 220,
            useNativeDriver: true,
          }).start(() => {
            setSwipeLabel(null);
            translateY.setValue(0);
            handleUndoRef.current();
          });
          return;
        }

        // ── Swipe down → bookmark (snap back, don't fly away) ──
        if (isDownward) {
          setSwipeLabel(null);
          Animated.spring(translateY, { toValue: 0, friction: 5, tension: 80, useNativeDriver: true }).start();
          // Fire-and-forget bookmark call
          if (!isBookmarkedRef.current) {
            isBookmarkedRef.current = true;
            setIsBookmarked(true);
            api.bookmarkCard(currentRef.current?.id ?? "").catch(() => {
              isBookmarkedRef.current = false;
              setIsBookmarked(false);
            });
            // Flash "Saved" badge
            savedAnim.setValue(1);
            Animated.timing(savedAnim, { toValue: 0, duration: 1400, useNativeDriver: true }).start();
          }
          return;
        }

        // ── Horizontal → grade ──
        if (absDx >= SWIPE_THRESHOLD) {
          const isTopHalf = g.y0 < SCREEN_HEIGHT / 2;
          const grade = g.dx > 0
            ? (isTopHalf ? 5 : 4)   // Easy (top-right) or Good (bottom-right)
            : (isTopHalf ? 3 : 1);  // Hard (top-left) or Again (bottom-left)

          const direction = g.dx > 0 ? 1 : -1;
          Animated.timing(translateX, {
            toValue: direction * SCREEN_WIDTH * 1.5,
            duration: 220,
            useNativeDriver: true,
          }).start(() => {
            setSwipeLabel(null);
            submitGradeRef.current(grade);
          });
        } else {
          // Snap back
          setSwipeLabel(null);
          Animated.spring(translateX, { toValue: 0, friction: 6, useNativeDriver: true }).start();
          Animated.spring(translateY, { toValue: 0, friction: 6, useNativeDriver: true }).start();
        }
      },

      onPanResponderTerminate: () => {
        setSwipeLabel(null);
        Animated.spring(translateX, { toValue: 0, friction: 6, useNativeDriver: true }).start();
        Animated.spring(translateY, { toValue: 0, friction: 6, useNativeDriver: true }).start();
      },
    })
  ).current;

  // ── Double tap handler ──
  function handleTap() {
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      if (!showBackRef.current) {
        setShowBack(true);
      }
    }
    lastTapRef.current = now;
  }

  // ── Data loading ──
  async function load() {
    try {
      const r = await api.reviewQueue(deckId, 20);
      setQueue(r);
      setIndex(0);
      setShowBack(false);
      setLastGradedCardId(null);
      stopAudioPlayback();
      resetCard();
      sessionIdRef.current  = Date.now().toString();
      cardShownAtRef.current = Date.now();
    } catch (e: any) {
      Alert.alert("Failed to load", e?.message ?? "Unknown error");
    }
  }

  function resetCard() {
    translateX.setValue(0);
    translateY.setValue(0);
    setSwipeLabel(null);
    isBookmarkedRef.current = false;
  }

  function stopAudioPlayback() {
    try { player.pause(); } catch {}
    setAudioSource(null);
  }

  function toggleAudioPlayback() {
    if (!current?.audioUrl) return;
    try {
      const url = `${API_BASE_URL}${current.audioUrl}`;
      if (audioSource === url) {
        if (player.playing) { player.pause(); } else { player.play(); }
      } else {
        setAudioSource(url);
      }
    } catch {
      Alert.alert("Audio Error", "Failed to play audio");
    }
  }

  // Shake-to-reveal: only active when front is showing
  useShake(() => { if (!showBack) setShowBack(true); }, !showBack);
  usePreventScreenshots();

  useEffect(() => { load(); }, [deckId]);
  useEffect(() => { if (audioSource && player && showBack) { player.play(); } }, [audioSource, showBack]);
  useOfflineSync(api.grade);

  // ── Grading ──
  async function submitGrade(grade: number) {
    if (!current || grading) return;
    setGrading(true);
    try {
      const responseTimeMs = Date.now() - cardShownAtRef.current;
      const netState = await NetInfo.fetch();
      if (!netState.isConnected) {
        await queueGrade(current.id, grade, responseTimeMs, sessionIdRef.current);
      } else {
        await api.grade(current.id, grade, responseTimeMs, sessionIdRef.current);
      }
      setLastGradedCardId(current.id);
      stopAudioPlayback();

      const n = index + 1;
      if (n >= queue.length) {
        try {
          const summary = await api.sessionSummary(sessionIdRef.current);
          api.checkAchievements().catch(() => {});
          navigation.replace("SessionSummary", { summary, deckTitle: title, deckId });
        } catch {
          await load();
        }
      } else {
        setIndex(n);
        setShowBack(false);
        resetCard();
        cardShownAtRef.current = Date.now();
      }
    } catch (e: any) {
      resetCard();
      Alert.alert("Failed", e?.message ?? "Unknown error");
    } finally {
      setGrading(false);
    }
  }
  // Always point the stable refs at the latest version
  submitGradeRef.current = submitGrade;
  handleUndoRef.current  = handleUndo;

  async function handleUndo() {
    if (!lastGradedCardId || undoing) return;
    setUndoing(true);
    try {
      await api.undoGrade(lastGradedCardId);
      setLastGradedCardId(null);
      if (index > 0) {
        setIndex(index - 1);
        setShowBack(false);
        resetCard();
        cardShownAtRef.current = Date.now();
      }
    } catch (e: any) {
      Alert.alert("Undo failed", e?.message ?? "Unknown error");
    } finally {
      setUndoing(false);
    }
  }

  // ── Empty / done state ──
  if (!current) {
    return (
      <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
        <View style={[s.emptyContainer, { backgroundColor: colors.bg }]}>
          <View
            style={[s.doneCircle, { backgroundColor: colors.success + "15" }]}
          >
            <Check size={44} color={colors.success} strokeWidth={3} />
          </View>
          <Text style={[s.doneTitle, { fontSize: t.pageTitle, color: colors.text }]}>All Done!</Text>
          <Text style={[s.doneSubtitle, { fontSize: t.body, color: colors.textMuted }]}>
            You've reviewed all due cards. Come back later or refresh.
          </Text>
          <TouchableOpacity
            style={[s.refreshBtn, { backgroundColor: colors.accent }]}
            onPress={load}
            accessibilityLabel="Refresh queue"
            accessibilityRole="button"
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: 36, paddingVertical: 16 }}>
              <RotateCcw size={18} color={colors.textInverse} style={{ marginRight: 8 }} />
              <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Refresh Queue</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            style={{ marginTop: 16, padding: 12 }}
            onPress={() => navigation.goBack()}
          >
            <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textMuted }}>← Back to Decks</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Main card UI ──
  return (
    <View style={[s.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* ── Top bar (outside the animated card) ── */}
      <SafeAreaView style={s.topBar}>
        <View style={s.topRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            accessibilityLabel="Go back"
            accessibilityRole="button"
            style={s.backButton}
          >
            <ChevronLeft size={22} color={colors.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={[s.counterText, { fontSize: t.label, color: colors.textMuted }]}>
            {index + 1}/{queue.length}
          </Text>
          <TouchableOpacity
            style={s.idBadge}
            onPress={() => Share.share({ message: `Memorix Card ID: ${current.id}` })}
            accessibilityLabel="Share card ID"
            accessibilityRole="button"
          >
            <Info size={18} color={colors.textMuted} />
          </TouchableOpacity>
        </View>
        {/* Multi-color progress bar */}
        <View style={[s.progressBarContainer, { backgroundColor: colors.border }]}>
          {index > 0 && (
            <View
              style={[s.progressBarFill, { width: `${((index) / queue.length) * 100}%`, backgroundColor: colors.gradeGood }]}
            />
          )}
          <View
            style={[s.progressBarSegment, {
              width: `${(1 / queue.length) * 100}%`,
              left: `${((index) / queue.length) * 100}%`,
              backgroundColor: showBack ? colors.accent : colors.warning,
            }]}
          />
        </View>
      </SafeAreaView>

      {/* ── Stacked card area ── */}
      <View style={s.cardArea}>
        {/* Back card 2 (deepest) */}
        {index + 2 < queue.length && (
          <View style={[s.stackedCard, s.stackedCard2, { backgroundColor: colors.bgCard, borderColor: colors.accent + "30" }]} />
        )}
        {/* Back card 1 */}
        {index + 1 < queue.length && (
          <View style={[s.stackedCard, s.stackedCard1, { backgroundColor: colors.bgCard, borderColor: colors.accent + "50" }]} />
        )}

        {/* Main animated card */}
        <Animated.View
          style={[
            s.mainCard,
            {
              backgroundColor: colors.bgCard,
              borderColor: colors.accent,
              transform: [{ translateX }, { translateY }, { rotate: cardRotation }],
            },
          ]}
          {...panResponder.panHandlers}
        >
          {/* Grade/undo/save label overlay */}
          {swipeLabel && (() => {
            const isTop    = swipeLabel.side === "top";
            const isBottom = swipeLabel.side === "bottom";
            const isLeft   = swipeLabel.side === "left";
            const posStyle = isTop
              ? { alignSelf: "center" as const, top: "35%" as any }
              : isBottom
                ? { alignSelf: "center" as const, bottom: "30%" as any }
                : swipeLabel.zone === "top"
                  ? { top: 80,    ...(isLeft ? { left: 24 } : { right: 24 }) }
                  : { bottom: 80, ...(isLeft ? { left: 24 } : { right: 24 }) };
            const rotateStyle = (isTop || isBottom)
              ? {}
              : { transform: [{ rotate: swipeLabel.zone === "top"
                  ? (isLeft ? "-12deg" : "12deg")
                  : (isLeft ? "-20deg" : "20deg") }] };
            return (
              <View style={[s.swipeLabelWrapper, posStyle, { pointerEvents: "none" }]}>
                <View style={[s.swipeLabelBadge, { borderColor: swipeLabel.color }, rotateStyle]}>
                  <Text style={[s.swipeLabelText, { fontSize: t.logoText, color: swipeLabel.color }]}>
                    {swipeLabel.text}
                  </Text>
                </View>
              </View>
            );
          })()}

          {/* "Saved" flash badge */}
          <Animated.View style={[s.savedBadge, { opacity: savedAnim }]} pointerEvents="none">
            <Text style={[s.savedBadgeText, { fontSize: t.cardQuestion, color: colors.gold }]}><Star size={14} color={colors.gold} fill={colors.gold} /> Saved</Text>
          </Animated.View>

          {/* Onboarding gesture hint overlay (first 25 cards) */}
          {showHint && (
            <Animated.View style={[s.hintOverlay, { opacity: hintAnim }]} pointerEvents="none">
              <View style={s.hintRow}>
                <View style={[s.hintChip, { borderColor: GRADE_COLORS.HARD }]}>
                  <Text style={[s.hintChipText, { fontSize: t.caption, color: GRADE_COLORS.HARD }]}>↖ Hard</Text>
                </View>
                <View style={[s.hintChip, { borderColor: colors.purple }]}>
                  <Text style={[s.hintChipText, { fontSize: t.caption, color: colors.purple }]}>↑ Undo</Text>
                </View>
                <View style={[s.hintChip, { borderColor: GRADE_COLORS.EASY }]}>
                  <Text style={[s.hintChipText, { fontSize: t.caption, color: GRADE_COLORS.EASY }]}>↗ Easy</Text>
                </View>
              </View>
              <View style={{ flex: 1 }} />
              <View style={s.hintRow}>
                <View style={[s.hintChip, { borderColor: GRADE_COLORS.AGAIN }]}>
                  <Text style={[s.hintChipText, { fontSize: t.caption, color: GRADE_COLORS.AGAIN }]}>↙ Again</Text>
                </View>
                <View style={[s.hintChip, { borderColor: colors.gold }]}>
                  <Text style={[s.hintChipText, { fontSize: t.caption, color: colors.gold }]}>↓ Save</Text>
                </View>
                <View style={[s.hintChip, { borderColor: GRADE_COLORS.GOOD }]}>
                  <Text style={[s.hintChipText, { fontSize: t.caption, color: GRADE_COLORS.GOOD }]}>↘ Good</Text>
                </View>
              </View>
            </Animated.View>
          )}

          <TouchableOpacity
            activeOpacity={1}
            onPress={handleTap}
            style={s.cardTouchable}
          >
            {/* Topic tag strip */}
            <View style={[s.topicStrip, { backgroundColor: colors.accent + "10" }]}>
              <Text style={[s.topicText, { fontSize: t.small, color: colors.accent }]} numberOfLines={1}>
                {title || "Flashcard"}
              </Text>
              {isBookmarked && (
                <Bookmark size={16} color={colors.gold} fill={colors.gold} />
              )}
            </View>

            {/* Card content */}
            <ScrollView
              style={s.cardContent}
              contentContainerStyle={s.cardContentInner}
              showsVerticalScrollIndicator={false}
            >
              {/* Question */}
              <View style={s.questionSection}>
                {current.caseStem && (
                  <View style={{ marginBottom: 14, padding: 12, borderRadius: 10, backgroundColor: colors.bgInput }}>
                    <Text style={{ marginBottom: 6, fontSize: t.tiny, fontWeight: "700", color: colors.textMuted }}>CASE STEM</Text>
                    <RichText style={[s.questionText, { fontSize: t.body, color: colors.textSecondary }]}>
                      {current.caseStem}
                    </RichText>
                  </View>
                )}
                {current.cardType === "cloze" && current.clozeText ? (
                  <Text
                    style={[
                      s.questionText,
                      {
                        fontSize: visualStyle.questionFontSize,
                        lineHeight: Math.round(visualStyle.questionFontSize * visualStyle.lineHeight),
                        fontFamily: sopFontFamily,
                        color: colors.text,
                      },
                    ]}
                  >
                    {current.clozeText.split("{{blank}}").map((part, i, arr) => (
                      <React.Fragment key={i}>
                        {part}
                        {i < arr.length - 1 && (
                          showBack
                            ? <Text style={{ color: colors.gradeGood, fontWeight: "900" }}>{current.back}</Text>
                            : <Text style={{ color: colors.textMuted, fontStyle: "italic" }}>{"_______"}</Text>
                        )}
                      </React.Fragment>
                    ))}
                  </Text>
                ) : (
                  <RichText
                    style={[
                      s.questionText,
                      {
                        fontSize: visualStyle.questionFontSize,
                        lineHeight: Math.round(visualStyle.questionFontSize * visualStyle.lineHeight),
                        fontFamily: sopFontFamily,
                        color: colors.text,
                      },
                    ]}
                  >
                    {current.front}
                  </RichText>
                )}

                {current.cardType === "flowchart" && current.cardData?.flowchart && (
                  <View style={{ marginTop: 16 }}>
                    {current.cardData.flowchart.nodes.map((node, nodeIndex) => {
                      const flowchart = current.cardData?.flowchart;
                      const outgoingEdges = flowchart?.edges.filter((edge) => edge.fromNodeId === node.id) ?? [];
                      return (
                        <View key={node.id}>
                          <View
                            style={{
                              padding: 12,
                              borderWidth: 1,
                              borderColor: colors.border,
                              borderRadius: node.kind === "decision" ? 22 : 10,
                              backgroundColor: colors.bgCard,
                            }}
                          >
                            {node.kind === "decision" && (
                              <Text style={{ marginBottom: 4, fontSize: t.tiny, color: colors.textMuted }}>DECISION</Text>
                            )}
                            <Text
                              style={{
                                fontSize: visualStyle.richMediaFontSize,
                                lineHeight: Math.round(visualStyle.richMediaFontSize * visualStyle.lineHeight),
                                fontFamily: sopFontFamily,
                                color: colors.text,
                                fontWeight: "600",
                              }}
                            >
                              {node.hideWholeNode && !showBack ? "________________" : flowchartLabel(node.label, showBack)}
                            </Text>
                          </View>
                          {outgoingEdges.length > 0 && (
                            <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: 8, paddingVertical: 8 }}>
                              {outgoingEdges.map((edge) => {
                                const targetIndex = flowchart?.nodes.findIndex((target) => target.id === edge.toNodeId) ?? -1;
                                if (targetIndex < 0) return null;
                                const direction = targetIndex === nodeIndex + 1 ? "↓" : targetIndex > nodeIndex ? "↘" : "↗";
                                return (
                                  <View
                                    key={`${edge.fromNodeId}-${edge.toNodeId}`}
                                    style={{
                                      paddingHorizontal: 9,
                                      paddingVertical: 5,
                                      borderWidth: 1,
                                      borderColor: colors.border,
                                      borderRadius: 999,
                                      backgroundColor: colors.bgCard,
                                    }}
                                  >
                                    <Text style={{ fontSize: t.caption, color: colors.textSecondary }}>
                                      {edge.label || direction}
                                    </Text>
                                  </View>
                                );
                              })}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                )}

                {current.cardType === "table" && currentTable && currentTableLayout && (
                  <ScrollView horizontal style={{ marginTop: 16 }} showsHorizontalScrollIndicator>
                    <View style={{ width: currentTableLayout.width, height: currentTableLayout.height, position: "relative" }}>
                      {currentTableLayout.gridRows.map((row, rowIndex) => {
                        const rowCells = [];
                        for (let columnIndex = 0; columnIndex < currentTable.columns.length; columnIndex += 1) {
                          const merge = currentTableLayout.merges.find((item) =>
                            rowIndex >= item.rowIndex
                            && rowIndex < item.rowIndex + item.rowSpan
                            && columnIndex >= item.columnIndex
                            && columnIndex < item.columnIndex + item.columnSpan
                          );
                          const isMergeAnchor = merge?.rowIndex === rowIndex && merge.columnIndex === columnIndex;
                          if (merge && !isMergeAnchor) {
                            if (columnIndex === merge.columnIndex) {
                              rowCells.push(
                                <View
                                  key={`merge-placeholder-${rowIndex}-${columnIndex}`}
                                  style={{ width: currentTableLayout.cellWidth * merge.columnSpan, height: currentTableLayout.rowHeights[rowIndex] }}
                                />
                              );
                            } else {
                              rowCells.push(<View key={`covered-cell-${rowIndex}-${columnIndex}`} style={{ width: 0 }} />);
                            }
                            continue;
                          }

                          const width = currentTableLayout.cellWidth * (merge?.columnSpan ?? 1);
                          if (merge && merge.rowSpan > 1) {
                            rowCells.push(
                              <View
                                key={`rowspan-placeholder-${rowIndex}-${columnIndex}`}
                                style={{ width, height: currentTableLayout.rowHeights[rowIndex] }}
                              />
                            );
                            continue;
                          }

                          rowCells.push(
                            <View
                              key={`cell-${rowIndex}-${columnIndex}`}
                              style={{
                                width,
                                height: currentTableLayout.rowHeights[rowIndex],
                                justifyContent: "center",
                                padding: 9,
                                backgroundColor: rowIndex === 0 ? colors.accent + "20" : colors.bgCard,
                                borderWidth: 1,
                                borderColor: colors.border,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: visualStyle.richMediaFontSize,
                                  lineHeight: Math.round(visualStyle.richMediaFontSize * visualStyle.lineHeight),
                                  fontFamily: sopFontFamily,
                                  color: rowIndex === 0 ? colors.text : colors.textSecondary,
                                  fontWeight: rowIndex === 0 ? "700" : "400",
                                }}
                              >
                                {row[columnIndex] ?? ""}
                              </Text>
                            </View>
                          );
                        }
                        return (
                          <View
                            key={`row-${rowIndex}`}
                            style={{
                              position: "absolute",
                              top: currentTableLayout.rowTops[rowIndex],
                              left: 0,
                              width: currentTableLayout.width,
                              height: currentTableLayout.rowHeights[rowIndex],
                              flexDirection: "row",
                            }}
                          >
                            {rowCells}
                          </View>
                        );
                      })}
                      {currentTableLayout.merges.filter((merge) => merge.rowSpan > 1).map((merge) => (
                        <View
                          key={`rowspan-${merge.rowIndex}-${merge.columnIndex}`}
                          style={{
                            position: "absolute",
                            top: currentTableLayout.rowTops[merge.rowIndex],
                            left: currentTableLayout.cellWidth * merge.columnIndex,
                            width: currentTableLayout.cellWidth * merge.columnSpan,
                            height: currentTableLayout.rowHeights.slice(merge.rowIndex, merge.rowIndex + merge.rowSpan).reduce((total, height) => total + height, 0),
                            justifyContent: "center",
                            padding: 9,
                            backgroundColor: merge.rowIndex === 0 ? colors.accent + "20" : colors.bgCard,
                            borderWidth: 1,
                            borderColor: colors.border,
                          }}
                        >
                          <Text style={{ fontSize: t.caption, color: merge.rowIndex === 0 ? colors.text : colors.textSecondary, fontWeight: merge.rowIndex === 0 ? "700" : "400" }}>
                            {currentTableLayout.gridRows[merge.rowIndex]?.[merge.columnIndex] ?? ""}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}

                {current.imageUrl && (() => {
                  const maxFrameW = Math.min(SCREEN_WIDTH - 96, isTablet ? 640 : 340);
                  const maxFrameH = Math.min(visualStyle.richMediaFrameHeight, isTablet ? 360 : 260);
                  const ratio = imageAspectRatio ?? (16 / 9);
                  let frameW = maxFrameW;
                  let frameH = frameW / ratio;
                  if (frameH > maxFrameH) {
                    frameH = maxFrameH;
                    frameW = frameH * ratio;
                  }
                  return (
                    <View style={{ alignItems: "center", marginTop: 14 }}>
                      <View style={{ width: frameW, height: frameH, position: "relative" }}>
                        <Image
                          source={{ uri: `${API_BASE_URL}${current.imageUrl}` }}
                          style={{ width: frameW, height: frameH, borderRadius: 8 }}
                          resizeMode="contain"
                          onLoad={(event) => {
                            const src = event.nativeEvent?.source;
                            if (src?.width && src?.height) {
                              setImageAspectRatio(src.width / src.height);
                            }
                          }}
                        />
                        {currentOcclusions.map((box, boxIndex) => {
                          const isRevealed = showBack || revealedMaskIds.includes(box.id);
                          return (
                            <TouchableOpacity
                              key={box.id}
                              activeOpacity={0.85}
                              accessibilityRole="button"
                              accessibilityLabel={isRevealed ? `Occlusion mask ${boxIndex + 1} revealed` : `Tap to reveal occlusion mask ${boxIndex + 1}`}
                              onPress={() => {
                                if (showBack) return;
                                if (cardTypeRules.imageDefaultRevealMode === "all") {
                                  setShowBack(true);
                                  return;
                                }
                                setRevealedMaskIds((prev) =>
                                  prev.includes(box.id) ? prev.filter((id) => id !== box.id) : [...prev, box.id]
                                );
                              }}
                              style={{
                                position: "absolute",
                                left: `${box.x}%`,
                                top: `${box.y}%`,
                                width: `${box.width}%`,
                                height: `${box.height}%`,
                                borderRadius: 4,
                                borderWidth: isRevealed ? 1.5 : 2,
                                borderStyle: isRevealed ? "dashed" : "solid",
                                borderColor: isRevealed ? "rgba(13, 148, 136, 0.55)" : "#0d9488",
                                backgroundColor: isRevealed ? "transparent" : "#0d9488",
                                alignItems: "center",
                                justifyContent: "center",
                                paddingHorizontal: 4,
                              }}
                            >
                              {!isRevealed && box.label?.trim() ? (
                                <Text numberOfLines={1} style={{ color: "#ffffff", fontSize: 11, fontWeight: "700", textAlign: "center" }}>
                                  {box.label.trim()}
                                </Text>
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      {currentOcclusions.length > 0 && !showBack && (
                        <Text style={{ marginTop: 6, fontSize: 11, color: colors.textMuted, textAlign: "center" }}>
                          Tap any mask to reveal single answer
                        </Text>
                      )}
                    </View>
                  );
                })()}
              </View>

              {/* Answer (visible after reveal) */}
              {showBack && (
                <View style={s.answerSection}>
                  <View style={s.answerDivider}>
                    <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
                    <Text style={[s.dividerLabel, { fontSize: t.tiny, color: colors.textMuted }]}>ANSWER</Text>
                    <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
                  </View>

                  {current.cardType !== "cloze" && current.back?.trim() && (
                    <RichText
                      style={[
                        s.answerText,
                        {
                          fontSize: visualStyle.answerFontSize,
                          lineHeight: Math.round(visualStyle.answerFontSize * visualStyle.lineHeight),
                          fontFamily: sopFontFamily,
                          color: colors.textSecondary,
                        },
                      ]}
                    >
                      {current.back}
                    </RichText>
                  )}

                  {current.audioUrl && (
                    <TouchableOpacity style={[s.audioBtn, { backgroundColor: isDark ? "rgba(165,214,167,0.15)" : "rgba(129,199,132,0.1)", borderColor: isDark ? "rgba(165,214,167,0.3)" : "rgba(129,199,132,0.3)" }]} onPress={toggleAudioPlayback} accessibilityLabel={isPlayingAudio ? "Pause audio" : "Play audio"} accessibilityRole="button">
                      {isPlayingAudio
                        ? <Pause size={18} color={colors.purple} style={{ marginRight: 8 }} />
                        : <Play  size={18} color={colors.purple} style={{ marginRight: 8 }} />}
                      <Text style={[s.audioBtnText, { fontSize: t.caption, color: colors.purple }]}>
                        {isPlayingAudio ? "Pause" : "Play Audio"}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </ScrollView>
          </TouchableOpacity>
        </Animated.View>
      </View>

      {/* ── Bottom action area (outside animated card) ── */}
      <SafeAreaView style={s.bottomBar}>
        {!showBack ? (
          <TouchableOpacity
            style={[s.tapToRevealBtn, { borderColor: colors.accent }]}
            onPress={() => setShowBack(true)}
            accessibilityLabel="Tap to see answer"
            accessibilityRole="button"
          >
            <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.accent }}>Tap to see answer</Text>
          </TouchableOpacity>
        ) : (
          <View style={s.actionButtonRow}>
            <TouchableOpacity
              style={s.actionBtnWrap}
              onPress={() => submitGrade(1)}
              disabled={grading}
              accessibilityLabel="Don't know"
              accessibilityRole="button"
            >
              <View style={[s.actionBtnCircle, { backgroundColor: colors.gradeAgain + "15" }]}>
                <X size={22} color={colors.gradeAgain} strokeWidth={2.5} />
              </View>
              <Text style={[s.actionBtnLabel, { fontSize: t.tiny, color: colors.gradeAgain }]}>Don't know</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.actionBtnWrap}
              onPress={() => submitGrade(3)}
              disabled={grading}
              accessibilityLabel="Hard"
              accessibilityRole="button"
            >
              <View style={[s.actionBtnCircle, { backgroundColor: colors.gradeHard + "15" }]}>
                <AlertTriangle size={22} color={colors.gradeHard} strokeWidth={2} />
              </View>
              <Text style={[s.actionBtnLabel, { fontSize: t.tiny, color: colors.gradeHard }]}>Hard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.actionBtnWrap}
              onPress={() => submitGrade(4)}
              disabled={grading}
              accessibilityLabel="Know"
              accessibilityRole="button"
            >
              <View style={[s.actionBtnCircle, { backgroundColor: colors.gradeGood + "15" }]}>
                <Check size={22} color={colors.gradeGood} strokeWidth={2.5} />
              </View>
              <Text style={[s.actionBtnLabel, { fontSize: t.tiny, color: colors.gradeGood }]}>Know</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={s.actionBtnWrap}
              onPress={() => submitGrade(5)}
              disabled={grading}
              accessibilityLabel="Easy"
              accessibilityRole="button"
            >
              <View style={[s.actionBtnCircle, { backgroundColor: colors.gradeEasy + "15" }]}>
                <CheckCheck size={22} color={colors.gradeEasy} strokeWidth={2.5} />
              </View>
              <Text style={[s.actionBtnLabel, { fontSize: t.tiny, color: colors.gradeEasy }]}>Easy</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
  },

  // ── Empty / done state ──
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  doneCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  doneTitle: {
    fontWeight: "800",
    marginTop: 16,
    marginBottom: 10,
    letterSpacing: -0.5,
  },
  doneSubtitle: {
    textAlign: "center",
    paddingHorizontal: 40,
  },
  refreshBtn: {
    marginTop: 28,
    paddingHorizontal: 36,
    paddingVertical: 16,
    borderRadius: 16,
  },

  // ── Full-screen card ──
  fullCard: {
    ...StyleSheet.absoluteFillObject,
  },
  cardTouchable: {
    flex: 1,
  },

  // ── Top bar ──
  topBar: {
    zIndex: 10,
    paddingTop: 4,
  },
  progressBarContainer: {
    height: 5,
    marginHorizontal: 20,
    borderRadius: 3,
    marginTop: 4,
    overflow: "hidden",
  },
  progressBarFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 3,
  },
  progressBarSegment: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 3,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  counterText: {
    fontWeight: "800",
    letterSpacing: 0.5,
  },

  // ── Stacked card area ──
  cardArea: {
    flex: 1,
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
  },
  stackedCard: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 24,
    borderWidth: 2,
  },
  stackedCard2: {
    transform: [{ scale: 0.92 }, { translateY: -14 }],
    opacity: 0.3,
  },
  stackedCard1: {
    transform: [{ scale: 0.96 }, { translateY: -7 }],
    opacity: 0.5,
  },
  mainCard: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 2.5,
    overflow: "hidden",
  },

  // ── Topic strip ──
  topicStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },
  topicText: {
    fontWeight: "700",
    letterSpacing: 0.5,
    flex: 1,
  },

  // ── Card content ──
  cardContent: {
    flex: 1,
  },
  cardContentInner: {
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 40,
    justifyContent: "center",
    flexGrow: 1,
  },
  questionSection: {
    alignItems: "center",
  },
  questionText: {
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  cardImage: {
    width: "100%",
    marginTop: 24,
    borderRadius: 20,
  },

  // ── Answer section ──
  answerSection: {
    marginTop: 32,
    alignItems: "center",
    width: "100%",
  },
  answerDivider: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 24,
    width: "100%",
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerLabel: {
    fontWeight: "700",
    marginHorizontal: 16,
    letterSpacing: 2,
  },
  answerText: {
    textAlign: "center",
  },
  audioBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 28,
    borderWidth: 1,
  },
  audioBtnText: {
    fontWeight: "700",
  },

  // ── Bottom bar (outside card) ──
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  tapToRevealBtn: {
    borderWidth: 2,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  actionButtonRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingVertical: 4,
  },
  actionBtnWrap: {
    alignItems: "center",
    gap: 6,
  },
  actionBtnCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtnLabel: {
    fontWeight: "700",
    letterSpacing: 0.3,
  },

  // ── Swipe label overlay ──
  swipeLabelWrapper: {
    position: "absolute",
    zIndex: 20,
  },
  swipeLabelBadge: {
    borderWidth: 2.5,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 8,
    backgroundColor: "rgba(0,0,0,0.05)",
  },
  swipeLabelText: {
    fontWeight: "800",
    letterSpacing: 1.5,
  },

  // ── Card ID badge ──
  idBadge: {
    height: 36,
    paddingHorizontal: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  idBadgeText: {
    fontWeight: "700",
    letterSpacing: 1,
    opacity: 0.4,
  },

  // ── "Saved" flash badge ──
  savedBadge: {
    position: "absolute",
    alignSelf: "center",
    top: "40%",
    backgroundColor: "rgba(0,0,0,0.65)",
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingVertical: 12,
    zIndex: 25,
  },
  savedBadgeText: {
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  // ── Onboarding gesture hint overlay ──
  hintOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
    zIndex: 30,
    flexDirection: "column",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 100,
  },
  hintRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  hintChip: {
    borderWidth: 2,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: "rgba(0,0,0,0.7)",
  },
  hintChipText: {
    fontWeight: "800",
    letterSpacing: 0.5,
  },
});
