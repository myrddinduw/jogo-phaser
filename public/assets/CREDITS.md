# Créditos dos assets

O jogo usa só assets originais ou com licença livre. Tudo o que vem de fora fica listado aqui, com a licença
copiada para dentro do pacote (o app instalado funciona sem internet).

## Fontes (AuroraOS)

| Fonte | Autoria | Licença | Origem | Cópia da licença |
|---|---|---|---|---|
| Inter (pesos 400, 600 e 700) | The Inter Project Authors | SIL Open Font License 1.1 | https://github.com/rsms/inter, pelo pacote npm `@fontsource/inter` | [`licencas/OFL-Inter.txt`](../licencas/OFL-Inter.txt) |
| JetBrains Mono (peso 400) | The JetBrains Mono Project Authors | SIL Open Font License 1.1 | https://github.com/JetBrains/JetBrainsMono, pelo pacote npm `@fontsource/jetbrains-mono` | [`licencas/OFL-JetBrainsMono.txt`](../licencas/OFL-JetBrainsMono.txt) |
| Pixelify Sans (pesos 400 e 700, subconjunto latino) | Stefie Justprince, The Pixelify Sans Project Authors | SIL Open Font License 1.1 | https://github.com/eifetx/Pixelify-Sans, arquivos `.woff2` do pacote npm `@fontsource/pixelify-sans` 6.0.0 copiados para `src/os/fontes/` | [`licencas/OFL-PixelifySans.txt`](../licencas/OFL-PixelifySans.txt) |

As fontes vão sem modificação (arquivos `.woff2` do Fontsource) e só são baixadas dentro do AuroraOS; o site e o
modo leve continuam com as fontes do sistema.

## Ícones e imagens

Os ícones do AuroraOS são desenhos feitos para o jogo: os de traço (Corporativo e Retrô) e os de pixel do tema
Clássico, desenhados numa grade de 16×16 em `src/os/icones.tsx` (as cores vêm do tema). O visual do Clássico (bordas em
relevo, barra de título, menu Iniciar, logon) é original do jogo, sem imagem, ícone, som ou cor de marca de nenhum
sistema real. As imagens do mapa são geradas pelo
próprio código (Phaser).
