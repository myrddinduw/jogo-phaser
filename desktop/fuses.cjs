// Fuses do Electron no app empacotado. O pacote que vai para quem joga sai com o fuse do inspect DESLIGADO
// (package.json, build.electronFuses.enableNodeCliInspectArguments: false): `--inspect` não abre o processo principal.
// A fumaça (Playwright `_electron`) precisa do inspect para controlar o processo principal, então ela roda numa
// CÓPIA da pasta desempacotada com esse fuse ligado (copiaComInspect) e nunca mexe no binário publicado.
// Fio de fuses no binário (docs/tutorial/fuses.md do Electron):
//   | ... | sentinela | versão (1 byte) | tamanho (1 byte) | fio: um byte por fuse, '0' desligado, '1' ligado, 'r' removido | ... |
// lerFuses não depende de nada (o Vitest da raiz usa); copiaComInspect usa o @electron/fuses do desktop/node_modules
// (vem com o electron-builder).
const fs = require('fs');
const path = require('path');

const SENTINELA = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX';
/** Posição do fuse do inspect no fio (FuseV1Options.EnableNodeCliInspectArguments). */
const INSPECT = 3;

/** Versão e fio de fuses do binário (texto com um caractere por fuse, na ordem de FuseV1Options). */
function lerFuses(caminho) {
  const bin = fs.readFileSync(caminho);
  const i = bin.indexOf(SENTINELA);
  if (i === -1) throw new Error(`Sem a sentinela de fuses do Electron em ${caminho}`);
  const pos = i + SENTINELA.length;
  const versao = bin[pos];
  const tamanho = bin[pos + 1];
  return { versao, fio: bin.subarray(pos + 2, pos + 2 + tamanho).toString('latin1') };
}

/**
 * Copia a pasta do executável (linux-unpacked/ ou win-unpacked/) para `destino` (apagado antes) e liga o fuse do
 * inspect só na cópia. Devolve o caminho do executável copiado.
 */
async function copiaComInspect(exe, destino) {
  const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
  fs.rmSync(destino, { recursive: true, force: true });
  fs.cpSync(path.dirname(exe), destino, { recursive: true, verbatimSymlinks: true });
  const copia = path.join(destino, path.basename(exe));
  await flipFuses(copia, { version: FuseVersion.V1, [FuseV1Options.EnableNodeCliInspectArguments]: true });
  return copia;
}

module.exports = { SENTINELA, INSPECT, lerFuses, copiaComInspect };
