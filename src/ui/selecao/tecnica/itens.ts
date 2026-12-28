import { caseById, expressaById } from '../../../content/index';
import type { Case } from '../../../content/schema';
import { selecaoCaseById } from '../../../selecao/cases';
import { cartaoTecnico } from '../../../selecao/entrevista';
import type { ItemTecnico } from '../../../selecao/simuladoTecnico';
import { applyVariant } from '../../logic';

/** O caso de um item de SQL ou de escolha (com a variante aplicada). */
export function casoDoItem(it: ItemTecnico): Case | undefined {
  if (it.tipo !== 'sql' && it.tipo !== 'escolha') return undefined;
  const c = caseById(it.caseId) ?? expressaById(it.caseId);
  return c && it.tipo === 'escolha' ? applyVariant(c, it.variante) : c;
}

/** Título curto do item (relatório e barra de navegação). */
export function tituloDoItem(it: ItemTecnico): string {
  if (it.tipo === 'sql' || it.tipo === 'escolha') return casoDoItem(it)?.titulo ?? it.caseId;
  if (it.tipo === 'tec') return cartaoTecnico(it.cartaoId)?.pergunta.pt ?? it.cartaoId;
  if (it.tipo === 'apt') return 'Questão de métricas de modelo';
  return selecaoCaseById(it.caseId)?.titulo ?? it.caseId;
}
