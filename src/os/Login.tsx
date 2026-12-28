import { useId, useRef, useState, type FormEvent } from 'react';
import { allCases } from '../content/index';
import { estadoDaCarreira } from '../progress/carreira';
import { safeStorage } from '../progress/store';
import { useProgress } from '../progress/useProgress';
import { rodandoNoDesktop } from '../app/casca';
import { Icone } from './icones';
import { novoPerfil, salvarPerfil, validarNome, type PerfilLocal } from './perfil';
import { primeiraVez, saudacao } from './textosDaCasca';

/**
 * Entrada no AuroraOS com crachá (sem senha: o progresso já é só deste aparelho). Sem perfil, pede o nome do
 * crachá; com perfil, mostra o crachá e o botão de entrar. Quem ainda não tem registro nem nivelamento vê o convite
 * ao nivelamento, que entra e já abre a janela dele.
 */
export function Login({ perfil, entrar }: { perfil: PerfilLocal | null; entrar: (p: PerfilLocal, abrir?: 'nivelamento') => void }) {
  const { progress } = useProgress();
  const carreira = estadoDaCarreira(progress, allCases());
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const idCampo = useId();
  const idErro = useId();

  const enviar = (abrir?: 'nivelamento') => {
    if (perfil) { entrar(perfil, abrir); return; }
    const e = validarNome(nome);
    if (e) { setErro(e); campo.current?.focus(); return; }
    const p = novoPerfil(nome, new Date());
    salvarPerfil(safeStorage(), p);
    entrar(p, abrir);
  };
  const aoEnviar = (ev: FormEvent) => { ev.preventDefault(); enviar(); };
  const nomeNoCracha = perfil?.nome ?? (nome.trim() || 'Seu nome aqui');

  return (
    <div className="os-login">
      <main className="os-login-cartao">
        {/* Barra de título e faixa do logon na rede (só aparecem no tema Clássico). */}
        <div className="os-login-titulo" aria-hidden="true"><Icone nome="logo" /><span>Logon na rede · Banco Aurora</span></div>
        <div className="os-login-faixa" aria-hidden="true">
          <Icone nome="logo" className="os-icone os-login-faixa-logo" />
          <span><b>AuroraOS</b><small>Estação de trabalho · Diretoria de Dados</small></span>
        </div>
        <section className="os-cracha" aria-label="Seu crachá">
          <div className="os-cracha-topo"><Icone nome="logo" /><span>Banco Aurora</span></div>
          <div className="os-cracha-foto"><Icone nome="pessoa" /></div>
          <div className="os-cracha-nome">{nomeNoCracha}</div>
          <div className="os-cracha-cargo">{carreira.cargo}</div>
          <dl>
            <dt>Área</dt><dd>Diretoria de Dados · Agência Central</dd>
            <dt>Ambiente</dt><dd>{carreira.selo}</dd>
          </dl>
          <div className="os-cracha-barras" aria-hidden="true" />
        </section>
        <form className="os-login-form" onSubmit={aoEnviar} noValidate>
          <p className="os-titulo-sec">AuroraOS · Entrada</p>
          <h1>{saudacao(new Date())}{perfil ? `, ${perfil.nome}!` : '!'} Aproxime o crachá.</h1>
          <p className="muted">Seu progresso fica salvo neste aparelho. Para continuar em outro, use “Exportar progresso” no Meu crachá.</p>
          {!perfil && <>
            <label htmlFor={idCampo}>Que nome vai no seu crachá?</label>
            <input id={idCampo} ref={campo} value={nome} maxLength={60} autoComplete="nickname" autoFocus
              aria-invalid={erro ? true : undefined} aria-describedby={erro ? idErro : undefined}
              onChange={(e) => { setNome(e.target.value); if (erro) setErro(null); }} />
            {erro && <p id={idErro} className="os-login-erro" role="alert">{erro}</p>}
          </>}
          <p className="os-login-rede"><span>Rede</span><span className="os-login-rede-valor">AURORA-CENTRAL</span></p>
          <button type="submit" className="os-botao-principal" autoFocus={!!perfil}>Entrar no expediente →</button>
          {primeiraVez(progress) && <button type="button" className="os-botao-link" onClick={() => enviar('nivelamento')}>Primeira vez? Fazer o nivelamento (5 min)</button>}
        </form>
      </main>
      <p className="os-login-rodape">AuroraOS · dados 100% fictícios{!rodandoNoDesktop() && <> · <a href="#/site" onClick={(e) => { e.preventDefault(); location.hash = '#/site'; location.reload(); }}>voltar ao site</a></>}</p>
    </div>
  );
}
