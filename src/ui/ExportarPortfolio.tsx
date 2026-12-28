import { useState } from 'react';
import { allCases, allConceptCards, allExpressa, allMissoes } from '../content/index';
import { lerConsultas } from '../progress/consultasGuardadas';
import { montarPortfolio, nomeDoArquivoDoPortfolio, nomeDoPerfilDoAparelho } from '../progress/portfolio';
import { safeStorage } from '../progress/store';
import { useProgress } from '../progress/useProgress';
import { baixarTexto, copyCsv } from './exportCsv';

/**
 * "Exportar portfólio" (E5): baixa um HTML estático e imprimível com o que foi resolvido, os resumos para a gestão e
 * os conceitos dominados. Se o download não for permitido, copia o HTML para a área de transferência (como o
 * "Copiar código" do crachá). Usado no Perfil do site e no Relatório do AuroraOS.
 */
export function ExportarPortfolio() {
  const { progress } = useProgress();
  const [aviso, setAviso] = useState<string | null>(null);

  const exportar = async () => {
    const kv = safeStorage();
    const titulos = new Map(allConceptCards().map((c) => [c.id, c.titulo]));
    const agora = new Date();
    const html = montarPortfolio(progress, {
      casos: allCases(), missoes: allMissoes(), expressa: allExpressa(), consultas: lerConsultas(kv),
      tituloDoConceito: (id) => titulos.get(id), geradoEm: agora, nome: nomeDoPerfilDoAparelho(kv),
    });
    if (baixarTexto(html, nomeDoArquivoDoPortfolio(agora), 'text/html;charset=utf-8')) {
      setAviso('Download iniciado: abra o arquivo no navegador e imprima ou salve em PDF.');
    } else {
      setAviso(await copyCsv(html)
        ? 'O download não foi permitido: o HTML do portfólio foi copiado. Cole num arquivo .html.'
        : 'Não consegui baixar nem copiar o portfólio aqui.');
    }
  };

  return (
    <section className="portfolio-exportar">
      <h2>Portfólio</h2>
      <p className="muted">Um arquivo HTML para mostrar em candidaturas: casos resolvidos com a sua consulta, resumos
        para a gestão e conceitos dominados. Os dados são 100% sintéticos, do Banco Aurora fictício.</p>
      <button type="button" onClick={() => void exportar()}>⬇ Exportar portfólio (.html)</button>
      {aviso && <p className="muted" role="status">{aviso}</p>}
    </section>
  );
}
