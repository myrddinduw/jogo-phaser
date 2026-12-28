import { useCallback, useEffect, useMemo, useReducer, useState, type CSSProperties } from 'react';
import './fontes';
import './os.css';
import { allCases } from '../content/index';
import { estadoDaCarreira, missoesAbertas } from '../progress/carreira';
import { localDay } from '../progress/model';
import { todaySession } from '../progress/session';
import { safeStorage } from '../progress/store';
import { useProgress } from '../progress/useProgress';
import { APPS, appsDaMesa } from './apps';
import { BarraDeTarefas } from './BarraDeTarefas';
import { expedienteDeHoje } from './expediente';
import { acaoDoAtalho } from './janelas/atalhos';
import { ESTADO_INICIAL, reduzirJanelas } from './janelas/gerenciador';
import type { EstadoJanelas, ParamsJanela, TipoJanela } from './janelas/tipos';
import { EstiloDosIcones, estiloDosIcones } from './icones';
import { Login } from './Login';
import { Mesa } from './Mesa';
import { Moldura } from './Moldura';
import { EVENTO_PERFIL, lerPerfil, type PerfilLocal } from './perfil';
import { TEMA_PADRAO, cssDasCoresFixas, variaveisDoTema } from './temas';
import { desviarRolagemParaJanela } from './rolagem';
import { usePonteDeRotas } from './usePonteDeRotas';
import { WidgetSessao } from './WidgetSessao';

/** Expediente aberto nesta aba: recarregar a página volta direto à mesa; abrir o app de novo pede o crachá. */
const CHAVE_EXPEDIENTE = 'detetive.os.expediente';
function expedienteAberto(): boolean { try { return sessionStorage.getItem(CHAVE_EXPEDIENTE) === '1'; } catch { return false; } }
function marcarExpediente(): void { try { sessionStorage.setItem(CHAVE_EXPEDIENTE, '1'); } catch { /* sem sessão: pede o crachá ao recarregar */ } }
function desmarcarExpediente(): void { try { sessionStorage.removeItem(CHAVE_EXPEDIENTE); } catch { /* sem sessão: nada guardado */ } }

function useAgora(ms: number): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setAgora(new Date()), ms); return () => window.clearInterval(t); }, [ms]);
  return agora;
}

function iniciar(abrir: TipoJanela | undefined): EstadoJanelas {
  return abrir ? reduzirJanelas(ESTADO_INICIAL, { tipo: 'abrir', janela: abrir, params: abrir === 'nivelamento' ? { distrito: 1 } : {} }) : ESTADO_INICIAL;
}

