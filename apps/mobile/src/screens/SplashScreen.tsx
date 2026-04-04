import React, { useEffect } from "react";
import { View, Text, StyleSheet } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "Splash">;

export function SplashScreen({ navigation }: Props) {
  const { typography, scale } = useResponsive();
  const { colors } = useTheme();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.replace("Login");
    }, 3000);
    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={styles.middle}>
        <Text style={[styles.logo, { fontSize: typography.splashLogo }]}>Memorix</Text>
        <View style={[styles.underline, { width: scale(80), height: scale(3), marginTop: scale(12) }]} />
      </View>

      <View style={styles.bottom}>
        <Text style={[styles.quote, { fontSize: typography.body, lineHeight: typography.body * 1.6 }]}>
          Your Rank Remembers
        </Text>
        <Text style={[styles.quote, { fontSize: typography.body, lineHeight: typography.body * 1.6 }]}>
          What You Forget
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFF",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 60,
  },
  middle: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  logo: {
    fontWeight: "300",
    color: "#FF6B6B",
    letterSpacing: 2,
  },
  underline: {
    backgroundColor: "#FF6B6B",
  },
  bottom: {
    alignItems: "center",
    paddingBottom: 40,
  },
  quote: {
    color: "#FF6B6B",
    fontWeight: "300",
    letterSpacing: 1,
  },
});
