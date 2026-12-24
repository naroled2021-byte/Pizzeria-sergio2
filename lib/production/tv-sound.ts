// Avisos de las TV. Cada uno suena distinto, para reconocerlo sin mirar.

export type TvSound = "new" | "sector" | "complete" | "late";

const NOTES: Record<TvSound, number[]> = {
  new: [880, 1320],
  sector: [660, 660],
  complete: [523, 659, 784, 1047],
  late: [440, 330, 440, 330],
};

let context: AudioContext | null = null;

/** El navegador no deja sonar hasta que alguien toca la pantalla: esto lo habilita. */
export async function unlockSound(): Promise<boolean> {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") await Promise.race([context.resume(), new Promise((r) => setTimeout(r, 300))]);
    return context.state === "running";
  } catch {
    return false;
  }
}

export function playTvSound(sound: TvSound, volume: number) {
  if (!context || context.state !== "running" || volume <= 0) return;
  const ctx = context;
  const peak = Math.min(volume, 100) / 100;
  NOTES[sound].forEach((frequency, i) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + i * 0.18;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.17);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.18);
  });
}
