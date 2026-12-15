import { CHARACTERS } from './Characters';
import type { Chat, ChatMessage } from './Chat';
import type { CueId, Step } from './Dialogues';
import type { StoryState } from './StoryState';

export interface DialogueDeps {
  chat: Chat;
  story: StoryState;
  /** Resolve quando o jogador estiver usando o computador (a conversa pausa fora dele). */
  gate: () => Promise<void>;
  setHints: (keys: string[]) => void;
  openMessenger: () => void;
  /** Glitch visual ligado à adulteração da mensagem (glitch 2). */
  onTamper: () => void;
  /** Executa um evento de cena; o roteiro espera ele terminar. */
  onCue: (cue: CueId) => Promise<void>;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Executa os passos do roteiro em sequência, com "digitando…" realista. */
export class DialogueRunner {
  private deps: DialogueDeps;

  constructor(deps: DialogueDeps) {
    this.deps = deps;
  }

  async run(steps: Step[]): Promise<void> {
    for (const step of steps) await this.exec(step);
  }

  private async exec(step: Step): Promise<void> {
    const { chat, story, gate } = this.deps;
    if ('say' in step) {
      await gate();
      const info = CHARACTERS[step.say];
      const typing = Math.min(2400, Math.max(650, step.text.length * info.typingMsPerChar));
      chat.setTyping(step.say);
      await sleep(typing);
      await gate();
      chat.setTyping(null);
      chat.post(step.say, step.text);
      await sleep(350);
    } else if ('join' in step) {
      await gate();
      chat.join(step.join);
      chat.post('system', `${CHARACTERS[step.join].name} entrou na conversa`);
      await sleep(400);
    } else if ('system' in step) {
      await gate();
      chat.post('system', step.system);
    } else if ('choose' in step) {
      await gate();
      const i = await chat.ask(step.choose.map((o) => o.label));
      await sleep(500);
      await this.run(step.choose[i].then);
    } else if ('waitFor' in step) {
      await story.waitFor(step.waitFor);
    } else if ('flag' in step) {
      story.set(step.flag);
    } else if ('hint' in step) {
      this.deps.setHints(step.hint);
    } else if ('tamper' in step) {
      await gate();
      const msg = chat.lastFrom(step.tamper.target);
      if (msg) await this.tamper(msg, step.tamper.by, step.tamper.text);
    } else if ('open' in step) {
      this.deps.openMessenger();
    } else if ('cue' in step) {
      await gate();
      await this.deps.onCue(step.cue);
    } else if ('pause' in step) {
      await gate();
      await sleep(step.pause);
    }
  }

  /** Glitch 2: a mensagem embaralha e é reescrita por outro personagem. */
  private async tamper(msg: ChatMessage, by: ChatMessage['tamperedBy'], text: string): Promise<void> {
    const { chat } = this.deps;
    await sleep(900);
    this.deps.onTamper();
    const original = msg.text;
    const glyphs = '█▓▒░#@$%&*!?<>/\\';
    for (let i = 0; i < 12; i++) {
      const mix = original
        .split('')
        .map((c) => (c !== ' ' && Math.random() < 0.15 + i * 0.07 ? glyphs[Math.floor(Math.random() * glyphs.length)] : c))
        .join('');
      chat.update(msg, { text: mix, scrambling: true });
      await sleep(85);
    }
    chat.update(msg, { text, scrambling: false, tamperedBy: by });
    await sleep(1200);
  }
}
