import Phaser from 'phaser';
import { DISTRICTS } from './districts';

const FONT = 'system-ui, -apple-system, Segoe UI, sans-serif';

export interface MapState { unlocked: Set<number>; done: Set<number>; onPick: (n: number) => void }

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
      if (open) {
        building.setInteractive({ useHandCursor: true }).on('pointerdown', () => state.onPick(d.numero));
        this.tweens.add({ targets: building, scaleY: 1.06, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
      }
    }
    this.add.text(16, 14, 'Cidade de Aurora', { fontFamily: FONT, fontSize: '22px', color: '#e8e9f0', fontStyle: 'bold' });
    this.add.text(16, 42, 'Amarelo: aberto · Verde: concluído · Cinza: trancado', { fontFamily: FONT, fontSize: '13px', color: '#9aa0b5' });
  }
}
