import Phaser from 'phaser';
import { CENTRO_SELECAO, DISTRICTS } from './districts';

const FONT = 'system-ui, -apple-system, Segoe UI, sans-serif';

/**
 * onPredio: clique num prédio especial (Centro de Seleção), com o hash para onde ele leva.
 * consolidated: distritos com todos os conceitos consolidados (selo 🏅).
 * animar: false com prefers-reduced-motion ou quando quem joga pausa a animação (WCAG 2.2.2): nenhum tween é criado.
 * comoAbrir: distritos trancados que já têm casos; o prédio responde ao toque com onTrancado (mostra o que falta).
 */
export interface MapState {
  unlocked: Set<number>; done: Set<number>; consolidated?: Set<number>; animar: boolean;
  onPick: (n: number) => void; onPredio: (href: string) => void;
  comoAbrir?: Set<number>; onTrancado?: (n: number) => void;
}

export class CityScene extends Phaser.Scene {
  constructor() { super('City'); }

  create(): void {
    const state = this.registry.get('state') as MapState;
    const g = this.add.graphics();
    // ruas ligando os distritos em ordem
    g.lineStyle(10, 0x2a2e40, 1);
    for (let i = 1; i < DISTRICTS.length; i++) {
      const a = DISTRICTS[i - 1], b = DISTRICTS[i];
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
    for (const d of DISTRICTS) {
      const open = state.unlocked.has(d.numero);
      const done = state.done.has(d.numero);
      const color = done ? 0x3fb37f : open ? 0xf0b429 : 0x3a3f55;
      const building = this.add.rectangle(d.x, d.y - 18, 54, 44, color).setStrokeStyle(3, 0x14161f);
      g.fillStyle(color, 1).fillTriangle(d.x - 32, d.y - 40, d.x + 32, d.y - 40, d.x, d.y - 64);
      this.add.text(d.x, d.y - 18, open ? String(d.numero) : '🔒', { fontFamily: FONT, fontSize: '20px', color: '#14161f', fontStyle: 'bold' }).setOrigin(0.5);
      this.add.text(d.x, d.y + 14, d.nome, { fontFamily: FONT, fontSize: '13px', color: open ? '#e8e9f0' : '#7d8299', align: 'center', wordWrap: { width: 120 } }).setOrigin(0.5, 0);
      if (state.consolidated?.has(d.numero)) this.add.text(d.x + 30, d.y - 62, '🏅', { fontFamily: FONT, fontSize: '20px' }).setOrigin(0.5);
      if (open) {
        building.setInteractive({ useHandCursor: true }).on('pointerdown', () => state.onPick(d.numero));
        if (state.animar) this.tweens.add({ targets: building, scaleY: 1.06, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
      } else if (state.comoAbrir?.has(d.numero)) {
        // Trancado, mas com casos prontos: o toque mostra o que falta para abrir.
        building.setInteractive({ useHandCursor: true }).on('pointerdown', () => state.onTrancado?.(d.numero));
      }
    }
    // Centro de Seleção: prédio especial, sempre aberto (não depende de distrito).
    const c = CENTRO_SELECAO;
    const cor = 0x8b7cf6;
    const centro = this.add.rectangle(c.x, c.y - 22, 84, 52, cor).setStrokeStyle(3, 0x14161f);
    g.fillStyle(0x6d5fd6, 1).fillRect(c.x - 50, c.y - 58, 100, 12);
    this.add.text(c.x, c.y - 16, '🏢', { fontFamily: FONT, fontSize: '20px' }).setOrigin(0.5);
    this.add.text(c.x, c.y + 10, c.nome, { fontFamily: FONT, fontSize: '14px', color: '#e8e9f0', fontStyle: 'bold', align: 'center' }).setOrigin(0.5, 0);
    this.add.text(c.x, c.y + 28, 'testes · cases · entrevista', { fontFamily: FONT, fontSize: '11px', color: '#b9b2f5', align: 'center' }).setOrigin(0.5, 0);
    centro.setInteractive({ useHandCursor: true }).on('pointerdown', () => state.onPredio(c.href));
    if (state.animar) this.tweens.add({ targets: centro, scaleY: 1.05, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });

    this.add.text(16, 14, 'Cidade de Aurora', { fontFamily: FONT, fontSize: '22px', color: '#e8e9f0', fontStyle: 'bold' });
    this.add.text(16, 42, 'Amarelo: aberto · Verde: concluído · 🏅 consolidado · Cinza: trancado (toque para ver o que falta) · Roxo: Centro de Seleção', { fontFamily: FONT, fontSize: '13px', color: '#9aa0b5' });
    this.game.events.emit('city-pronta');
  }
}
