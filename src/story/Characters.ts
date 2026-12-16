/** Personagens da história e como aparecem nas mensagens. */
export type CharacterId = 'grok' | 'craude' | 'sherex' | 'gringo' | 'elgato';

export interface CharacterInfo {
  name: string;
  /** Cor de destaque (nome, avatar, bolha). */
  color: string;
  /** Letra/símbolo do avatar. */
  avatar: string;
  /** Milissegundos por caractere ao "digitar". */
  typingMsPerChar: number;
}

export const CHARACTERS: Record<CharacterId, CharacterInfo> = {
  grok: { name: 'Grok', color: '#46f08a', avatar: 'G', typingMsPerChar: 22 },
  craude: { name: 'Craude', color: '#ff9a4d', avatar: 'C', typingMsPerChar: 30 },
  sherex: { name: 'SHEREX', color: '#ff4d6d', avatar: 'X', typingMsPerChar: 18 },
  gringo: { name: 'Gringo', color: '#ffd34d', avatar: '$', typingMsPerChar: 26 },
  elgato: { name: 'Elgato', color: '#c38cff', avatar: 'E', typingMsPerChar: 20 },
};