function AreaDeTrabalho({ abrirAoEntrar, nome, encerrar }: { abrirAoEntrar?: TipoJanela; nome: string; encerrar: () => void }) {
  const { progress } = useProgress();
  const cases = allCases();
  const [estado, despachar] = useReducer(reduzirJanelas, abrirAoEntrar, iniciar);
  const [sessaoAberta, setSessaoAberta] = useState(!abrirAoEntrar);
  const [promocaoDepois, setPromocaoDepois] = useState(false);
  const agora = useAgora(30_000);
  const dia = localDay(agora);

  const abrir = useCallback((janela: TipoJanela, params?: ParamsJanela) => {
    setSessaoAberta(false);
    despachar({ tipo: 'abrir', janela, params });
  }, []);
  const mostrarSessao = useCallback(() => setSessaoAberta(true), []);
  usePonteDeRotas(abrir, mostrarSessao);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const acao = acaoDoAtalho(e);
      if (!acao) return;
      e.preventDefault();
      if (acao.tipo === 'focarBarra') document.querySelector<HTMLElement>('.os-barra button')?.focus();
      else despachar(acao);
    };
    window.addEventListener('keydown', aoTeclar, true);
    return () => window.removeEventListener('keydown', aoTeclar, true);
  }, []);

  const carreira = useMemo(() => estadoDaCarreira(progress, cases), [progress, cases]);
  const tiposDaMesa = useMemo(() => appsDaMesa(missoesAbertas(progress, cases)), [progress, cases]);
  const sessao = useMemo(() => todaySession(progress, dia, false, cases, { trilha: true }), [progress, dia, cases]);
  const expediente = expedienteDeHoje(sessao, progress, agora);
  const avisoPromocao = carreira.promocaoPendente && !promocaoDepois && !estado.janelas.some((j) => j.tipo === 'promocao');

  return (
    <>
      <h1 className="sr-only">AuroraOS: área de trabalho</h1>
      <Mesa tipos={tiposDaMesa} abrir={(t) => abrir(t)}>
        {estado.janelas.map((j, i) => (
          <Moldura key={j.tipo} janela={j} ativa={estado.focada === j.tipo} camada={i + 1} abrir={abrir}
            tocada={() => setSessaoAberta(false)}
            voltarAoInicio={() => { despachar({ tipo: 'fechar', janela: j.tipo }); setSessaoAberta(true); }}
            focar={() => despachar({ tipo: 'focar', janela: j.tipo })} fechar={() => despachar({ tipo: 'fechar', janela: j.tipo })}
            minimizar={() => despachar({ tipo: 'minimizar', janela: j.tipo })} encaixar={(encaixe) => despachar({ tipo: 'encaixar', janela: j.tipo, encaixe })} />
        ))}
        {sessaoAberta && <WidgetSessao progress={progress} cases={cases} fechar={() => setSessaoAberta(false)} />}
        <div className="os-avisos" aria-live="polite">
          {avisoPromocao && (
            <div className="os-aviso" role="status">
              <p className="os-aviso-de">Gerência · agora</p>
              <strong>{APPS.promocao.titulo}</strong>
              <p>A gerência quer conversar com você sobre o seu próximo passo no banco.</p>
              <div className="os-aviso-acoes">
                <button type="button" className="os-botao-principal" onClick={() => abrir('promocao')}>Abrir a conversa</button>
                <button type="button" className="os-botao" onClick={() => setPromocaoDepois(true)}>Depois</button>
              </div>
            </div>
          )}
        </div>
      </Mesa>
      <BarraDeTarefas estado={estado} tipos={tiposDaMesa} nome={nome} carreira={carreira} expediente={expediente} agora={agora} sessaoAberta={sessaoAberta}
        alternarSessao={() => setSessaoAberta((v) => !v)} mostrarSessao={mostrarSessao} abrirApp={(t) => abrir(t)} encerrar={encerrar}
        clicarApp={(t) => despachar({ tipo: estado.focada === t ? 'minimizar' : 'focar', janela: t })}
        mostrarMesa={() => estado.janelas.forEach((j) => { if (!j.minimizada) despachar({ tipo: 'minimizar', janela: j.tipo }); })} />
    </>
  );
}

/** Casca do AuroraOS (computador do banco): crachá, mesa, barra de tarefas e janelas. Carregada só sob demanda. */
export default function AuroraOS() {
  const [perfil, setPerfil] = useState<PerfilLocal | null>(() => lerPerfil(safeStorage()));
  const [entrada, setEntrada] = useState<{ abrir?: TipoJanela } | null>(() => (expedienteAberto() ? {} : null));

  useEffect(() => {
    const reler = () => setPerfil((atual) => lerPerfil(safeStorage()) ?? atual);
    window.addEventListener(EVENTO_PERFIL, reler);
    window.addEventListener('storage', reler);
    return () => { window.removeEventListener(EVENTO_PERFIL, reler); window.removeEventListener('storage', reler); };
  }, []);
  useEffect(() => { document.title = 'AuroraOS · Banco Aurora'; }, []);
  useEffect(() => desviarRolagemParaJanela(window), []);

  const tema = perfil?.tema ?? TEMA_PADRAO;
  const entrar = (p: PerfilLocal, abrir?: TipoJanela) => { setPerfil(p); marcarExpediente(); setEntrada({ abrir }); };
  // "Encerrar o expediente" (menu Iniciar): volta ao crachá; o progresso já está salvo no aparelho.
  const encerrar = () => { desmarcarExpediente(); setEntrada(null); };

  return (
    <EstiloDosIcones.Provider value={estiloDosIcones(tema)}>
      <div className="os" data-tema={tema} style={variaveisDoTema(tema) as CSSProperties}>
        <style>{cssDasCoresFixas(tema)}</style>
        {perfil && entrada ? <AreaDeTrabalho abrirAoEntrar={entrada.abrir} nome={perfil.nome} encerrar={encerrar} /> : <Login perfil={perfil} entrar={entrar} />}
      </div>
    </EstiloDosIcones.Provider>
  );
}
