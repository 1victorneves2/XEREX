import type { CharacterId } from './Characters';

export type Sender = CharacterId | 'player' | 'system';

export interface ChatMessage {
  id: number;
  from: Sender;
  text: string;
  /** Mensagem alterada por outro personagem (glitch 2). */
  tamperedBy?: CharacterId;
  /** Enquanto true, a interface mostra a mensagem "embaralhando". */
  scrambling?: boolean;
}

/**
 * Modelo da conversa do app Mensagens: mensagens, quem está digitando,
 * escolhas pendentes do jogador e não lidas. A interface só observa.
 */
export class Chat {
  readonly messages: ChatMessage[] = [];
  readonly participants = new Set<CharacterId>();
  typing: CharacterId | null = null;
  choices: string[] | null = null;
  unread = 0;
  private nextId = 1;
  private listeners = new Set<() => void>();
  private messageListeners = new Set<(m: ChatMessage) => void>();
  private resolveChoice: ((i: number) => void) | null = null;

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Chamado a cada mensagem nova de personagem (para notificações). */
  onMessage(fn: (m: ChatMessage) => void): () => void {
    this.messageListeners.add(fn);
    return () => this.messageListeners.delete(fn);
  }

  private changed(): void {
    this.listeners.forEach((fn) => fn());
  }

  post(from: Sender, text: string): ChatMessage {
    const msg: ChatMessage = { id: this.nextId++, from, text };
    this.messages.push(msg);
    if (from !== 'player' && from !== 'system') {
      this.participants.add(from);
      this.unread++;
      this.messageListeners.forEach((fn) => fn(msg));
    }
    this.changed();
    return msg;
  }

  join(who: CharacterId): void {
    this.participants.add(who);
    this.changed();
  }

  update(msg: ChatMessage, patch: Partial<ChatMessage>): void {
    Object.assign(msg, patch);
    this.changed();
  }

  setTyping(who: CharacterId | null): void {
    this.typing = who;
    this.changed();
  }

  /** Mostra opções ao jogador e espera a escolha. A opção vira mensagem do jogador. */
  ask(options: string[]): Promise<number> {
    this.choices = options;
    this.changed();
    return new Promise((resolve) => (this.resolveChoice = resolve));
  }

  answer(index: number): void {
    if (!this.choices || !this.resolveChoice) return;
    const text = this.choices[index];
    const resolve = this.resolveChoice;
    this.choices = null;
    this.resolveChoice = null;
    this.post('player', text);
    resolve(index);
  }

  markRead(): void {
    if (this.unread === 0) return;
    this.unread = 0;
    this.changed();
  }

  lastFrom(who: Sender): ChatMessage | undefined {
    for (let i = this.messages.length - 1; i >= 0; i--) if (this.messages[i].from === who) return this.messages[i];
    return undefined;
  }
}
