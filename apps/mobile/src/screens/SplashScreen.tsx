import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, Animated } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { LinearGradient } from "expo-linear-gradient";
import { Sparkles } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";
import { getToken } from "../api";

type Props = NativeStackScreenProps<RootStackParamList, "Splash">;

export function SplashScreen({ navigation }: Props) {
  const { typography, scale } = useResponsive();
  const { colors, isDark } = useTheme();

  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.8)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const taglineTranslate = useRef(new Animated.Value(20)).current;
  const dotScale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(logoOpacity, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1, friction: 8, tension: 40, useNativeDriver: true }),
      ]),
      Animated.timing(dotScale, { toValue: 1, duration: 300, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(taglineOpacity, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(taglineTranslate, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();

    const timer = setTimeout(async () => {
      try {
        const token = await getToken();
        navigation.replace(token ? "MainTabs" : "Login");
      } catch {
        navigation.replace("Login");
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <LinearGradient
      colors={[colors.bg, isDark ? colors.bgSecondary : colors.bgGradientEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.container]}
    >
      {/* Decorative background circles */}
      <View style={[styles.bgCircle1, { backgroundColor: colors.accent + "0C" }]} />
      <View style={[styles.bgCircle2, { backgroundColor: colors.purple + "0A" }]} />

      <View style={styles.middle}>
        <Animated.View style={{ opacity: logoOpacity, transform: [{ scale: logoScale }], alignItems: "center" }}>
          {/* Logo icon */}
          <LinearGradient
            colors={[colors.accent + "25", colors.accent + "10"]}
            style={styles.logoIcon}
          >
            <Sparkles size={scale(32)} color={colors.accent} />
          </LinearGradient>
          <Text style={[styles.logo, { fontSize: typography.splashLogo, color: colors.text }]}>
            Memor<Text style={{ color: colors.accent }}>ix</Text>
          </Text>
        </Animated.View>
        <Animated.View style={[styles.dotRow, { opacity: dotScale, transform: [{ scale: dotScale }] }]}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <View style={[styles.dot, { backgroundColor: colors.purple }]} />
          <View style={[styles.dot, { backgroundColor: colors.gold }]} />
        </Animated.View>
      </View>

      <Animated.View style={[styles.bottom, { opacity: taglineOpacity, transform: [{ translateY: taglineTranslate }] }]}>
        <Text style={[styles.tagline, { fontSize: typography.body, color: colors.textMuted }]}>
          Your Rank Remembers
        </Text>
        <Text style={[styles.taglineBold, { fontSize: typography.body, color: colors.textSecondary }]}>
          What You Forget
        </Text>
      </Animated.View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 60,
    overflow: "hidden",
  },
  bgCircle1: {
    position: "absolute",
    width: 400,
    height: 400,
    borderRadius: 200,
    top: -100,
    right: -100,
  },
  bgCircle2: {
    position: "absolute",
    width: 300,
    height: 300,
    borderRadius: 150,
    bottom: -50,
    left: -80,
  },
  middle: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  logoIcon: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  logo: {
    fontWeight: "200",
    letterSpacing: 6,
  },
  dotRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 20,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bottom: {
    alignItems: "center",
    paddingBottom: 50,
  },
  tagline: {
    fontWeight: "300",
    letterSpacing: 2,
    marginBottom: 4,
  },
  taglineBold: {
    fontWeight: "600",
    letterSpacing: 2,
  },
});
