import React from "react";
import * as Sentry from "@sentry/react-native";
import { NavigationContainer, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { View, Text, Platform, StyleSheet } from "react-native";
import { Bookmark, Home, Search, Layers, PlusCircle } from "lucide-react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SplashScreen } from "./screens/SplashScreen";
import { LoginScreen } from "./screens/LoginScreen";
import { HomeScreen } from "./screens/HomeScreen";
import { BrowseScreen } from "./screens/BrowseScreen";
import { DecksScreen } from "./screens/DecksScreen";
import { CreateScreen } from "./screens/CreateScreen";
import { DeckDetailScreen } from "./screens/DeckDetailScreen";
import { EditDeckScreen } from "./screens/EditDeckScreen";
import { StudyScreen } from "./screens/StudyScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { SearchScreen } from "./screens/SearchScreen";
import { SessionSummaryScreen } from "./screens/SessionSummaryScreen";
import { SavedScreen } from "./screens/SavedScreen";
import { useResponsive } from "./hooks/useResponsive";
import { ThemeProvider, useTheme } from "./hooks/useTheme";

// Initialize Sentry — set your DSN below to enable crash reporting
Sentry.init({ dsn: "", enableNativeNagger: false });

export type RootStackParamList = {
  Splash: undefined;
  Login: undefined;
  MainTabs: undefined;
  Home: undefined;
  Browse: undefined;
  Decks: undefined;
  Deck: undefined;
  Create: undefined;
  DeckDetail: { deckId: string; title: string };
  EditDeck: { deckId: string };
  Study: { deckId?: string; title: string };
  Settings: undefined;
  Search: undefined;
  SessionSummary: { summary: any; deckTitle: string; deckId?: string };
};

export type TabParamList = {
  Home: undefined;
  Browse: undefined;
  Deck: undefined;
  Create: undefined;
  Saved: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  const { colors } = useTheme();
  const color = focused ? "#FFF" : colors.textMuted;
  const size = 20;
  const strokeWidth = focused ? 2.5 : 1.8;

  const icon = (() => {
    switch (name) {
      case "Home": return <Home size={size} color={color} strokeWidth={strokeWidth} />;
      case "Browse": return <Search size={size} color={color} strokeWidth={strokeWidth} />;
      case "Deck": return <Layers size={size} color={color} strokeWidth={strokeWidth} />;
      case "Create": return <PlusCircle size={size} color={color} strokeWidth={strokeWidth} />;
      case "Saved": return <Bookmark size={size} color={focused ? "#FFF" : colors.textMuted} fill={focused ? "#FFF" : "none"} strokeWidth={strokeWidth} />;
      default: return <View style={{ width: size, height: size }} />;
    }
  })();

  if (focused) {
    return (
      <LinearGradient
        colors={[colors.accent, colors.accentGradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={tabStyles.activeIconBg}
      >
        {icon}
      </LinearGradient>
    );
  }

  return icon;
}

const tabStyles = StyleSheet.create({
  activeIconBg: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
});

function MainTabNavigator() {
  const { typography: t, isTablet } = useResponsive();
  const { colors, isDark } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          position: "absolute",
          bottom: Platform.OS === "ios" ? 28 : 16,
          left: 20,
          right: 20,
          backgroundColor: isDark ? colors.bgCard : "#FFF",
          borderTopWidth: 0,
          borderRadius: 24,
          height: isTablet ? 72 : 64,
          paddingBottom: 0,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: isDark ? 0.4 : 0.12,
          shadowRadius: 24,
          elevation: 12,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarItemStyle: {
          paddingTop: isTablet ? 14 : 10,
        },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarAccessibilityLabel: "Home tab", tabBarIcon: ({ focused }) => <TabIcon name="Home" focused={focused} /> }} />
      <Tab.Screen name="Browse" component={BrowseScreen} options={{ tabBarAccessibilityLabel: "Browse catalog tab", tabBarIcon: ({ focused }) => <TabIcon name="Browse" focused={focused} /> }} />
      <Tab.Screen name="Deck" component={DecksScreen} options={{ tabBarAccessibilityLabel: "My decks tab", tabBarIcon: ({ focused }) => <TabIcon name="Deck" focused={focused} /> }} />
      <Tab.Screen name="Create" component={CreateScreen} options={{ tabBarAccessibilityLabel: "Create deck tab", tabBarIcon: ({ focused }) => <TabIcon name="Create" focused={focused} /> }} />
      <Tab.Screen
        name="Saved"
        component={SavedScreen}
        options={{
          tabBarAccessibilityLabel: "Saved cards tab",
          tabBarIcon: ({ focused }) => <TabIcon name="Saved" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  const { colors, isDark } = useTheme();

  const navTheme = isDark ? {
    ...DarkTheme,
    colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bgCard, text: colors.text, border: colors.border, primary: colors.accent },
  } : {
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, background: colors.bg, card: colors.bgCard, text: colors.text, border: colors.border, primary: colors.accent },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ title: "Memorix" }} />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
        <Stack.Screen name="DeckDetail" component={DeckDetailScreen} options={{ headerShown: false }} />
        <Stack.Screen name="EditDeck" component={EditDeckScreen} options={{ headerShown: true, title: "Edit Deck", headerStyle: { backgroundColor: colors.bgCard }, headerTintColor: colors.text }} />
        <Stack.Screen name="Study" component={StudyScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Search" component={SearchScreen} options={{ headerShown: false }} />
        <Stack.Screen name="SessionSummary" component={SessionSummaryScreen} options={{ headerShown: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AppNavigator />
    </ThemeProvider>
  );
}
