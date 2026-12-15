/**
 * Dicas visuais: destacam a próxima interação importante
 * (ícone, pasta, arquivo, opção) para o jogador nunca ficar preso.
 * Chaves: "app:explorer", "folder:sistema", "file:<id>", "toggle:hidden"...
 */
export class Hints {
  private keys = new Set<string>();
  private listeners = new Set<() => void>();

  set(keys: string[]): void {
    this.keys = new Set(keys);
    this.listeners.forEach((fn) => fn());
  }

  add(key: string): void {
    if (this.keys.has(key)) return;
    this.keys.add(key);
    this.listeners.forEach((fn) => fn());
  }

  remove(key: string): void {
    if (this.keys.delete(key)) this.listeners.forEach((fn) => fn());
  }

  has(key: string): boolean {
    return this.keys.has(key);
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
