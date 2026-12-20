import { useState } from 'react';
import { getModo, setModo, type Modo } from '../app/useMobile';
import { emptyProgress } from '../progress/model';
import { sendMagicLink, signOut, supabaseEnabled } from '../progress/sync';
import { useProgress, type SyncStatus } from '../progress/useProgress';

const STATUS: Record<SyncStatus, string> = {
  desligado: 'Sincronização ainda não configurada: o progresso fica só neste aparelho.',
  'sem-login': 'Entre com seu e-mail para sincronizar entre computador e celular.',
  sincronizando: 'Sincronizando…', sincronizado: 'Tudo sincronizado ✓',
  offline: 'Sem internet: salvando neste aparelho e sincronizo quando voltar.', erro: 'Não consegui sincronizar agora. Seu progresso está salvo neste aparelho.',
};

export function ProfileScreen() {
  const { syncStatus, userEmail, syncNow, replace } = useProgress();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [modo, setM] = useState<Modo>(getModo());

  return (
    <div className="profile">
      <section>
        <h2>Sincronização</h2>
        <p>{STATUS[syncStatus]}</p>
        {supabaseEnabled() && !userEmail && (
          <form onSubmit={async (e) => {
            e.preventDefault();
            try { await sendMagicLink(email); setMsg('Enviei um link de acesso para o seu e-mail. Abra-o neste aparelho.'); }
            catch (err) { setMsg(`Não consegui enviar: ${(err as Error).message}`); }
          }}>
            <label>E-mail <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <button className="primary" type="submit">Receber link de acesso</button>
          </form>
        )}
        {userEmail && (<p>Conectada como <strong>{userEmail}</strong>. <button onClick={syncNow}>Sincronizar agora</button> <button className="ghost" onClick={() => void signOut()}>Sair</button></p>)}
        {msg && <p role="status">{msg}</p>}
      </section>
      <section>
        <h2>Modo de jogo</h2>
        {(['auto', 'completo', 'leve'] as Modo[]).map((m) => (
          <label key={m} className="radio">
            <input type="radio" name="modo" checked={modo === m} onChange={() => { setModo(m); setM(m); }} />
            {m === 'auto' ? 'Automático (leve em telas pequenas)' : m === 'completo' ? 'Completo (editor de código)' : 'Leve (celular)'}
          </label>
        ))}
      </section>
      <section>
        <h2>Apagar progresso deste aparelho</h2>
        <button className="danger" onClick={() => { if (confirm('Apagar todo o progresso salvo neste aparelho? Se estiver sincronizado, ele volta da nuvem.')) replace(emptyProgress()); }}>Apagar progresso local</button>
      </section>
    </div>
  );
}
