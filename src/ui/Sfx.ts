/**
 * Efeitos sonoros sintetizados com Web Audio (sem arquivos de áudio).
 * O contexto só é criado após o primeiro gesto do usuário, como exige o navegador.
 */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, duration: number, type: OscillatorType, volume: number, slideTo?: number): void {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, a.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + duration);
  gain.gain.setValueAtTime(volume, a.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + duration);
  osc.connect(gain).connect(a.destination);
  osc.start();
  osc.stop(a.currentTime + duration);
}

function noise(duration: number, volume: number): void {
  const a = audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * duration);
  const buffer = a.createBuffer(1, len, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() < 0.15 ? 1 : 0.25);
  const src = a.createBufferSource();
  src.buffer = buffer;
  const gain = a.createGain();
  gain.gain.setValueAtTime(volume, a.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + duration);
  src.connect(gain).connect(a.destination);
  src.start();
}

export const Sfx = {
  click: () => tone(1400, 0.04, 'square', 0.03),
  open: () => tone(520, 0.12, 'sine', 0.06, 880),
  close: () => tone(700, 0.1, 'sine', 0.05, 380),
  boot: () => {
    tone(220, 0.5, 'sine', 0.05, 440);
    setTimeout(() => tone(660, 0.35, 'sine', 0.04), 220);
  },
  error: () => {
    tone(180, 0.18, 'square', 0.06);
    setTimeout(() => tone(140, 0.25, 'square', 0.06), 160);
  },
  message: () => {
    tone(880, 0.07, 'sine', 0.05);
    setTimeout(() => tone(1320, 0.09, 'sine', 0.04), 70);
  },
  evidence: () => {
    tone(660, 0.12, 'triangle', 0.06);
    setTimeout(() => tone(990, 0.12, 'triangle', 0.06), 110);
    setTimeout(() => tone(1320, 0.25, 'triangle', 0.05), 220);
  },
  alarm: () => {
    for (let i = 0; i < 3; i++) setTimeout(() => tone(980, 0.16, 'square', 0.045, 620), i * 260);
  },
  portal: () => {
    tone(110, 2.4, 'sawtooth', 0.05, 880);
    tone(55, 2.6, 'sine', 0.08, 440);
    setTimeout(() => noise(1.2, 0.08), 900);
    setTimeout(() => tone(1760, 0.8, 'sine', 0.04), 2100);
  },
  glitch: () => {
    noise(0.45, 0.12);
    tone(90, 0.4, 'sawtooth', 0.05, 40);
  },
};

/** Sons da luta (sintetizados). */
export const CombatSfx = {
  whoosh: (heavy = false) => {
    noise(heavy ? 0.18 : 0.1, heavy ? 0.07 : 0.045);
    tone(heavy ? 300 : 420, heavy ? 0.16 : 0.09, 'sine', 0.03, heavy ? 120 : 200);
  },
  hit: (heavy = false) => {
    tone(heavy ? 120 : 180, heavy ? 0.22 : 0.12, 'square', heavy ? 0.09 : 0.06, 50);
    noise(heavy ? 0.16 : 0.08, heavy ? 0.14 : 0.08);
  },
  hurt: () => tone(260, 0.2, 'sawtooth', 0.05, 110),
  jump: (air = false) => tone(air ? 520 : 380, 0.13, 'sine', 0.045, air ? 1040 : 760),
  dash: () => {
    noise(0.22, 0.06);
    tone(900, 0.18, 'sine', 0.03, 300);
  },
  special: () => {
    tone(220, 0.5, 'sawtooth', 0.06, 880);
    setTimeout(() => tone(880, 0.3, 'square', 0.04, 1320), 180);
  },
  ko: () => {
    tone(160, 0.7, 'sawtooth', 0.08, 30);
    noise(0.6, 0.12);
  },
  shield: () => tone(660, 0.35, 'triangle', 0.05, 990),
  shoot: () => tone(740, 0.12, 'triangle', 0.04, 520),
  zap: () => {
    tone(1200, 0.25, 'sawtooth', 0.04, 300);
    noise(0.12, 0.05);
  },
  slam: () => {
    tone(60, 0.6, 'sine', 0.14, 30);
    noise(0.4, 0.16);
  },
  coin: () => tone(1500, 0.08, 'square', 0.025, 2200),
  victory: () => {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.07), i * 140));
  },
  glitch: () => {
    noise(0.3, 0.1);
    tone(70, 0.3, 'square', 0.05, 220);
  },
  bell: () => {
    tone(880, 0.5, 'triangle', 0.07);
    setTimeout(() => tone(1320, 0.6, 'triangle', 0.06), 120);
  },
};
