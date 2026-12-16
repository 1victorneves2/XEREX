import { OSWindow } from './OSWindow';
import type { Chat, ChatMessage } from '../story/Chat';
import { CHARACTERS } from '../story/Characters';
import { Sfx } from '../ui/Sfx';

/**
 * App "Mensagens": conversa em grupo onde Grok, Craude e Sherex aparecem.
 * Só desenha o modelo `Chat`; o roteiro é executado pelo DialogueRunner.
 */
export class Messenger {
  private win: OSWindow;
  private chat: Chat;
  private header!: HTMLDivElement;
  private list!: HTMLDivElement;
  private typingEl!: HTMLDivElement;
  private footer!: HTMLDivElement;
  private unsubscribe: () => void;
  private rendered = new Map<number, HTMLDivElement>();

  constructor(parent: HTMLElement, chat: Chat, onClose: () => void) {
    this.chat = chat;
    this.win = new OSWindow(parent, {
      title: 'Mensagens',
      icon: '💬',
      width: 380,
      x: Math.max(20, parent.clientWidth - 400),
      y: 16,
      onClose: () => {
        this.unsubscribe();
        onClose();
      },
    });
    this.win.el.classList.add('msg-window');
    this.build();
    this.unsubscribe = chat.onChange(() => this.render());
    this.render();
  }

  get element(): HTMLElement {
    return this.win.el;
  }

  focus(): void {
    this.win.focus();
  }

  private build(): void {
    const b = this.win.body;
    b.classList.add('msg');
    this.header = document.createElement('div');
    this.header.className = 'msg-header';
    this.list = document.createElement('div');
    this.list.className = 'msg-list';
    this.typingEl = document.createElement('div');
    this.typingEl.className = 'msg-typing';
    this.footer = document.createElement('div');
    this.footer.className = 'msg-footer';
    b.append(this.header, this.list, this.typingEl, this.footer);
  }

  private render(): void {
    const chat = this.chat;
    chat.markRead();

    // Participantes
    this.header.replaceChildren(
      ...[...chat.participants].map((id) => {
        const c = CHARACTERS[id];
        const a = document.createElement('span');
        a.className = `msg-avatar av-${id}`;
        a.style.setProperty('--c', c.color);
        a.textContent = c.avatar;
        a.title = c.name;
        return a;
      }),
    );
    if (chat.participants.size === 0) this.header.textContent = 'Nenhuma conversa ainda.';

    // Mensagens (cria as novas, atualiza as alteradas)
    let added = false;
    for (const m of chat.messages) {
      let el = this.rendered.get(m.id);
      if (!el) {
        el = document.createElement('div');
        this.rendered.set(m.id, el);
        this.list.appendChild(el);
        added = true;
      }
      this.paintMessage(el, m);
    }

    // Digitando…
    if (chat.typing) {
      const c = CHARACTERS[chat.typing];
      this.typingEl.innerHTML = `<span style="color:${c.color}">${c.name}</span> está digitando<span class="dots"><i>.</i><i>.</i><i>.</i></span>`;
      this.typingEl.classList.add('visible');
    } else {
      this.typingEl.classList.remove('visible');
    }

    // Escolhas do jogador
    if (chat.choices) {
      this.footer.replaceChildren(
        ...chat.choices.map((label, i) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'os-btn msg-choice';
          btn.textContent = label;
          btn.addEventListener('click', () => {
            Sfx.click();
            chat.answer(i);
          });
          return btn;
        }),
      );
      this.footer.classList.add('choosing');
    } else {
      this.footer.innerHTML = '<span class="msg-input">Aguardando mensagens…</span>';
      this.footer.classList.remove('choosing');
    }

    if (added || chat.typing) this.list.scrollTop = this.list.scrollHeight;
  }

  private paintMessage(el: HTMLDivElement, m: ChatMessage): void {
    if (m.from === 'system') {
      el.className = 'msg-system';
      el.textContent = m.text;
      return;
    }
    if (m.from === 'player') {
      el.className = 'msg-row me';
      el.innerHTML = `<div class="msg-bubble"></div>`;
      el.querySelector('.msg-bubble')!.textContent = m.text;
      return;
    }
    const c = CHARACTERS[m.from];
    el.className = `msg-row them${m.scrambling ? ' scrambling' : ''}${m.tamperedBy ? ' tampered' : ''}`;
    el.style.setProperty('--c', c.color);
    el.innerHTML = `
      <span class="msg-avatar av-${m.from}" style="--c:${c.color}">${c.avatar}</span>
      <div class="msg-col">
        <span class="msg-name">${c.name}</span>
        <div class="msg-bubble"></div>
        ${m.tamperedBy ? `<span class="msg-edited" style="color:${CHARACTERS[m.tamperedBy].color}">✎ editada por ${CHARACTERS[m.tamperedBy].name}</span>` : ''}
      </div>`;
    el.querySelector('.msg-bubble')!.textContent = m.text;
  }
}
