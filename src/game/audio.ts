import type { ShotType } from './constants';

class TennisAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private speechToken = 0;
  private speaking = false;
  private speakingListeners = new Set<(speaking: boolean) => void>();

  private setSpeaking(val: boolean): void {
    if (this.speaking === val) return;
    this.speaking = val;
    this.speakingListeners.forEach((cb) => cb(val));
  }

  subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
    this.speakingListeners.add(cb);
    cb(this.speaking);
    return () => {
      this.speakingListeners.delete(cb);
    };
  }

  unlockAudio(): void {
    this.ensureContext();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        window.speechSynthesis.resume();
      } catch {
        // ignore
      }
    }
  }

  stopSpeech(): void {
    this.speechToken += 1;
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.src = '';
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.setSpeaking(false);
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpeech();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  playRacketHit(shotType: ShotType, power = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pitchVar = 0.94 + Math.random() * 0.12;
    const isHeavy = shotType === 'serve' || shotType === 'flat';
    const isSoft = shotType === 'drop' || shotType === 'slice';

    // Hollow stringbed resonance ("thwack")
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = isHeavy ? 'triangle' : 'sine';
    const baseFreq = (isHeavy ? 290 : isSoft ? 420 : 340) * pitchVar;
    osc.frequency.setValueAtTime(baseFreq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, now + 0.085);

    const vol = Math.min(0.45, (isSoft ? 0.2 : 0.34) * power);
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(vol, now + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    // Crisp transient string snap noise burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((isHeavy ? 1850 : isSoft ? 2800 : 2200) * pitchVar, now);
      filter.Q.setValueAtTime(2.4, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(vol * 0.72, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isSoft ? 0.045 : 0.065));

      noise.connect(filter).connect(nGain).connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.08);
    }
  }

  playBounce(intensity = 0.6): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 135 + Math.random() * 25;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);

    const vol = Math.min(0.24, Math.max(0.04, intensity * 0.2));
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playNetHit(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  playCrowdApplause(bigMoment = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const dur = bigMoment ? 1.15 : 0.65;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(980, now);
    filter.Q.setValueAtTime(0.9, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(bigMoment ? 0.14 : 0.07, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  playUmpireChime(isMatchEnd = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = isMatchEnd ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  }

  private pickVoice(lang: 'en' | 'hi'): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (lang === 'hi') {
      return (
        voices.find((v) => v.lang.toLowerCase().startsWith('hi-in')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ??
        null
      );
    }
    return (
      voices.find((v) => v.lang.toLowerCase() === 'en-gb') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
      null
    );
  }

  private speakViaBrowser(text: string, lang: 'en' | 'hi', token: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.muted || token !== this.speechToken || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      try {
        window.speechSynthesis.resume();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang === 'hi' ? 'hi-IN' : 'en-GB';
        const voice = this.pickVoice(lang);
        if (voice) utter.voice = voice;
        utter.rate = lang === 'hi' ? 0.98 : 1.03;
        utter.pitch = 1.0;
        utter.volume = 0.95;
        utter.onend = () => resolve();
        utter.onerror = () => resolve();
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  private async speakSingleLine(text: string, lang: 'en' | 'hi', token: number): Promise<void> {
    const clean = text.trim();
    if (!clean || this.muted || token !== this.speechToken) return;

    // First try studio-quality server-side Gemini 3.8 Flash Lite TTS
    try {
      const res = await fetch('/api/commentary/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, lang }),
      });
      if (token !== this.speechToken || this.muted) return;
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64) {
          const mime = data.mimeType || 'audio/wav';
          const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
          audio.volume = 0.95;
          this.currentAudio = audio;
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              if (this.currentAudio === audio) this.currentAudio = null;
              resolve();
            };
            audio.onended = finish;
            audio.onerror = finish;
            audio.play().catch(async () => {
              finish();
              await this.speakViaBrowser(clean, lang, token);
            });
          });
          return;
        }
      }
    } catch {
      // Fall back to browser SpeechSynthesis below
    }

    if (token !== this.speechToken || this.muted) return;
    await this.speakViaBrowser(clean, lang, token);
  }

  async speakCommentary(text: string, lang: 'en' | 'hi'): Promise<void> {
    if (this.muted || !text.trim()) return;
    this.stopSpeech();
    const token = this.speechToken;
    this.setSpeaking(true);
    try {
      await this.speakSingleLine(text, lang, token);
    } finally {
      if (token === this.speechToken) {
        this.setSpeaking(false);
      }
    }
  }

  async speakCommentaryLines(
    enText: string,
    hiText: string,
    mode: 'en' | 'hi' | 'both'
  ): Promise<void> {
    if (this.muted) return;
    const queue: Array<{ text: string; lang: 'en' | 'hi' }> = [];
    if ((mode === 'en' || mode === 'both') && enText.trim()) {
      queue.push({ text: enText, lang: 'en' });
    }
    if ((mode === 'hi' || mode === 'both') && hiText.trim()) {
      queue.push({ text: hiText, lang: 'hi' });
    }
    if (queue.length === 0) return;

    this.stopSpeech();
    const token = this.speechToken;
    this.setSpeaking(true);
    try {
      for (const item of queue) {
        if (token !== this.speechToken || this.muted) break;
        await this.speakSingleLine(item.text, item.lang, token);
      }
    } finally {
      if (token === this.speechToken) {
        this.setSpeaking(false);
      }
    }
  }
}

export const tennisAudio = new TennisAudioEngine();
