/**
 * Contagens reais da tabela `ofertas` do Banco Aurora (semente 1, a base de treino), um cliente por campanha.
 * Ficam escritas aqui para o celular não precisar gerar o banco inteiro só por quatro números; o teste
 * tests/observatorio.test.ts confere cada uma contra o gerador (src/data/aurora.ts), então mudar o gerador sem
 * atualizar este arquivo quebra o teste.
 */
export interface LadoAB { campanha: number; nome: string; ofertas: number; aceitas: number }
export interface ParAB { id: string; rotulo: string; a: LadoAB; b: LadoAB }

export const PARES_AB: readonly ParAB[] = [
  {
    id: 'cartao-portabilidade', rotulo: 'Cartão Aurora Mais × Portabilidade de Salário',
    a: { campanha: 1, nome: 'Cartão Aurora Mais', ofertas: 167, aceitas: 12 },
    b: { campanha: 7, nome: 'Portabilidade de Salário', ofertas: 138, aceitas: 20 },
  },
  {
    id: 'credito-pix', rotulo: 'Crédito Pessoal Fácil × Pix Parcelado',
    a: { campanha: 2, nome: 'Crédito Pessoal Fácil', ofertas: 168, aceitas: 16 },
    b: { campanha: 8, nome: 'Pix Parcelado', ofertas: 243, aceitas: 14 },
  },
];
