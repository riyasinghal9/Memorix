import React, { useState, useEffect } from "react";
import { Alert, Pressable, SafeAreaView, Text, TextInput, View, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { api, setToken } from "../api";
import type { RootStackParamList } from "../App";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;

export function LoginScreen({ navigation }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "otp">("login");
  const [busy, setBusy] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  // OTP 2FA state
  const [otpSessionToken, setOtpSessionToken] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const { typography, scale, contentMaxWidth, horizontalPadding, isTablet } = useResponsive();
  const { colors } = useTheme();

  // Countdown timer for OTP resend button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  async function onSubmit() {
    try {
      setBusy(true);
      const res =
        mode === "login"
          ? await api.login(email.trim(), password)
          : await api.register(email.trim(), password);

      // 2FA challenge — switch to OTP entry mode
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
    if (!email.trim()) {
      Alert.alert("Email required", "Please enter your email address.");
      return;
    }
    try {
      setBusy(true);
      await api.forgotPassword(email.trim());
      setForgotSent(true);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Unknown error");
    } finally {
      setBusy(false);
    }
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
    } finally {
      setBusy(false);
    }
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
    } finally {
      setBusy(false);
    }
  }

  const maxW = contentMaxWidth();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            alignItems: isTablet ? "center" : "stretch",
            paddingHorizontal: horizontalPadding(),
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{
            width: "100%",
            maxWidth: maxW,
            flex: isTablet ? undefined : 1,
            paddingTop: isTablet ? 60 : 40,
            paddingBottom: 20,
            justifyContent: "space-between",
          }}>
            {/* Header */}
            <View>
              <Text style={{
                fontSize: typography.heroTitle,
                fontWeight: "600",
                color: "#FF6B6B",
                marginBottom: scale(8),
                letterSpacing: 1,
              }}>
                Memorix
              </Text>
              <Text style={{
                fontSize: typography.cardQuestion,
                fontWeight: "600",
                color: colors.text,
                marginBottom: scale(8),
              }}>
                {mode === "login" ? "Welcome Back"
                  : mode === "register" ? "Get Started"
                  : mode === "otp" ? "Verify Your Identity"
                  : "Reset Password"}
              </Text>
              <Text style={{
                fontSize: typography.label,
                color: colors.textSecondary,
                lineHeight: typography.label * 1.5,
              }}>
                {mode === "login"
                  ? "Log in to access your decks and continue learning"
                  : mode === "register"
                  ? "Create an account to start your learning journey"
                  : mode === "otp"
                  ? "Enter the 6-digit code sent to your phone"
                  : "Enter your email to receive a password reset link"}
              </Text>
            </View>

            {/* OTP verification mode */}
            {mode === "otp" ? (
              <View style={{ gap: scale(16), marginTop: scale(32) }}>
                <View style={{ gap: scale(6) }}>
                  <Text style={{ fontSize: typography.label, fontWeight: "600", color: colors.text }}>
                    Verification Code
                  </Text>
                  <TextInput
                    autoFocus
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="123456"
                    value={otpCode}
                    onChangeText={setOtpCode}
                    editable={!busy}
                    placeholderTextColor={colors.textMuted}
                    style={{
                      borderWidth: 1.5,
                      borderColor: otpCode ? "#FF6B6B" : colors.border,
                      padding: scale(12),
                      borderRadius: scale(12),
                      fontSize: typography.body,
                      color: colors.text,
                      backgroundColor: colors.bgInput,
                      letterSpacing: 8,
                      textAlign: "center",
                    }}
                  />
                </View>

                <View style={{ gap: scale(12), marginTop: scale(16), marginBottom: scale(20) }}>
                  <Pressable
                    onPress={onVerifyOtp}
                    disabled={busy || otpCode.length !== 6}
                    style={({ pressed }) => ({
                      backgroundColor: busy || otpCode.length !== 6 ? "#FFB5B5" : pressed ? "#E55555" : "#FF6B6B",
                      padding: scale(14),
                      borderRadius: scale(12),
                      alignItems: "center",
                      opacity: pressed ? 0.9 : 1,
                    })}
                  >
                    <Text style={{ color: "#fff", fontSize: typography.body, fontWeight: "600" }}>
                      {busy ? "Verifying…" : "Verify Code"}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={onResendOtp}
                    disabled={busy || resendCooldown > 0}
                    style={({ pressed }) => ({
                      padding: scale(12),
                      borderRadius: scale(12),
                      alignItems: "center",
                      borderWidth: 1.5,
                      borderColor: colors.border,
                      opacity: resendCooldown > 0 ? 0.5 : pressed ? 0.7 : 1,
                    })}
                  >
                    <Text style={{ color: "#FF6B6B", fontSize: typography.label, fontWeight: "600" }}>
                      {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Resend Code"}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => { setMode("login"); setOtpSessionToken(null); setOtpCode(""); }}
                    disabled={busy}
                    style={({ pressed }) => ({ padding: scale(8), alignItems: "center", opacity: pressed ? 0.6 : 1 })}
                  >
                    <Text style={{ color: colors.textSecondary, fontSize: typography.small }}>Back to Log In</Text>
                  </Pressable>
                </View>
              </View>

            ) : (
              <>
                {/* Forgot Password — sent state */}
                {mode === "forgot" && forgotSent ? (
                  <View style={{ marginTop: scale(32), alignItems: "center", gap: scale(16) }}>
                    <Text style={{ fontSize: typography.body, color: "#2ED573", textAlign: "center", fontWeight: "600" }}>
                      Reset link sent! Check your email.
                    </Text>
                    <Pressable
                      onPress={() => { setMode("login"); setForgotSent(false); }}
                      style={({ pressed }) => ({
                        padding: scale(12),
                        borderRadius: scale(12),
                        alignItems: "center",
                        borderWidth: 1.5,
                        borderColor: colors.border,
                        opacity: pressed ? 0.7 : 1,
                        width: "100%",
                      })}
                    >
                      <Text style={{ color: "#FF6B6B", fontSize: typography.label, fontWeight: "600" }}>Back to Log In</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    {/* Form */}
                    <View style={{ gap: scale(16), marginTop: scale(32) }}>
                      <View style={{ gap: scale(6) }}>
                        <Text style={{ fontSize: typography.label, fontWeight: "600", color: colors.text }}>Email</Text>
                        <TextInput
                          autoCapitalize="none"
                          keyboardType="email-address"
                          placeholder="your@email.com"
                          value={email}
                          onChangeText={setEmail}
                          editable={!busy}
                          placeholderTextColor={colors.textMuted}
                          style={{
                            borderWidth: 1.5,
                            borderColor: email ? "#FF6B6B" : colors.border,
                            padding: scale(12),
                            borderRadius: scale(12),
                            fontSize: typography.body,
                            color: colors.text,
                            backgroundColor: colors.bgInput,
                          }}
                        />
                      </View>

                      {mode !== "forgot" && (
                        <View style={{ gap: scale(6) }}>
                          <Text style={{ fontSize: typography.label, fontWeight: "600", color: colors.text }}>Password</Text>
                          <TextInput
                            secureTextEntry
                            placeholder="••••••••"
                            value={password}
                            onChangeText={setPassword}
                            editable={!busy}
                            placeholderTextColor={colors.textMuted}
                            style={{
                              borderWidth: 1.5,
                              borderColor: password ? "#FF6B6B" : colors.border,
                              padding: scale(12),
                              borderRadius: scale(12),
                              fontSize: typography.body,
                              color: colors.text,
                              backgroundColor: colors.bgInput,
                            }}
                          />
                          {mode === "login" && (
                            <Pressable onPress={() => setMode("forgot")} style={{ alignSelf: "flex-end", marginTop: 4 }}>
                              <Text style={{ fontSize: typography.small, color: "#FF6B6B", fontWeight: "600" }}>
                                Forgot Password?
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      )}
                    </View>

                    {/* Buttons */}
                    <View style={{ gap: scale(12), marginTop: scale(32), marginBottom: scale(20) }}>
                      {mode === "forgot" ? (
                        <Pressable
                          onPress={onForgotPassword}
                          disabled={busy || !email}
                          style={({ pressed }) => ({
                            backgroundColor: busy || !email ? "#FFB5B5" : pressed ? "#E55555" : "#FF6B6B",
                            padding: scale(14),
                            borderRadius: scale(12),
                            alignItems: "center",
                            opacity: pressed ? 0.9 : 1,
                          })}
                        >
                          <Text style={{ color: "#fff", fontSize: typography.body, fontWeight: "600" }}>
                            {busy ? "Sending…" : "Send Reset Link"}
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={onSubmit}
                          disabled={busy || !email || !password}
                          style={({ pressed }) => ({
                            backgroundColor: busy || !email || !password ? "#FFB5B5" : pressed ? "#E55555" : "#FF6B6B",
                            padding: scale(14),
                            borderRadius: scale(12),
                            alignItems: "center",
                            opacity: pressed ? 0.9 : 1,
                          })}
                        >
                          <Text style={{ color: "#fff", fontSize: typography.body, fontWeight: "600" }}>
                            {busy ? "Please wait…" : mode === "login" ? "Log In" : "Create Account"}
                          </Text>
                        </Pressable>
                      )}

                      <Pressable
                        onPress={() => {
                          if (mode === "forgot") {
                            setMode("login");
                            setForgotSent(false);
                          } else {
                            setMode(mode === "login" ? "register" : "login");
                          }
                        }}
                        disabled={busy}
                        style={({ pressed }) => ({
                          padding: scale(12),
                          borderRadius: scale(12),
                          alignItems: "center",
                          borderWidth: 1.5,
                          borderColor: colors.border,
                          opacity: pressed ? 0.7 : 1,
                        })}
                      >
                        <Text style={{ color: "#FF6B6B", fontSize: typography.label, fontWeight: "600" }}>
                          {mode === "forgot"
                            ? "Back to Log In"
                            : mode === "login"
                            ? "Need an account? Sign up"
                            : "Already have an account? Log in"}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
