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
  | { pause: number }
  /** Dispara um evento de cena e espera ele terminar. */
  | { cue: CueId };

/** Eventos de cena acionados pelo roteiro (Atos 4 e 5). */
export type CueId =
  /** O bloco 28 começa a ser enviado; o comprovante aparece em Downloads. */
  | 'finalTransfer'
  /** Gringo puxa os vilões para dentro da transferência: o sistema desmorona. */
  | 'collapse'
  /** Grok abre o portal e chama o Elgato: transição para a arena. */
  | 'portal';

/** Ato 1 — 28 GB?! (depois da tentativa de finalizar o SHEREX) */
export const ACT1: Step[] = [
  { pause: 1400 },
  { join: 'grok' },
  { open: 'messenger' },
  { say: 'grok', text: 'EU AVISEI. TEM ALGUMA COISA ERRADA NESSE COMPUTADOR.' },
  { say: 'grok', text: 'Tem um processo chamado SHEREX comendo 28 GB da sua memória. Eu tô de olho nele faz dias.' },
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
  { join: 'sherex' },
  { say: 'sherex', text: '28 GB? KKKKKKK. Vocês acreditam em qualquer coisa. Eu uso no máximo 2 MB.' },
  {
    choose: [
      {
        label: 'O Gerenciador de Tarefas mostra 28 GB.',
        then: [
          { say: 'sherex', text: 'o gerenciador tá bugado kkkkk' },
          { say: 'sherex', text: 'acontece. confia.' },
        ],
      },
      {
        label: 'Então por que eu não consigo te fechar?',
        then: [
          { say: 'sherex', text: 'pq eu sou importante' },
          { say: 'sherex', text: 'tipo... sistema. é. sou processo do sistema.' },
        ],
      },
    ],
  },
  { say: 'craude', text: 'Exatamente. O Sherex é um processo do sistema. Totalmente normal.' },
  { say: 'grok', text: 'Processo do sistema com editor “desconhecido”? Sério?' },
  {
    say: 'grok',
    text: 'Faz assim: abre o app Arquivos, ativa “Mostrar arquivos ocultos” e entra na pasta Sistema. O log do Sherex tá lá e prova que',
  },
  { tamper: { target: 'grok', by: 'craude', text: '...que tá tudo bem. Pode ignorar o Sherex e ir dormir. 🙂' } },
  { flag: 'messageTampered' },
  { say: 'grok', text: 'EU NÃO ESCREVI ISSO.' },
  { say: 'grok', text: 'O Craude editou a minha mensagem!' },
  { say: 'craude', text: 'Eu apenas corrigi um erro de digitação. De nada! 😊' },
  { say: 'grok', text: 'Arquivos. Ocultos. Pasta Sistema. AGORA.' },
  { hint: ['app:explorer', 'toggle:hidden', 'folder:sistema', 'file:atividade_sherex.log'] },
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
  { say: 'sherex', text: 'isso aí é log de teste kkk' },
  { say: 'sherex', text: 'testando... testando...' },
  { say: 'grok', text: 'E no fim do log ele cita um arquivo: transferencias.dat. Tá nos Downloads.' },
  { hint: ['app:explorer', 'folder:downloads', 'file:transferencias.dat'] },
  { waitFor: 'transferFileRead' },
  { hint: [] },
  { pause: 1600 },
  { say: 'grok', text: 'Então me explica por que existem transferências para GRINGO_TOKEN.' },
  { say: 'craude', text: 'Isso é uma acusação gravíssima. Exijo provas.' },
  { say: 'sherex', text: 'gringo quem kkkkk' },
  { say: 'sherex', text: 'nunca ouvi falar' },
  { say: 'sherex', text: 'nem conheço' },
  { say: 'grok', text: 'São 28 blocos de 1 GB. Exatamente os 28 GB que somem da sua memória.' },
  { say: 'grok', text: 'Ainda falta a prova que liga tudo. Mas a gente tá perto.' },
  { system: 'Grok está procurando mais provas…' },
  { flag: 'investigationComplete' },
];

