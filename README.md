# SHEREX: A Conspiração dos 28 GB

Jogo 3D em primeira pessoa para navegador, da **Snowdrop**.
Stack: Babylon.js · TypeScript · Vite · Vercel.

O documento mestre do projeto (história, escopo, marcos e progresso) fica no Notion.

![Quarto do Marco 1](docs/screenshot-marco1.png)
![Computador com aviso de interação](docs/screenshot-marco1-pc.png)
![Gerenciador de Tarefas](docs/screenshot-marco3-taskmanager.png)
![Glitch ao abrir o processo SHEREX](docs/screenshot-marco3-glitch.png)
![Setup RGB](docs/screenshot-setup-rgb.png)
![Mensagem do Grok adulterada pelo Craude](docs/screenshot-marco4-mensagem-editada.png)
![Glitch 3: GRINGO_TOKEN](docs/screenshot-marco4-gringo-token.png)
![Pista 4: conversa recuperada da Lixeira](docs/screenshot-marco5-conversa-recuperada.png)
![Pista 5: comprovante final](docs/screenshot-marco5-comprovante.png)
![Colapso do sistema](docs/screenshot-marco5-colapso.png)
![A Batalha dos 28 GB](docs/screenshot-marco5-batalha.png)
![Arena digital](docs/screenshot-marco6-arena.png)
![Fase 1: Craude e Sherex](docs/screenshot-marco6-luta.png)
![Fase 2: Gringo, chefe final](docs/screenshot-marco7-gringo.png)
![Núcleo de tokens exposto](docs/screenshot-marco7-nucleo.png)
![28 GB recuperados](docs/screenshot-marco7-28gb.png)
![Final A — Justiça: falas de volta ao quarto](docs/screenshot-marco8-justica-fala.png)
![Final A — Justiça](docs/screenshot-marco8-justica.png)
![Final B — Traição](docs/screenshot-marco8-traicao.png)
![Cena pós-créditos](docs/screenshot-marco8-pos-creditos.png)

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

### Controles da luta (arena)

| Tecla | Ação |
| --- | --- |
| `A` / `D` | mover |
| `Espaço` | pular (no ar: pulo duplo) |
| `S` | descer da plataforma |
| `J` | ataque (3 golpes seguidos; no ar, chute) |
| `K` | Modo Insano (gasta metade da energia) |
| `L` | esquiva (atravessa golpes) |
| `G` | Combo Grok (com a energia cheia) |
| `Esc` | pausa |

O Grok luta junto como suporte: segue o Elgato, dispara pulsos, marca inimigos com a
**Análise de Fraqueza** (mira verde: +60% de dano e quebra o escudo do Craude) e
interrompe golpes fortes na preparação.

Atalhos de teste: `/?arena` abre direto a luta; `/?arena=treino` abre a arena sem inimigos;
`/?arena=gringo` vai direto à fase 2 (Gringo); `/?final=justica` e `/?final=traicao` mostram os finais.

### Finais

- **Final A — Justiça:** vença o Gringo e destrua o núcleo, depois aperte *Continuar*.
- **Final B — Traição:** perca a luta e escolha *Desistir* (ou tente de novo quantas vezes quiser).

Os dois voltam ao quarto, com o monitor mostrando o resultado, e seguem para as falas finais,
o título com os números da batalha, os créditos, a cena pós-créditos e *Jogar novamente*.
Clique/Enter adianta as falas; Esc pula os créditos.

## Estrutura

