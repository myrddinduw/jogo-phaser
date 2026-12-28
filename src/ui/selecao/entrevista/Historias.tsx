import { LIMITES_HISTORIA } from '../../../progress/limites';
import { useState } from 'react';
import { apagarHistoria, historiasAtivas, type Historia } from '../../../progress/model';
import { useProgress } from '../../../progress/useProgress';
import { LETRAS, modeloStar, modelosStar, type Letra } from '../../../selecao/entrevista';
import {
  guardarRascunho, lerRascunho, limparRascunho, partesFaltando, rascunhoDeHistoria,
  rascunhoPronto, rascunhoVazio, salvarRascunho, temNumero, type Rascunho,
} from '../../../selecao/entrevistaUi';

export const ROTULOS_LETRA: Record<Letra, string> = {
  situacao: 'S — Situação', tarefa: 'T — Tarefa', acao: 'A — Ação', resultado: 'R — Resultado',
};

const nomeTema = (tema: string): string => modeloStar(tema)?.tema ?? tema;

/** Banco de histórias STAR: lista, criar a partir de um modelo, editar e apagar (com confirmação na própria tela). */
export function Historias() {
  const { progress, update } = useProgress();
  const [rascunho, setRascunhoState] = useState<Rascunho | null>(() => lerRascunho());
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const [apagando, setApagando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const historias = historiasAtivas(progress);

  const setRascunho = (r: Rascunho | null) => {
    setRascunhoState(r);
    if (r) guardarRascunho(r); else limparRascunho();
  };

  if (rascunho) {
    return (
      <Editor rascunho={rascunho} onChange={setRascunho}
        onCancelar={() => { setRascunho(null); setAviso(null); }}
        onSalvar={() => {
          const agora = new Date();
          let aviso = '';
          update((p) => { const r = salvarRascunho(p, rascunho, agora); aviso = r.aviso; return r.progress; });
          setRascunho(null);
          setAviso(aviso);
        }} />
    );
  }

  if (escolhendoModelo) {
    return (
      <div>
        <h3>Escolha um modelo</h3>
        <p className="muted">Cada modelo traz perguntas-guia para cada parte da história (Situação, Tarefa, Ação, Resultado).</p>
        <ul className="ent-modelos">
          {modelosStar().map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => { setEscolhendoModelo(false); setAviso(null); setRascunho(rascunhoVazio(m.id)); }}>
                {m.tema}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="ghost" onClick={() => setEscolhendoModelo(false)}>Voltar</button>
      </div>
    );
  }

  return (
    <div>
      <div className="actions">
        <button type="button" className="primary" onClick={() => { setAviso(null); setEscolhendoModelo(true); }}>+ Nova história</button>
        {aviso && <span className="ok" role="status">{aviso}</span>}
      </div>
      {historias.length === 0 ? (
        <p className="muted">Você ainda não tem histórias. Escreva 3 ou 4 (um projeto, um hackathon, a rotina de trabalho, um erro
          que virou aprendizado): elas respondem quase todas as perguntas comportamentais.</p>
      ) : (
        <ul className="ent-historias">
          {historias.map((h) => (
            <li key={h.id} className="ent-cartao">
              <ItemHistoria h={h} />
              {apagando === h.id ? (
                <div className="ent-confirma" role="alertdialog" aria-label="Confirmar apagar">
                  <p>Apagar “{h.titulo}”? Não dá para desfazer.</p>
                  <button type="button" className="danger" onClick={() => {
                    update((p) => apagarHistoria(p, h.id, new Date()));
                    setApagando(null); setAviso('História apagada.');
                  }}>Sim, apagar</button>
                  <button type="button" onClick={() => setApagando(null)}>Cancelar</button>
                </div>
              ) : (
                <div className="actions">
                  <button type="button" onClick={() => { setAviso(null); setRascunho(rascunhoDeHistoria(h)); }}>Editar</button>
                  <button type="button" className="ghost" onClick={() => setApagando(h.id)}>Apagar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ItemHistoria({ h }: { h: Historia }) {
  return (
    <details>
      <summary>
        <strong>{h.titulo}</strong> <span className="tag">{nomeTema(h.tema)}</span>
        {partesFaltando(h).length > 0 && <span className="tag ent-falta">faltam: {partesFaltando(h).join(', ')}</span>}
        {h.resultado.trim() && !temNumero(h.resultado) && <span className="tag ent-falta">resultado sem número</span>}
      </summary>
      <ResumoHistoria h={h} />
    </details>
  );
}

/** As quatro partes da história (também usado como apoio no treino). */
export function ResumoHistoria({ h }: { h: Historia }) {
  return (
    <dl className="ent-star">
      {LETRAS.map((l) => (
        <div key={l}><dt>{ROTULOS_LETRA[l]}</dt><dd>{h[l] || <span className="muted">(em branco)</span>}</dd></div>
      ))}
      {h.palavrasChave.length > 0 && <div><dt>Palavras-chave</dt><dd>{h.palavrasChave.map((k) => <span key={k} className="tag">{k}</span>)}</dd></div>}
    </dl>
  );
}

interface EditorProps { rascunho: Rascunho; onChange: (r: Rascunho) => void; onSalvar: () => void; onCancelar: () => void }

function Editor({ rascunho: r, onChange, onSalvar, onCancelar }: EditorProps) {
  const modelo = modeloStar(r.tema);
  const set = (k: keyof Rascunho, v: string) => onChange({ ...r, [k]: v });
  const pronto = rascunhoPronto(r);
  return (
    <form className="ent-editor" onSubmit={(e) => { e.preventDefault(); if (pronto) onSalvar(); }}>
      <h3>{r.id ? 'Editar história' : 'Nova história'}</h3>
      <p className="muted">Modelo: {modelo?.tema ?? r.tema}. O rascunho fica guardado enquanto esta página estiver aberta.</p>
      <label className="ent-campo">
        <span>Título (para você reconhecer a história)</span>
        <input type="text" value={r.titulo} onChange={(e) => set('titulo', e.target.value)} maxLength={LIMITES_HISTORIA.titulo}
          placeholder="Ex.: Painel de vendas no hackathon" />
      </label>
      {LETRAS.map((l) => (
        <div key={l} className="ent-parte">
          <label className="ent-campo" htmlFor={`star-${l}`}><span>{ROTULOS_LETRA[l]}</span></label>
          {modelo && (
            <ul className="ent-guia">{modelo.perguntas[l].map((q) => <li key={q}>{q}</li>)}</ul>
          )}
          <textarea id={`star-${l}`} rows={3} value={r[l]} onChange={(e) => set(l, e.target.value)} maxLength={LIMITES_HISTORIA.parte} />
          {l === 'resultado' && r.resultado.trim() && !temNumero(r.resultado) && (
            <p className="hint">Dica: coloque um número no resultado (tempo economizado, %, quantidade).</p>
          )}
          {modelo && (
            <details className="ent-exemplo"><summary>Ver exemplo</summary><p>{modelo.exemplo[l]}</p></details>
          )}
        </div>
      ))}
      <label className="ent-campo">
        <span>Palavras-chave (separadas por vírgula)</span>
        <input type="text" value={r.palavras} onChange={(e) => set('palavras', e.target.value)} placeholder="SQL, Excel, prazo" />
      </label>
      <div className="actions">
        <button type="submit" className="primary" disabled={!pronto}>Salvar história</button>
        <button type="button" onClick={onCancelar}>Cancelar</button>
      </div>
      {!pronto && <p className="muted">Para salvar: escreva o título e pelo menos uma das partes.</p>}
    </form>
  );
}
