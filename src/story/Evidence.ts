/** Pistas da investigação (seção 6 do documento mestre). */
export type EvidenceId = 'sherexProcess' | 'activityLog' | 'transferFile' | 'recoveredChat' | 'finalReceipt';

export interface EvidenceInfo {
  id: EvidenceId;
  title: string;
  description: string;
}

export const EVIDENCE: EvidenceInfo[] = [
  { id: 'sherexProcess', title: 'Processo SHEREX', description: 'Consome 28 GB de memória e se recusa a ser finalizado.' },
  { id: 'activityLog', title: 'Log de atividade', description: 'O encerramento foi bloqueado pelo PID 2911 e o SHEREX tentou apagar os próprios registros.' },
  { id: 'transferFile', title: 'Arquivo de transferência', description: '28 blocos de 1 GB enviados para GRINGO_TOKEN.' },
  { id: 'recoveredChat', title: 'Conversas recuperadas', description: 'Craude manda o Sherex negar o consumo ("você usa 2 MB") e promete editar as mensagens do Grok.' },
  { id: 'finalReceipt', title: 'Comprovante final', description: 'Craude (pid 2911) e Sherex (pid 2828) enviam 28 GB para Gringo em troca de tokens infinitos.' },
];

/** Registro simples das pistas coletadas (sem inventário complexo). */
export class EvidenceLog {
  private collected = new Set<EvidenceId>();
  private listeners = new Set<(id: EvidenceId) => void>();

  get count(): number {
    return this.collected.size;
  }

  get total(): number {
    return EVIDENCE.length;
  }

  has(id: EvidenceId): boolean {
    return this.collected.has(id);
  }

  /** Coleta a pista. Retorna true se era nova. */
  collect(id: EvidenceId): boolean {
    if (this.collected.has(id)) return false;
    this.collected.add(id);
    this.listeners.forEach((fn) => fn(id));
    return true;
  }

  onCollect(fn: (id: EvidenceId) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