```txt
src/
├── core/EventBus.ts              # eventos tipados entre sistemas
├── engine/Game.ts                # cria engine, cena, mundo, jogador, HUD
├── engine/Scene.ts               # cena base: luz ambiente, névoa, glow, tonemapping
├── player/Controller.ts          # 1ª pessoa: WASD, mouse (Pointer Lock), colisões
├── world/Bedroom.ts              # quarto low-poly procedural + luzes
├── computer/Computer.ts          # computador físico na mesa (tela 3D, glitch, alerta)
├── computer/Desktop.ts           # área de trabalho do "Snowdrop OS"
├── computer/TaskManager.ts       # Gerenciador de Tarefas (SHEREX — 28 GB)
├── computer/OSWindow.ts          # janelas arrastáveis do sistema fictício
├── computer/Messenger.ts         # app Mensagens (Grok, Craude, Sherex)
├── computer/FileExplorer.ts      # app Arquivos (pastas, ocultos, visualizador)
├── computer/FileSystem.ts        # arquivos fictícios e pistas
├── computer/Hints.ts             # destaca a próxima interação importante
├── computer/hardware/            # gabinete, teclado, mouse e mousepad RGB
├── story/StoryState.ts           # flags da campanha (o que o jogador já descobriu)
├── story/StoryFlow.ts            # liga etapas, pistas, glitches e diálogos
├── story/Dialogues.ts            # roteiro dos Atos 1–5 (até o portal)
├── story/CombatTransition.ts     # transição para a arena (cartão da batalha)
├── story/Endings.ts             # finais Justiça/Traição, créditos e pós-créditos
├── combat/ArenaScene.ts          # arena digital, câmera lateral, núcleo de tokens
├── combat/CombatController.ts    # ciclo da luta, pausa, vitória/derrota, tentar de novo
├── combat/Fighter.ts             # física, estados, golpes com hitbox e animação procedural
├── combat/CombatInput.ts · HitboxSystem.ts · Effects.ts · Projectile.ts
├── combat/CombatHUD.ts           # vida, energia, dano, falas, anúncios, pausa
├── combat/phases/DuoBossPhase.ts # fase 1: Craude e Sherex
├── combat/phases/GringoBossPhase.ts # fase 2: Gringo, núcleo exposto e 28 GB
├── characters/                   # Elgato (jogador), Grok (aliado), Craude, Sherex, Gringo + núcleo
├── story/DialogueRunner.ts       # executa o roteiro ("digitando…", escolhas)
├── story/Chat.ts · Evidence.ts · Characters.ts
├── world/Rgb.ts                  # RGB sincronizado (ciano → rosa)
├── world/Decor.ts · Textures.ts  # detalhes do quarto e texturas procedurais
├── interaction/Interactables.ts  # mira central + tecla E
├── ui/HUD.ts                     # mira, aviso de interação, tela inicial/pausa, toasts
├── ui/ComputerUI.ts              # camada HTML da tela do computador
├── ui/Glitch.ts · ui/Sfx.ts      # efeito de glitch e sons sintetizados (Web Audio)
└── main.ts
```

## Marcos

- [x] **Marco 1 — Fundação**: cena, quarto, câmera 1ª pessoa, colisões, iluminação, HUD.
- [x] **Marco 2 — Exploração**: coberto pelo Marco 1.
- [x] **Marco 3 — Computador**: interação com o monitor, desktop fictício, Gerenciador de Tarefas com SHEREX — 28 GB, glitch 1 e "acesso negado" ao tentar finalizar.
- [x] **Marco 4 — Investigação**: app Mensagens com Grok, Craude e Sherex (Atos 1–3), app Arquivos com ocultos, pistas 1–3, glitch 2 (mensagem adulterada) e glitch 3 (GRINGO_TOKEN).
- [x] **Marco 5 — Conspiração**: pista 4 (conversa recuperada da Lixeira), revelação ("Sherex... acho que ele descobriu."), transferência final e pista 5 (comprovante), Gringo, colapso do sistema e portal do Grok chamando o Elgato.
- [x] **Marco 6 — Arena e combate**: arena digital com câmera lateral, Elgato (andar, pulo duplo, plataformas, 3 golpes, Modo Insano, esquiva), vida/energia/dano, Craude (mensagens falsas, Escudo de Mentiras com cópia) e Sherex (garra, Investida Glitch, teleporte), pausa, derrota com "tentar de novo".
- [x] **Marco 7 — Clímax**: Grok aliado (pulsos, Análise de Fraqueza, interrupção), Combo Grok (G), fase 2 com o Gringo (soco, Chuva de Tokens, onda de choque, MODO LIVE, armadura), núcleo exposto que precisa ser destruído e "28 GB RECUPERADOS"; tentar de novo recomeça só a fase atual.
- [x] **Marco 8 — Finais**: vitória leva ao Final A — Justiça e desistir após uma derrota leva ao Final B — Traição; volta ao quarto com o monitor mostrando o resultado, falas finais, título com estatísticas da batalha, créditos, cena pós-créditos, *Jogar novamente* e revanche.
- [ ] Marco 9 — Entrega.
