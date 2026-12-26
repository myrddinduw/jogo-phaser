import { useEffect, useId, useState } from 'react';
import { allCases } from '../../content/index';
import { estadoDaCarreira } from '../../progress/carreira';
import { safeStorage } from '../../progress/store';
import { useProgress } from '../../progress/useProgress';
import { Evolucao } from '../../ui/ProfileScreen';
import { TransferenciaProgresso } from '../../ui/TransferenciaProgresso';
import { EVENTO_PERFIL, lerPerfil, novoPerfil, salvarPerfil, validarNome, type PerfilLocal } from '../perfil';
import type { Tema } from '../temas';
import { textoDaFase, textoProximaEtapa } from './carreiraTexto';
import './perfil.css';

const TEMAS_ROTULO: { tema: Tema; rotulo: string; descricao: string }[] = [
  { tema: 'corporativo', rotulo: 'Corporativo', descricao: 'janelas claras, barra azul-petróleo' },
  { tema: 'retro', rotulo: 'Retrô', descricao: 'terminal âmbar sobre fundo escuro' },
];

/** Meu crachá: nome e tema (perfil local deste aparelho), carreira calculada, transferência e evolução. */
export function Cracha() {
  const { progress } = useProgress();
  const [perfil, setPerfil] = useState<PerfilLocal | null>(() => lerPerfil(safeStorage()));
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(perfil?.nome ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const idNome = useId();
  const idErro = useId();

  // A casca (ou outra aba desta janela) pode trocar o perfil: acompanha.
  useEffect(() => {
    const ler = () => setPerfil(lerPerfil(safeStorage()));
    window.addEventListener(EVENTO_PERFIL, ler);
    return () => window.removeEventListener(EVENTO_PERFIL, ler);
  }, []);

  const carreira = estadoDaCarreira(progress, allCases());

  // salvarPerfil já dispara EVENTO_PERFIL: a casca troca o tema e o nome no login.
  const salvar = (p: PerfilLocal) => { salvarPerfil(safeStorage(), p); setPerfil(p); };

  const salvarNome = () => {
    const e = validarNome(nome);
    setErro(e);
    if (e) return;
    salvar(perfil ? { ...perfil, nome: nome.trim() } : novoPerfil(nome, new Date()));
    setEditando(false);
    setAviso('Nome do crachá salvo.');
  };

  const trocarTema = (tema: Tema) => {
    if (!perfil || perfil.tema === tema) return;
    salvar({ ...perfil, tema });
    setAviso(`Tema ${TEMAS_ROTULO.find((t) => t.tema === tema)?.rotulo} aplicado.`);
  };

  return (
    <div className="os-perfil">
      <section className="os-perfil-cracha" aria-label="Crachá">
        <p className="os-perfil-empresa">Banco Aurora · Dados</p>
        {editando || !perfil ? (
          <form className="os-perfil-nome-form" onSubmit={(ev) => { ev.preventDefault(); salvarNome(); }}>
            <label htmlFor={idNome}>Que nome vai no seu crachá?</label>
            <input id={idNome} value={nome} maxLength={60} autoComplete="off" spellCheck={false}
              aria-invalid={erro ? true : undefined} aria-describedby={erro ? idErro : undefined}
              onChange={(ev) => setNome(ev.target.value)} />
            {erro && <p id={idErro} className="os-perfil-erro" role="alert">{erro}</p>}
            <div className="actions">
              <button type="submit" className="primary">Salvar nome</button>
              {perfil && <button type="button" onClick={() => { setEditando(false); setNome(perfil.nome); setErro(null); }}>Cancelar</button>}
            </div>
          </form>
        ) : (
          <div className="os-perfil-nome">
            <h2>{perfil.nome}</h2>
            <button type="button" onClick={() => { setEditando(true); setNome(perfil.nome); setAviso(null); }}>Editar nome</button>
          </div>
        )}
        <p className="os-perfil-cargo">{carreira.cargo}</p>
        <p className="os-perfil-fase">
          <span>{textoDaFase(carreira)}</span>
          <span className="os-perfil-selo" title="Ambiente de trabalho desta fase">{carreira.selo}</span>
        </p>
        <p className="os-perfil-proxima muted">{textoProximaEtapa(carreira)}</p>
      </section>

      {perfil && (
        <fieldset className="os-perfil-tema">
          <legend>Tema do AuroraOS</legend>
          {TEMAS_ROTULO.map((t) => (
            <label key={t.tema} className="os-perfil-tema-opcao">
              <input type="radio" name="os-perfil-tema" value={t.tema} checked={perfil.tema === t.tema} onChange={() => trocarTema(t.tema)} />
              <span><strong>{t.rotulo}</strong> <span className="muted">· {t.descricao}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      <p className="os-perfil-aviso muted" aria-live="polite">{aviso ?? ''}</p>
      <p className="muted">O nome e o tema ficam só neste aparelho. O progresso vai junto quando você transfere.</p>

      <TransferenciaProgresso />
      <Evolucao />
    </div>
  );
}
