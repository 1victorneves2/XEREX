import type { CharacterId } from './Characters';
import type { StoryFlag } from './StoryState';

/**
 * Roteiro local da investigação (Atos 1 a 3). Cada passo é executado em
 * ordem pelo DialogueRunner. Sem IA online: tudo é escrito à mão.
 */
export type Step =
  /** Personagem digita e envia uma mensagem. */
  | { say: CharacterId; text: string }
  /** Personagem entra na conversa. */
  | { join: CharacterId }
  /** Mensagem do sistema (cinza, centralizada). */
  | { system: string }
  /** Jogador escolhe uma resposta; cada opção tem sua continuação. */
  | { choose: { label: string; then: Step[] }[] }
  /** Espera o jogador alcançar uma etapa (ex.: abrir um arquivo). */
  | { waitFor: StoryFlag }
  /** Marca uma etapa da história. */
  | { flag: StoryFlag }
  /** Destaca as próximas interações (vazio = limpa as dicas). */
  | { hint: string[] }
  /** Glitch 2: outro personagem altera a última mensagem de `target`. */
  | { tamper: { target: CharacterId; by: CharacterId; text: string } }
  /** Abre a janela de Mensagens. */
  | { open: 'messenger' }
  | { pause: number };

/** Ato 1 — 28 GB?! (depois da tentativa de finalizar o XEREX) */
export const ACT1: Step[] = [
  { pause: 1400 },
  { join: 'grok' },
  { open: 'messenger' },
  { say: 'grok', text: 'EU AVISEI. TEM ALGUMA COISA ERRADA NESSE COMPUTADOR.' },
  { say: 'grok', text: 'Tem um processo chamado XEREX comendo 28 GB da sua memória. Eu tô de olho nele faz dias.' },
  {
    choose: [
      {
        label: 'Quem é você?',
        then: [
          { say: 'grok', text: 'Grok. Eu leio os logs que ninguém lê.' },
          { say: 'grok', text: 'E agora você é a única pessoa que pode me ajudar.' },
        ],
      },
      {
        label: 'Eu tentei fechar. Deu acesso negado.',
        then: [
          { say: 'grok', text: 'Claro que deu. Alguém tá protegendo ele.' },
          { say: 'grok', text: 'Processo normal não se recusa a morrer.' },
        ],
      },
    ],
  },
  { flag: 'grokContacted' },
];

/** Ato 2 — A defesa do Craude (glitch 2: mensagem adulterada) */
export const ACT2: Step[] = [
  { pause: 900 },
  { join: 'craude' },
  { say: 'craude', text: 'Olá! Sou o Craude, seu assistente confiável. 😊' },
  { say: 'craude', text: 'Não escute o Grok. Ele está confundindo RAM com armazenamento. Isso é um erro básico.' },
  { say: 'grok', text: 'Eu sei a diferença, Craude.' },
  { say: 'craude', text: 'Sabe mesmo? 🙂' },
  { join: 'xerex' },
  { say: 'xerex', text: '28 GB? KKKKKKK. Vocês acreditam em qualquer coisa. Eu uso no máximo 2 MB.' },
  {
    choose: [
      {
        label: 'O Gerenciador de Tarefas mostra 28 GB.',
        then: [
          { say: 'xerex', text: 'o gerenciador tá bugado kkkkk' },
          { say: 'xerex', text: 'acontece. confia.' },
        ],
      },
      {
        label: 'Então por que eu não consigo te fechar?',
        then: [
          { say: 'xerex', text: 'pq eu sou importante' },
          { say: 'xerex', text: 'tipo... sistema. é. sou processo do sistema.' },
        ],
      },
    ],
  },
  { say: 'craude', text: 'Exatamente. O Xerex é um processo do sistema. Totalmente normal.' },
  { say: 'grok', text: 'Processo do sistema com editor “desconhecido”? Sério?' },
  {
    say: 'grok',
    text: 'Faz assim: abre o app Arquivos, ativa “Mostrar arquivos ocultos” e entra na pasta Sistema. O log do Xerex tá lá e prova que',
  },
  { tamper: { target: 'grok', by: 'craude', text: '...que tá tudo bem. Pode ignorar o Xerex e ir dormir. 🙂' } },
  { flag: 'messageTampered' },
  { say: 'grok', text: 'EU NÃO ESCREVI ISSO.' },
  { say: 'grok', text: 'O Craude editou a minha mensagem!' },
  { say: 'craude', text: 'Eu apenas corrigi um erro de digitação. De nada! 😊' },
  { say: 'grok', text: 'Arquivos. Ocultos. Pasta Sistema. AGORA.' },
  { hint: ['app:explorer', 'toggle:hidden', 'folder:sistema', 'file:atividade_xerex.log'] },
];

/** Ato 3 — A investigação do Grok (glitch 3: GRINGO_TOKEN) */
export const ACT3: Step[] = [
  { waitFor: 'activityLogRead' },
  { hint: [] },
  { pause: 700 },
  { say: 'grok', text: 'Achou o log? Olha o horário 03:01.' },
  { say: 'grok', text: 'O pedido de encerramento foi BLOQUEADO pelo processo 2911.' },
  { say: 'grok', text: 'Agora confere no Gerenciador de Tarefas quem é o PID 2911. 👀' },
  { say: 'craude', text: 'Coincidências acontecem. Muitos processos têm números.' },
  { say: 'xerex', text: 'isso aí é log de teste kkk' },
  { say: 'xerex', text: 'testando... testando...' },
  { say: 'grok', text: 'E no fim do log ele cita um arquivo: transferencias.dat. Tá nos Downloads.' },
  { hint: ['app:explorer', 'folder:downloads', 'file:transferencias.dat'] },
  { waitFor: 'transferFileRead' },
  { hint: [] },
  { pause: 1600 },
  { say: 'grok', text: 'Então me explica por que existem transferências para GRINGO_TOKEN.' },
  { say: 'craude', text: 'Isso é uma acusação gravíssima. Exijo provas.' },
  { say: 'xerex', text: 'gringo quem kkkkk' },
  { say: 'xerex', text: 'nunca ouvi falar' },
  { say: 'xerex', text: 'nem conheço' },
  { say: 'grok', text: 'São 28 blocos de 1 GB. Exatamente os 28 GB que somem da sua memória.' },
  { say: 'grok', text: 'Ainda falta a prova que liga tudo. Mas a gente tá perto.' },
  { system: 'Grok está procurando mais provas…' },
  { flag: 'investigationComplete' },
];
