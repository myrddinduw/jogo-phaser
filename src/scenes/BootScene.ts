import Phaser from 'phaser';
import { clamp } from '../logic/math';

/** Cena inicial provisória: prova que Phaser, input de toque e teclado funcionam. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 2 - 40, import.meta.env.VITE_GAME_TITLE ?? 'Jogo Phaser', { fontSize: '48px', color: '#ffffff' })
      .setOrigin(0.5);
    const hint = this.add
      .text(width / 2, height / 2 + 30, 'Toque ou clique para começar', { fontSize: '22px', color: '#9aa0b5' })
      .setOrigin(0.5);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      hint.setText(`Toque em x=${clamp(Math.round(p.x), 0, width)}, y=${clamp(Math.round(p.y), 0, height)}`);
    });
  }
}
