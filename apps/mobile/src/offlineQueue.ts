import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { useEffect } from "react";

const QUEUE_KEY = "offline_grade_queue";

type QueuedGrade = {
  cardId: string;
  grade: number;
  responseTimeMs: number;
  sessionId: string;
  queuedAt: string;
};

export async function queueGrade(
  cardId: string,
  grade: number,
  responseTimeMs: number,
  sessionId: string
): Promise<void> {
  const existing = await AsyncStorage.getItem(QUEUE_KEY);
  const queue: QueuedGrade[] = existing ? JSON.parse(existing) : [];
  queue.push({ cardId, grade, responseTimeMs, sessionId, queuedAt: new Date().toISOString() });
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export async function flushQueue(
  gradeApi: (cardId: string, grade: number, responseTimeMs: number, sessionId: string) => Promise<any>
): Promise<void> {
  const existing = await AsyncStorage.getItem(QUEUE_KEY);
  if (!existing) return;
  const queue: QueuedGrade[] = JSON.parse(existing);
  if (queue.length === 0) return;

  const remaining: QueuedGrade[] = [];
  for (const item of queue) {
    try {
      await gradeApi(item.cardId, item.grade, item.responseTimeMs, item.sessionId);
    } catch {
      remaining.push(item);
    }
  }

  if (remaining.length === 0) {
    await AsyncStorage.removeItem(QUEUE_KEY);
  } else {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  }
}

/** Hook: auto-flush the offline grade queue when the device reconnects. */
export function useOfflineSync(
  gradeApi: (cardId: string, grade: number, responseTimeMs: number, sessionId: string) => Promise<any>
): void {
  useEffect(() => {
    let wasConnected: boolean | null = null;

    const unsubscribe = NetInfo.addEventListener((state) => {
      const isConnected = state.isConnected ?? false;
      if (wasConnected === false && isConnected) {
        flushQueue(gradeApi).catch(() => {});
      }
      wasConnected = isConnected;
    });

    return () => unsubscribe();
  }, [gradeApi]);
}
