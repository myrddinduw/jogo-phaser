import { useState } from 'react';
import { useProgress } from '../progress/useProgress';
import { marcarConferencia, salvarResumo } from '../progress/resumos';
import { dicasDoResumo, ITENS_CONFERENCIA, LIMITE_RESUMO } from './resumoGestao';

interface Props { caseId: string; modelo: string }

/**
 * Resumo para a gestão (E4), depois do acerto em caso ou missão com `resumo_modelo`: campo opcional de até 3 frases.
 * Ao enviar, o texto fica no progresso e a tela mostra as dicas (só descrevem o texto), a lista de conferência que
 * quem joga marca e o resumo-modelo. Nada aqui dá nota ou mexe nas estrelas; "Pular" só fecha o campo.
 */
export function ResumoParaGestao({ caseId, modelo }: Props) {
  const { progress, update } = useProgress();
  const salvo = progress.resumos?.[caseId];
  const [texto, setTexto] = useState(() => salvo?.texto ?? '');
  const [fase, setFase] = useState<'escrever' | 'enviado' | 'pulado'>('escrever');
  if (fase === 'pulado') return <p className="muted resumo-gestao-pulado">Resumo pulado: as estrelas não mudam.</p>;

  if (fase === 'enviado') {
    const dicas = dicasDoResumo(texto);
    const marcas = ITENS_CONFERENCIA.map((_, i) => salvo?.conferencia?.[i] === true);
    return (
      <section className="resumo-gestao" aria-labelledby="resumo-gestao-titulo">
        <h4 id="resumo-gestao-titulo">Resumo para a gestão</h4>
        <blockquote className="resumo-gestao-seu">{texto}</blockquote>
        <ul className="muted resumo-gestao-dicas">{dicas.textos.map((t) => <li key={t}>{t}</li>)}</ul>
        <fieldset className="resumo-gestao-conferencia">
          <legend>Releia e marque o que o seu resumo tem</legend>
          {ITENS_CONFERENCIA.map((item, i) => (
            <label key={item} className="resumo-gestao-item">
              <input type="checkbox" checked={marcas[i]}
                onChange={(ev) => { const v = ev.target.checked; update((p) => marcarConferencia(p, caseId, i, v, new Date())); }} />
              <span>{item}</span>
            </label>
          ))}
        </fieldset>
        <h4>Um resumo-modelo</h4>
        <blockquote className="resumo-gestao-modelo">{modelo}</blockquote>
        <p className="muted">Compare com o seu: não existe um texto único certo. Seu resumo ficou guardado no progresso.</p>
        <button type="button" className="ghost" onClick={() => setFase('escrever')}>Reescrever</button>
      </section>
    );
  }

  const enviar = () => {
    const t = texto.trim();
    if (!t) return;
    setTexto(t);
    update((p) => salvarResumo(p, caseId, t, new Date()));
    setFase('enviado');
  };
  return (
    <form className="resumo-gestao" aria-labelledby="resumo-gestao-titulo" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <h4 id="resumo-gestao-titulo">Resumo para a gestão (3 frases) · opcional</h4>
      <label htmlFor={`resumo-${caseId}`} className="muted">
        Escreva como para uma pessoa da gestão: o que você achou, quanto (um número com unidade) e o que recomenda.
      </label>
      <textarea id={`resumo-${caseId}`} rows={4} value={texto} maxLength={LIMITE_RESUMO}
        onChange={(e) => setTexto(e.target.value)} placeholder="Achei… Isso representa… Recomendo…" />
      <p className="resumo-gestao-botoes">
        <button type="submit" className="primary" disabled={!texto.trim()}>Enviar resumo</button>
        <button type="button" className="ghost" onClick={() => setFase('pulado')}>Pular</button>
      </p>
    </form>
  );
}
