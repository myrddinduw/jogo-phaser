/** Prédio Aurora: no AuroraOS, os distritos viram andares (substitui o mapa Phaser, que nunca é carregado aqui). */
import { useState } from 'react';
import { allCases, conceptCard, placementOf } from '../../content/index';
import { CENTRO_SELECAO } from '../../map/districts';
import { masteredConcepts } from '../../progress/model';
import { useProgress } from '../../progress/useProgress';
import type { PropsConteudoJanela } from '../janelas/tipos';
import { andaresDoPredio, type Andar } from './andares';
import './predio.css';

const ROTULO_ESTADO: Record<Andar['estado'], string> = { aberto: 'aberto', trancado: '🔒 trancado', 'em-obras': '🚧 em obras' };

export function Predio({ params, abrir }: PropsConteudoJanela) {
  const { progress } = useProgress();
  const cases = allCases();
  const andares = andaresDoPredio(progress, cases);
  const inicial = params.andar ?? params.distrito ?? [...andares].reverse().find((a) => a.estado === 'aberto')?.numero ?? 1;
  const [escolhido, setEscolhido] = useState(inicial);
  const andar = andares.find((a) => a.numero === escolhido) ?? andares[0];
  const dominados = masteredConcepts(progress, cases);
  const conceitosDoAndar = [...new Set(cases.filter((c) => c.distrito === andar.numero).flatMap((c) => c.conceitos))];

  return (
    <div className="os-predio">
      <nav className="os-predio-torre" aria-label="Andares do Prédio Aurora">
        <ol>
          {[...andares].reverse().map((a) => (
            <li key={a.numero}>
              <button
                type="button"
                className={`os-predio-andar os-predio-${a.estado}`}
                aria-pressed={a.numero === andar.numero}
                onClick={() => setEscolhido(a.numero)}
              >
                <span className="os-predio-numero">{a.numero}º</span>
                <span className="os-predio-nome">{a.nome}{a.consolidado && <span aria-label="consolidado"> 🏅</span>}</span>
                <span className="os-predio-estado">
                  {a.estado === 'aberto' ? `${a.conceitosDominados}/${a.conceitos} conceitos` : ROTULO_ESTADO[a.estado]}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="os-predio-anexo" onClick={() => abrir('rh')}>
          🏛️ Anexo: {CENTRO_SELECAO.nome}<span className="os-predio-estado">{CENTRO_SELECAO.tema}</span>
        </button>
      </nav>

      <section className="os-predio-painel" aria-labelledby="os-predio-titulo">
        <h2 id="os-predio-titulo">{andar.numero}º andar · {andar.nome}</h2>
        <p className="muted">{andar.area} · {andar.tema}</p>
        <p className="os-predio-situacao">
          {ROTULO_ESTADO[andar.estado]}
          {andar.estado !== 'em-obras' && <> · {andar.resolvidos} de {andar.casos} casos resolvidos</>}
          {andar.consolidado && ' · 🏅 consolidado'}
        </p>
        {andar.comoAbrir && <p className="os-predio-falta">{andar.comoAbrir}</p>}
        {andar.estado === 'em-obras' && <p>Este andar ainda está em obras: os casos dele chegam em breve.</p>}
        {andar.estado !== 'em-obras' && <p>Caso-chefe: <strong>🎯 {andar.chefe}</strong></p>}

        {conceitosDoAndar.length > 0 && (
          <>
            <h3>Conceitos do andar</h3>
            <ul className="os-predio-conceitos">
              {conceitosDoAndar.map((k) => (
                <li key={k} className={dominados.has(k) ? 'os-predio-dominado' : undefined}>
                  <span aria-label={dominados.has(k) ? 'dominado' : 'ainda não dominado'}>{dominados.has(k) ? '✓' : '○'}</span>{' '}
                  {conceptCard(k)?.titulo ?? k}
                </li>
              ))}
            </ul>
          </>
        )}

        {andar.estado === 'aberto' && (
          <div className="os-predio-acoes">
            <button type="button" className="primary" onClick={() => abrir('correio', { andar: andar.numero })}>
              Ir para o andar {andar.numero} →
            </button>
            {placementOf(andar.numero) && (
              <button type="button" onClick={() => abrir('nivelamento', { distrito: andar.numero })}>Nivelamento do andar</button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