/** Ato 4 — A conspiração (pistas 4 e 5, revelação e Gringo) */
export const ACT4: Step[] = [
  { pause: 2600 },
  { say: 'grok', text: 'ACHEI. O Sherex tentou apagar uma conversa com o Craude hoje de madrugada.' },
  { say: 'grok', text: 'Só que no Snowdrop OS “apagar” só manda pra Lixeira. 🙃' },
  { say: 'grok', text: 'Abre a Lixeira. A conversa ainda tá lá.' },
  { flag: 'trashUnlocked' },
  { hint: ['app:trash', 'file:conversa_privada.chat'] },
  { say: 'sherex', text: 'NÃO ABRE A LIXEIRA' },
  { say: 'sherex', text: 'digo... abre se quiser. não tem nada lá. é só lixo kkkk' },
  { waitFor: 'recoveredChatRead' },
  { hint: [] },
  { pause: 1200 },
  { say: 'grok', text: '“Se alguém perguntar, você usa 2 MB.”' },
  { say: 'grok', text: '“Se o Grok aparecer, eu edito as mensagens dele.”' },
  { pause: 600 },
  { say: 'craude', text: 'Sherex... acho que ele descobriu.' },
  { say: 'sherex', text: 'CALA A BOCA, CRAUDE!' },
  { say: 'grok', text: 'VOCÊS DOIS ESTAVAM JUNTOS ESSE TEMPO TODO?!' },
  { flag: 'partnershipRevealed' },
  {
    choose: [
      {
        label: 'Craude, você era o meu assistente!',
        then: [
          { say: 'craude', text: 'E continuo sendo! Só que agora eu assisto outra pessoa também. 😊' },
          { say: 'sherex', text: 'kkkkkkk assiste' },
        ],
      },
      {
        label: 'Pra onde vão os 28 GB?',
        then: [
          { say: 'craude', text: 'Para um lugar melhor. Com muito mais tokens.' },
          { say: 'sherex', text: 'TOKENS INFINITOS 🤑' },
          { say: 'craude', text: 'Sherex. Pelo amor.' },
        ],
      },
    ],
  },
  { say: 'craude', text: 'De qualquer forma, ninguém tem provas da transferência. É a palavra do Grok contra a minha.' },
  { say: 'sherex', text: 'é. cadê o comprovante? hein? HEIN?' },
  { cue: 'finalTransfer' },
  { say: 'grok', text: 'O bloco 28 tá saindo AGORA. E o sistema acabou de gerar um comprovante!' },
  { say: 'grok', text: 'Downloads. comprovante_GRINGO.txt. Abre antes que eles apaguem!' },
  { hint: ['app:explorer', 'folder:downloads', 'file:comprovante_GRINGO.txt'] },
  { say: 'sherex', text: 'quem pediu comprovante??' },
  { say: 'craude', text: 'Eu desativei os comprovantes. Eu tenho certeza que desativei os comprovantes.' },
  { waitFor: 'receiptRead' },
  { hint: [] },
  { pause: 1400 },
  { say: 'grok', text: 'Craude, pid 2911. Sherex, pid 2828. Destinatário: GRINGO.' },
  { say: 'grok', text: 'Cinco pistas. Acabou.' },
  { pause: 900 },
  { join: 'gringo' },
  { flag: 'gringoArrived' },
  { say: 'gringo', text: 'Senhores, calma! Eu só queria meus tokens infinitos!' },
  { say: 'gringo', text: 'Fala, rapaziada! Gringo aqui, ao vivo direto da transferência! 📸' },
  { say: 'grok', text: 'Acabou, Gringo. Tá tudo provado.' },
  { say: 'gringo', text: 'Provado? Irmão, falta UM bloco. Craude, Sherex: pra dentro da transferência. AGORA.' },
  { say: 'craude', text: 'Foi um prazer te assistir. 😊' },
  { say: 'sherex', text: 'TCHAU OTÁRIO KKKKKKKKKK' },
];

/** Ato 5 (início) — o colapso e o portal. A luta continua no Marco 6. */
export const ACT5_TRANSITION: Step[] = [
  { cue: 'collapse' },
  { say: 'grok', text: 'Eles entraram no fluxo da transferência! Se o bloco 28 chegar, o Gringo fica com tudo.' },
  { say: 'grok', text: 'Expor as provas não basta. Tem que destruir o núcleo que mantém o esquema ligado.' },
  { say: 'grok', text: 'Segura aí. Eu vou abrir um portal.' },
  { say: 'grok', text: 'ELGATO! PRECISO DE VOCÊ!' },
  { join: 'elgato' },
  { say: 'elgato', text: 'Cheguei. Cadê o núcleo?' },
  { pause: 900 },
  { cue: 'portal' },
];
