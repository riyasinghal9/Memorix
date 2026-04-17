import React, { useEffect, useState } from "react";
import {
  Alert, Linking, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View, ActivityIndicator, Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../App";
import { api, clearToken } from "../api";
import { ChevronLeft, ChevronUp, ChevronDown, Star } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";
import { useTheme } from "../hooks/useTheme";

type Props = NativeStackScreenProps<RootStackParamList, "Settings">;

type Profile = {
  id: string;
  email: string;
  displayName: string | null;
  tier: string;
  theme: string;
  preferredLearningTime: string | null;
  preferredReviewMode: string | null;
  streak: number;
  createdAt: string;
  deckCount: number;
  totalReviews: number;
  mastered: number;
  hasTwoFactor: boolean;
  phoneNumberMasked: string | null;
};

type Achievement = {
  id?: string;
  title: string;
  description: string;
  earnedAt?: string;
};

export function SettingsScreen({ navigation }: Props) {
  const { typography: t, scale, contentMaxWidth, horizontalPadding } = useResponsive();
  const { colors, preference, setPreference } = useTheme();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [achievements, setAchievements] = useState<{ earned: Achievement[]; available: Achievement[] }>({ earned: [], available: [] });
  const [loading, setLoading] = useState(true);

  // Editable fields
  const [displayName, setDisplayName] = useState("");
  const [learningTime, setLearningTime] = useState<string | null>(null);
  const [reviewMode, setReviewMode] = useState<string | null>(null);
  const [theme, setTheme] = useState("light");
  const [saving, setSaving] = useState(false);

  // Password change
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // 2FA phone setup
  const [twoFaStep, setTwoFaStep] = useState<"idle" | "entering" | "verifying">("idle");
  const [newPhone, setNewPhone] = useState("");
  const [phoneOtpSession, setPhoneOtpSession] = useState<string | null>(null);
  const [phoneOtpCode, setPhoneOtpCode] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneResendCooldown, setPhoneResendCooldown] = useState(0);

  useEffect(() => {
    if (phoneResendCooldown <= 0) return;
    const timer = setTimeout(() => setPhoneResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [phoneResendCooldown]);

  async function load() {
    try {
      setLoading(true);
      const [p, a] = await Promise.all([api.getUserProfile(), api.getAchievements()]);
      setProfile(p);
      setAchievements(a);
      setDisplayName(p.displayName || "");
      setLearningTime(p.preferredLearningTime);
      setReviewMode(p.preferredReviewMode);
      setTheme(p.theme || "light");
    } catch (e: any) {
      Alert.alert("Failed to load", e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function savePreferences() {
    setSaving(true);
    try {
      const updated = await api.updatePreferences({
        displayName: displayName.trim() || undefined,
        preferredLearningTime: learningTime,
        preferredReviewMode: reviewMode,
        theme,
      });
      setProfile((prev) => prev ? { ...prev, ...updated } : prev);
      Alert.alert("Saved", "Your preferences have been updated.");
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword() {
    if (!currentPassword || !newPassword) {
      Alert.alert("Missing Info", "Please fill in all password fields.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Mismatch", "New passwords don't match.");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("Too Short", "Password must be at least 8 characters.");
      return;
    }

    try {
      await api.changePassword(currentPassword, newPassword);
      Alert.alert("Success", "Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordSection(false);
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    }
  }

  async function requestPhoneOtp() {
    const phone = newPhone.trim();
    if (!phone) return;
    if (!/^\+?[0-9\s\-()]{7,15}$/.test(phone)) {
      Alert.alert("Invalid Phone", "Please enter a valid phone number.");
      return;
    }
    try {
      setPhoneBusy(true);
      const res = await api.requestPhoneOtp(newPhone.trim());
      setPhoneOtpSession(res.sessionToken);
      setPhoneOtpCode("");
      setPhoneResendCooldown(60);
      setTwoFaStep("verifying");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not send OTP");
    } finally {
      setPhoneBusy(false);
    }
  }

  async function confirmPhone() {
    if (!phoneOtpSession || phoneOtpCode.length !== 6) return;
    try {
      setPhoneBusy(true);
      await api.confirmPhone(phoneOtpSession, phoneOtpCode, newPhone.trim());
      setProfile((prev) => prev ? { ...prev, hasTwoFactor: true, phoneNumberMasked: `***${newPhone.trim().slice(-4)}` } : prev);
      setTwoFaStep("idle");
      setNewPhone("");
      setPhoneOtpCode("");
      Alert.alert("2FA Enabled", "Your phone number has been saved. 2FA is now active.");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Invalid code");
      setPhoneOtpCode("");
    } finally {
      setPhoneBusy(false);
    }
  }

  async function resendPhoneOtp() {
    if (!phoneOtpSession || phoneResendCooldown > 0) return;
    try {
      setPhoneBusy(true);
      const res = await api.resendOtp(phoneOtpSession);
      setPhoneOtpSession(res.sessionToken);
      setPhoneResendCooldown(60);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not resend code");
    } finally {
      setPhoneBusy(false);
    }
  }

  async function disableTwoFa() {
    Alert.alert("Disable 2FA", "This will remove your phone number and disable two-factor authentication.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Disable",
        style: "destructive",
        onPress: async () => {
          try {
            await api.removePhone();
            setProfile((prev) => prev ? { ...prev, hasTwoFactor: false, phoneNumberMasked: null } : prev);
          } catch (e: any) {
            Alert.alert("Error", e?.message ?? "Failed to disable 2FA");
          }
        },
      },
    ]);
  }

  async function logout() {
    Alert.alert("Logout", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          await api.logout();
          navigation.getParent()?.reset({ index: 0, routes: [{ name: "Login" as any }] });
        },
      },
    ]);
  }

  async function deleteAccount() {
    Alert.alert(
      "Delete Account",
      "This will permanently delete your account and all your data (decks, cards, progress). This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Account",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Are you absolutely sure?",
              "All your data will be lost forever.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Yes, Delete",
                  style: "destructive",
                  onPress: async () => {
                    try {
                      await api.deleteAccount();
                      await api.logout();
                      navigation.getParent()?.reset({ index: 0, routes: [{ name: "Login" as any }] });
                    } catch (e: any) {
                      Alert.alert("Error", e?.message ?? "Failed to delete account");
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  }

  const hPad = horizontalPadding();
  const maxW = contentMaxWidth();

  const LEARNING_TIMES = ["morning", "afternoon", "evening"];
  const REVIEW_MODES = ["active recall", "multiple choice"];

  if (loading) {
    return (
      <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
        <View style={s.centered}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[s.container, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: hPad, alignSelf: "center", width: "100%", maxWidth: maxW, paddingBottom: 40 }}>
        {/* Header */}
        <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={[s.backBtn, { backgroundColor: colors.bgCard, ...colors.cardShadow }]} accessibilityLabel="Go back" accessibilityRole="button">
            <ChevronLeft size={22} color={colors.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text }}>Settings</Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Profile Card */}
        <View style={[s.card, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
          <View style={[s.avatarCircle, { backgroundColor: colors.accentLight }]}>
            <Text style={{ fontSize: t.heroTitle, fontWeight: "700", color: colors.accent }}>
              {(profile?.displayName || profile?.email || "?")[0].toUpperCase()}
            </Text>
          </View>
          <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text, marginTop: 12 }}>
            {profile?.displayName || "No Name"}
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 4 }}>{profile?.email}</Text>
          <View style={[s.tierBadge, { backgroundColor: colors.accent }]}>
            <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.textInverse }}>{profile?.tier}</Text>
          </View>

          {/* Stats row */}
          <View style={s.statsRow}>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.accent }}>{profile?.streak ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Streak</Text>
            </View>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.purple }}>{profile?.deckCount ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Decks</Text>
            </View>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.gradeGood }}>{profile?.mastered ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Mastered</Text>
            </View>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: colors.warning }}>{profile?.totalReviews ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Reviews</Text>
            </View>
          </View>
        </View>

        {/* Profile Settings */}
        <View style={[s.sectionFlat]}>
          <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.textMuted, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 16 }}>Profile</Text>

          <Text style={[s.inputLabel, { fontSize: t.caption, color: colors.textSecondary }]}>Display Name</Text>
          <TextInput
            style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }]}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Your name"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Display name"
          />

          <Text style={[s.inputLabel, { fontSize: t.caption, marginTop: 16, color: colors.textSecondary }]}>Preferred Study Time</Text>
          <View style={s.pillRow}>
            {LEARNING_TIMES.map((time) => (
              <TouchableOpacity
                key={time}
                style={[s.pill, { backgroundColor: colors.bgInput }, learningTime === time && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                onPress={() => setLearningTime(learningTime === time ? null : time)}
              >
                <Text style={[s.pillText, { fontSize: t.small, color: colors.textSecondary }, learningTime === time && { color: colors.textInverse }]}>
                  {time.charAt(0).toUpperCase() + time.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[s.inputLabel, { fontSize: t.caption, marginTop: 16, color: colors.textSecondary }]}>Review Mode</Text>
          <View style={s.pillRow}>
            {REVIEW_MODES.map((mode) => (
              <TouchableOpacity
                key={mode}
                style={[s.pill, { backgroundColor: colors.bgInput }, reviewMode === mode && { backgroundColor: colors.accent, borderColor: colors.accent }]}
                onPress={() => setReviewMode(reviewMode === mode ? null : mode)}
              >
                <Text style={[s.pillText, { fontSize: t.small, color: colors.textSecondary }, reviewMode === mode && { color: colors.textInverse }]}>
                  {mode.charAt(0).toUpperCase() + mode.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[s.inputLabel, { fontSize: t.caption, marginTop: 16, color: colors.textSecondary }]}>Theme</Text>
          <View style={s.toggleRow}>
            <Text style={{ fontSize: t.body, color: colors.text }}>Dark Mode</Text>
            <Switch
              value={preference === "dark" || (preference === "auto" && colors.mode === "dark")}
              onValueChange={(v) => {
                const newPref = v ? "dark" : "light";
                setTheme(newPref);
                setPreference(newPref);
              }}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.bgCard}
              accessibilityLabel="Toggle dark mode"
              accessibilityRole="switch"
            />
          </View>

          <TouchableOpacity style={[s.saveBtn, { backgroundColor: colors.accent }]} onPress={savePreferences} disabled={saving}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>
              {saving ? "Saving..." : "Save Preferences"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Password Change */}
        <View style={[s.sectionOutline, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
          <TouchableOpacity
            style={s.sectionHeader}
            onPress={() => setShowPasswordSection(!showPasswordSection)}
            accessibilityLabel="Change password section"
            accessibilityRole="button"
          >
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text }}>Change Password</Text>
            {showPasswordSection ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
          </TouchableOpacity>

          {showPasswordSection && (
            <View style={{ marginTop: 12 }}>
              <TextInput
                style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }]}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Current password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                accessibilityLabel="Current password"
              />
              <TextInput
                style={[s.input, { fontSize: t.body, marginTop: 10, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }]}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New password (min 8 chars)"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                accessibilityLabel="New password"
              />
              <TextInput
                style={[s.input, { fontSize: t.body, marginTop: 10, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }]}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                accessibilityLabel="Confirm new password"
              />
              <TouchableOpacity style={[s.secondaryBtn, { borderColor: colors.accent }]} onPress={changePassword}>
                <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.accent }}>Update Password</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Two-Factor Authentication */}
        <View style={[s.sectionOutline, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 4 }}>
            Two-Factor Authentication
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 12 }}>
            {profile?.hasTwoFactor
              ? `Enabled — linked to ${profile.phoneNumberMasked}`
              : "Add your phone number to require a code on every login."}
          </Text>

          {profile?.hasTwoFactor ? (
            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: colors.danger }]}
              onPress={disableTwoFa}
            >
              <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Disable 2FA</Text>
            </TouchableOpacity>
          ) : twoFaStep === "idle" ? (
            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: colors.accent }]}
              onPress={() => setTwoFaStep("entering")}
            >
              <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Enable 2FA</Text>
            </TouchableOpacity>
          ) : twoFaStep === "entering" ? (
            <View style={{ gap: 10 }}>
              <TextInput
                style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text }]}
                value={newPhone}
                onChangeText={setNewPhone}
                placeholder="+91 98765 43210"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                editable={!phoneBusy}
                accessibilityLabel="Phone number"
              />
              <TouchableOpacity
                style={[s.saveBtn, { backgroundColor: colors.accent, opacity: phoneBusy || !newPhone ? 0.5 : 1 }]}
                onPress={requestPhoneOtp}
                disabled={phoneBusy || !newPhone.trim()}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>
                  {phoneBusy ? "Sending…" : "Send Code"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setTwoFaStep("idle"); setNewPhone(""); }}>
                <Text style={{ fontSize: t.caption, color: colors.textMuted, textAlign: "center" }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={{ fontSize: t.caption, color: colors.textSecondary }}>
                Code sent to {newPhone}
              </Text>
              <TextInput
                style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, ...colors.cardShadow, color: colors.text, letterSpacing: 6, textAlign: "center" }]}
                value={phoneOtpCode}
                onChangeText={setPhoneOtpCode}
                placeholder="123456"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={6}
                editable={!phoneBusy}
                accessibilityLabel="Phone verification code"
              />
              <TouchableOpacity
                style={[s.saveBtn, { backgroundColor: colors.accent, opacity: phoneBusy || phoneOtpCode.length !== 6 ? 0.5 : 1 }]}
                onPress={confirmPhone}
                disabled={phoneBusy || phoneOtpCode.length !== 6}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>
                  {phoneBusy ? "Verifying…" : "Verify & Enable"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={resendPhoneOtp}
                disabled={phoneBusy || phoneResendCooldown > 0}
                style={{ opacity: phoneResendCooldown > 0 ? 0.4 : 1 }}
              >
                <Text style={{ fontSize: t.caption, color: colors.accent, textAlign: "center" }}>
                  {phoneResendCooldown > 0 ? `Resend in ${phoneResendCooldown}s` : "Resend Code"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setTwoFaStep("idle"); setPhoneOtpCode(""); setNewPhone(""); }}>
                <Text style={{ fontSize: t.caption, color: colors.textMuted, textAlign: "center" }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Achievements */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard, ...colors.cardShadow }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "800", color: colors.text, marginBottom: 4 }}>
            Achievements ({achievements.earned.length}/{achievements.earned.length + achievements.available.length})
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 16 }}>
            Complete milestones to earn badges
          </Text>

          {/* Earned */}
          {achievements.earned.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.gradeGood, marginBottom: 8 }}>Earned</Text>
              {achievements.earned.map((a, i) => (
                <View key={a.id || i} style={[s.achievementRow, { borderBottomColor: colors.borderLight }]}>
                  <View style={[s.achievementIcon, { backgroundColor: colors.gradeGood }]}>
                    <Star size={14} color={colors.textInverse} fill={colors.textInverse} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.text }}>{a.title}</Text>
                    <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>{a.description}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Locked */}
          {achievements.available.length > 0 && (
            <View>
              <Text style={{ fontSize: t.label, fontWeight: "500", color: colors.textMuted, marginBottom: 8 }}>Locked</Text>
              {achievements.available.map((a, i) => (
                <View key={i} style={[s.achievementRow, { opacity: 0.5, borderBottomColor: colors.borderLight }]}>
                  <View style={[s.achievementIcon, { backgroundColor: colors.textMuted }]}>
                    <Text style={{ fontSize: t.body, color: colors.textInverse }}>?</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontSize: t.label, fontWeight: "500", color: colors.textMuted }}>{a.title}</Text>
                    <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>{a.description}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Legal */}
        <View style={s.sectionFlat}>
          <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.textMuted, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 12 }}>Legal</Text>
          <TouchableOpacity onPress={() => Linking.openURL("https://memorix.app/privacy")} style={{ paddingVertical: 8 }}>
            <Text style={{ fontSize: t.body, color: colors.accent }}>Privacy Policy</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => Linking.openURL("https://memorix.app/terms")} style={{ paddingVertical: 8 }}>
            <Text style={{ fontSize: t.body, color: colors.accent }}>Terms of Service</Text>
          </TouchableOpacity>
        </View>

        {/* Danger Zone */}
        <View style={[s.sectionCard, { backgroundColor: colors.danger + '08', borderColor: colors.danger + '20', borderWidth: 1 }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.danger, marginBottom: 12 }}>Account</Text>
          <TouchableOpacity style={[s.logoutBtn, { borderColor: colors.danger }]} onPress={logout}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.danger }}>Log Out</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.logoutBtn, { marginTop: 10, borderColor: colors.danger, backgroundColor: colors.danger }]} onPress={deleteAccount}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>Delete Account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 16 },
  backBtn: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  card: {
    borderRadius: 24,
    padding: 28,
    alignItems: "center",
    marginBottom: 20,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  tierBadge: {
    paddingHorizontal: 16,
    paddingVertical: 5,
    borderRadius: 14,
    marginTop: 12,
  },
  statsRow: {
    flexDirection: "row",
    marginTop: 24,
    gap: 16,
  },
  statBox: {
    alignItems: "center",
    flex: 1,
  },
  sectionCard: {
    borderRadius: 24,
    padding: 24,
    marginBottom: 20,
  },
  sectionFlat: {
    paddingVertical: 20,
    marginBottom: 14,
  },
  sectionOutline: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  inputLabel: {
    fontWeight: "700",
    marginBottom: 8,
  },
  input: {
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  pillRow: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  pill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1.5,
  },
  pillText: {
    fontWeight: "700",
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
  },
  saveBtn: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 20,
  },
  secondaryBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 16,
    borderWidth: 1.5,
    backgroundColor: "transparent",
  },
  achievementRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  achievementIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutBtn: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
});
