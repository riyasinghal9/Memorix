import React, { useEffect, useState } from "react";
import {
  Alert, Linking, SafeAreaView, ScrollView, StyleSheet, Text, TextInput,
  TouchableOpacity, View, ActivityIndicator, Switch,
} from "react-native";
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
    if (!newPhone.trim()) return;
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
          <TouchableOpacity onPress={() => navigation.goBack()} style={[s.backBtn, { backgroundColor: colors.bgInput }]}>
            <ChevronLeft size={22} color={colors.text} strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={{ fontSize: t.pageTitle, fontWeight: "800", color: colors.text }}>Settings</Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Profile Card */}
        <View style={[s.card, { backgroundColor: colors.bgCard }]}>
          <View style={[s.avatarCircle, { backgroundColor: colors.accentLight }]}>
            <Text style={{ fontSize: t.heroTitle, fontWeight: "700", color: "#E8646A" }}>
              {(profile?.displayName || profile?.email || "?")[0].toUpperCase()}
            </Text>
          </View>
          <Text style={{ fontSize: t.heading, fontWeight: "700", color: colors.text, marginTop: 12 }}>
            {profile?.displayName || "No Name"}
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginTop: 4 }}>{profile?.email}</Text>
          <View style={s.tierBadge}>
            <Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FFF" }}>{profile?.tier}</Text>
          </View>

          {/* Stats row */}
          <View style={s.statsRow}>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#E8646A" }}>{profile?.streak ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Streak</Text>
            </View>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#6C63FF" }}>{profile?.deckCount ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Decks</Text>
            </View>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#2ED573" }}>{profile?.mastered ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Mastered</Text>
            </View>
            <View style={s.statBox}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#FFA502" }}>{profile?.totalReviews ?? 0}</Text>
              <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Reviews</Text>
            </View>
          </View>
        </View>

        {/* Profile Settings */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 16 }}>Profile</Text>

          <Text style={[s.inputLabel, { fontSize: t.caption, color: colors.textSecondary }]}>Display Name</Text>
          <TextInput
            style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Your name"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={[s.inputLabel, { fontSize: t.caption, marginTop: 16, color: colors.textSecondary }]}>Preferred Study Time</Text>
          <View style={s.pillRow}>
            {LEARNING_TIMES.map((time) => (
              <TouchableOpacity
                key={time}
                style={[s.pill, { backgroundColor: colors.bgInput, borderColor: colors.border }, learningTime === time && s.pillActive]}
                onPress={() => setLearningTime(learningTime === time ? null : time)}
              >
                <Text style={[s.pillText, { fontSize: t.small, color: colors.textSecondary }, learningTime === time && s.pillTextActive]}>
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
                style={[s.pill, { backgroundColor: colors.bgInput, borderColor: colors.border }, reviewMode === mode && s.pillActive]}
                onPress={() => setReviewMode(reviewMode === mode ? null : mode)}
              >
                <Text style={[s.pillText, { fontSize: t.small, color: colors.textSecondary }, reviewMode === mode && s.pillTextActive]}>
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
              trackColor={{ false: "#DDD", true: "#E8646A" }}
              thumbColor="#FFF"
            />
          </View>

          <TouchableOpacity style={s.saveBtn} onPress={savePreferences} disabled={saving}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>
              {saving ? "Saving..." : "Save Preferences"}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Password Change */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
          <TouchableOpacity
            style={s.sectionHeader}
            onPress={() => setShowPasswordSection(!showPasswordSection)}
          >
            <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text }}>Change Password</Text>
            {showPasswordSection ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
          </TouchableOpacity>

          {showPasswordSection && (
            <View style={{ marginTop: 12 }}>
              <TextInput
                style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Current password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
              />
              <TextInput
                style={[s.input, { fontSize: t.body, marginTop: 10, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New password (min 8 chars)"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
              />
              <TextInput
                style={[s.input, { fontSize: t.body, marginTop: 10, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
              />
              <TouchableOpacity style={[s.saveBtn, { backgroundColor: "#6C63FF" }]} onPress={changePassword}>
                <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Update Password</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Two-Factor Authentication */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 4 }}>
            Two-Factor Authentication
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 12 }}>
            {profile?.hasTwoFactor
              ? `Enabled — linked to ${profile.phoneNumberMasked}`
              : "Add your phone number to require a code on every login."}
          </Text>

          {profile?.hasTwoFactor ? (
            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: "#FF4757" }]}
              onPress={disableTwoFa}
            >
              <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Disable 2FA</Text>
            </TouchableOpacity>
          ) : twoFaStep === "idle" ? (
            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: "#6C63FF" }]}
              onPress={() => setTwoFaStep("entering")}
            >
              <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Enable 2FA</Text>
            </TouchableOpacity>
          ) : twoFaStep === "entering" ? (
            <View style={{ gap: 10 }}>
              <TextInput
                style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text }]}
                value={newPhone}
                onChangeText={setNewPhone}
                placeholder="+91 98765 43210"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                editable={!phoneBusy}
              />
              <TouchableOpacity
                style={[s.saveBtn, { backgroundColor: "#6C63FF", opacity: phoneBusy || !newPhone ? 0.5 : 1 }]}
                onPress={requestPhoneOtp}
                disabled={phoneBusy || !newPhone.trim()}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>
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
                style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.text, letterSpacing: 6, textAlign: "center" }]}
                value={phoneOtpCode}
                onChangeText={setPhoneOtpCode}
                placeholder="123456"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                maxLength={6}
                editable={!phoneBusy}
              />
              <TouchableOpacity
                style={[s.saveBtn, { backgroundColor: "#6C63FF", opacity: phoneBusy || phoneOtpCode.length !== 6 ? 0.5 : 1 }]}
                onPress={confirmPhone}
                disabled={phoneBusy || phoneOtpCode.length !== 6}
              >
                <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>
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
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 4 }}>
            Achievements ({achievements.earned.length}/{achievements.earned.length + achievements.available.length})
          </Text>
          <Text style={{ fontSize: t.caption, color: colors.textMuted, marginBottom: 16 }}>
            Complete milestones to earn badges
          </Text>

          {/* Earned */}
          {achievements.earned.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: t.label, fontWeight: "600", color: "#2ED573", marginBottom: 8 }}>Earned</Text>
              {achievements.earned.map((a, i) => (
                <View key={a.id || i} style={[s.achievementRow, { borderBottomColor: colors.borderLight }]}>
                  <View style={[s.achievementIcon, { backgroundColor: "#2ED573" }]}>
                    <Star size={14} color="#FFF" fill="#FFF" />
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
              <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textMuted, marginBottom: 8 }}>Locked</Text>
              {achievements.available.map((a, i) => (
                <View key={i} style={[s.achievementRow, { opacity: 0.5, borderBottomColor: colors.borderLight }]}>
                  <View style={[s.achievementIcon, { backgroundColor: "#CCC" }]}>
                    <Text style={{ fontSize: t.body, color: "#FFF" }}>?</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textMuted }}>{a.title}</Text>
                    <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>{a.description}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Legal */}
        <View style={[s.sectionCard, { backgroundColor: colors.bgCard }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: colors.text, marginBottom: 12 }}>Legal</Text>
          <TouchableOpacity onPress={() => Linking.openURL("https://memorix.app/privacy")} style={{ paddingVertical: 8 }}>
            <Text style={{ fontSize: t.body, color: colors.accent }}>Privacy Policy</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => Linking.openURL("https://memorix.app/terms")} style={{ paddingVertical: 8 }}>
            <Text style={{ fontSize: t.body, color: colors.accent }}>Terms of Service</Text>
          </TouchableOpacity>
        </View>

        {/* Danger Zone */}
        <View style={[s.sectionCard, { borderColor: "#FF4757", borderWidth: 1, backgroundColor: colors.bgCard }]}>
          <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: "#FF4757", marginBottom: 12 }}>Account</Text>
          <TouchableOpacity style={s.logoutBtn} onPress={logout}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FF4757" }}>Log Out</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.logoutBtn, { marginTop: 10, borderColor: "#FF4757", backgroundColor: "#FF4757" }]} onPress={deleteAccount}>
            <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>Delete Account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F0EB" },
  centered: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 16 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "rgba(0,0,0,0.06)", alignItems: "center", justifyContent: "center" },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#FFF0F0",
    alignItems: "center",
    justifyContent: "center",
  },
  tierBadge: {
    backgroundColor: "#E8646A",
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 10,
  },
  statsRow: {
    flexDirection: "row",
    marginTop: 20,
    gap: 16,
  },
  statBox: {
    alignItems: "center",
    flex: 1,
  },
  sectionCard: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  inputLabel: {
    fontWeight: "600",
    color: "#555",
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: "#1A1A2E",
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  pillRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#F0F0F0",
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  pillActive: {
    backgroundColor: "#E8646A",
    borderColor: "#E8646A",
  },
  pillText: {
    fontWeight: "600",
    color: "#555",
  },
  pillTextActive: {
    color: "#FFF",
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  saveBtn: {
    backgroundColor: "#E8646A",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 20,
  },
  achievementRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  achievementIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutBtn: {
    borderWidth: 1,
    borderColor: "#FF4757",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
});
