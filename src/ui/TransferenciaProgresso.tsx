import { useState } from 'react';
import { useProgress } from '../progress/useProgress';
import { arquivoDeProgresso, codigoDeProgresso, juntarImportado, lerProgressoComAviso, nomeDoArquivo, resumoDaImportacao, textoDoResumo } from '../progress/transferencia';
import { baixarTexto, copyCsv } from './exportCsv';
import { zerarMarcas } from '../progress/marcasSync';
import { safeStorage } from '../progress/store';

/**
 * Levar o progresso para outro aparelho sem conta: baixar um arquivo .json ou gerar um código DD1. para colar no
 * outro aparelho. Importar junta com o progresso daqui (nada se perde). O código só é gerado no clique.
 * Usada no Perfil do site e na janela de perfil do AuroraOS.
 */
export function TransferenciaProgresso() {
  const { progress, update } = useProgress();
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [colado, setColado] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const gerar = async (): Promise<string> => {
    const c = await codigoDeProgresso(progress);
    setCodigo(c);
    return c;
  };

  const importar = async () => {
    setStatus(null); setErro(null);
    try {
      const texto = arquivo ? await arquivo.text() : colado;
      if (!texto.trim()) { setErro('Cole o código ou escolha o arquivo do progresso antes de importar.'); return; }
      setOcupado(true);
      const { progresso: importado, aviso: descartados } = await lerProgressoComAviso(texto);
      // Junta sobre o progresso de agora, não sobre o capturado antes dos awaits.
      let resumo = '';
      update((atual) => { const depois = juntarImportado(atual, importado); resumo = textoDoResumo(resumoDaImportacao(atual, depois)); return depois; });
      // Itens importados podem ser mais antigos que as marcas da sincronização incremental: a próxima é completa.
      zerarMarcas(safeStorage());
      setStatus(descartados ? `${resumo} ${descartados}` : resumo);
      setColado(''); setArquivo(null);
    } catch (e) {
      setErro((e as Error).message || 'Não consegui importar.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section className="transferencia">
      <h2>Levar o progresso para outro aparelho</h2>
      <p className="muted">Sem conta: baixe o arquivo ou gere o código e abra no outro aparelho (celular, computador ou o app
        instalado). Importar junta com o que já está lá; nada se perde.</p>

      <h3>Exportar daqui</h3>
      <div className="actions">
        <button type="button" onClick={() => setAviso(baixarTexto(arquivoDeProgresso(progress), nomeDoArquivo(), 'application/json')
          ? 'Download iniciado. Se nada aparecer, use “Gerar código” e copie.'
          : 'O navegador não deixou baixar. Use “Gerar código” e copie.')}>⬇ Baixar arquivo (.json)</button>
        <button type="button" onClick={() => { setAviso(null); void gerar(); }}>Gerar código</button>
        <button type="button" onClick={async () => {
          const c = codigo || await gerar();
          setAviso(await copyCsv(c)
            ? 'Código copiado. Mande para você mesmo (e-mail ou mensagem) e cole no outro aparelho.'
            : 'Não consegui copiar: selecione o código abaixo e copie à mão.');
        }}>📋 Copiar código</button>
      </div>
      {codigo && (
        <label className="transferencia-campo">Seu código ({codigo.length.toLocaleString('pt-BR')} caracteres)
          <textarea id="codigo-progresso" readOnly value={codigo} rows={4} onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
      {aviso && <p className="muted">{aviso}</p>}

      <h3>Importar para cá</h3>
      <label className="transferencia-campo">Cole o código ou o conteúdo do arquivo
        <textarea id="importar-progresso" rows={4} value={colado} onChange={(e) => setColado(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
      </label>
      <label className="transferencia-campo">Ou escolha o arquivo .json
        <input type="file" accept=".json,application/json" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
      </label>
      <div className="actions">
        <button type="button" className="primary" disabled={ocupado} onClick={() => void importar()}>Importar</button>
      </div>
      {status && <p role="status">{status}</p>}
      {erro && <p role="alert" className="transferencia-erro">{erro}</p>}
    </section>
  );
}
