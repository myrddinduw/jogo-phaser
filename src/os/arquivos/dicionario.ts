/**
 * Dicionário de dados do Banco Aurora, mostrado na janela Arquivos. Textos curtos e só o que vale nas duas
 * sementes, sem números (quantidades mudam com a semente e vêm do banco na tela). `tests/os/arquivos.test.ts`
 * confere que toda coluna real tem entrada, que não sobra entrada e que não há algarismos.
 */
export interface ColunaDic { oQueE: string; chave?: 'PK' | 'FK' }

export const DICIONARIO: Record<string, { descricao: string; colunas: Record<string, ColunaDic> }> = {
  agencias: {
    descricao: 'Agências do banco, uma por cidade atendida.',
    colunas: {
      id: { oQueE: 'Identificador da agência.', chave: 'PK' },
      nome: { oQueE: 'Nome da agência, com a cidade.' },
      cidade: { oQueE: 'Cidade onde a agência fica.' },
      uf: { oQueE: 'Sigla do estado da agência.' },
    },
  },
  clientes: {
    descricao: 'Cadastro de clientes. Tem sujeira de propósito: duplicados, campos vazios e valores impossíveis.',
    colunas: {
      id: { oQueE: 'Identificador do cliente.', chave: 'PK' },
      nome: { oQueE: 'Nome completo do cliente.' },
      cpf_mascarado: { oQueE: 'CPF com parte dos dígitos escondida; o mesmo CPF em dois ids indica cadastro duplicado.' },
      cidade: { oQueE: 'Cidade do cadastro; pode ter espaço sobrando ou caixa diferente.' },
      uf: { oQueE: 'Sigla do estado; às vezes não combina com a cidade.' },
      data_nascimento: { oQueE: 'Data de nascimento; há datas no futuro, que são erro de cadastro.' },
      renda_mensal: { oQueE: 'Renda mensal informada, em reais; há valores negativos, que são erro.' },
      telefone: { oQueE: 'Telefone de contato; pode ser NULL.' },
      email: { oQueE: 'E-mail de contato; pode ser NULL.' },
      segmento: { oQueE: 'Segmento do cliente: varejo, alta_renda ou private, com algumas grafias erradas.' },
      data_cadastro: { oQueE: 'Data em que o cliente entrou no banco.' },
      agencia_id: { oQueE: 'Agência do cliente (liga com agencias.id).', chave: 'FK' },
    },
  },
  contas: {
    descricao: 'Contas dos clientes: corrente e, para parte deles, poupança.',
    colunas: {
      id: { oQueE: 'Identificador da conta.', chave: 'PK' },
      cliente_id: { oQueE: 'Dono da conta (liga com clientes.id).', chave: 'FK' },
      tipo: { oQueE: 'Tipo da conta: corrente ou poupanca.' },
      saldo: { oQueE: 'Saldo atual, em reais; conta corrente pode ficar negativa.' },
      status: { oQueE: 'Situação da conta: ativa, bloqueada ou encerrada.' },
      data_abertura: { oQueE: 'Data de abertura da conta.' },
    },
  },
  cartoes: {
    descricao: 'Cartões de crédito emitidos para os clientes; nem todo cliente tem.',
    colunas: {
      id: { oQueE: 'Identificador do cartão.', chave: 'PK' },
      cliente_id: { oQueE: 'Titular do cartão (liga com clientes.id).', chave: 'FK' },
      bandeira: { oQueE: 'Bandeira do cartão: Visa, Mastercard ou Elo.' },
      limite: { oQueE: 'Limite de crédito, em reais.' },
      status: { oQueE: 'Situação do cartão: ativo ou bloqueado.' },
    },
  },
  transacoes: {
    descricao: 'Movimentações das contas ao longo do ano: pix, compras, saques, TEDs e depósitos.',
    colunas: {
      id: { oQueE: 'Identificador da transação.', chave: 'PK' },
      conta_id: { oQueE: 'Conta movimentada (liga com contas.id).', chave: 'FK' },
      data_transacao: { oQueE: 'Dia da transação.' },
      valor: { oQueE: 'Valor movimentado, em reais.' },
      tipo: { oQueE: 'Tipo: pix, compra, saque, ted ou deposito.' },
      cidade: { oQueE: 'Cidade onde a transação aconteceu; costuma ser a do cliente.' },
      canal: { oQueE: 'Canal usado: app, internet, agencia ou caixa_eletronico.' },
    },
  },
  campanhas: {
    descricao: 'Campanhas de marketing que ofereceram produtos aos clientes.',
    colunas: {
      id: { oQueE: 'Identificador da campanha.', chave: 'PK' },
      nome: { oQueE: 'Nome da campanha.' },
      produto: { oQueE: 'Produto oferecido, como cartao, emprestimo ou seguro.' },
      data_inicio: { oQueE: 'Primeiro dia da campanha.' },
      data_fim: { oQueE: 'Último dia da campanha.' },
      custo: { oQueE: 'Quanto a campanha custou, em reais.' },
    },
  },
  ofertas: {
    descricao: 'Cada oferta de uma campanha a um cliente, com a resposta. Há disparos duplicados.',
    colunas: {
      id: { oQueE: 'Identificador da oferta.', chave: 'PK' },
      campanha_id: { oQueE: 'Campanha da oferta (liga com campanhas.id).', chave: 'FK' },
      cliente_id: { oQueE: 'Cliente que recebeu a oferta (liga com clientes.id).', chave: 'FK' },
      segmento: { oQueE: 'Segmento do cliente já padronizado, copiado do cadastro.' },
      canal: { oQueE: 'Por onde a oferta chegou: app, email, sms ou agencia.' },
      data_oferta: { oQueE: 'Dia em que a oferta foi feita.' },
      aceita: { oQueE: 'Verdadeiro se o cliente aceitou a oferta.' },
      valor_contratado: { oQueE: 'Valor contratado, em reais; NULL na recusa e quando o contrato ainda está pendente.' },
    },
  },
  estabelecimentos: {
    descricao: 'Lojas onde os cartões compram. Nome não é chave: há nomes repetidos em cidades diferentes.',
    colunas: {
      id: { oQueE: 'Identificador do estabelecimento.', chave: 'PK' },
      nome: { oQueE: 'Nome da loja; pode se repetir.' },
      categoria: { oQueE: 'Ramo, como supermercado, restaurante, posto ou online.' },
      cidade: { oQueE: 'Cidade do estabelecimento.' },
    },
  },
  cartoes_transacoes: {
    descricao: 'Compras no cartão de crédito. Há compras sem estabelecimento, de cartões que não existem e cobranças em duplicidade.',
    colunas: {
      id: { oQueE: 'Identificador da compra.', chave: 'PK' },
      cartao_id: { oQueE: 'Cartão usado (liga com cartoes.id); alguns não têm par.', chave: 'FK' },
      estabelecimento_id: { oQueE: 'Loja da compra (liga com estabelecimentos.id); NULL em compra no exterior.', chave: 'FK' },
      data_compra: { oQueE: 'Dia da compra.' },
      valor: { oQueE: 'Valor total da compra, em reais.' },
      parcelas: { oQueE: 'Em quantas parcelas a compra foi dividida.' },
      status: { oQueE: 'Resultado da compra: aprovada ou negada.' },
    },
  },
  liquidacoes: {
    descricao: 'Pagamento de cada parcela das compras aprovadas. Há parcelas faltando e liquidações sem compra.',
    colunas: {
      id: { oQueE: 'Identificador da liquidação.', chave: 'PK' },
      transacao_id: { oQueE: 'Compra paga (liga com cartoes_transacoes.id); algumas não têm par.', chave: 'FK' },
      parcela: { oQueE: 'Número da parcela paga, começando na primeira.' },
      data_liquidacao: { oQueE: 'Dia em que a parcela foi liquidada.' },
      valor: { oQueE: 'Valor da parcela, em reais.' },
      status: { oQueE: 'Situação: liquidada ou cancelada.' },
    },
  },
  tratada_clientes_contato: {
    descricao: 'Camada tratada: um registro por cliente, sem os cadastros duplicados, com segmento padronizado e a permissão de contato.',
    colunas: {
      cliente_id: { oQueE: 'Cliente (liga com clientes.id).', chave: 'FK' },
      segmento: { oQueE: 'Segmento já padronizado: varejo, alta_renda ou private.' },
      uf: { oQueE: 'Sigla do estado, copiada do cadastro.' },
      aceita_contato: { oQueE: 'Verdadeiro se o cliente aceita receber contato do banco.' },
    },
  },
  analitica_clientes_segmento: {
    descricao: 'Camada analítica: contagem de clientes por segmento e estado, para painel, sem dado pessoal.',
    colunas: {
      segmento: { oQueE: 'Segmento padronizado.' },
      uf: { oQueE: 'Sigla do estado.' },
      clientes: { oQueE: 'Quantos clientes há no grupo.' },
      aceitam_contato: { oQueE: 'Quantos clientes do grupo aceitam contato.' },
    },
  },
  bruta_pix_carga: {
    descricao: 'Camada bruta: o arquivo do Pix como chegou da fonte, antes da validação. Tem linhas repetidas, datas impossíveis e contas que não existem.',
    colunas: {
      codigo_pix: { oQueE: 'Identificador do Pix; deveria ser único, e o mesmo identificador repetido indica linha duplicada no arquivo.' },
      conta_id: { oQueE: 'Conta movimentada (liga com contas.id); algumas não têm par.', chave: 'FK' },
      data_movimento: { oQueE: 'Dia do movimento; deveria ser o dia da carga, e há datas no futuro.' },
      valor: { oQueE: 'Valor do Pix, em reais.' },
      canal: { oQueE: 'Canal usado: app ou internet.' },
    },
  },
  analitica_pix_diario: {
    descricao: 'Camada analítica: quantidade e valor de Pix por dia, a fonte do painel. Só soma os lotes que terminaram a carga.',
    colunas: {
      data_referencia: { oQueE: 'Dia a que os números se referem.' },
      qtd_pix: { oQueE: 'Quantidade de Pix do dia, somada dos lotes concluídos.' },
      valor_total: { oQueE: 'Valor total do dia, em reais.' },
    },
  },
  controle_cargas: {
    descricao: 'Camada de controle: o registro de cada carga, com o lote, a situação e quantas linhas entraram.',
    colunas: {
      id: { oQueE: 'Identificador do registro de carga.', chave: 'PK' },
      tabela: { oQueE: 'Tabela que a carga alimenta.' },
      data_referencia: { oQueE: 'Dia dos dados carregados.' },
      lote: { oQueE: 'Número do lote dentro do dia.' },
      status: { oQueE: 'Situação: concluida, nao_executada ou parou_na_validacao.' },
      linhas: { oQueE: 'Quantas linhas o lote trouxe; zero quando não rodou.' },
      data_carga: { oQueE: 'Dia em que a carga rodou.' },
    },
  },
  bruta_recebimentos: {
    descricao: 'Camada bruta: recebimentos no layout novo, com valor bruto e tarifa separados. O layout antigo trazia só a coluna valor, já sem a tarifa.',
    colunas: {
      id: { oQueE: 'Identificador do recebimento.', chave: 'PK' },
      data_recebimento: { oQueE: 'Dia do recebimento.' },
      valor_bruto: { oQueE: 'Valor recebido antes da tarifa, em reais.' },
      tarifa: { oQueE: 'Tarifa cobrada, em reais; o valor líquido é o bruto menos a tarifa.' },
      canal: { oQueE: 'Por onde entrou: boleto, maquininha ou pix_cobranca.' },
    },
  },
  bruta_razao_cartoes: {
    descricao: 'Camada bruta: lançamentos contábeis das compras aprovadas no cartão em dezembro, com os estornos.',
    colunas: {
      id: { oQueE: 'Identificador do lançamento.', chave: 'PK' },
      compra_id: { oQueE: 'Compra lançada (liga com cartoes_transacoes.id).', chave: 'FK' },
      data_contabil: { oQueE: 'Dia em que o lançamento entrou na contabilidade.' },
      tipo: { oQueE: 'Tipo do lançamento: compra ou estorno.' },
      valor: { oQueE: 'Valor lançado, em reais; negativo no estorno.' },
    },
  },
  tratada_parcelas: {
    descricao: 'Camada tratada: parcelas das compras do razão. Cada parcela é o valor dividido e arredondado ao centavo, então a soma pode não fechar com a compra.',
    colunas: {
      compra_id: { oQueE: 'Compra parcelada (liga com cartoes_transacoes.id).', chave: 'FK' },
      parcela: { oQueE: 'Número da parcela, começando na primeira.' },
      valor: { oQueE: 'Valor da parcela, em reais, arredondado ao centavo.' },
    },
  },
  tratada_estornos: {
    descricao: 'Camada tratada: estornos das compras, que chegam à área um dia depois do lançamento contábil.',
    colunas: {
      compra_id: { oQueE: 'Compra estornada (liga com cartoes_transacoes.id).', chave: 'FK' },
      data_estorno: { oQueE: 'Dia em que o estorno chegou à área.' },
    },
  },
};
