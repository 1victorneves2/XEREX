# XEREX: A Conspiração dos 28 GB

Jogo 3D em primeira pessoa para navegador, da **Snowdrop**.
Stack: Babylon.js · TypeScript · Vite · Vercel.

O documento mestre do projeto (história, escopo, marcos e progresso) fica no Notion.

![Quarto do Marco 1](docs/screenshot-marco1.png)
![Computador com aviso de interação](docs/screenshot-marco1-pc.png)

## Rodar localmente

```bash
npm install
npm run dev      # abre em http://localhost:5173
npm run build    # build de produção em dist/
npm run preview  # serve o build
```

## Controles

| Tecla | Ação |
| --- | --- |
| Clique | Travar o mouse e jogar |
| W A S D / setas | Andar |
| Mouse | Olhar |
| E | Interagir |
| Esc | Pausar (libera o mouse) |

## Estrutura

```txt
src/
├── core/EventBus.ts              # eventos tipados entre sistemas
├── engine/Game.ts                # cria engine, cena, mundo, jogador, HUD
├── engine/Scene.ts               # cena base: luz ambiente, névoa, glow, tonemapping
├── player/Controller.ts          # 1ª pessoa: WASD, mouse (Pointer Lock), colisões
├── world/Bedroom.ts              # quarto low-poly procedural + luzes
├── computer/Computer.ts          # computador físico na mesa (tela dinâmica)
├── interaction/Interactables.ts  # mira central + tecla E
├── ui/HUD.ts                     # mira, aviso de interação, tela inicial/pausa, toasts
└── main.ts
```

## Marcos

- [x] **Marco 1 — Fundação**: cena, quarto, câmera 1ª pessoa, colisões, iluminação, HUD.
- [ ] Marco 2/3 — Computador: desktop fictício e gerenciador de tarefas (XEREX — 28 GB).
- [ ] Marco 4 — Investigação · 5 — Conspiração · 6/7 — Arena e clímax · 8 — Finais · 9 — Entrega.
