import type { EventBus } from '../core/EventBus';
import type { StoryState } from './StoryState';
import type { Chat } from './Chat';
import type { EvidenceLog } from './Evidence';
import { DialogueRunner } from './DialogueRunner';
import { ACT1, ACT2, ACT3, ACT4, ACT5_TRANSITION, type CueId } from './Dialogues';
import type { Hints } from '../computer/Hints';
import type { ComputerUI } from '../ui/ComputerUI';

/** O que o mundo 3D faz nos eventos finais (implementado pelo Game). */
export interface WorldCues {
  /** O sistema começa a desabar: trava a saída do computador e liga o alarme do quarto. */
  onCollapse: () => void;
  /** Depois do portal: o jogador é puxado para dentro do monitor. */
  onPortal: () => Promise<void>;
}

/**
 * Orquestra a campanha: liga as etapas da história às pistas, dicas,
 * glitches e diálogos. Tudo roteirizado e local.
 */
export class StoryFlow {
  constructor(bus: EventBus, story: StoryState, chat: Chat, evidence: EvidenceLog, hints: Hints, computerUI: ComputerUI, world: WorldCues) {
    const desktop = computerUI.desktop;

    // A conversa só avança com o jogador no computador e fora dos Arquivos:
    // enquanto ele lê pastas e arquivos, os personagens esperam (e um aviso aparece).
    const free = () => computerUI.opened && !desktop.readingFiles;
    const gate = async () => {
      while (!free()) {
        if (computerUI.opened) desktop.setChatWaiting(true);
        await new Promise((r) => setTimeout(r, 250));
      }
      desktop.setChatWaiting(false);
    };

    const runner = new DialogueRunner({
      chat,
      story,
      gate,
      setHints: (keys) => hints.set(keys),
      openMessenger: () => desktop.openMessenger(),
      onTamper: () => desktop.tamperGlitch(),
      onCue: async (cue: CueId) => {
        if (cue === 'finalTransfer') await desktop.finalTransfer();
        if (cue === 'collapse') {
          story.set('systemCollapse');
          world.onCollapse();
          await desktop.collapse();
        }
        if (cue === 'portal') {
          await desktop.portal();
          story.set('portalOpened');
          await world.onPortal();
        }
      },
    });

    // Dica inicial: o Gerenciador de Tarefas
    hints.set(['app:taskmanager']);

    // Pistas ligadas às etapas
    bus.on('story:flag', ({ flag }) => {
      if (flag === 'sherexFound') evidence.collect('sherexProcess');
      if (flag === 'activityLogRead') evidence.collect('activityLog');
      if (flag === 'transferFileRead') {
        // Glitch 3: GRINGO_TOKEN aparece antes da pista ser registrada
        void desktop.gringoGlitch().then(() => evidence.collect('transferFile'));
      }
      if (flag === 'recoveredChatRead') evidence.collect('recoveredChat');
      if (flag === 'receiptRead') evidence.collect('finalReceipt');
    });

    // Atos 1 → 5, em sequência, depois que o SHEREX se recusa a fechar
    void story.waitFor('sherexKillAttempted').then(async () => {
      await runner.run(ACT1);
      await runner.run(ACT2);
      await runner.run(ACT3);
      await runner.run(ACT4);
      await runner.run(ACT5_TRANSITION);
    });
  }
}
