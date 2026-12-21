import type { Table } from '../aurora';
import type { Setor } from '../../selecao/cases';
import { gerarBanco } from './banco';
import { gerarBi } from './bi';
import { gerarCimento } from './cimento';
import { gerarEnergia } from './energia';
import { gerarLocacao } from './locacao';
import { gerarSeguros } from './seguros';
import { gerarTelecom } from './telecom';
import { gerarVarejo } from './varejo';

const GERADORES: Record<Setor, (seed: number) => Table[]> = {
  telecom: gerarTelecom, banco: gerarBanco, seguros: gerarSeguros, locacao: gerarLocacao,
  varejo: gerarVarejo, cimento: gerarCimento, energia: gerarEnergia, bi: gerarBi,
};
/** Prefixo das tabelas de cada setor (o banco completa o Aurora com `ban_`). */
export const PREFIXOS: Record<Setor, string> = {
  telecom: 'tel_', banco: 'ban_', seguros: 'seg_', locacao: 'loc_', varejo: 'var_', cimento: 'cim_', energia: 'ene_', bi: 'bi_',
};

/** Tabelas extras de um setor (carregadas junto com o Aurora só quando o case pede). Semente 1 = treino, 2 = conferência. */
export function setorTables(setor: Setor, seed: number): Table[] {
  return GERADORES[setor](seed);
}
