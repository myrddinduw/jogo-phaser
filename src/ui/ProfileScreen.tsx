import { lazy, Suspense, useState } from 'react';
import { getModo, setModo, type Modo } from '../app/useMobile';
import { allCases, conceptCard } from '../content/index';
import { calibration, consolidatedConcepts, emptyProgress, exportEventsCsv, localDay, masteredConcepts } from '../progress/model';
import { accuracyByConcept, casesPerDay } from '../progress/session';
import { copyCsv, csvFileName, downloadCsv } from './exportCsv';
import { sendMagicLink, signOut, supabaseEnabled } from '../progress/sync';
import { useProgress, type SyncStatus } from '../progress/useProgress';
import { TempoEnigmasOpcao } from './TempoEnigmasOpcao';
import { TransferenciaProgresso } from './TransferenciaProgresso';
import { ExportarPortfolio } from './ExportarPortfolio';

// Trilha de Seleção: carregada sob demanda (puxa os cases e os geradores da Sala de Testes).
const PerfilSelecao = lazy(() => import('./selecao/PerfilSelecao'));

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
      <Evolucao />
      <Suspense fallback={<p className="muted">Carregando a Trilha de Seleção…</p>}><PerfilSelecao /></Suspense>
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
        {userEmail && (<p>Você entrou como <strong>{userEmail}</strong>. <button onClick={syncNow}>Sincronizar agora</button> <button className="ghost" onClick={() => void signOut()}>Sair</button></p>)}
        {msg && <p role="status">{msg}</p>}
      </section>
      <TransferenciaProgresso />
      <ExportarPortfolio />
      <section>
        <h2>Modo de jogo</h2>
        {(['auto', 'completo', 'leve'] as Modo[]).map((m) => (
          <label key={m} className="radio">
            <input type="radio" name="modo" checked={modo === m} onChange={() => { setModo(m); setM(m); }} />
            {m === 'auto' ? 'Automático (leve em telas pequenas)' : m === 'completo' ? 'Completo (editor de código)' : 'Leve (celular)'}
          </label>
        ))}
      </section>
      <TempoEnigmasOpcao />
      <section>
        <h2>Apagar progresso deste aparelho</h2>
        <button className="danger" onClick={() => { if (confirm('Apagar todo o progresso salvo neste aparelho? Se estiver sincronizado, ele volta da nuvem.')) replace(emptyProgress()); }}>Apagar progresso local</button>
      </section>
    </div>
  );
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const DIA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const rotuloDia = (dia: string) => { const [y, m, d] = dia.split('-').map(Number); return DIA_SEMANA[new Date(y, m - 1, d, 12).getDay()]; };

/** Barra horizontal simples (HTML/CSS). `valor` de 0 a 1. */
function Barra({ valor, rotulo }: { valor: number; rotulo: string }) {
  return <span className="bar" role="img" aria-label={rotulo}><span style={{ width: `${Math.max(0, Math.min(1, valor)) * 100}%` }} /></span>;
}

/** Gráficos de evolução e exportação do histórico (também na janela de perfil do AuroraOS). */
export function Evolucao() {
  const { progress } = useProgress();
  const today = localDay(new Date());
  const dias = casesPerDay(progress, today);
  const maxDia = Math.max(1, ...dias.map((d) => d.casos));
  const conceitos = accuracyByConcept(progress, allCases());
  const dominados = masteredConcepts(progress, allCases());
  const consolidados = consolidatedConcepts(progress, allCases());
  const calib = calibration(progress);
  const [msg, setMsg] = useState<string | null>(null);
  const csv = () => exportEventsCsv(progress);
  const n = progress.events.length;

  return (
    <section className="evolucao">
      <h2>Sua evolução</h2>

      <h3>Casos por dia (últimos 7 dias)</h3>
      <div className="week">
        {dias.map((d) => (
          <div key={d.dia} className="week-day" title={`${d.dia}: ${d.casos}`}>
            <span className="week-n">{d.casos}</span>
            <span className="week-col"><span style={{ height: `${(d.casos / maxDia) * 100}%` }} /></span>
            <span className="muted">{rotuloDia(d.dia)}</span>
          </div>
        ))}
      </div>

      <h3>Acerto por conceito</h3>
      <p className="muted">Dominado: 3 casos resolvidos sem dica e sem tentativa e erro (ou o nivelamento). 🏅 Consolidado: além
        disso, você lembrou numa revisão feita 3 ou mais dias depois. {dominados.size > 0 && `Dominados: ${dominados.size} · consolidados: ${consolidados.size}.`}</p>
      {conceitos.length === 0 ? <p className="muted">Resolva alguns casos para ver aqui como você vai em cada conceito.</p> : (
        <ul className="stat-list">
          {conceitos.map((c) => (
            <li key={c.conceito}>
              <span>{conceptCard(c.conceito)?.titulo ?? c.conceito}{consolidados.has(c.conceito) ? <span title="Consolidado"> 🏅</span> : dominados.has(c.conceito) ? <span className="muted"> · dominado</span> : null}</span>
              <Barra valor={c.taxa} rotulo={`${pct(c.taxa)} de acerto`} />
              <span className="muted">{pct(c.taxa)} · {c.acertos}/{c.respostas}</span>
            </li>
          ))}
        </ul>
      )}

      <h3>Calibração da confiança</h3>
      <p className="muted">Quando você diz “tenho certeza”, acerta mesmo? O ideal é a taxa subir junto com a confiança.</p>
      {calib.every((c) => c.respostas === 0) ? <p className="muted">Ainda sem respostas com confiança marcada.</p> : (
        <ul className="stat-list">
          {calib.map((c) => (
            <li key={c.confianca}>
              <span>{c.rotulo}</span>
              <Barra valor={c.taxa ?? 0} rotulo={c.taxa === null ? 'sem respostas' : `${pct(c.taxa)} de acerto`} />
              <span className="muted">{c.taxa === null ? '—' : `${pct(c.taxa)} · ${c.acertos}/${c.respostas}`}</span>
            </li>
          ))}
        </ul>
      )}

      <h3>Exportar meu histórico (CSV)</h3>
      <p className="muted">{n} {n === 1 ? 'registro' : 'registros'}. Você vai analisar esses dados nos Distritos 9 e 10.</p>
      <div className="actions">
        <button onClick={() => setMsg(downloadCsv(csv(), csvFileName(today))
          ? 'Download iniciado. Se nada aparecer (alguns navegadores e páginas incorporadas bloqueiam), use “Copiar CSV”.'
          : 'O navegador não deixou baixar. Use “Copiar CSV” e cole num editor de texto ou planilha.')}>⬇ Baixar CSV</button>
        <button onClick={async () => setMsg(await copyCsv(csv())
          ? 'CSV copiado. Cole num editor de texto e salve como .csv, ou cole direto numa planilha.'
          : 'Não consegui copiar: o navegador não deu acesso à área de transferência. Tente “Baixar CSV”.')}>📋 Copiar CSV</button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
