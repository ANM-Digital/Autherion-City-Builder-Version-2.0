/**
 * AUTHERION Audio & Soundtrack Manager
 * Synthesizes Web Audio SFX and plays the AUTHERION orchestral/ambient soundtrack.
 */

export interface MusicTrack {
  id: string;
  title: string;
  mood: string;
  src: string;
}

export type PlaybackMode = 'sequential' | 'shuffle' | 'loop';

export const MUSIC_TRACKS: MusicTrack[] = [
  { id: 'dawn', title: 'Şafak', mood: 'Şehir Uyanışı', src: '/music/dawn.mp3' },
  {
    id: 'sky-of-the-eternal-city',
    title: 'Ebedi Şehrin Gökyüzü',
    mood: 'Panoramik',
    src: '/music/sky-of-the-eternal-city.mp3',
  },
  {
    id: 'the-rise-of-the-empire',
    title: 'İmparatorluğun Yükselişi',
    mood: 'Genişleme',
    src: '/music/the-rise-of-the-empire.mp3',
  },
  {
    id: 'whispers-of-the-marble-hall',
    title: 'Mermer Salonun Fısıltıları',
    mood: 'Konsey ve Strateji',
    src: '/music/whispers-of-the-marble-hall.mp3',
  },
  {
    id: 'echoes-of-triumph',
    title: 'Zafer Yankıları',
    mood: 'Başarı',
    src: '/music/echoes-of-triumph.mp3',
  },
  {
    id: 'echoes-beneath-eternal-skies',
    title: 'Sonsuz Göklerin Altında',
    mood: 'Atmosferik',
    src: '/music/echoes-beneath-eternal-skies.mp3',
  },
  { id: 'colosseum', title: 'Kolezyum', mood: 'Anıtsal', src: '/music/colosseum.mp3' },
  { id: 'centurion', title: 'Yüzbaşı', mood: 'Savunma', src: '/music/centurion.mp3' },
  { id: 'roman-march', title: 'Roma Yürüyüşü', mood: 'Sefer', src: '/music/roman-march.mp3' },
  {
    id: 'the-march-of-centurions',
    title: 'Yüzbaşıların Yürüyüşü',
    mood: 'Çatışma',
    src: '/music/the-march-of-centurions.mp3',
  },
  {
    id: 'eternity-will-erase-you',
    title: 'Sonsuzluk Seni Silecek',
    mood: 'Dramatik',
    src: '/music/eternity-will-erase-you.mp3',
  },
  {
    id: 'eternity-will-erase-you-ii',
    title: 'Sonsuzluk Seni Silecek II',
    mood: 'Dramatik',
    src: '/music/eternity-will-erase-you-ii.mp3',
  },
  {
    id: 'eternity-will-erase-you-iii',
    title: 'Sonsuzluk Seni Silecek III',
    mood: 'Dramatik',
    src: '/music/eternity-will-erase-you-iii.mp3',
  },
  {
    id: 'verse-1-vocal',
    title: 'İmparatorluk Korosu I',
    mood: 'Koro',
    src: '/music/verse-1-vocal.mp3',
  },
  {
    id: 'verse-1-vocal-alt',
    title: 'İmparatorluk Korosu II',
    mood: 'Koro',
    src: '/music/verse-1-vocal-alt.mp3',
  },
];

const AUDIO_PREFS_KEY = 'autherion_audio_prefs';

interface StoredAudioPrefs {
  muted?: boolean;
  musicVolume?: number;
  playbackMode?: PlaybackMode;
  trackId?: string;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private musicVolume: number = 0.45;
  private playbackMode: PlaybackMode = 'sequential';
  private currentTrackIndex: number = 0;
  private playing: boolean = false;
  private audioEl: HTMLAudioElement | null = null;
  private pendingAutoplay: boolean = false;
  private subscribers: Set<() => void> = new Set();

