/**
 * Ações da tela de erro da raiz (ErroDoApp): quando uma tela quebra, quem joga ainda consegue levar o progresso
 * embora e, se quiser, recomeçar. Funções puras sobre o armazenamento, sem React.
 */
import { emptyProgress } from '../progress/model';
import { STORAGE_KEY } from '../progress/store';
import { arquivoDeProgresso } from '../progress/transferencia';
import { sanearProgresso } from '../progress/validacao';

type KV = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Arquivo para "Exportar progresso": o progresso salvo no formato da importação (só os itens válidos). Se o texto
 * salvo nem é JSON, devolve o texto como está, para nada se perder.
 */
export function arquivoDeEmergencia(storage: KV): string {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return arquivoDeProgresso(emptyProgress());
  try {
    return arquivoDeProgresso(sanearProgresso(JSON.parse(raw)).progress);
  } catch {
    return raw;
  }
}

/** "Recomeçar": apaga o progresso deste aparelho só depois da confirmação. Devolve se apagou. */
export function recomecar(storage: KV, confirmar: () => boolean): boolean {
  if (!confirmar()) return false;
  storage.setItem(STORAGE_KEY, JSON.stringify(emptyProgress()));
  return true;
}
