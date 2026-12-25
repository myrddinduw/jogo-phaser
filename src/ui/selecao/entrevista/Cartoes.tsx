import { useState } from 'react';
import { localDay, tecId } from '../../../progress/model';
import { useProgress } from '../../../progress/useProgress';
import { AREAS_TECNICAS, ROTULOS_AREA, cartoesTecnicos, type AreaTecnica, type CartaoTecnico } from '../../../selecao/entrevista';
import {
  ROTULOS_CARTAO, armadilhaNoIdioma, avisoVolta, diasAteVoltar, filaCartoes, marcarCartao, type Idioma,
} from '../../../selecao/entrevistaUi';

type Area = AreaTecnica | 'todas';
type Modo = 'estudo' | 'revisao';

const daArea = (area: Area): CartaoTecnico[] => cartoesTecnicos().filter((c) => area === 'todas' || c.area === area);

/** Cartões técnicos: filtro por área, modo estudo (folhear) e modo revisão (vencidos, depois novos). */
export function Cartoes({ idioma }: { idioma: Idioma }) {
  const { progress, update } = useProgress();
  const [area, setArea] = useState<Area>('todas');
  const [modo, setModo] = useState<Modo>('revisao');
  // A fila da revisão é fixada ao começar: marcar um cartão não reordena os seguintes.
  const [fila, setFila] = useState<CartaoTecnico[]>(() => filaCartoes(cartoesTecnicos(), progress.reviews, localDay(new Date())));
  const [i, setI] = useState(0);
  // Depois de "Eu sabia"/"Não sabia": quando o cartão marcado volta na revisão.
  const [volta, setVolta] = useState<string | null>(null);

  const hoje = localDay(new Date());
  const lista = modo === 'revisao' ? fila : daArea(area);
  const reiniciar = (m: Modo, a: Area) => {
    setModo(m); setArea(a); setI(0); setVolta(null);
    if (m === 'revisao') setFila(filaCartoes(cartoesTecnicos(), progress.reviews, hoje, a === 'todas' ? undefined : a));
  };
  const vencidos = filaCartoes(cartoesTecnicos(), progress.reviews, hoje, area === 'todas' ? undefined : area)
    .filter((c) => progress.reviews[tecId(c.id)]).length;

  return (
    <div className="ent-cartoes">
      <div className="ent-filtro" role="group" aria-label="Área">
        <span className="ent-rotulo" aria-hidden="true">Área</span>
        {(['todas', ...AREAS_TECNICAS] as Area[]).map((a) => (
          <button key={a} type="button" className={area === a ? 'chip on' : 'chip'} aria-pressed={area === a}
            onClick={() => reiniciar(modo, a)}>{a === 'todas' ? 'Todas' : ROTULOS_AREA[a]}</button>
        ))}
      </div>
      <div className="ent-modo" role="group" aria-label="Modo">
        <span className="ent-rotulo" aria-hidden="true">Modo</span>
        <button type="button" className={modo === 'revisao' ? 'chip on' : 'chip'} aria-pressed={modo === 'revisao'}
          onClick={() => reiniciar('revisao', area)}>Revisão{vencidos > 0 ? ` (${vencidos} para hoje)` : ''}</button>
        <button type="button" className={modo === 'estudo' ? 'chip on' : 'chip'} aria-pressed={modo === 'estudo'}
          onClick={() => reiniciar('estudo', area)}>Estudo</button>
      </div>

      {volta && <p className="ok ent-volta" role="status">✓ {volta}</p>}
      {lista.length === 0 ? (
        <p className="muted">{modo === 'revisao' ? 'Nenhum cartão para revisar nesta área hoje. 🎉 Use o modo Estudo para folhear.' : 'Nenhum cartão nesta área.'}</p>
      ) : i >= lista.length ? (
        <div className="ent-cartao">
          <h3>{modo === 'revisao' ? 'Revisão concluída!' : 'Fim dos cartões desta área.'}</h3>
          <p className="muted">O que você não sabia volta amanhã; o que sabia volta cada vez mais espaçado.</p>
          <button type="button" className="primary" onClick={() => reiniciar(modo, area)}>{modo === 'revisao' ? 'Ver se sobrou algum' : 'Recomeçar'}</button>
        </div>
      ) : (
        <Cartao key={`${modo}-${area}-${lista[i].id}-${i}`} c={lista[i]} idioma={idioma} n={i + 1} total={lista.length}
          novo={!progress.reviews[tecId(lista[i].id)]}
          onMarcar={(sabia, segundos) => {
            const id = lista[i].id;
            const agora = new Date();
            const depois = marcarCartao(progress, id, sabia, segundos, agora);
            update((p) => marcarCartao(p, id, sabia, segundos, agora));
            setVolta(avisoVolta(diasAteVoltar(depois.reviews, id, localDay(agora)), idioma));
            setI(i + 1);
          }}
          onAnterior={modo === 'estudo' && i > 0 ? () => { setVolta(null); setI(i - 1); } : undefined}
          onProximo={modo === 'estudo' ? () => { setVolta(null); setI(i + 1); } : undefined} />
      )}
    </div>
  );
}

