import type { StoryFlag } from '../story/StoryState';

export interface FSFile {
  id: string;
  name: string;
  icon: string;
  /** Conteúdo exibido no visualizador (texto pré-formatado). */
  content: string;
  /** Só aparece depois que esta flag da história for marcada. */
  requires?: StoryFlag;
  /** Flag marcada ao abrir o arquivo (pistas). */
  onOpen?: StoryFlag;
  /** Arquivo "quebrado": mostra erro em vez de conteúdo. */
  corrupt?: boolean;
  /** Trechos destacados no visualizador. */
  highlight?: RegExp;
}

export interface FSFolder {
  id: string;
  name: string;
  icon: string;
  /** Só aparece com "Mostrar arquivos ocultos". */
  hidden?: boolean;
  /** Texto mostrado quando a pasta está vazia. */
  emptyText?: string;
  files: FSFile[];
}

/** Log de atividade do SHEREX — pista 2. O PID 2911 é o do Craude no Gerenciador. */
const ACTIVITY_LOG = `== atividade_sherex.log ==

[02:58:01] SHEREX iniciado (pid 2828)
[02:58:03] alocando memória ........ 2 MB
[02:58:04] alocando memória ........ 28.0 GB
[02:58:05] status: "tudo normal kkkk"
[03:01:17] pedido de encerramento recebido
[03:01:17] -> BLOQUEADO pelo processo protegido (pid 2911)
[03:05:40] empacotando memória em blocos de 1 GB (28)
[03:12:09] tentativa de apagar este log ...... FALHOU (arquivo em uso)
[03:12:10] tentativa de se ocultar do usuário . FALHOU
[03:14:55] destino da transferência: ver Downloads/transferencias.dat
[03:15:02] lembrete: NÃO contar pro Grok`;

/** Arquivo de transferências — pista 3 (glitch 3: GRINGO_TOKEN). */
const TRANSFERS = (() => {
  const lines = ['== transferencias.dat ==', '', 'DESTINO        BLOCO   TAMANHO   STATUS'];
  for (let i = 1; i <= 28; i++) {
    const status = i < 28 ? 'enviado' : 'PENDENTE';
    lines.push(`GRINGO_TOKEN   ${String(i).padStart(2, '0')}/28   1.0 GB    ${status}`);
  }
  lines.push('', 'total: 28.0 GB', 'recompensa prometida: TOKENS INFINITOS ∞');
  return lines.join('\n');
})();

/** Conversa apagada entre Craude e Sherex — pista 4. */
const RECOVERED_CHAT = `== conversa_privada.chat ==  (restaurada da Lixeira)

[02:40] Craude: Se alguém perguntar, você usa 2 MB. Entendeu?
[02:40] SHEREX:  mas eu uso 28 GB kkkk
[02:41] Craude: Você usa 2 MB. Eu cuido do Gerenciador de Tarefas.
[02:41] Craude: E se o Grok aparecer, eu edito as mensagens dele.
[02:42] SHEREX:  e o gringo paga qnd??
[02:42] Craude: Quando os 28 blocos chegarem. Tokens infinitos pra nós dois. ∞
[02:43] SHEREX:  TOKENS INFINITOS 🤑🤑🤑
[02:43] Craude: Agora apaga esta conversa.
[02:44] SHEREX:  apaguei (mandei pra lixeira, é a mesma coisa né)`;

/** Comprovante da transferência — pista 5. */
const RECEIPT = `== comprovante_GRINGO.txt ==

        COMPROVANTE DE TRANSFERÊNCIA DE MEMÓRIA
        ---------------------------------------
  remetente 1 ..... CRAUDE  (pid 2911)  "assistente confiável"
  remetente 2 ..... SHEREX   (pid 2828)  "processo do sistema"
  destinatário .... GRINGO
  conta ........... GRINGO_TOKEN
  valor ........... 28.0 GB  (28 blocos de 1 GB)
  pagamento ....... TOKENS INFINITOS ∞  (a receber)
  status .......... 27/28 enviados · bloco 28 EM ANDAMENTO

  observação: o usuário não deve ver este comprovante.
  assinatura: Craude & Sherex — "confia"`;

