import { Component, type ErrorInfo, type ReactNode } from 'react';
import { safeStorage } from '../progress/store';
import { nomeDoArquivo } from '../progress/transferencia';
import { baixarTexto } from '../ui/exportCsv';
import { arquivoDeEmergencia, recomecar } from './erroRaiz';

/**
 * Limite de erro da raiz: uma tela que quebra (progresso corrompido, bug) mostra esta tela em vez da página em
 * branco, com "Exportar progresso" (arquivo .json para importar depois) e "Recomeçar" (pede confirmação).
 */
export class ErroDoApp extends Component<{ children: ReactNode }, { erro: Error | null; aviso: string | null }> {
  state = { erro: null as Error | null, aviso: null as string | null };

  static getDerivedStateFromError(erro: Error) { return { erro }; }

  componentDidCatch(erro: Error, info: ErrorInfo) { console.error('Erro na tela:', erro, info.componentStack); }

  private exportar = () => {
    const ok = baixarTexto(arquivoDeEmergencia(safeStorage()), nomeDoArquivo(), 'application/json');
    this.setState({ aviso: ok ? 'Download iniciado. Guarde o arquivo: dá para importar no Perfil depois.' : 'O navegador não deixou baixar o arquivo.' });
  };

  private recomecar = () => {
    const apagou = recomecar(safeStorage(), () => confirm('Recomeçar apaga todo o progresso salvo neste aparelho. Exporte antes se quiser guardar. Continuar?'));
    if (apagou) { location.hash = '#/'; location.reload(); }
  };

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <main className="erro-do-app" role="alert">
        <h1>Algo deu errado nesta tela</h1>
        <p>Seu progresso continua salvo neste aparelho. Tente recarregar a página; se o erro voltar, exporte o progresso
          antes de recomeçar.</p>
        <div className="actions">
          <button type="button" onClick={() => location.reload()}>Recarregar</button>
          <button type="button" className="primary" onClick={this.exportar}>Exportar progresso</button>
          <button type="button" className="danger" onClick={this.recomecar}>Recomeçar</button>
        </div>
        {this.state.aviso && <p className="muted">{this.state.aviso}</p>}
      </main>
    );
  }
}
