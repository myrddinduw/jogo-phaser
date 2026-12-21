import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Progress } from './model';
import { loadLocal, saveLocal } from './store';
import { currentUserId, getSupabase, pullAndMerge, push, supabaseEnabled } from './sync';
import { syncCycle } from './syncCycle';
import { authParamsIn, finishLoginRedirect } from '../app/router';
import { avisoDoLinkDeLogin, type ErroDeLogin } from './loginLink';

export type SyncStatus = 'desligado' | 'sem-login' | 'sincronizando' | 'sincronizado' | 'offline' | 'erro';

interface Ctx {
  progress: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  syncStatus: SyncStatus;
  userEmail: string | null;
  syncNow: () => void;
  replace: (p: Progress) => void;
}

const ProgressContext = createContext<Ctx | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(() => loadLocal());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(supabaseEnabled() ? 'sem-login' : 'desligado');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [avisoLogin, setAvisoLogin] = useState<string | null>(null);
  const latest = useRef(progress);
  const timer = useRef<number | undefined>(undefined);

  const syncNow = useCallback(async () => {
    if (!supabaseEnabled()) return;
    if (!navigator.onLine) { setSyncStatus('offline'); return; }
    try {
      const uid = await currentUserId();
      if (!uid) { setSyncStatus('sem-login'); return; }
      setSyncStatus('sincronizando');
      await syncCycle({
        getLatest: () => latest.current,
        commit: (merged) => { latest.current = merged; saveLocal(merged); setProgress(merged); },
        pull: pullAndMerge,
        push: (p, ids) => push(p, uid, ids),
      });
      setSyncStatus('sincronizado');
    } catch {
      setSyncStatus(navigator.onLine ? 'erro' : 'offline');
    }
  }, []);

  const commit = useCallback((next: Progress) => {
    latest.current = next;
    saveLocal(next); // local primeiro: nunca se perde
    setProgress(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void syncNow(), 1500);
  }, [syncNow]);

  const update = useCallback((fn: (p: Progress) => Progress) => commit(fn(latest.current)), [commit]);

  useEffect(() => {
    if (!supabaseEnabled()) return;
    // Lido antes de o cliente carregar: ele mesmo troca o ?code= pela sessão e o tira da URL.
    const busca = location.search;
    const voltandoDoLogin = authParamsIn(busca);
    let unsub: (() => void) | undefined;
    let ativo = true;
    void getSupabase().then(async (sb) => {
      if (voltandoDoLogin) {
        // Espera a troca do código terminar; sem sessão no fim, diz o porquê (ex.: link aberto noutro navegador).
        const { error } = await sb.auth.initialize().catch((e: unknown) => ({ error: e as ErroDeLogin }));
        const sessao = await sb.auth.getSession().then((r) => r.data.session, () => null);
        if (ativo) {
          setAvisoLogin(avisoDoLinkDeLogin({ search: busca, erro: error, temSessao: !!sessao }));
          finishLoginRedirect();
        }
      }
      if (!ativo) return;
      const { data } = sb.auth.onAuthStateChange((_e, session) => {
        setUserEmail(session?.user.email ?? null);
        void syncNow();
      });
      unsub = () => data.subscription.unsubscribe();
    });
    const online = () => void syncNow();
    window.addEventListener('online', online);
    return () => { ativo = false; unsub?.(); window.removeEventListener('online', online); };
  }, [syncNow]);

  return (
    <ProgressContext.Provider value={{ progress, update, syncStatus, userEmail, syncNow: () => void syncNow(), replace: commit }}>
      {avisoLogin && (
        <div className="aviso-login" role="alert">
          <p>{avisoLogin}</p>
          <button type="button" onClick={() => setAvisoLogin(null)}>Entendi</button>
        </div>
      )}
      {children}
    </ProgressContext.Provider>
  );
}

export function useProgress(): Ctx {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress fora do ProgressProvider');
  return ctx;
}
