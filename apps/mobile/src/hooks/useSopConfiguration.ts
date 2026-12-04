import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { DEFAULT_SOP_SETTINGS, type SopSettings } from "@flashcards/shared";
import { api } from "../api";

export function useSopConfiguration() {
  const [settings, setSettings] = useState<SopSettings>(DEFAULT_SOP_SETTINGS);
  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.sopSettings(), api.me()])
      .then(([nextSettings, user]) => {
        if (!active) return;
        setSettings(nextSettings);
        setUserRole(user.role);
      })
      .catch((error: any) => {
        if (active) Alert.alert("Could not load card guidelines", error?.message ?? "Unknown error");
      });
    return () => { active = false; };
  }, []);

  return { settings, shouldEnforce: userRole !== null && userRole !== "STUDENT" };
}
