import { describe, expect, it } from 'vitest';
import { allCases } from '../../src/content/index';
import { estadoDaCarreira, type EstadoCarreira } from '../../src/progress/carreira';
import { emptyProgress } from '../../src/progress/model';
import { textoDaFase, textoProximaEtapa } from '../../src/os/perfil/carreiraTexto';

const estado = (o: Partial<EstadoCarreira>): EstadoCarreira => ({ fase: 1, cargo: 'Estágio em Dados', selo: 'TREINAMENTO', promocaoPendente: null, proxima: null, ...o });

describe('textos do crachá', () => {
  it('sem progresso: o que falta para a próxima fase vem de textoComoAbrir', () => {
    const e = estadoDaCarreira(emptyProgress(), allCases());
    expect(textoProximaEtapa(e)).toMatch(/^Próxima fase: Para abrir /);
  });

  it('proxima null antes da última fase: avisa que a próxima etapa ainda não chegou', () => {
    expect(textoProximaEtapa(estado({ fase: 3, cargo: 'Analista de Dados Júnior', proxima: null })))
      .toBe('Próxima fase: chega com os próximos andares do prédio.');
  });

  it('na última fase: não há próxima', () => {
    expect(textoProximaEtapa(estado({ fase: 6, cargo: 'Cientista de Dados Pleno', proxima: null })))
      .toBe('Você chegou à última fase da carreira.');
  });

  it('textoDaFase mostra a fase de 6', () => {
    expect(textoDaFase(estado({ fase: 2 }))).toBe('Fase 2 de 6');
  });
});
