import type { EventBus } from '../core/EventBus';
import type { StoryState } from './StoryState';
import type { Chat } from './Chat';
import type { EvidenceLog } from './Evidence';
import { DialogueRunner } from './DialogueRunner';
import { ACT1, ACT2, ACT3 } from './Dialogues';
import type { Hints } from '../computer/Hints';
import type { ComputerUI } from '../ui/ComputerUI';

/**
 * Orquestra a campanha: liga as etapas da história às pistas, dicas,
 * glitches e diálogos. Tudo roteirizado e local.
 */
export class StoryFlow {
  constructor(bus: EventBus, story: StoryState, chat: Chat, evidence: EvidenceLog, hints: Hints, computerUI: ComputerUI) {
    const desktop = computerUI.desktop;

    // A conversa só avança com o jogador no computador
    const gate = () =>
      computerUI.opened
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            const off = bus.on('computer:open', () => {
              off();
              resolve();
            });
          });

    const runner = new DialogueRunner({
      chat,
      story,
      gate,
      setHints: (keys) => hints.set(keys),
      openMessenger: () => desktop.openMessenger(),
      onTamper: () => desktop.tamperGlitch(),
    });

    // Dica inicial: o Gerenciador de Tarefas
    hints.set(['app:taskmanager']);

    // Pistas ligadas às etapas
    bus.on('story:flag', ({ flag }) => {
      if (flag === 'xerexFound') evidence.collect('xerexProcess');
      if (flag === 'activityLogRead') evidence.collect('activityLog');
      if (flag === 'transferFileRead') {
        // Glitch 3: GRINGO_TOKEN aparece antes da pista ser registrada
        void desktop.gringoGlitch().then(() => evidence.collect('transferFile'));
      }
    });

    // Atos 1 → 3, em sequência, depois que o XEREX se recusa a fechar
    void story.waitFor('xerexKillAttempted').then(async () => {
      await runner.run(ACT1);
      await runner.run(ACT2);
      await runner.run(ACT3);
    });
  }
}