interface CartaoProps {
  c: CartaoTecnico; idioma: Idioma; n: number; total: number; novo: boolean;
  onMarcar: (sabia: boolean, segundos: number) => void; onAnterior?: () => void; onProximo?: () => void;
}

export function Cartao({ c, idioma, n, total, novo, onMarcar, onAnterior, onProximo }: CartaoProps) {
  const [mostrar, setMostrar] = useState(false);
  const [inicio] = useState(() => Date.now());
  const lang = idioma === 'en' ? 'en' : 'pt-BR';
  const t = ROTULOS_CARTAO[idioma];
  const arm = armadilhaNoIdioma(c.armadilha, idioma);
  return (
    <article className="ent-cartao">
      <p className="muted">
        {t.cartao} {n} {t.de} {total} · <span className="tag">{ROTULOS_AREA[c.area]}</span>{novo && <span className="tag">{t.novo}</span>}
      </p>
      <p className="question" lang={lang}>{c.pergunta[idioma]}</p>
      {!mostrar ? (
        <div className="actions">
          <button type="button" className="primary" onClick={() => setMostrar(true)}>{t.mostrar}</button>
          {onAnterior && <button type="button" className="ghost" onClick={onAnterior}>{t.anterior}</button>}
          {onProximo && <button type="button" className="ghost" onClick={onProximo}>{t.pular}</button>}
        </div>
      ) : (
        <>
          <div className="ent-resposta" lang={lang}><p>{c.resposta[idioma]}</p></div>
          {!c.conferido && <p className="hint" role="note" lang={lang}>{t.naoConferido}</p>}
          {c.conferidoPor === 'calculo' && (
            <p className="hint" role="note">🧮 As contas do exemplo foram conferidas por cálculo, num teste do jogo. O texto da
              resposta ainda não foi conferido na fonte (a rede não abriu o link): leia por lá.</p>
          )}
          <h3 lang={lang}>{t.exemplo}</h3>
          <pre className="code">{c.exemplo}</pre>
          {c.resultado && <p className="muted">{t.resultado}: <code>{c.resultado}</code></p>}
          <p className="ent-armadilha"><strong lang={lang}>{t.armadilha}:</strong> <span lang={arm.soEmPt ? 'pt-BR' : lang}>{arm.texto}</span>
            {arm.soEmPt && <span className="muted ent-so-pt" lang="en"> {t.soEmPt}</span>}</p>
          <p className="muted" lang={lang}>{t.fonte}: <a href={c.fonte.url} target="_blank" rel="noopener noreferrer">{c.fonte.nome}</a></p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => onMarcar(true, Math.round((Date.now() - inicio) / 1000))}>{t.sabia}</button>
            <button type="button" onClick={() => onMarcar(false, Math.round((Date.now() - inicio) / 1000))}>{t.naoSabia}</button>
          </div>
        </>
      )}
    </article>
  );
}
