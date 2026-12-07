import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_MEDICAL_STREAMS, type EducatorTrack } from "@flashcards/shared";
import { api } from "../api";

type EducatorWorkspaceContextValue = {
  educators: EducatorTrack[];
  loading: boolean;
  streams: string[];
  activeStream: string;
  activeTrackId: string;
  activeTrack: EducatorTrack | null;
  activeSsSubject: string;
  setActiveStream: (stream: string) => void;
  setActiveTrackId: (id: string) => void;
  setActiveSsSubject: (subject: string) => void;
  refreshEducators: () => Promise<void>;
};

const EducatorWorkspaceContext = createContext<EducatorWorkspaceContextValue | null>(null);

const STORAGE_STREAM = "memorix_active_stream";
const STORAGE_TRACK = "memorix_active_track_id";
const STORAGE_SS_SUBJECT = "memorix_active_ss_subject";

export function EducatorWorkspaceProvider({ children, isLoggedIn }: { children: ReactNode; isLoggedIn: boolean }) {
  const [educators, setEducators] = useState<EducatorTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeStream, setActiveStreamState] = useState<string>(() => localStorage.getItem(STORAGE_STREAM) || "PG");
  const [activeTrackId, setActiveTrackIdState] = useState<string>(() => localStorage.getItem(STORAGE_TRACK) || "");
  const [activeSsSubject, setActiveSsSubjectState] = useState<string>(() => localStorage.getItem(STORAGE_SS_SUBJECT) || "");

  const refreshEducators = useCallback(async () => {
    if (!isLoggedIn) return;
    setLoading(true);
    try {
      const list = await api.educators();
      setEducators(list);
      if (list.length > 0) {
        const currentStillExists = list.find((e) => e.id === activeTrackId);
        if (!currentStillExists) {
          const fallback = list.find((e) => e.isDefault) ?? list[0];
          setActiveTrackIdState(fallback.id);
          setActiveStreamState(fallback.stream);
          localStorage.setItem(STORAGE_TRACK, fallback.id);
          localStorage.setItem(STORAGE_STREAM, fallback.stream);
        }
      }
    } catch {
      // Keep existing state if request fails
    } finally {
      setLoading(false);
    }
  }, [isLoggedIn, activeTrackId]);

  useEffect(() => {
    void refreshEducators();
  }, [isLoggedIn]);

  const streams = useMemo(() => {
    const base: string[] = DEFAULT_MEDICAL_STREAMS.map((s) => s.value);
    for (const ed of educators) {
      if (ed.stream && !base.includes(ed.stream)) base.push(ed.stream);
    }
    return base;
  }, [educators]);

  const activeTrack = useMemo(
    () => educators.find((e) => e.id === activeTrackId) ?? educators[0] ?? null,
    [educators, activeTrackId],
  );

  const setActiveStream = useCallback((stream: string) => {
    setActiveStreamState(stream);
    localStorage.setItem(STORAGE_STREAM, stream);
    if (stream !== "SS") {
      setActiveSsSubjectState("");
      localStorage.removeItem(STORAGE_SS_SUBJECT);
    }
    const match = educators.find((e) => e.stream === stream);
    if (match) {
      setActiveTrackIdState(match.id);
      localStorage.setItem(STORAGE_TRACK, match.id);
    }
  }, [educators]);

  const setActiveTrackId = useCallback((id: string) => {
    setActiveTrackIdState(id);
    localStorage.setItem(STORAGE_TRACK, id);
    const found = educators.find((e) => e.id === id);
    if (found) {
      setActiveStreamState(found.stream);
      localStorage.setItem(STORAGE_STREAM, found.stream);
      if (found.stream !== "SS") {
        setActiveSsSubjectState("");
        localStorage.removeItem(STORAGE_SS_SUBJECT);
      } else if (activeSsSubject && !found.ssSubjects.includes(activeSsSubject)) {
        setActiveSsSubjectState("");
        localStorage.removeItem(STORAGE_SS_SUBJECT);
      }
    }
  }, [educators, activeSsSubject]);

  const setActiveSsSubject = useCallback((subject: string) => {
    setActiveSsSubjectState(subject);
    if (subject) localStorage.setItem(STORAGE_SS_SUBJECT, subject);
    else localStorage.removeItem(STORAGE_SS_SUBJECT);
  }, []);

  return (
    <EducatorWorkspaceContext.Provider
      value={{
        educators,
        loading,
        streams,
        activeStream,
        activeTrackId: activeTrack?.id ?? activeTrackId,
        activeTrack,
        activeSsSubject,
        setActiveStream,
        setActiveTrackId,
        setActiveSsSubject,
        refreshEducators,
      }}
    >
      {children}
    </EducatorWorkspaceContext.Provider>
  );
}

export function useEducatorWorkspace() {
  const ctx = useContext(EducatorWorkspaceContext);
  if (!ctx) throw new Error("useEducatorWorkspace must be used inside EducatorWorkspaceProvider");
  return ctx;
}