  constructor() {
    this.loadPrefs();
    if (typeof window !== 'undefined') {
      const unlock = () => {
        if (this.pendingAutoplay && !this.muted) {
          this.pendingAutoplay = false;
          void this.playCurrentTrack();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }
  }

  private loadPrefs() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredAudioPrefs;
      if (typeof parsed.muted === 'boolean') this.muted = parsed.muted;
      if (typeof parsed.musicVolume === 'number') {
        this.musicVolume = Math.max(0, Math.min(1, parsed.musicVolume));
      }
      if (
        parsed.playbackMode === 'sequential' ||
        parsed.playbackMode === 'shuffle' ||
        parsed.playbackMode === 'loop'
      ) {
        this.playbackMode = parsed.playbackMode;
      }
      if (parsed.trackId) {
        const idx = MUSIC_TRACKS.findIndex((t) => t.id === parsed.trackId);
        if (idx >= 0) this.currentTrackIndex = idx;
      }
    } catch {
      // Ignore storage errors
    }
  }

  private savePrefs() {
    if (typeof window === 'undefined') return;
    try {
      const payload: StoredAudioPrefs = {
        muted: this.muted,
        musicVolume: this.musicVolume,
        playbackMode: this.playbackMode,
        trackId: MUSIC_TRACKS[this.currentTrackIndex]?.id,
      };
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }

  private notify() {
    this.subscribers.forEach((cb) => {
      try {
        cb();
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  public subscribe(listener: () => void): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.preload = 'metadata';
      this.audioEl.addEventListener('ended', () => {
        if (this.playbackMode === 'loop') {
          if (this.audioEl) {
            this.audioEl.currentTime = 0;
            void this.audioEl.play().catch(() => {
              this.playing = false;
              this.notify();
            });
          }
        } else {
          this.nextTrack();
        }
      });
      this.audioEl.addEventListener('play', () => {
        this.playing = true;
        this.notify();
      });
      this.audioEl.addEventListener('pause', () => {
        this.playing = false;
        this.notify();
      });
      this.audioEl.addEventListener('timeupdate', () => {
        this.notify();
      });
      this.audioEl.addEventListener('loadedmetadata', () => {
        this.notify();
      });
    }
    this.audioEl.volume = this.muted ? 0 : this.musicVolume;
    this.audioEl.muted = this.muted;
    return this.audioEl;
  }

  private async playCurrentTrack() {
    const track = MUSIC_TRACKS[this.currentTrackIndex];
    const el = this.ensureAudioElement();
    if (!track || !el) return;

    if (!el.src.endsWith(track.src)) {
      el.src = track.src;
    }
    el.volume = this.muted ? 0 : this.musicVolume;
    el.muted = this.muted;

    try {
      await el.play();
      this.playing = true;
      this.pendingAutoplay = false;
    } catch {
      this.playing = false;
      this.pendingAutoplay = true;
    }
    this.savePrefs();
    this.notify();
  }

  public startMusic() {
    if (this.muted) {
      const el = this.ensureAudioElement();
      const track = MUSIC_TRACKS[this.currentTrackIndex];
      if (el && track && !el.src.endsWith(track.src)) {
        el.src = track.src;
      }
      this.notify();
      return;
    }
    if (!this.playing) {
      void this.playCurrentTrack();
    }
  }

  public pauseMusic() {
    this.pendingAutoplay = false;
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    this.playing = false;
    this.notify();
  }

  public resumeMusic() {
    if (this.muted) {
      this.muted = false;
      this.savePrefs();
    }
    void this.playCurrentTrack();
  }

  public toggleMusic() {
    if (this.playing) {
      this.pauseMusic();
    } else {
      this.resumeMusic();
    }
  }

  public playTrackById(trackId: string) {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === trackId);
    if (idx < 0) return;
    this.currentTrackIndex = idx;
    if (this.muted) {
      this.muted = false;
    }
    void this.playCurrentTrack();
  }

  public nextTrack() {
    if (MUSIC_TRACKS.length === 0) return;
    if (this.playbackMode === 'shuffle' && MUSIC_TRACKS.length > 1) {
      let nextIdx = this.currentTrackIndex;
      while (nextIdx === this.currentTrackIndex) {
        nextIdx = Math.floor(Math.random() * MUSIC_TRACKS.length);
      }
      this.currentTrackIndex = nextIdx;
    } else {
      this.currentTrackIndex = (this.currentTrackIndex + 1) % MUSIC_TRACKS.length;
    }
    void this.playCurrentTrack();
  }

  public prevTrack() {
    if (MUSIC_TRACKS.length === 0) return;
    if (this.audioEl && this.audioEl.currentTime > 3) {
      this.audioEl.currentTime = 0;
      this.notify();
      return;
    }
    this.currentTrackIndex =
      (this.currentTrackIndex - 1 + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    void this.playCurrentTrack();
  }

  public setPlaybackMode(mode: PlaybackMode) {
    this.playbackMode = mode;
    this.savePrefs();
    this.notify();
  }

  public getPlaybackMode(): PlaybackMode {
    return this.playbackMode;
  }

  public setMusicVolume(vol: number) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.audioEl) {
      this.audioEl.volume = this.muted ? 0 : this.musicVolume;
    }
    this.savePrefs();
    this.notify();
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public getCurrentTrack(): MusicTrack {
    return MUSIC_TRACKS[this.currentTrackIndex] || MUSIC_TRACKS[0];
  }

  public isMusicPlaying(): boolean {
    return this.playing && !this.muted;
  }

  public getMusicProgress(): { currentTime: number; duration: number } {
    if (!this.audioEl) return { currentTime: 0, duration: 0 };
    return {
      currentTime: Number.isFinite(this.audioEl.currentTime) ? this.audioEl.currentTime : 0,
      duration: Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0,
    };
  }

  public seekMusic(seconds: number) {
    if (!this.audioEl || !Number.isFinite(this.audioEl.duration)) return;
    this.audioEl.currentTime = Math.max(0, Math.min(this.audioEl.duration, seconds));
    this.notify();
  }

  private initContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public toggleMute() {
    this.muted = !this.muted;
    if (this.audioEl) {
      this.audioEl.muted = this.muted;
      this.audioEl.volume = this.muted ? 0 : this.musicVolume;
      if (!this.muted && this.audioEl.paused && this.playing) {
        void this.audioEl.play().catch(() => {});
      }
    }
    this.savePrefs();
    this.notify();
    return this.muted;
  }

  public isMuted() {
    return this.muted;
  }

  /**
   * Plays a pleasant ascending dual-tone blip for successful placement.
   */
  public playPlace() {
    if (this.muted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.08);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.12);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(165, now);
      subOsc.frequency.exponentialRampToValueAtTime(330, now + 0.08);

      subGain.gain.setValueAtTime(0.04, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      subOsc.connect(subGain);
      subGain.connect(ctx.destination);

      subOsc.start(now);
      subOsc.stop(now + 0.12);
    } catch (e) {
      console.warn('Failed to play place sound:', e);
    }
  }

  /**
   * Plays a low descending noise-like crunch for demolition.
   */
  public playDemolish() {
    if (this.muted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(60, now + 0.15);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.18);

      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'sawtooth';
      clickOsc.frequency.setValueAtTime(90, now);

      clickGain.gain.setValueAtTime(0.06, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      clickOsc.connect(clickGain);
      clickGain.connect(ctx.destination);

      clickOsc.start(now);
      clickOsc.stop(now + 0.05);
    } catch (e) {
      console.warn('Failed to play demolish sound:', e);
    }
  }

  /**
   * Plays an elegant ascending major triad arpeggio for goal completion.
   */
  public playGoalComplete() {
    if (this.muted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;

      const notes = [523.25, 659.25, 783.99, 1046.5];
      const duration = 0.15;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteStart = now + idx * 0.08;

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, noteStart);

        gain.gain.setValueAtTime(0.0, noteStart);
        gain.gain.linearRampToValueAtTime(0.08, noteStart + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(noteStart);
        osc.stop(noteStart + duration);
      });
    } catch (e) {
      console.warn('Failed to play goal completion sound:', e);
    }
  }

  public playCash() {
    if (this.muted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;
      [880, 1174.66].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + i * 0.06;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      });
    } catch (e) {
      console.warn('Failed to play cash sound:', e);
    }
  }

  public playAlert() {
    if (this.muted) return;
    try {
      const ctx = this.initContext();
      const now = ctx.currentTime;
      [392, 311.13].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = now + i * 0.1;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.08, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      });
    } catch (e) {
      console.warn('Failed to play alert sound:', e);
    }
  }
}

export const soundManager = new SoundManager();
