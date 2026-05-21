import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Account,
  Channel,
  ID,
  Permission,
  Query,
  Realtime,
  Role,
  type Client,
  type Models,
  type RealtimeSubscription,
  Presences
} from "appwrite";
import { getAppwriteClient } from "./lib/appwriteClient";

interface OtherUser {
  userId: string;
  color: string;
  x: number,
  y: number
}

type PresenceMetadata = { color: string; x: number; y: number };

type PresencePayload = {
  $id: string;
  userId: string;
  status?: string;
  metadata: PresenceMetadata;
};

type AppwriteContextValue = {
  client: Client;
  realtime: Realtime;
  user: Models.Session | null;
  users: OtherUser[];
  loading: boolean;
  setUser: (user: Models.Session | null) => void;
  updateCursor: (x: number, y: number) => void;
};

const AppwriteContext = createContext<AppwriteContextValue | null>(null);

type ProviderProps = {
  children: ReactNode;
};

function colorFromId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 70%, 50%)`;
}

export function AppwriteContextProvider({ children }: ProviderProps) {
  const [client] = useState<Client>(() => getAppwriteClient());
  const realtime = useMemo(() => new Realtime(client), [client]);
  const [user, setUser] = useState<Models.Session | null>(null);
  const [users, setUsers] = useState<OtherUser[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const presenceIdRef = useRef<string | null>(null);
  const myColorRef = useRef<string>("");

  useEffect(() => {
    const subs: RealtimeSubscription[] = [];
    let cancelled = false;

    async function init() {
      const account = new Account(client);
      try {
        let session: Models.Session;
        try {
          session = await account.getSession("current");
        } catch {
          session = await account.createAnonymousSession();
        }
        if (cancelled) return;
        setUser(session);
        
        // Prefilling with existing users
        const presence = new Presences(client)
        const payload = await presence.list({queries:[Query.notEqual('userId',session.userId)]})
        setUsers((prev) => [
          ...prev,
          ...payload.presences.map((p) => ({
            color: p.metadata.color,
            userId: p.userId,
            x: p.metadata.x,
            y: p.metadata.y,
          })),
        ]);

        const upsertSub = await realtime.subscribe<PresencePayload>(
          [Channel.presences()],
          ({ payload, events }) => {
            if (events.some((e) => e.endsWith(".delete"))) return;
            setUsers((prev) => [
              ...prev.filter((u) => u.userId !== payload.userId),
              {
                color: payload.metadata.color,
                userId: payload.userId,
                x: payload.metadata.x,
                y: payload.metadata.y,
              },
            ]);
          },
          [Query.notEqual("userId", session.userId)]
        );
        if (cancelled) {
          await upsertSub.unsubscribe();
          return;
        }
        subs.push(upsertSub);

        const deleteSub = await realtime.subscribe<PresencePayload>(
          [`${Channel.presences()}.delete`],
          ({ payload }) => {
            setUsers((prev) => prev.filter((u) => u.userId !== payload.userId));
          },
          [Query.notEqual("userId", session.userId)]
        );
        if (cancelled) {
          await deleteSub.unsubscribe();
          return;
        }

        subs.push(deleteSub);
        
        const myPresenceId = ID.unique();
        const myColor = colorFromId(session.userId);
        presenceIdRef.current = myPresenceId;
        myColorRef.current = myColor;
        // just to have a small delay here
        realtime.upsertPresence({
          status: "online",
          presenceId: myPresenceId,
          metadata: { color: myColor, x: 0, y: 0 },
          permissions: [Permission.read(Role.any()), Permission.update(Role.any())]
        });
        // setTimeout(() => {
        // }, 400);
      } catch (error) {
        console.error(error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    init();

    return () => {
      cancelled = true;
      subs.forEach((s) => s.unsubscribe());
    };
  }, [client, realtime]);

  const updateCursor = useCallback(
    (x: number, y: number) => {
      const presenceId = presenceIdRef.current;
      if (!presenceId) return;
      realtime.upsertPresence({
        status: "online",
        presenceId,
        metadata: { color: myColorRef.current, x, y }
      });
    },
    [realtime]
  );

  return (
    <AppwriteContext.Provider value={{ client, realtime, user, users, loading, setUser, updateCursor }}>
      {children}
    </AppwriteContext.Provider>
  );
}

export function useAppwrite(): AppwriteContextValue {
  const context = useContext(AppwriteContext);

  if (!context) {
    throw new Error("useAppwrite must be used within an AppwriteContextProvider");
  }

  return context;
}
