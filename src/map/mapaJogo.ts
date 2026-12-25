import Phaser from 'phaser';
import { CityScene, type MapState } from './CityScene';
import { lacoDeveRodar, type EstadoLaco } from './mapaLaco';

/**
 * Um único Phaser.Game para a página inteira. Recriar o jogo a cada visita ao início vazava um contexto WebGL
 * por visita (+~56 MB de GPU e o aviso "Too many active WebGL contexts"): o destroy do Phaser não libera o
 * contexto, que fica esperando o GC. Aqui o canvas muda de contêiner, a cena reinicia com o estado novo e o laço
 * dorme quando o mapa está desmontado, fora da vista ou parado (o mapa é estático; os cliques do Phaser são
 * tratados direto nos eventos do DOM e não dependem do laço).
 */

let jogo: Phaser.Game | null = null;
const estado: EstadoLaco = { montado: false, visivel: true, animando: false, aquecendo: false };
let pronta = false; // a cena atual já foi criada?
let quadros = 0;

function aplicar(): void {
  if (!jogo || !jogo.isRunning) return;
  if (lacoDeveRodar(estado)) jogo.loop.wake();
  else jogo.loop.sleep();
}

/** Depois de criar a cena, desenha alguns quadros e então deixa o laço dormir se nada se mexe. */
function aposRender(): void {
  if (estado.aquecendo && pronta && ++quadros >= 3) estado.aquecendo = false;
  aplicar();
}

function criar(host: HTMLElement): Phaser.Game {
  const g = new Phaser.Game({
    type: Phaser.AUTO, parent: host, backgroundColor: '#1b1e2b',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_HORIZONTALLY, width: 960, height: 540 },
    audio: { noAudio: true }, // o mapa não tem som: sem AudioContext
    banner: false,
    scene: [CityScene],
  });
  g.events.on(Phaser.Core.Events.POST_RENDER, aposRender);
  g.events.on('city-pronta', () => { pronta = true; quadros = 0; });
  return g;
}

export interface ControleMapa { setVisivel(v: boolean): void; desmontar(): void }

/** Põe o mapa em `host` com o estado dado (reinicia a cena). Chame `desmontar` na limpeza do efeito. */
export function montarMapa(host: HTMLElement, state: MapState, animar: boolean): ControleMapa {
  estado.montado = true;
  estado.animando = animar;
  estado.aquecendo = true;
  pronta = false;
  if (!jogo) {
    jogo = criar(host);
    jogo.registry.set('state', state);
  } else {
    const g = jogo;
    host.appendChild(g.canvas);
    g.scale.parent = host;
    g.scale.parentIsWindow = false;
    g.registry.set('state', state);
    g.scene.getScene('City')?.scene.restart();
    g.scale.getParentBounds();
    g.scale.refresh();
    g.scale.updateBounds();
  }
  const g = jogo;
  // O Phaser também escuta mousedown/mouseup na janela inteira (toque fora do canvas) e acha o prédio pela posição
  // guardada do canvas. Com o laço dormindo essa posição fica velha (a página rolou): um toque num link abaixo do
  // mapa caía no Centro de Seleção. Por isso a posição é atualizada a cada toque em qualquer lugar da página, antes
  // do Phaser (captura na janela), e a entrada fica desligada enquanto o mapa está desmontado.
  const atualizar = () => g.scale.updateBounds();
  window.addEventListener('pointerdown', atualizar, true);
  host.addEventListener('pointermove', atualizar, true);
  g.input.enabled = true;
  aplicar();
  return {
    setVisivel(v) { estado.visivel = v; aplicar(); },
    desmontar() {
      window.removeEventListener('pointerdown', atualizar, true);
      host.removeEventListener('pointermove', atualizar, true);
      g.input.enabled = false;
      estado.montado = false;
      aplicar();
    },
  };
}
