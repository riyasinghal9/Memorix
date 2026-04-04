import React, { useEffect, useState, useRef } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal, Linking, Share, Animated, TouchableWithoutFeedback, useWindowDimensions } from "react-native";
import { api, clearToken } from "../api";
import { Settings, ChevronDown, ChevronRight } from "lucide-react-native";
import { useResponsive } from "../hooks/useResponsive";

type UserData = { displayName: string | null; email: string; tier: string };
type MenuModalProps = { visible: boolean; onClose: () => void; onLogout: () => void; selectedCourse: string; onCourseChange: (course: string) => void };

const courses = ["INICET", "NEET PG", "FMGE", "INI CET", "NEXT"];
const MAX_MENU_WIDTH = 400;

export function MenuModal({ visible, onClose, onLogout, selectedCourse, onCourseChange }: MenuModalProps) {
  const { width: screenWidth } = useWindowDimensions();
  const { typography: t } = useResponsive();
  const MENU_WIDTH = Math.min(screenWidth * 0.85, MAX_MENU_WIDTH);

  const [currentTime, setCurrentTime] = useState(new Date());
  const [user, setUser] = useState<UserData | null>(null);
  const [showCourseSelection, setShowCourseSelection] = useState(false);
  const slideAnim = useRef(new Animated.Value(-MENU_WIDTH)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(-MENU_WIDTH);
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: 0, duration: 300, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slideAnim, { toValue: -MENU_WIDTH, duration: 250, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, MENU_WIDTH]);

  useEffect(() => { setCurrentTime(new Date()); const t = setInterval(() => setCurrentTime(new Date()), 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (visible) { api.me().then(setUser).catch(() => {}); } }, [visible]);

  const fmt = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  const fmtD = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
  const initial = () => (user?.displayName?.charAt(0) || user?.email?.charAt(0) || "U").toUpperCase();
  const name = () => user?.displayName || user?.email?.split("@")[0] || "User";

  const handleLogout = async () => { await clearToken(); onClose(); onLogout(); };
  const handleShare = async () => { try { await Share.share({ message: "Check out Memorix - The best flashcard app for medical exams!" }); } catch {} };

  const menuItems = [
    { label: "Learn More", onPress: () => {} }, { label: "FAQ", onPress: () => {} },
    { label: "Contact us", onPress: () => {} }, { label: "About us", onPress: () => {} },
    { label: "Rate us", onPress: () => Linking.openURL("https://apps.apple.com") },
    { label: "T&C", onPress: () => {} }, { label: "Share the app", onPress: handleShare },
    { label: "Report video piracy", onPress: () => {} },
  ];

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={s.overlay}>
        <TouchableWithoutFeedback onPress={onClose}><Animated.View style={[s.backdrop, { opacity: fadeAnim }]} /></TouchableWithoutFeedback>
        <Animated.View style={[s.menuContainer, { width: MENU_WIDTH, transform: [{ translateX: slideAnim }] }]}>
          {/* Header */}
          <View style={s.header}><Text style={{ fontSize: t.caption, color: "#FFF", opacity: 0.85, fontWeight: "500" }}>{fmt(currentTime)}  •  {fmtD(currentTime)}</Text></View>

          {/* Profile */}
          <View style={s.profileSection}>
            <View style={{ position: "relative" }}>
              <View style={s.avatar}><Text style={{ fontSize: t.pageTitle, fontWeight: "700", color: "#FF6B6B" }}>{initial()}</Text></View>
              {user?.tier === "PRO"
                ? <View style={s.proBadge}><Text style={{ fontSize: t.tiny, fontWeight: "800", color: "#333" }}>PRO</Text></View>
                : <View style={s.freeBadge}><Text style={{ fontSize: t.tiny, fontWeight: "700", color: "#FF6B6B" }}>FREE</Text></View>}
            </View>
            <View style={{ marginLeft: 16, flex: 1 }}>
              <Text style={{ fontSize: t.cardQuestion, fontWeight: "700", color: "#FFF", marginBottom: 6 }}>{name()}</Text>
              <TouchableOpacity style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Settings size={14} color="#FFF" /><Text style={{ fontSize: t.label, color: "#FFF", opacity: 0.85 }}>Settings</Text></TouchableOpacity>
            </View>
          </View>

          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {/* Course */}
            <TouchableOpacity style={s.menuItemLarge} onPress={() => setShowCourseSelection(!showCourseSelection)}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: "#FFF" }}>Your Course</Text>
                <Text style={{ fontSize: t.small, color: "#FFF", opacity: 0.75, marginTop: 4 }}>Currently: {selectedCourse}</Text>
              </View>
              {showCourseSelection ? <ChevronDown size={20} color="#FFF" /> : <ChevronRight size={20} color="#FFF" />}
            </TouchableOpacity>

            {showCourseSelection && (
              <View style={s.courseList}>
                {courses.map((c) => (
                  <TouchableOpacity key={c} style={[s.courseItem, selectedCourse === c && s.courseItemActive]} onPress={() => { onCourseChange(c); setShowCourseSelection(false); }}>
                    <Text style={{ fontSize: t.body, color: "#FFF", opacity: selectedCourse === c ? 1 : 0.9, fontWeight: selectedCourse === c ? "700" : "400" }}>{c}</Text>
                    {selectedCourse === c && <Text style={{ fontSize: t.heading, color: "#FFD700", fontWeight: "700" }}>Selected</Text>}
                  </TouchableOpacity>
                ))}
              </View>
            )}

              <TouchableOpacity style={s.menuItemLarge}>
              <Text style={{ fontSize: t.sectionTitle, fontWeight: "700", color: "#FFF" }}>Your Plan Validity</Text>
              <ChevronRight size={20} color="#FFF" />
            </TouchableOpacity>

            <View style={s.divider} />
            <TouchableOpacity style={s.menuItem}><Text style={{ fontSize: t.heading, fontWeight: "700", color: "#FFF" }}>Buy Plan</Text></TouchableOpacity>
            <TouchableOpacity style={s.menuItem}><Text style={{ fontSize: t.heading, fontWeight: "700", color: "#FFF" }}>Get Free Extension</Text></TouchableOpacity>
            <View style={s.divider} />

            {menuItems.map((item, i) => (
              <TouchableOpacity key={i} style={s.menuItem} onPress={item.onPress}><Text style={{ fontSize: t.body, color: "#FFF", opacity: 0.9 }}>{item.label}</Text></TouchableOpacity>
            ))}

            <View style={s.divider} />
            <TouchableOpacity style={s.menuItem} onPress={handleLogout}><Text style={{ fontSize: t.body, fontWeight: "600", color: "#FFD700" }}>Logout</Text></TouchableOpacity>
            <View style={{ height: 20 }} />
          </ScrollView>

          <View style={s.footer}><Text style={{ fontSize: t.small, color: "#FFF", opacity: 0.5 }}>Version 1.0.0</Text></View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.5)" },
  menuContainer: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "#FF6B6B", shadowColor: "#000", shadowOffset: { width: 2, height: 0 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 10 },
  header: { paddingHorizontal: 24, paddingTop: 60, paddingBottom: 16 },
  profileSection: { flexDirection: "row", alignItems: "center", paddingHorizontal: 24, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.15)" },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: "#FFF", borderWidth: 3, borderColor: "#FFD700", alignItems: "center", justifyContent: "center" },
  proBadge: { position: "absolute", bottom: -4, alignSelf: "center", backgroundColor: "#FFD700", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  freeBadge: { position: "absolute", bottom: -4, alignSelf: "center", backgroundColor: "#FFF", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  menuItemLarge: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 24, paddingVertical: 18 },
  courseList: { backgroundColor: "rgba(0,0,0,0.15)", marginHorizontal: 16, borderRadius: 12, marginBottom: 8, overflow: "hidden" },
  courseItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "rgba(255,255,255,0.1)" },
  courseItemActive: { backgroundColor: "rgba(255,255,255,0.15)" },
  divider: { height: 1, backgroundColor: "rgba(255,255,255,0.15)", marginVertical: 12, marginHorizontal: 24 },
  menuItem: { paddingHorizontal: 24, paddingVertical: 14 },
  footer: { paddingHorizontal: 24, paddingVertical: 20, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.15)" },
});
