import React, { useState, useEffect, useRef } from "react";
import { Alert, Pressable, Text, TextInput, View, ScrollView, KeyboardAvoidingView, Platform, Animated, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { api, setToken } from "../api";
import type { RootStackParamList } from "../App";
import { Mail, Lock, Eye, EyeOff, ArrowRight, User, Sparkles, Check } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;

export function LoginScreen({ navigation }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "otp" | "reset">("login");
  const [busy, setBusy] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [otpSessionToken, setOtpSessionToken] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const { typography, scale, contentMaxWidth, horizontalPadding, isTablet } = useResponsive();
  const { colors, isDark } = useTheme();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  async function onSubmit() {
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert("Invalid Email", "Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      Alert.alert("Weak Password", "Password must be at least 6 characters.");
      return;
    }
    try {
      setBusy(true);
      const res = mode === "login"
        ? await api.login(trimmedEmail, password)
        : await api.register(trimmedEmail, password, displayName.trim() || undefined);
      if (res?.requiresOtp && res?.sessionToken) {
        setOtpSessionToken(res.sessionToken);
        setOtpCode("");
        setResendCooldown(60);
        setMode("otp");
        return;
      }
      await setToken(res.token);
      navigation.replace("MainTabs");
    } catch (e: any) {
      Alert.alert("Auth failed", e?.message ?? "Unknown error");
    } finally {
      setBusy(false);
    }
  }

  async function onForgotPassword() {
    if (!email.trim()) { Alert.alert("Email required", "Please enter your email address."); return; }
    try {
      setBusy(true);
      await api.forgotPassword(email.trim());
      setForgotSent(true);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Unknown error");
    } finally { setBusy(false); }
  }

  async function onVerifyOtp() {
    if (!otpSessionToken || otpCode.length !== 6) return;
    try {
      setBusy(true);
      const res = await api.verifyOtp(otpSessionToken, otpCode);
      await setToken(res.token);
      navigation.replace("MainTabs");
    } catch (e: any) {
      Alert.alert("Incorrect code", e?.message ?? "Unknown error");
      setOtpCode("");
    } finally { setBusy(false); }
  }

  async function onResendOtp() {
    if (!otpSessionToken || resendCooldown > 0) return;
    try {
      setBusy(true);
      const res = await api.resendOtp(otpSessionToken);
      setOtpSessionToken(res.sessionToken);
      setOtpCode("");
      setResendCooldown(60);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not resend code");
    } finally { setBusy(false); }
  }

  const maxW = contentMaxWidth();

  const inputWrapper = (focused: boolean) => ([
    s.inputRow,
    {
      borderColor: focused ? colors.accent : "transparent",
      backgroundColor: colors.bgCard,
      borderRadius: scale(16),
      paddingHorizontal: scale(16),
      ...colors.cardShadow,
    },
  ]);

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: colors.bg }]}>
      <View style={[s.bgBlob1, { backgroundColor: colors.accent + "0A" }]} />
      <View style={[s.bgBlob2, { backgroundColor: colors.purple + "08" }]} />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: isTablet ? "center" : "stretch",
            paddingHorizontal: horizontalPadding(),
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={{
            width: "100%",
            maxWidth: maxW,
            flex: isTablet ? undefined : 1,
            paddingTop: isTablet ? 60 : 50,
            paddingBottom: 20,
            justifyContent: "space-between",
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          }}>
            {/* Brand */}
            <View>
              <View style={s.brandRow}>
                <View style={[s.brandIcon, { backgroundColor: colors.accent + "18" }]}>
                  <Sparkles size={18} color={colors.accent} />
                </View>
                <Text style={{ fontSize: typography.label, fontWeight: "700", color: colors.accent, letterSpacing: 2, textTransform: "uppercase" }}>
                  Memorix
                </Text>
              </View>
              <Text style={{
                fontSize: scale(30),
                fontWeight: "800",
                color: colors.text,
                marginBottom: scale(8),
                marginTop: scale(24),
                letterSpacing: -0.5,
                lineHeight: scale(40),
              }} accessibilityRole="header">
                {mode === "login" ? "Welcome Back" : mode === "register" ? "Create Account" : mode === "otp" ? "Verify Identity" : mode === "reset" ? "New Password" : "Reset Password"}
              </Text>
              <Text style={{ fontSize: typography.body, color: colors.textMuted, lineHeight: typography.body * 1.6 }}>
                {mode === "login" ? "Log in to continue your learning journey"
                  : mode === "register" ? "Start mastering with spaced repetition"
                  : mode === "otp" ? "Enter the 6-digit code sent to your phone"
                  : mode === "reset" ? "Enter the token from your email and set a new password"
                  : "Enter your email to receive a reset link"}
              </Text>
            </View>

            {/* OTP Mode */}
            {mode === "otp" ? (
              <View style={{ gap: scale(16), marginTop: scale(40) }}>
                <View style={{ gap: scale(8) }}>
                  <Text style={[s.inputLabel, { fontSize: typography.small, color: colors.textMuted }]}>VERIFICATION CODE</Text>
                  <TextInput
                    autoFocus
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="000000"
                    value={otpCode}
                    onChangeText={setOtpCode}
                    editable={!busy}
                    placeholderTextColor={colors.textMuted + "40"}
                    accessibilityLabel="Verification code"
                    style={[s.otpInput, {
                      borderColor: otpCode ? colors.success : "transparent",
                      fontSize: scale(28),
                      color: colors.text,
                      backgroundColor: colors.bgCard,
                      borderRadius: scale(16),
                      padding: scale(16),
                      ...colors.cardShadow,
                    }]}
                  />
                </View>
                <View style={{ gap: scale(12), marginTop: scale(20) }}>
                  <Pressable
                    onPress={onVerifyOtp}
                    disabled={busy || otpCode.length !== 6}
                    style={({ pressed }) => [s.primaryBtn, {
                      borderRadius: scale(16),
                      opacity: pressed ? 0.9 : 1,
                      overflow: "hidden" as const,
                      ...colors.cardShadowLg,
                    }]}
                  >
                    <LinearGradient
                      colors={busy || otpCode.length !== 6 ? [colors.accent + "40", colors.accent + "40"] : [colors.accent, colors.accentGradientEnd]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", padding: scale(18), borderRadius: scale(16) }}
                    >
                      <Text style={[s.primaryBtnText, { fontSize: typography.body, color: colors.textInverse }]}>
                        {busy ? "Verifying…" : "Verify Code"}
                      </Text>
                      {!busy && <ArrowRight size={18} color={colors.textInverse} style={{ marginLeft: 8 }} />}
                    </LinearGradient>
                  </Pressable>
                  <Pressable
                    onPress={onResendOtp}
                    disabled={busy || resendCooldown > 0}
                    style={({ pressed }) => [s.secondaryBtn, {
                      ...colors.cardShadow,
                      backgroundColor: colors.bgCard,
                      padding: scale(14),
                      borderRadius: scale(16),
                      opacity: resendCooldown > 0 ? 0.4 : pressed ? 0.7 : 1,
                    }]}
                  >
                    <Text style={{ color: colors.accent, fontSize: typography.label, fontWeight: "600" }}>
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend Code"}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => { setMode("login"); setOtpSessionToken(null); setOtpCode(""); }} disabled={busy}>
                    <Text style={{ color: colors.textMuted, fontSize: typography.small, textAlign: "center", marginTop: 8 }}>Back to Log In</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                {mode === "forgot" && forgotSent ? (
                  <View style={{ marginTop: scale(40), alignItems: "center", gap: scale(20) }}>
                    <View style={[s.successCircle, { backgroundColor: colors.success + "15" }]}>
                      <Check size={36} color={colors.success} strokeWidth={2.5} />
                    </View>
                    <Text style={{ fontSize: typography.heading, color: colors.success, fontWeight: "700" }}>Reset link sent!</Text>
                    <Text style={{ fontSize: typography.body, color: colors.textMuted }}>Check your email inbox</Text>
                    <Pressable
                      onPress={() => { setMode("reset"); setForgotSent(false); }}
                      style={({ pressed }) => [s.secondaryBtn, {
                        ...colors.cardShadow, backgroundColor: colors.bgCard,
                        padding: scale(14), borderRadius: scale(16), opacity: pressed ? 0.7 : 1, width: "100%",
                      }]}
                    >
                      <Text style={{ color: colors.accent, fontSize: typography.label, fontWeight: "600" }}>I have a reset code</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => { setMode("login"); setForgotSent(false); }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: typography.small, textAlign: "center" }}>Back to Log In</Text>
                    </Pressable>
                  </View>
                ) : mode === "reset" ? (
                  <View style={{ gap: scale(16), marginTop: scale(40) }}>
                    <View style={{ gap: scale(8) }}>
                      <Text style={[s.inputLabel, { fontSize: typography.small, color: colors.textMuted }]}>RESET TOKEN</Text>
                      <View style={inputWrapper(!!resetToken)}>
                        <Lock size={18} color={resetToken ? colors.accent : colors.textMuted} strokeWidth={2} />
                        <TextInput
                          autoCapitalize="none"
                          placeholder="Paste token from email"
                          value={resetToken}
                          onChangeText={setResetToken}
                          editable={!busy}
                          placeholderTextColor={colors.textMuted + "50"}
                          accessibilityLabel="Reset token"
                          style={[s.inputText, { paddingVertical: scale(16), fontSize: typography.body, color: colors.text }]}
                        />
                      </View>
                    </View>
                    <View style={{ gap: scale(8) }}>
                      <Text style={[s.inputLabel, { fontSize: typography.small, color: colors.textMuted }]}>NEW PASSWORD</Text>
                      <View style={inputWrapper(!!newPassword)}>
                        <Lock size={18} color={newPassword ? colors.accent : colors.textMuted} strokeWidth={2} />
                        <TextInput
                          secureTextEntry
                          placeholder="Min 6 characters"
                          value={newPassword}
                          onChangeText={setNewPassword}
                          editable={!busy}
                          placeholderTextColor={colors.textMuted + "50"}
                          accessibilityLabel="New password"
                          style={[s.inputText, { paddingVertical: scale(16), fontSize: typography.body, color: colors.text }]}
                        />
                      </View>
                    </View>
                    <Pressable
                      onPress={async () => {
                        if (newPassword.length < 6) { Alert.alert("Weak Password", "Password must be at least 6 characters."); return; }
                        if (!resetToken.trim()) { Alert.alert("Token Required", "Please paste the reset token from your email."); return; }
                        try {
                          setBusy(true);
                          await api.resetPassword(resetToken.trim(), newPassword);
                          Alert.alert("Success", "Password reset! You can now log in.", [{ text: "OK", onPress: () => { setMode("login"); setResetToken(""); setNewPassword(""); } }]);
                        } catch (e: any) {
                          Alert.alert("Failed", e?.message ?? "Invalid or expired token");
                        } finally { setBusy(false); }
                      }}
                      disabled={busy || !resetToken.trim() || newPassword.length < 6}
                      style={({ pressed }) => [s.primaryBtn, {
                        borderRadius: scale(16), opacity: pressed ? 0.9 : 1, overflow: "hidden" as const,
                        ...colors.cardShadowLg,
                      }]}
                    >
                      <LinearGradient
                        colors={busy || !resetToken.trim() || newPassword.length < 6 ? [colors.accent + "40", colors.accent + "40"] : [colors.accent, colors.accentGradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", padding: scale(18), borderRadius: scale(16) }}
                      >
                        <Text style={[s.primaryBtnText, { fontSize: typography.body, color: colors.textInverse }]}>
                          {busy ? "Resetting…" : "Reset Password"}
                        </Text>
                        {!busy && <ArrowRight size={18} color={colors.textInverse} style={{ marginLeft: 8 }} />}
                      </LinearGradient>
                    </Pressable>
                    <Pressable onPress={() => { setMode("login"); setResetToken(""); setNewPassword(""); }} disabled={busy}>
                      <Text style={{ color: colors.textMuted, fontSize: typography.small, textAlign: "center", marginTop: 8 }}>Back to Log In</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    {/* Form */}
                    <View style={{ gap: scale(20), marginTop: scale(40) }}>
                      {mode === "register" && (
                        <View style={{ gap: scale(8) }}>
                          <Text style={[s.inputLabel, { fontSize: typography.small, color: colors.textMuted }]}>DISPLAY NAME</Text>
                          <View style={inputWrapper(!!displayName)}>
                            <User size={18} color={displayName ? colors.accent : colors.textMuted} strokeWidth={2} />
                            <TextInput
                              autoCapitalize="words"
                              placeholder="Your name"
                              value={displayName}
                              onChangeText={setDisplayName}
                              editable={!busy}
                              placeholderTextColor={colors.textMuted + "50"}
                              accessibilityLabel="Display name"
                              style={[s.inputText, { paddingVertical: scale(16), fontSize: typography.body, color: colors.text }]}
                            />
                          </View>
                        </View>
                      )}
                      <View style={{ gap: scale(8) }}>
                        <Text style={[s.inputLabel, { fontSize: typography.small, color: colors.textMuted }]}>EMAIL</Text>
                        <View style={inputWrapper(!!email)}>
                          <Mail size={18} color={email ? colors.accent : colors.textMuted} strokeWidth={2} />
                          <TextInput
                            autoCapitalize="none"
                            keyboardType="email-address"
                            placeholder="your@email.com"
                            value={email}
                            onChangeText={setEmail}
                            editable={!busy}
                            placeholderTextColor={colors.textMuted + "50"}
                            accessibilityLabel="Email address"
                            style={[s.inputText, { paddingVertical: scale(16), fontSize: typography.body, color: colors.text }]}
                          />
                        </View>
                      </View>

                      {mode !== "forgot" && (
                        <View style={{ gap: scale(8) }}>
                          <Text style={[s.inputLabel, { fontSize: typography.small, color: colors.textMuted }]}>PASSWORD</Text>
                          <View style={inputWrapper(!!password)}>
                            <Lock size={18} color={password ? colors.accent : colors.textMuted} strokeWidth={2} />
                            <TextInput
                              secureTextEntry={!showPassword}
                              placeholder="••••••••"
                              value={password}
                              onChangeText={setPassword}
                              editable={!busy}
                              placeholderTextColor={colors.textMuted + "50"}
                              accessibilityLabel="Password"
                              style={[s.inputText, { paddingVertical: scale(16), fontSize: typography.body, color: colors.text }]}
                            />
                            <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
                              {showPassword
                                ? <EyeOff size={18} color={colors.textMuted} strokeWidth={2} />
                                : <Eye size={18} color={colors.textMuted} strokeWidth={2} />}
                            </Pressable>
                          </View>
                          {mode === "login" && (
                            <Pressable onPress={() => setMode("forgot")} style={{ alignSelf: "flex-end", marginTop: 4 }}>
                              <Text style={{ fontSize: typography.small, color: colors.accent, fontWeight: "600" }}>Forgot Password?</Text>
                            </Pressable>
                          )}
                        </View>
                      )}
                    </View>

                    {/* Buttons */}
                    <View style={{ gap: scale(14), marginTop: scale(36), marginBottom: scale(20) }}>
                      {mode === "forgot" ? (
                        <Pressable
                          onPress={onForgotPassword}
                          disabled={busy || !email}
                          style={({ pressed }) => [s.primaryBtn, {
                            borderRadius: scale(16), opacity: pressed ? 0.9 : 1, overflow: "hidden" as const,
                            ...colors.cardShadowLg,
                          }]}
                        >
                          <LinearGradient
                            colors={busy || !email ? [colors.accent + "40", colors.accent + "40"] : [colors.accent, colors.accentGradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", padding: scale(18), borderRadius: scale(16) }}
                          >
                            <Text style={[s.primaryBtnText, { fontSize: typography.body, color: colors.textInverse }]}>
                              {busy ? "Sending…" : "Send Reset Link"}
                            </Text>
                            {!busy && <ArrowRight size={18} color={colors.textInverse} style={{ marginLeft: 8 }} />}
                          </LinearGradient>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={onSubmit}
                          disabled={busy || !email || !password}
                          style={({ pressed }) => {
                            return [s.primaryBtn, {
                              borderRadius: scale(16), opacity: pressed ? 0.9 : 1, overflow: "hidden" as const,
                              ...colors.cardShadowLg,
                            }];
                          }}
                        >
                          <LinearGradient
                            colors={(() => {
                              const c = mode === "register" ? colors.purple : colors.accent;
                              return busy || !email || !password ? [c + "40", c + "40"] : [c, mode === "register" ? c + "CC" : colors.accentGradientEnd];
                            })()}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", padding: scale(18), borderRadius: scale(16) }}
                          >
                            <Text style={[s.primaryBtnText, { fontSize: typography.body, color: colors.textInverse }]}>
                              {busy ? "Please wait…" : mode === "login" ? "Log In" : "Create Account"}
                            </Text>
                            {!busy && <ArrowRight size={18} color={colors.textInverse} style={{ marginLeft: 8 }} />}
                          </LinearGradient>
                        </Pressable>
                      )}

                      <View style={[s.dividerRow, { marginVertical: scale(4) }]}>
                        <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
                        <Text style={{ fontSize: typography.small, color: colors.textMuted, marginHorizontal: 14 }}>or</Text>
                        <View style={[s.dividerLine, { backgroundColor: colors.border }]} />
                      </View>

                      <Pressable
                        onPress={() => {
                          if (mode === "forgot") { setMode("login"); setForgotSent(false); }
                          else { setMode(mode === "login" ? "register" : "login"); }
                        }}
                        disabled={busy}
                        style={({ pressed }) => [s.secondaryBtn, {
                          ...colors.cardShadow, backgroundColor: colors.bgCard,
                          padding: scale(16), borderRadius: scale(16), opacity: pressed ? 0.7 : 1,
                        }]}
                      >
                        <Text style={{ color: colors.textSecondary, fontSize: typography.label, fontWeight: "600" }}>
                          {mode === "forgot" ? "Back to Log In" : mode === "login" ? "Create a new account" : "Already have an account?"}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </>
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  bgBlob1: { position: "absolute", width: 350, height: 350, borderRadius: 175, top: -80, right: -80 },
  bgBlob2: { position: "absolute", width: 250, height: 250, borderRadius: 125, bottom: 100, left: -60 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  inputLabel: { fontWeight: "700", letterSpacing: 1.5, marginLeft: 4 },
  inputRow: { flexDirection: "row", alignItems: "center", borderWidth: 1.5 },
  inputText: { flex: 1, paddingLeft: 12 },
  otpInput: { letterSpacing: 12, textAlign: "center", fontWeight: "700", borderWidth: 1.5 },
  primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center" },
  primaryBtnText: { fontWeight: "700", letterSpacing: 0.3 },
  secondaryBtn: { alignItems: "center", borderWidth: 1.5, borderColor: "transparent" },
  dividerRow: { flexDirection: "row", alignItems: "center" },
  dividerLine: { flex: 1, height: 1 },
  successCircle: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
});
