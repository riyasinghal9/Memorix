import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  Alert, Animated, Dimensions, Image, PanResponder, Share,
  SafeAreaView, ScrollView, StatusBar, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api, API_BASE_URL } from "../api";
import { queueGrade, useOfflineSync } from "../offlineQueue";
import { ChevronLeft, Play, Pause, Bookmark } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";
import { useShake } from "../hooks/useShake";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { RichText } from "../components/RichText";
import * as SecureStore from "expo-secure-store";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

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
    imageUrl?: string | null;
    audioUrl?: string | null;
  };
  progress: any | null;
};

// grade: 1=Again, 3=Hard, 4=Good, 5=Easy
// Zone: left/right from swipe direction · top/bottom from where finger starts
type SwipeLabel = {
  text: "AGAIN" | "HARD" | "GOOD" | "EASY" | "UNDO" | "SAVE";
  color: string;
  side: "left" | "right" | "top" | "bottom";
  zone: "top" | "bottom";
};

const GRADE_COLORS = {
  AGAIN: "#FF4757",
  HARD:  "#FFA502",
  GOOD:  "#2ED573",
  EASY:  "#1E90FF",
} as const;

export function StudyScreen({ route, navigation }: Props) {
  const { deckId, title } = route.params;
  const { typography: t, isTablet } = useResponsive();
  const { colors, isDark } = useTheme();

  const [queue, setQueue]       = useState<QueueItem[]>([]);
  const [index, setIndex]       = useState(0);
  const [showBack, setShowBack] = useState(false);
  const [grading, setGrading]   = useState(false);
  const [audioSource, setAudioSource] = useState<string | null>(null);
  const [swipeLabel, setSwipeLabel]   = useState<SwipeLabel | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [showHint, setShowHint]         = useState(false);

  const player       = useAudioPlayer(audioSource ? { uri: audioSource } : undefined);
  const playerStatus = useAudioPlayerStatus(player);
  const isPlayingAudio = playerStatus.playing;
  const current = useMemo(() => queue[index]?.card ?? null, [queue, index]);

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
  const savedAnim   = useRef(new Animated.Value(0)).current;  // "★ Saved" flash
  const hintAnim    = useRef(new Animated.Value(0)).current;  // hint overlay fade

  // Hint tracking: persisted with SecureStore across sessions
  const hintCountRef       = useRef(0);
  const hintShownForCard   = useRef(false);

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

  // Reset bookmark state on each new card
  useEffect(() => {
    setIsBookmarked(false);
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

  // Stable refs — fix stale closures inside PanResponder
  const submitGradeRef      = useRef<(grade: number) => Promise<void>>(async () => {});
  const handleUndoRef       = useRef<() => Promise<void>>(async () => {});
  const lastGradedCardIdRef = useRef<string | null>(null);
  const isBookmarkedRef     = useRef(false);
  const currentRef          = useRef(current);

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
            ? { text: "UNDO", color: "#9B59B6", side: "top", zone: "top" }
            : null
          );
          return;
        }

        if (isDownward) {
          translateX.setValue(0);
          translateY.setValue(g.dy);
          setSwipeLabel(g.dy > 40
            ? { text: "SAVE", color: "#F9CA24", side: "bottom", zone: "bottom" }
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
            api.bookmarkCard(currentRef.current?.id ?? "").catch(() => {});
            // Flash "★ Saved" badge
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
          navigation.replace("SessionSummary", { summary, deckTitle: title });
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

  const progress = queue.length > 0 ? ((index + 1) / queue.length) * 100 : 0;

  // ── Empty / done state ──
  if (!current) {
    return (
      <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
        <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />
        <View style={[s.emptyContainer, { backgroundColor: colors.bg }]}>
          <View style={[s.doneCircle, { backgroundColor: colors.bgInput }]}>
            <Text style={{ fontSize: t.splashLogo, fontWeight: "700", color: "#E8646A" }}>Done</Text>
          </View>
          <Text style={[s.doneTitle, { fontSize: t.logoText, color: colors.text }]}>All Done!</Text>
          <Text style={[s.doneSubtitle, { fontSize: t.body, color: colors.textMuted }]}>
            You've reviewed all due cards.{"\n"}Come back later or refresh.
          </Text>
          <TouchableOpacity style={s.refreshBtn} onPress={load}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Refresh Queue</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── Main card UI ──
  return (
    <View style={[s.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      <Animated.View
        style={[
          s.fullCard,
          { backgroundColor: colors.bgCard },
          { transform: [{ translateX }, { translateY }, { rotate: cardRotation }] },
        ]}
        {...panResponder.panHandlers}
      >
        {/* Grade/undo/save label overlay */}
        {swipeLabel && (() => {
          const isTop    = swipeLabel.side === "top";
          const isBottom = swipeLabel.side === "bottom";
          const isLeft   = swipeLabel.side === "left";
          const posStyle = isTop
            ? { alignSelf: "center" as const, top: SCREEN_HEIGHT * 0.35 }
            : isBottom
              ? { alignSelf: "center" as const, bottom: SCREEN_HEIGHT * 0.3 }
              : swipeLabel.zone === "top"
                ? { top: 110,    ...(isLeft ? { left: 24 } : { right: 24 }) }
                : { bottom: 130, ...(isLeft ? { left: 24 } : { right: 24 }) };
          const rotateStyle = (isTop || isBottom)
            ? {}
            : { transform: [{ rotate: swipeLabel.zone === "top"
                ? (isLeft ? "-12deg" : "12deg")
                : (isLeft ? "-20deg" : "20deg") }] };
          return (
            <View style={[s.swipeLabelWrapper, posStyle, { pointerEvents: "none" }]}>
              <View style={[s.swipeLabelBadge, { borderColor: swipeLabel.color }, rotateStyle]}>
                <Text style={[s.swipeLabelText, { color: swipeLabel.color }]}>
                  {swipeLabel.text}
                </Text>
              </View>
            </View>
          );
        })()}

        {/* "★ Saved" flash badge */}
        <Animated.View style={[s.savedBadge, { opacity: savedAnim }]} pointerEvents="none">
          <Text style={s.savedBadgeText}>★ Saved</Text>
        </Animated.View>

        {/* Onboarding gesture hint overlay (first 25 cards) */}
        {showHint && (
          <Animated.View style={[s.hintOverlay, { opacity: hintAnim }]} pointerEvents="none">
            <View style={s.hintRow}>
              <View style={[s.hintChip, { borderColor: GRADE_COLORS.HARD }]}>
                <Text style={[s.hintChipText, { color: GRADE_COLORS.HARD }]}>↖ Hard</Text>
              </View>
              <View style={[s.hintChip, { borderColor: "#9B59B6" }]}>
                <Text style={[s.hintChipText, { color: "#9B59B6" }]}>↑ Undo</Text>
              </View>
              <View style={[s.hintChip, { borderColor: GRADE_COLORS.EASY }]}>
                <Text style={[s.hintChipText, { color: GRADE_COLORS.EASY }]}>↗ Easy</Text>
              </View>
            </View>
            <View style={{ flex: 1 }} />
            <View style={s.hintRow}>
              <View style={[s.hintChip, { borderColor: GRADE_COLORS.AGAIN }]}>
                <Text style={[s.hintChipText, { color: GRADE_COLORS.AGAIN }]}>↙ Again</Text>
              </View>
              <View style={[s.hintChip, { borderColor: "#F9CA24" }]}>
                <Text style={[s.hintChipText, { color: "#F9CA24" }]}>↓ Save</Text>
              </View>
              <View style={[s.hintChip, { borderColor: GRADE_COLORS.GOOD }]}>
                <Text style={[s.hintChipText, { color: GRADE_COLORS.GOOD }]}>↘ Good</Text>
              </View>
            </View>
          </Animated.View>
        )}

        <TouchableOpacity
          activeOpacity={1}
          onPress={handleTap}
          style={s.cardTouchable}
        >
          {/* Top: progress bar + counter */}
          <SafeAreaView style={s.topOverlay}>
            <View style={s.progressBarContainer}>
              <View style={[s.progressBarFill, { width: `${progress}%` }]} />
            </View>
            <View style={s.topRow}>
                <TouchableOpacity
                  onPress={() => navigation.goBack()}
                  style={[
                    s.backButton,
                    { backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.06)" },
                  ]}
                >
                  <ChevronLeft size={22} color={colors.text} strokeWidth={2.5} />
                </TouchableOpacity>
              <Text style={[s.counterText, { fontSize: t.label, color: colors.textMuted }]}>
                {index + 1} / {queue.length}
              </Text>
              <TouchableOpacity
                style={s.idBadge}
                onPress={() => Share.share({ message: `Memorix Card ID: ${current.id}` })}
              >
                <Text style={[s.idBadgeText, { fontSize: t.tiny, color: colors.textMuted }]}>
                  {current.id.length <= 8
                    ? current.id.toUpperCase()
                    : current.id.slice(0, 6).toUpperCase()}
                </Text>
              </TouchableOpacity>
              {isBookmarked && (
                <Bookmark size={18} color="#F9CA24" fill="#F9CA24" />
              )}
            </View>
          </SafeAreaView>

          {/* Card content */}
          <ScrollView
            style={s.cardContent}
            contentContainerStyle={s.cardContentInner}
            showsVerticalScrollIndicator={false}
          >
            {/* Question */}
            <View style={s.questionSection}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <View style={s.sectionPill}>
                  <Text style={[s.sectionPillText, { fontSize: t.tiny }]}>
                    {current.cardType === "cloze" ? "FILL IN" : "QUESTION"}
                  </Text>
                </View>
                {current.category && (
                  <View style={[
                    s.sectionPill,
                    { backgroundColor: current.category === "conceptual" ? "#E8F5E9" : "#E3F2FD" },
                  ]}>
                    <Text style={{
                      fontSize: t.tiny, fontWeight: "700", letterSpacing: 0.5,
                      color: current.category === "conceptual" ? "#2E7D32" : "#1565C0",
                    }}>
                      {current.category === "conceptual" ? "CONCEPTUAL" : "FACTUAL"}
                    </Text>
                  </View>
                )}
              </View>

              {current.cardType === "cloze" && current.clozeText ? (
                <Text style={[s.questionText, { fontSize: t.cardQuestion + 2, color: colors.text }]}>
                  {current.clozeText.split("{{blank}}").map((part, i, arr) => (
                    <React.Fragment key={i}>
                      {part}
                      {i < arr.length - 1 && (
                        showBack
                          ? <Text style={{ color: "#2ED573", fontWeight: "900" }}>{current.back}</Text>
                          : <Text style={{ color: colors.textMuted, fontStyle: "italic" }}>{"_______"}</Text>
                      )}
                    </React.Fragment>
                  ))}
                </Text>
              ) : (
                <RichText style={[s.questionText, { fontSize: t.cardQuestion + 2, color: colors.text }]}>
                  {current.front}
                </RichText>
              )}

              {current.imageUrl && (
                <Image
                  source={{ uri: `${API_BASE_URL}${current.imageUrl}` }}
                  style={[s.cardImage, { height: isTablet ? 260 : 180 }]}
                  resizeMode="contain"
                />
              )}
            </View>

            {/* Answer (visible after reveal) */}
            {showBack && (
              <View style={s.answerSection}>
                <View style={s.answerDivider}>
                  <View style={s.dividerLine} />
                  <Text style={[s.dividerLabel, { fontSize: t.tiny }]}>ANSWER</Text>
                  <View style={s.dividerLine} />
                </View>

                {current.cardType !== "cloze" && (
                  <RichText style={[s.answerText, { fontSize: t.body + 1, color: colors.textSecondary }]}>
                    {current.back}
                  </RichText>
                )}

                {current.audioUrl && (
                  <TouchableOpacity style={s.audioBtn} onPress={toggleAudioPlayback}>
                    {isPlayingAudio
                      ? <Pause size={18} color="#6C63FF" style={{ marginRight: 8 }} />
                      : <Play  size={18} color="#6C63FF" style={{ marginRight: 8 }} />}
                    <Text style={[s.audioBtnText, { fontSize: t.caption }]}>
                      {isPlayingAudio ? "Pause" : "Play Audio"}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>

          {/* Bottom hint strip */}
          <SafeAreaView style={s.bottomOverlay}>
            {!showBack ? (
              // Before reveal
              <View style={s.hintContainer}>
                <Text style={[s.hintText, { fontSize: t.small, color: colors.textMuted }]}>
                  Double tap · Shake to reveal
                </Text>
              </View>
            ) : (
              // After reveal — show 4-zone direction hint + undo
              <View style={s.swipeHintRow}>
                <View style={s.swipeHintBlock}>
                  <Text style={[s.swipeHintItem, { color: GRADE_COLORS.HARD }]}>↖ Hard</Text>
                  <Text style={[s.swipeHintItem, { color: GRADE_COLORS.AGAIN, marginTop: 3 }]}>↙ Again</Text>
                </View>

                {lastGradedCardId ? (
                  <View style={{ alignItems: "center", gap: 4 }}>
                    <TouchableOpacity style={s.undoBtn} onPress={handleUndo} disabled={undoing}>
                      <Text style={[s.undoBtnText, { fontSize: t.tiny }]}>
                        {undoing ? "..." : "↑ Undo"}
                      </Text>
                    </TouchableOpacity>
                    <Text style={[s.undoBtnText, { fontSize: t.tiny, color: "#F9CA24", opacity: 0.8 }]}>
                      ↓ Save
                    </Text>
                  </View>
                ) : (
                  <Text style={[s.undoBtnText, { fontSize: t.tiny, color: "#F9CA24", opacity: 0.6 }]}>
                    ↓ Save
                  </Text>
                )}

                <View style={[s.swipeHintBlock, { alignItems: "flex-end" }]}>
                  <Text style={[s.swipeHintItem, { color: GRADE_COLORS.EASY }]}>Easy ↗</Text>
                  <Text style={[s.swipeHintItem, { color: GRADE_COLORS.GOOD, marginTop: 3 }]}>Good ↘</Text>
                </View>
              </View>
            )}
          </SafeAreaView>
        </TouchableOpacity>
      </Animated.View>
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
  },
  doneCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  doneTitle: {
    fontWeight: "700",
    marginTop: 20,
    marginBottom: 8,
  },
  doneSubtitle: {
    textAlign: "center",
    paddingHorizontal: 40,
    lineHeight: 22,
  },
  refreshBtn: {
    marginTop: 24,
    backgroundColor: "#E8646A",
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },

  // ── Full-screen card ──
  fullCard: {
    ...StyleSheet.absoluteFillObject,
  },
  cardTouchable: {
    flex: 1,
  },

  // ── Swipe label overlay ──
  swipeLabelWrapper: {
    position: "absolute",
    zIndex: 20,
  },  swipeLabelBadge: {
    borderWidth: 2,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  swipeLabelText: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 1,
  },

  // ── Top overlay ──
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingTop: 4,
  },
  progressBarContainer: {
    height: 3,
    backgroundColor: "rgba(0,0,0,0.08)",
    marginHorizontal: 16,
    borderRadius: 2,
    marginTop: 4,
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#E8646A",
    borderRadius: 2,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  backArrow: {
    fontWeight: "600",
    marginTop: -2,
  },
  counterText: {
    fontWeight: "700",
  },

  // ── Card content ──
  cardContent: {
    flex: 1,
    marginTop: 100,
    marginBottom: 120,
  },
  cardContentInner: {
    paddingHorizontal: 28,
    paddingTop: 20,
    paddingBottom: 40,
    justifyContent: "center",
    flexGrow: 1,
  },
  questionSection: {
    alignItems: "center",
  },
  sectionPill: {
    backgroundColor: "rgba(0,0,0,0.05)",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 16,
  },
  sectionPillText: {
    fontWeight: "600",
    color: "#8E8E93",
    letterSpacing: 1,
  },
  questionText: {
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 32,
  },
  cardImage: {
    width: "100%",
    marginTop: 20,
    borderRadius: 16,
  },

  // ── Answer section ──
  answerSection: {
    marginTop: 28,
    alignItems: "center",
    width: "100%",
  },
  answerDivider: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    width: "100%",
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(0,0,0,0.1)",
  },
  dividerLabel: {
    fontWeight: "500",
    color: "rgba(0,0,0,0.25)",
    marginHorizontal: 14,
    letterSpacing: 1,
  },
  answerText: {
    textAlign: "center",
    lineHeight: 26,
  },
  audioBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: "rgba(108,99,255,0.1)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(108,99,255,0.3)",
  },
  audioBtnText: {
    fontWeight: "600",
    color: "#6C63FF",
  },

  // ── Bottom overlay ──
  bottomOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },

  // Before reveal — "double tap to reveal" hint
  hintContainer: {
    alignItems: "center",
    paddingBottom: 40,
  },
  hintText: {
    fontWeight: "600",
  },

  // After reveal — swipe direction hints
  swipeHintRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingBottom: 36,
    paddingTop: 8,
  },
  swipeHintBlock: {
    flex: 1,
  },
  swipeHintItem: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
    opacity: 0.8,
  },

  // Undo
  undoBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignSelf: "center",
  },
  undoBtnText: {
    color: "rgba(0,0,0,0.45)",
    fontWeight: "700",
  },
  undoPlaceholder: {
    width: 64,
  },

  // ── Card ID badge (top-right) ──
  idBadge: {
    height: 36,
    paddingHorizontal: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  idBadgeText: {
    fontWeight: "700",
    letterSpacing: 0.8,
    opacity: 0.5,
  },

  // ── "★ Saved" flash badge ──
  savedBadge: {
    position: "absolute",
    alignSelf: "center",
    top: "40%",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 10,
    zIndex: 25,
  },
  savedBadgeText: {
    color: "#F9CA24",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: 1,
  },

  // ── Onboarding gesture hint overlay ──
  hintOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.12)",
    zIndex: 30,
    flexDirection: "column",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 100,
  },
  hintRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  hintChip: {
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  hintChipText: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
});