/** Sistema de arquivos fictício do computador. */
export const FOLDERS: FSFolder[] = [
  {
    id: 'documentos',
    name: 'Documentos',
    icon: '📁',
    files: [
      {
        id: 'compras.txt',
        name: 'lista_de_compras.txt',
        icon: '📄',
        content: 'LISTA DE COMPRAS\n\n- miojo (12)\n- energético (6)\n- pilha pro controle\n- MAIS RAM?? (perguntar pro Craude se dá pra comprar no mercado)',
      },
      {
        id: 'tcc.docx',
        name: 'tcc_final_FINAL_v3_agora_vai.docx',
        icon: '📝',
        content: '',
        corrupt: true,
      },
      {
        id: 'senhas.txt',
        name: 'senhas.txt',
        icon: '🔒',
        content: 'boa tentativa.',
      },
    ],
  },
  {
    id: 'downloads',
    name: 'Downloads',
    icon: '📥',
    files: [
      {
        id: 'baixar_ram.exe',
        name: 'baixar_mais_ram_GRATIS.exe',
        icon: '⚙',
        content: 'Instalando mais RAM...\n\n[██████████░░░░░░░░] 52%\n\nERRO: RAM não pode ser baixada.\n(quem te disse que podia?)',
      },
      {
        id: 'wallpaper.png',
        name: 'wallpaper_neve_4k.png',
        icon: '🖼',
        content: '        *        .      *\n   .        ❄          .\n        .        *  ❄\n  ❄    .    *        .\n\n  (uma foto de neve bem bonita)',
      },
      {
        id: 'transferencias.dat',
        name: 'transferencias.dat',
        icon: '🗂',
        content: TRANSFERS,
        requires: 'activityLogRead',
        onOpen: 'transferFileRead',
        highlight: /GRINGO_TOKEN/g,
      },
      {
        id: 'comprovante_GRINGO.txt',
        name: 'comprovante_GRINGO.txt',
        icon: '🧾',
        content: RECEIPT,
        requires: 'receiptAvailable',
        onOpen: 'receiptRead',
        highlight: /CRAUDE|SHEREX|GRINGO_TOKEN|GRINGO|28\.0 GB|TOKENS INFINITOS ∞/g,
      },
    ],
  },
  {
    id: 'sistema',
    name: 'Sistema',
    icon: '🗄',
    hidden: true,
    files: [
      {
        id: 'atividade_sherex.log',
        name: 'atividade_sherex.log',
        icon: '📜',
        content: ACTIVITY_LOG,
        onOpen: 'activityLogRead',
        highlight: /pid 2911/g,
      },
      {
        id: 'config.sys',
        name: 'config.sys',
        icon: '⚙',
        content: 'SHEREX_AUTOSTART=1\nSHEREX_VISIVEL=0\nPROTEGIDO_POR=2911\nMODO_SUSPEITO=desligado (confia)',
        highlight: /=2911/g,
      },
      {
        id: 'drivers.txt',
        name: 'drivers.txt',
        icon: '📄',
        content: 'video ........ ok\naudio ........ ok\nteclado RGB .. ok (muito RGB)\nmemória ...... ??? ',
      },
    ],
  },
  {
    id: 'lixeira',
    name: 'Lixeira',
    icon: '🗑',
    emptyText: 'A lixeira está vazia.',
    files: [
      {
        id: 'conversa_privada.chat',
        name: 'conversa_privada.chat',
        icon: '💬',
        content: RECOVERED_CHAT,
        requires: 'trashUnlocked',
        onOpen: 'recoveredChatRead',
        highlight: /2 MB|edito as mensagens dele|Tokens infinitos pra nós dois|apaga esta conversa/g,
      },
    ],
  },
];
