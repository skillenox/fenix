import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, session, type Overview, type Pet, type User } from './lib/api';
import { addDays, dayKey } from './lib/dates';

interface AppState {
  user: User | null;
  booting: boolean;
  pets: Pet[];
  activePet: Pet | null;
  setActive: (id: string) => void;
  refreshPets: () => Promise<Pet[]>;
  signIn: (user: User, sessionId: string) => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
const ACTIVE_KEY = 'fenix_active_pet';

function readActive() {
  try { return localStorage.getItem(ACTIVE_KEY); } catch { return null; }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [pets, setPets] = useState<Pet[]>([]);
  const [activeId, setActiveId] = useState<string | null>(readActive);

  const refreshPets = useCallback(async () => {
    const list = await api.pets();
    setPets(list);
    return list;
  }, []);

  const setActive = useCallback((id: string) => {
    setActiveId(id);
    try { localStorage.setItem(ACTIVE_KEY, id); } catch {}
  }, []);

  useEffect(() => {
    (async () => {
      if (session.get()) {
        try {
          const { user } = await api.me();
          setUser(user);
          await refreshPets();
        } catch {
          session.clear();
        }
      }
      setBooting(false);
    })();
  }, [refreshPets]);

  const signIn = useCallback((u: User, sid: string) => {
    session.set(sid);
    setUser(u);
    refreshPets().catch(() => {});
  }, [refreshPets]);

  const signOut = useCallback(async () => {
    try { await api.logout(); } catch {}
    session.clear();
    setUser(null);
    setPets([]);
  }, []);

  const activePet = pets.find(p => p.id === activeId) || pets[0] || null;

  return (
    <Ctx.Provider value={{ user, booting, pets, activePet, setActive, refreshPets, signIn, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp fuera de AppProvider');
  return c;
}

// Todo lo de la mascota activa; `reload` tras cada cambio.
export function useOverview(petId: string | undefined) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!petId) return;
    try {
      const o = await api.overview(petId, addDays(dayKey(), -60));
      setData(o);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'No se pudo cargar');
    }
  }, [petId]);

  useEffect(() => {
    setData(null);
    reload();
  }, [reload]);

  return { data: data && data.pet.id === petId ? data : null, error, reload };
}
