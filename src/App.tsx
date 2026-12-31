import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Gauge,
  MessageSquareText,
  Mic,
  MicOff,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CommentaryDrawer, type CommentaryEntry } from './components/CommentaryDrawer';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ScoreboardHud } from './components/ScoreboardHud';
import { TeamControlPanel } from './components/TeamControlPanel';
import { WimbledonCrest } from './components/WimbledonCrest';
import { createAgentMemory, type AgentMemory } from './game/aiAgent';
import { tennisAudio } from './game/audio';
import type {
  CameraPreset,
  CommentaryLang,
  DifficultyLevel,
  GameMode,
  MatchSets,
  MatchSpeed,
  PlayerSide,
  ShotType,
  TeamTactic,
} from './game/constants';
import { MultiplayerClient } from './game/multiplayer';
import { createMatchScore, type MatchScore } from './game/scoring';
import {
  getTeamPairLabel,
  WIMBLEDON_TEAMS,
  type MatchFormat,
} from './game/teams';
import { TennisCourtView, type CommentaryTrigger } from './game/TennisCourtView';

type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
type ThemeMode = 'light' | 'dark';

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem('wimbledon_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [mode, setMode] = useState<GameMode>('auto');
  const [matchFormat, setMatchFormat] = useState<MatchFormat>('doubles');
  const [matchSpeed, setMatchSpeed] = useState<MatchSpeed>(1);
  const [matchSets, setMatchSets] = useState<MatchSets>(1);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('behind');
  const [language, setLanguage] = useState<CommentaryLang>('both');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showTeamControls, setShowTeamControls] = useState(true);
  const [matchKey, setMatchKey] = useState(0);

  // Two Teams, Independent Tactics, Skill Levels & Shot Queues
  const emeraldTeam = WIMBLEDON_TEAMS.emerald;
  const imperialTeam = WIMBLEDON_TEAMS.imperial;
  const [emeraldLeadIdx, setEmeraldLeadIdx] = useState(0);
  const [imperialLeadIdx, setImperialLeadIdx] = useState(0);
  const [nearDifficulty, setNearDifficulty] = useState<DifficultyLevel>('tour');
  const [farDifficulty, setFarDifficulty] = useState<DifficultyLevel>('tour');
  const [nearTactic, setNearTactic] = useState<TeamTactic>('balanced');
  const [farTactic, setFarTactic] = useState<TeamTactic>('serve_volley');
  const [nearQueuedShot, setNearQueuedShot] = useState<ShotType | null>(null);
  const [farQueuedShot, setFarQueuedShot] = useState<ShotType | null>(null);

  const emeraldPartnerIdx = (emeraldLeadIdx + 1) % emeraldTeam.players.length;
  const imperialPartnerIdx = (imperialLeadIdx + 1) % imperialTeam.players.length;

  const [score, setScore] = useState<MatchScore>(() => createMatchScore(1, 'near'));
  const [lastSpeedKmh, setLastSpeedKmh] = useState(0);
  const [callBanner, setCallBanner] = useState<{
    text: string;
    tone: 'neutral' | 'gold' | 'fault' | 'win';
  }>({ text: 'Love all. Play!', tone: 'neutral' });
  const [bannerVisible, setBannerVisible] = useState(false);

  const [commentaryOpen, setCommentaryOpen] = useState(false);
  const [commentaryEntries, setCommentaryEntries] = useState<CommentaryEntry[]>([]);
  const [commentaryLoading, setCommentaryLoading] = useState(false);
  const [aiMemory, setAiMemory] = useState<AgentMemory>(() => createAgentMemory());

  // Multiplayer state
  const [mpOpen, setMpOpen] = useState(false);
  const [mpPlayerName, setMpPlayerName] = useState(emeraldTeam.players[0].name);
  const [mpOpponentName, setMpOpponentName] = useState(imperialTeam.players[0].name);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [mpStatus, setMpStatus] = useState('Ready to connect');
  const [mpError, setMpError] = useState<string | null>(null);
  const [opponentConnected, setOpponentConnected] = useState(false);
  const [localSlot, setLocalSlot] = useState<PlayerSide>('near');
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const nearShotQueueRef = useRef<ShotType | null>(null);
  const farShotQueueRef = useRef<ShotType | null>(null);
  const forceServeRef = useRef<PlayerSide | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const commentaryIdRef = useRef(0);
  const lastCommentCallRef = useRef(0);

  // Sync Tailwind dark class and localStorage persistence
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('wimbledon_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Sync body[data-state] for accessibility & testing
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Subscribe to commentator speaking state
  useEffect(() => {
    return tennisAudio.subscribeSpeaking(setIsSpeaking);
  }, []);

  // Support ?autostart=1 to jump directly into active automated match
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setMode('auto');
      setPhase('playing');
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const emeraldLead = emeraldTeam.players[emeraldLeadIdx];
  const emeraldPartner = emeraldTeam.players[emeraldPartnerIdx];
  const imperialLead = imperialTeam.players[imperialLeadIdx];
  const imperialPartner = imperialTeam.players[imperialPartnerIdx];

  const effectiveFormat: MatchFormat = mode === 'multiplayer' ? 'singles' : matchFormat;
  const nearDisplayName =
    mode === 'multiplayer'
      ? localSlot === 'far'
        ? mpOpponentName
        : mpPlayerName
      : getTeamPairLabel(emeraldTeam, emeraldLeadIdx, emeraldPartnerIdx, effectiveFormat);

  const farDisplayName =
    mode === 'multiplayer'
      ? localSlot === 'far'
        ? mpPlayerName
        : mpOpponentName
      : getTeamPairLabel(imperialTeam, imperialLeadIdx, imperialPartnerIdx, effectiveFormat);

  const nearLeadLabel =
    mode === 'multiplayer'
      ? localSlot === 'far'
        ? mpOpponentName
        : mpPlayerName
      : emeraldLead.shortName;
  const farLeadLabel =
    mode === 'multiplayer'
      ? localSlot === 'far'
        ? mpPlayerName
        : mpOpponentName
      : imperialLead.shortName;

  const showBanner = useCallback((text: string, tone: 'neutral' | 'gold' | 'fault' | 'win') => {
    setCallBanner({ text, tone });
    setBannerVisible(true);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setBannerVisible(false);
    }, tone === 'win' ? 4500 : 2100);
  }, []);

  const startMatch = useCallback(
    (selectedMode?: GameMode) => {
      const m = selectedMode ?? mode;
      tennisAudio.unlockAudio();
      setMode(m);
      setCommentaryEntries([]);
      nearShotQueueRef.current = null;
      farShotQueueRef.current = null;
      setNearQueuedShot(null);
      setFarQueuedShot(null);
      setMatchKey((k) => k + 1);
      setLastSpeedKmh(0);
      setPhase('playing');
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      // Speak live broadcast intro immediately when automated match starts
      if (voiceEnabled && !muted) {
        const introEn = `Welcome to Centre Court at Wimbledon. ${emeraldTeam.name} takes on ${imperialTeam.name}. Love all, play!`;
        const introHi = `विंबलडन सेंटर कोर्ट में आपका स्वागत है। ${emeraldTeam.name} का मुकाबला ${imperialTeam.name} से है। लव ऑल, प्ले!`;
        const id = ++commentaryIdRef.current;
        const timeStr = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setCommentaryEntries([
          {
            id,
            en: introEn,
            hi: introHi,
            tacticNote: 'Automated championship match underway — zero keyboard input required.',
            ragSources: [],
            timestamp: timeStr,
          },
        ]);
        void tennisAudio.speakCommentaryLines(introEn, introHi, language);
      }
    },
    [mode, voiceEnabled, muted, language, emeraldTeam.name, imperialTeam.name]
  );

  const handleQueueShot = useCallback((side: PlayerSide, shot: ShotType) => {
    if (side === 'near') {
      nearShotQueueRef.current = shot;
      setNearQueuedShot(shot);
    } else {
      farShotQueueRef.current = shot;
      setFarQueuedShot(shot);
    }
  }, []);

  const handleShotConsumed = useCallback((side: PlayerSide) => {
    if (side === 'near') {
      setNearQueuedShot(null);
    } else {
      setFarQueuedShot(null);
    }
  }, []);

  const handleServeNow = useCallback((side: PlayerSide) => {
    tennisAudio.unlockAudio();
    forceServeRef.current = side;
  }, []);

  const handleSpeakEntry = useCallback(
    (entry: CommentaryEntry) => {
      tennisAudio.unlockAudio();
      if (muted) {
        setMuted(false);
        tennisAudio.setMuted(false);
      }
      if (!voiceEnabled) setVoiceEnabled(true);
      void tennisAudio.speakCommentaryLines(entry.en, entry.hi, language);
    },
    [muted, voiceEnabled, language]
  );

  // Real-time Gemini + RAG live English/Hindi commentary handler
  const handleCommentaryTrigger = useCallback(
    async (trigger: CommentaryTrigger) => {
      const now = Date.now();
      if (now - lastCommentCallRef.current < 2600 && trigger.eventType !== 'championship_point') {
        return;
      }
      lastCommentCallRef.current = now;
      setCommentaryLoading(true);

      const id = ++commentaryIdRef.current;
      const timeStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const fullNear = `${emeraldTeam.name} (${nearDisplayName})`;
      const fullFar = `${imperialTeam.name} (${farDisplayName})`;

      try {
        const res = await fetch('/api/commentary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventType: trigger.eventType,
            scoreText: trigger.score.lastCallText,
            nearName: fullNear,
            farName: fullFar,
            setsText: `${trigger.score.sets.near}-${trigger.score.sets.far}`,
            gamesText: `${trigger.score.games.near}-${trigger.score.games.far}`,
            rallyLength: trigger.rallyLength,
            shotType: trigger.shotType,
            ballSpeedKmh: trigger.ballSpeedKmh,
            server: trigger.score.server === 'near' ? nearDisplayName : farDisplayName,
          }),
        });

        const payload = (await res.json()) as {
          en?: string;
          hi?: string;
          tacticNote?: string;
          ragSources?: Array<{ id: string; title: string; content: string }>;
          error?: string;
        };

        if (!res.ok) {
          setCommentaryEntries((prev) => [
            {
              id,
              en: '',
              hi: '',
              tacticNote: '',
              ragSources: payload.ragSources ?? [],
              timestamp: timeStr,
              error: payload.error ?? 'Commentary service unavailable.',
            },
            ...prev.slice(0, 14),
          ]);
        } else {
          const entry: CommentaryEntry = {
            id,
            en: payload.en ?? '',
            hi: payload.hi ?? '',
            tacticNote: payload.tacticNote ?? '',
            ragSources: payload.ragSources ?? [],
            timestamp: timeStr,
          };
          setCommentaryEntries((prev) => [entry, ...prev.slice(0, 14)]);
          if (voiceEnabled && !muted) {
            void tennisAudio.speakCommentaryLines(entry.en, entry.hi, language);
          }
        }
      } catch (err) {
        setCommentaryEntries((prev) => [
          {
            id,
            en: '',
            hi: '',
            tacticNote: '',
            ragSources: [],
            timestamp: timeStr,
            error: err instanceof Error ? err.message : 'Network error reaching commentary server.',
          },
          ...prev.slice(0, 14),
        ]);
      } finally {
        setCommentaryLoading(false);
      }
    },
    [emeraldTeam.name, imperialTeam.name, nearDisplayName, farDisplayName, voiceEnabled, muted, language]
  );

  // Multiplayer room helpers
  const ensureMpClient = useCallback(async () => {
    if (!mpClientRef.current) {
      const client = new MultiplayerClient();
      mpClientRef.current = client;
      client.onEvent((ev) => {
        if (ev.type === 'room_joined') {
          setRoomCode(ev.code);
          setLocalSlot(ev.slot);
          setOpponentConnected(ev.opponentConnected);
          setMpError(null);
          setMpStatus(
            ev.opponentConnected ? 'Opponent connected' : 'Waiting for opponent to join...'
          );
          const other = ev.players.find((p) => p.slot !== ev.slot);
          if (other) setMpOpponentName(other.name);
        } else if (ev.type === 'match_ready') {
          setMatchSets(ev.matchSets);
          setOpponentConnected(true);
          setMpOpen(false);
          setMode('multiplayer');
          setMatchKey((k) => k + 1);
          setPhase('playing');
          showBanner('Match Ready · Play!', 'gold');
        } else if (ev.type === 'room_error') {
          setMpError(ev.error);
        } else if (ev.type === 'opponent_left') {
          setOpponentConnected(false);
          setMpStatus('Opponent left the court');
          showBanner('Opponent Disconnected', 'fault');
        }
      });
    }
    await mpClientRef.current.connect();
    return mpClientRef.current;
  }, [showBanner]);

  const handleCreateRoom = async () => {
    setMpError(null);
    setMpStatus('Creating court room...');
    try {
      const c = await ensureMpClient();
      c.createRoom(mpPlayerName || emeraldLead.name, matchSets);
    } catch (err) {
      setMpError(err instanceof Error ? err.message : 'Unable to connect to WebSocket server.');
    }
  };

  const handleJoinRoom = async (code: string) => {
    setMpError(null);
    setMpStatus(`Joining ${code}...`);
    try {
      const c = await ensureMpClient();
      c.joinRoom(code, mpPlayerName || imperialLead.name);
    } catch (err) {
      setMpError(err instanceof Error ? err.message : 'Unable to connect to WebSocket server.');
    }
  };

  const handleLeaveRoom = () => {
    mpClientRef.current?.leaveRoom();
    setRoomCode(null);
    setOpponentConnected(false);
    setMpStatus('Ready to connect');
  };

  const latestCommentary = commentaryEntries[0];

  const cycleCamera = () => {
    setCameraPreset((c) => (c === 'behind' ? 'broadcast' : c === 'broadcast' ? 'low' : 'behind'));
  };

  const toggleMute = () => {
    setMuted((m) => {
      tennisAudio.setMuted(!m);
      return !m;
    });
  };

  const winnerTeam = score.matchWinner === 'near' ? emeraldTeam : imperialTeam;
  const winnerPlayers = score.matchWinner === 'near' ? nearDisplayName : farDisplayName;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#eaf2ec] dark:bg-[#0b2619] text-[#0e2418] dark:text-[#f8f8f3]">
      {/* Live 3D Wimbledon Centre Court Viewport */}
      <TennisCourtView
        phase={phase}
        theme={theme}
        mode={mode}
        matchFormat={effectiveFormat}
        nearDifficulty={nearDifficulty}
        farDifficulty={farDifficulty}
        nearTactic={nearTactic}
        farTactic={farTactic}
        matchSpeed={matchSpeed}
        matchSets={matchSets}
        cameraPreset={cameraPreset}
        nearName={nearDisplayName}
        farName={farDisplayName}
        nearLeadLabel={nearLeadLabel}
        nearPartnerLabel={emeraldPartner.shortName}
        farLeadLabel={farLeadLabel}
        farPartnerLabel={imperialPartner.shortName}
        nearTeamColor={emeraldTeam.accentCss}
        farTeamColor={imperialTeam.accentCss}
        nearTeamHex={emeraldTeam.accentHex}
        farTeamHex={imperialTeam.accentHex}
        localSlot={localSlot}
        mpClient={mpClientRef.current}
        matchKey={matchKey}
        onScoreChange={setScore}
        onCallBanner={showBanner}
        onCommentaryTrigger={handleCommentaryTrigger}
        onMatchEnd={(finalScore) => {
          setScore(finalScore);
          setPhase('gameover');
        }}
        onAiMemoryUpdate={setAiMemory}
        onBallSpeedUpdate={setLastSpeedKmh}
        onShotConsumed={handleShotConsumed}
        nearShotQueueRef={nearShotQueueRef}
        farShotQueueRef={farShotQueueRef}
        forceServeRef={forceServeRef}
      />

      {/* TITLE SCREEN OVERLAY */}
      {phase === 'title' && (
        <div
          className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-10 overflow-y-auto pointer-events-none"
          style={{
            background:
              theme === 'dark'
                ? 'linear-gradient(100deg, rgba(6,22,15,0.92) 0%, rgba(6,22,15,0.62) 44%, rgba(6,22,15,0.18) 100%)'
                : 'linear-gradient(100deg, rgba(244,249,245,0.90) 0%, rgba(244,249,245,0.48) 38%, rgba(244,249,245,0.06) 72%)',
          }}
        >
          {/* Top-right Theme Toggle on Title Screen */}
          <div className="flex justify-end pointer-events-auto">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-semibold cursor-pointer transition-colors bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-[#c9a227]/50 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#c9a227]" />
                  <span>Day Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#3b1a5a]" />
                  <span>Night Mode</span>
                </>
              )}
            </button>
          </div>

          {/* Main 2-column Title Layout: Left Controls + Right Two Teams Lineup */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,460px)_1fr] gap-8 items-center my-auto py-4">
            <div className="space-y-5 pointer-events-auto">
              <WimbledonCrest theme={theme} />

              <p className="text-[14px] leading-relaxed text-[#213b2d] dark:text-[#e3ece5] max-w-md">
                Fully automated Centre Court lawn tennis — zero laptop keys required. Direct both teams with live on-screen tactics, shot calls, and spoken English &amp; Hindi commentary.
              </p>

              {/* Mode + Format + Speed Controls */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {(['auto', 'multiplayer'] as GameMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        if (m === 'multiplayer') setMpOpen(true);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                        mode === m
                          ? 'bg-[#c9a227] text-[#0b2619]'
                          : 'bg-[#f7faf6]/90 dark:bg-black/45 text-[#173324] dark:text-[#e6eee8] border border-[#0b3b24]/20 dark:border-white/20 hover:bg-[#e5efe8] dark:hover:bg-black/65'
                      }`}
                    >
                      {m === 'auto' ? 'Automated Championship' : 'Multiplayer Lobby'}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-[#244031] dark:text-[#d6e2d9]">
                  {mode !== 'multiplayer' && (
                    <div className="flex items-center gap-1">
                      <span className="text-[#4a6556] dark:text-[#a8bcaf] mr-1">Format</span>
                      {(['doubles', 'singles'] as MatchFormat[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setMatchFormat(f)}
                          className={`px-2.5 py-1 rounded font-semibold cursor-pointer whitespace-nowrap ${
                            matchFormat === f
                              ? 'bg-[#3b1a5a] text-[#f8f8f3] border border-[#c9a227]/70'
                              : 'bg-[#f7faf6]/85 dark:bg-black/40 text-[#1b3627] dark:text-[#d6e2d9] hover:bg-[#e2ece5] dark:hover:bg-black/60'
                          }`}
                        >
                          {f === 'doubles' ? '2v2 Teams' : '1v1 Singles'}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1">
                    <span className="text-[#4a6556] dark:text-[#a8bcaf] mr-1">Sets</span>
                    {([1, 3, 5] as MatchSets[]).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMatchSets(n)}
                        className={`px-2.5 py-1 rounded font-mono-tabular font-semibold cursor-pointer ${
                          matchSets === n
                            ? 'bg-[#3b1a5a] text-[#f8f8f3] border border-[#c9a227]/70'
                            : 'bg-[#f7faf6]/85 dark:bg-black/40 text-[#1b3627] dark:text-[#d6e2d9] hover:bg-[#e2ece5] dark:hover:bg-black/60'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[#4a6556] dark:text-[#a8bcaf] mr-1">Speed</span>
                    {([1, 1.5, 2] as MatchSpeed[]).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setMatchSpeed(spd)}
                        className={`px-2 py-1 rounded font-mono-tabular font-semibold cursor-pointer ${
                          matchSpeed === spd
                            ? 'bg-[#3b1a5a] text-[#f8f8f3] border border-[#c9a227]/70'
                            : 'bg-[#f7faf6]/85 dark:bg-black/40 text-[#1b3627] dark:text-[#d6e2d9] hover:bg-[#e2ece5] dark:hover:bg-black/60'
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Primary Start Action */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => (mode === 'multiplayer' ? setMpOpen(true) : startMatch(mode))}
                  className="px-7 py-3 rounded font-semibold text-sm tracking-wide cursor-pointer shadow-lg transition-transform active:scale-95 bg-[#c9a227] text-[#0b2619] hover:bg-[#d8b43c] whitespace-nowrap"
                >
                  {mode === 'multiplayer' ? 'Open Court Lobby' : 'Start Automated Match'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLanguage((l) => (l === 'both' ? 'en' : l === 'en' ? 'hi' : 'both'))
                  }
                  className="px-3.5 py-3 rounded text-xs font-semibold border cursor-pointer whitespace-nowrap bg-[#f7faf6]/90 dark:bg-black/45 border-[#0b3b24]/25 dark:border-white/25 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e5efe8] dark:hover:bg-black/65"
                >
                  {language === 'both' ? 'EN + हिन्दी' : language === 'en' ? 'English' : 'हिन्दी'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    tennisAudio.unlockAudio();
                    setVoiceEnabled((v) => !v);
                  }}
                  aria-label={voiceEnabled ? 'Disable spoken commentary' : 'Enable spoken commentary'}
                  className={`px-3.5 py-3 rounded text-xs font-semibold border cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    voiceEnabled
                      ? 'bg-[#3b1a5a] border-[#c9a227]/70 text-[#f8f8f3]'
                      : 'bg-[#f7faf6]/90 dark:bg-black/45 border-[#0b3b24]/25 dark:border-white/25 text-[#0e2418] dark:text-[#f8f8f3]'
                  }`}
                >
                  {voiceEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span>{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
                </button>
              </div>
            </div>

            {/* Two Teams Named Roster Cards with Per-Team Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-xl lg:justify-self-end w-full pointer-events-auto">
              {[
                {
                  team: emeraldTeam,
                  leadIdx: emeraldLeadIdx,
                  partnerIdx: emeraldPartnerIdx,
                  tactic: nearTactic,
                  onTactic: setNearTactic,
                  diff: nearDifficulty,
                  onDiff: setNearDifficulty,
                  onSelectLead: (idx: number) => {
                    setEmeraldLeadIdx(idx);
                    setMpPlayerName(emeraldTeam.players[idx].name);
                  },
                  sideLabel: 'Near Court',
                },
                {
                  team: imperialTeam,
                  leadIdx: imperialLeadIdx,
                  partnerIdx: imperialPartnerIdx,
                  tactic: farTactic,
                  onTactic: setFarTactic,
                  diff: farDifficulty,
                  onDiff: setFarDifficulty,
                  onSelectLead: (idx: number) => setImperialLeadIdx(idx),
                  sideLabel: 'Far Court',
                },
              ].map(({ team, leadIdx, partnerIdx, tactic, onTactic, diff, onDiff, onSelectLead, sideLabel }) => (
                <section
                  key={team.id}
                  aria-label={team.name}
                  className="rounded-md border overflow-hidden shadow-lg bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-[#c9a227]/45"
                >
                  <div
                    className="flex items-center justify-between px-3.5 py-2 text-[#f8f8f3]"
                    style={{ backgroundColor: team.accentCss }}
                  >
                    <span className="font-display text-sm font-bold tracking-wide">
                      {team.name}
                    </span>
                    <span className="text-[10px] font-mono-tabular uppercase tracking-wider opacity-90">
                      {sideLabel}
                    </span>
                  </div>
                  <div className="divide-y divide-[#0b3b24]/10 dark:divide-white/10">
                    {team.players.map((p, idx) => {
                      const isLead = idx === leadIdx;
                      const isPartner = effectiveFormat === 'doubles' && idx === partnerIdx;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectLead(idx)}
                          className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            isLead
                              ? 'bg-[#c9a227]/22 dark:bg-[#c9a227]/18'
                              : isPartner
                                ? 'bg-[#0b3b24]/6 dark:bg-white/5'
                                : 'hover:bg-[#0b3b24]/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[12px] font-semibold text-[#0e2418] dark:text-[#f8f8f3] truncate">
                              {p.name}
                            </div>
                            <div className="text-[10px] text-[#456050] dark:text-[#a8beb0] truncate">
                              {p.role}
                            </div>
                          </div>
                          {(isLead || isPartner) && (
                            <span className="text-[9.5px] font-semibold shrink-0 text-[#7d5f07] dark:text-[#e7c962]">
                              {isLead ? 'Lead' : 'Partner'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {/* Per-team tactic & AI skill quick setup */}
                  <div className="p-2.5 border-t border-[#0b3b24]/12 dark:border-white/10 bg-[#eef4f0] dark:bg-black/25 space-y-1.5">
                    <div className="grid grid-cols-2 gap-1 text-[10px]">
                      {(
                        [
                          ['balanced', 'Balanced'],
                          ['serve_volley', 'Net Rush'],
                          ['baseline', 'Baseline'],
                          ['aggressive', 'Attack'],
                        ] as Array<[TeamTactic, string]>
                      ).map(([t, label]) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onTactic(t)}
                          className={`py-1 rounded font-semibold cursor-pointer ${
                            tactic === t
                              ? 'text-[#f8f8f3]'
                              : 'bg-white/80 dark:bg-white/10 text-[#1b3627] dark:text-[#d5e0d9] hover:bg-white dark:hover:bg-white/20'
                          }`}
                          style={tactic === t ? { backgroundColor: team.accentCss } : undefined}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[10px]">
                      {(['club', 'tour', 'champion'] as DifficultyLevel[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onDiff(d)}
                          className={`py-0.5 rounded font-semibold capitalize cursor-pointer ${
                            diff === d
                              ? 'bg-[#c9a227] text-[#0b2619]'
                              : 'bg-white/70 dark:bg-white/8 text-[#2c4638] dark:text-[#c7d6cc]'
                          }`}
                        >
                          {d === 'champion' ? 'Champ' : d}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              ))}
            </div>
          </div>

          {/* Flat Single-Line Status Caption */}
          <div className="text-[12px] text-[#213b2d] dark:text-[#dce7de]/90 tracking-wide">
            Automated Live Play · Click &amp; Touch Controls Only · Spoken English &amp; Hindi Commentary
          </div>
        </div>
      )}

      {/* PLAYING HUD */}
      {(phase === 'playing' || phase === 'paused') && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* Top-Center Umpire / Hawk-Eye Call Banner */}
          {bannerVisible && (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 animate-fade-in">
              <div
                className="px-5 py-1.5 rounded-sm font-display text-base font-semibold tracking-wide shadow-xl border"
                style={{
                  backgroundColor:
                    callBanner.tone === 'fault'
                      ? 'rgba(127, 29, 29, 0.94)'
                      : callBanner.tone === 'gold' || callBanner.tone === 'win'
                        ? 'rgba(59, 26, 90, 0.96)'
                        : theme === 'dark'
                          ? 'rgba(11, 38, 25, 0.94)'
                          : 'rgba(247, 250, 246, 0.96)',
                  borderColor:
                    callBanner.tone === 'fault'
                      ? '#ef4444'
                      : callBanner.tone === 'gold' || callBanner.tone === 'win'
                        ? '#c9a227'
                        : 'rgba(201,162,39,0.65)',
                  color:
                    callBanner.tone === 'neutral' && theme === 'light' ? '#0b2619' : '#f8f8f3',
                }}
              >
                {callBanner.text}
              </div>
            </div>
          )}

          {/* Top-Right Compact Utility Icon Strip (100% Mouse/Touch) */}
          <div className="fixed top-4 right-4 flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => setShowTeamControls((s) => !s)}
              aria-label={showTeamControls ? 'Hide team controls' : 'Show team controls'}
              title="Team Controls"
              className={`h-9 px-2.5 flex items-center gap-1.5 rounded border text-xs font-semibold cursor-pointer transition-colors ${
                showTeamControls
                  ? 'bg-[#3b1a5a] border-[#c9a227] text-[#f8f8f3]'
                  : 'bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Teams</span>
            </button>
            <button
              type="button"
              onClick={() => setMatchSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
              aria-label="Cycle match speed"
              title="Match Speed"
              className="h-9 px-2.5 flex items-center gap-1 rounded border text-xs font-mono-tabular font-bold cursor-pointer bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]"
            >
              <Gauge className="w-3.5 h-3.5 text-[#9c7811] dark:text-[#c9a227]" />
              <span>{matchSpeed}×</span>
            </button>
            <button
              type="button"
              onClick={() => {
                tennisAudio.unlockAudio();
                setVoiceEnabled((v) => {
                  if (v) tennisAudio.stopSpeech();
                  return !v;
                });
              }}
              aria-label={voiceEnabled ? 'Disable spoken commentary' : 'Enable spoken commentary'}
              title={voiceEnabled ? 'Commentator Voice On' : 'Commentator Voice Off'}
              className={`h-9 px-2.5 flex items-center gap-1 rounded border text-xs font-semibold cursor-pointer ${
                voiceEnabled
                  ? 'bg-[#c9a227] border-[#c9a227] text-[#0b2619]'
                  : 'bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3]'
              }`}
            >
              {voiceEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isSpeaking ? 'Speaking' : voiceEnabled ? 'Voice' : 'Off'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Day Mode' : 'Night Mode'}
              className="w-9 h-9 flex items-center justify-center rounded border cursor-pointer bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#c9a227]" />
              ) : (
                <Moon className="w-4 h-4 text-[#3b1a5a]" />
              )}
            </button>
            <button
              type="button"
              onClick={cycleCamera}
              aria-label="Switch camera view"
              title="Camera View"
              className="w-9 h-9 flex items-center justify-center rounded border cursor-pointer bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]"
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setCommentaryOpen((o) => !o)}
              aria-label="Toggle commentary panel"
              title="Commentary & AI Insights"
              className={`w-9 h-9 flex items-center justify-center rounded border cursor-pointer ${
                commentaryOpen
                  ? 'bg-[#3b1a5a] border-[#c9a227] text-[#f8f8f3]'
                  : 'bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]'
              }`}
            >
              <MessageSquareText className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              title="Audio Mute"
              className="w-9 h-9 flex items-center justify-center rounded border cursor-pointer bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]"
            >
              {muted ? <VolumeX className="w-4 h-4 opacity-70" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setPhase((p) => (p === 'paused' ? 'playing' : 'paused'))}
              aria-label={phase === 'paused' ? 'Resume match' : 'Pause match'}
              title="Pause / Resume"
              className="w-9 h-9 flex items-center justify-center rounded border cursor-pointer bg-[#f7faf6] dark:bg-[#0b2619] border-[#0b3b24]/25 dark:border-white/20 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#e7f0ea] dark:hover:bg-[#14402a]"
            >
              {phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          </div>

          {/* Independent Team Control Panels (Team Emerald Left, Team Imperial Right) */}
          {showTeamControls && mode !== 'multiplayer' && (
            <>
              <div className="fixed left-4 top-16 pointer-events-auto hidden md:block">
                <TeamControlPanel
                  teamName={emeraldTeam.name}
                  teamColor={emeraldTeam.accentCss}
                  sideLabel="Near Court"
                  activePlayersLabel={nearDisplayName}
                  difficulty={nearDifficulty}
                  tactic={nearTactic}
                  queuedShot={nearQueuedShot}
                  isServing={score.server === 'near' && !score.matchWinner}
                  onDifficultyChange={setNearDifficulty}
                  onTacticChange={setNearTactic}
                  onQueueShot={(s) => handleQueueShot('near', s)}
                  onRotatePair={() =>
                    setEmeraldLeadIdx((i) => (i + 1) % emeraldTeam.players.length)
                  }
                  onServeNow={() => handleServeNow('near')}
                />
              </div>
              {!commentaryOpen && (
                <div className="fixed right-4 top-16 pointer-events-auto hidden md:block">
                  <TeamControlPanel
                    teamName={imperialTeam.name}
                    teamColor={imperialTeam.accentCss}
                    sideLabel="Far Court"
                    activePlayersLabel={farDisplayName}
                    difficulty={farDifficulty}
                    tactic={farTactic}
                    queuedShot={farQueuedShot}
                    isServing={score.server === 'far' && !score.matchWinner}
                    onDifficultyChange={setFarDifficulty}
                    onTacticChange={setFarTactic}
                    onQueueShot={(s) => handleQueueShot('far', s)}
                    onRotatePair={() =>
                      setImperialLeadIdx((i) => (i + 1) % imperialTeam.players.length)
                    }
                    onServeNow={() => handleServeNow('far')}
                  />
                </div>
              )}
            </>
          )}

          {/* Bottom-Left Iconic Wimbledon Team Scoreboard */}
          <div className="fixed bottom-4 left-4 max-w-[92vw]">
            <ScoreboardHud
              score={score}
              nearName={nearDisplayName}
              farName={farDisplayName}
              nearTeamName={emeraldTeam.name}
              farTeamName={imperialTeam.name}
              nearTeamColor={emeraldTeam.accentCss}
              farTeamColor={imperialTeam.accentCss}
              lastSpeedKmh={lastSpeedKmh}
            />
          </div>

          {/* Bottom-Center Live Spoken Commentary Ticker */}
          <button
            type="button"
            onClick={() => {
              if (latestCommentary && !latestCommentary.error) {
                handleSpeakEntry(latestCommentary);
              }
              setCommentaryOpen(true);
            }}
            className="hidden md:flex fixed bottom-3 left-1/2 -translate-x-1/2 max-w-[390px] w-full flex-col items-start px-3.5 py-1.5 rounded border text-left pointer-events-auto cursor-pointer transition-colors bg-[#f7faf6]/95 dark:bg-[#0b2016]/94 border-[#0b3b24]/25 dark:border-white/15 hover:border-[#c9a227]"
          >
            <div className="flex items-center justify-between w-full text-[9.5px] uppercase tracking-wider font-semibold">
              <span className="flex items-center gap-1.5 text-[#8d6b09] dark:text-[#c9a227]">
                {isSpeaking && (
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#c9a227]" />
                )}
                {isSpeaking
                  ? 'Commentator Speaking'
                  : commentaryLoading
                    ? 'Updating commentary...'
                    : 'Live Commentary'}
              </span>
              <span className="text-[#4a6556] dark:text-[#a8bcaf]">
                {language === 'both' ? 'EN · हिन्दी' : language.toUpperCase()}
              </span>
            </div>
            {latestCommentary ? (
              latestCommentary.error ? (
                <span className="text-[11.5px] text-[#b91c1c] dark:text-[#fca5a5] truncate w-full">
                  {latestCommentary.error}
                </span>
              ) : (
                <span className="text-[12px] text-[#0e2418] dark:text-[#f4f7f4] truncate w-full">
                  {language === 'hi' ? latestCommentary.hi : latestCommentary.en}
                </span>
              )
            ) : (
              <span className="text-[12px] text-[#2b4637] dark:text-[#c7d6cc] truncate w-full">
                {score.lastCallText}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Commentary & AI Policy Drawer */}
      <CommentaryDrawer
        open={commentaryOpen}
        onClose={() => setCommentaryOpen(false)}
        language={language}
        onLanguageChange={setLanguage}
        voiceEnabled={voiceEnabled}
        isSpeaking={isSpeaking}
        onToggleVoice={() => {
          tennisAudio.unlockAudio();
          setVoiceEnabled((v) => {
            if (v) tennisAudio.stopSpeech();
            return !v;
          });
        }}
        onSpeakEntry={handleSpeakEntry}
        entries={commentaryEntries}
        isLoading={commentaryLoading}
        aiMemory={aiMemory}
        nearTeamLabel={emeraldTeam.name}
        farTeamLabel={imperialTeam.name}
      />

      {/* PAUSE MODAL */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0b2619]/45 dark:bg-[#05120c]/72">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            className="w-full max-w-xs rounded-md border p-6 text-center space-y-5 shadow-2xl bg-[#f7faf6] dark:bg-[#0e2d1d] border-[#0b3b24]/30 dark:border-[#c9a227]/60 text-[#0e2418] dark:text-[#f8f8f3]"
          >
            <div>
              <h2 id="pause-title" className="font-display text-2xl font-bold">
                Match Paused
              </h2>
              <p className="text-[11px] text-[#456050] dark:text-[#a8beb0] mt-1">
                {emeraldTeam.name} vs {imperialTeam.name}
              </p>
            </div>
            <p className="text-xs font-mono-tabular text-[#2a4536] dark:text-[#d9e5dd]">
              {score.lastCallText}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setPhase('playing')}
                className="w-full py-2.5 rounded font-semibold text-sm bg-[#c9a227] text-[#0b2619] hover:bg-[#d8b43c] cursor-pointer"
              >
                Resume Match
              </button>
              <button
                type="button"
                onClick={() => startMatch()}
                className="w-full py-2.5 rounded font-semibold text-sm bg-[#0b2619]/10 dark:bg-white/10 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#0b2619]/18 dark:hover:bg-white/20 cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart Match
              </button>
              <button
                type="button"
                onClick={() => {
                  handleLeaveRoom();
                  setPhase('title');
                }}
                className="w-full py-2 rounded text-xs font-medium text-[#3d5849] dark:text-[#cfe0d5] hover:opacity-80 cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / MATCH COMPLETE MODAL */}
      {phase === 'gameover' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#0b2619]/55 dark:bg-[#05120c]/80">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gameover-title"
            className="w-full max-w-md rounded-md border border-[#c9a227] overflow-hidden shadow-2xl bg-[#f7faf6] dark:bg-[#0e2d1d] text-[#0e2418] dark:text-[#f8f8f3]"
          >
            <div
              className="px-6 py-4 text-center text-[#f8f8f3]"
              style={{ backgroundColor: winnerTeam.accentCss }}
            >
              <div className="text-[10.5px] uppercase tracking-[0.2em] text-[#f4ebd0] font-semibold">
                Game, Set &amp; Match · {winnerTeam.name}
              </div>
              <h2 id="gameover-title" className="font-display text-3xl font-bold mt-1">
                {winnerPlayers} Win
              </h2>
            </div>

            <div className="p-6 space-y-5">
              {/* Set Score Summary */}
              <div className="flex items-center justify-center gap-4 font-mono-tabular text-lg font-bold text-[#8d6b09] dark:text-[#c9a227]">
                {score.setHistory.map((s, idx) => (
                  <span key={idx} className="px-3 py-1 rounded bg-[#e5efe8] dark:bg-black/30">
                    {s.near}–{s.far}
                  </span>
                ))}
              </div>

              {/* Match Statistics */}
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                {[
                  ['Points Won', `${score.stats.near.pointsWon} : ${score.stats.far.pointsWon}`],
                  ['Aces', `${score.stats.near.aces} : ${score.stats.far.aces}`],
                  ['Winners', `${score.stats.near.winners} : ${score.stats.far.winners}`],
                  ['Double Faults', `${score.stats.near.doubleFaults} : ${score.stats.far.doubleFaults}`],
                  ['Unforced Err.', `${score.stats.near.unforcedErrors} : ${score.stats.far.unforcedErrors}`],
                  ['Break Pts Won', `${score.stats.near.breakPointsWon} : ${score.stats.far.breakPointsWon}`],
                ].map(([label, val]) => (
                  <div key={label} className="p-2.5 rounded bg-[#eaf2ec] dark:bg-black/25">
                    <div className="text-[10px] text-[#456050] dark:text-[#a9bdb0] uppercase tracking-wider">
                      {label}
                    </div>
                    <div className="font-mono-tabular text-sm font-bold text-[#0e2418] dark:text-[#f8f8f3] mt-0.5">
                      {val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => startMatch()}
                  className="flex-1 py-2.5 rounded font-semibold text-sm bg-[#c9a227] text-[#0b2619] hover:bg-[#d8b43c] cursor-pointer"
                >
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleLeaveRoom();
                    setPhase('title');
                  }}
                  className="px-4 py-2.5 rounded font-semibold text-sm bg-[#0b2619]/10 dark:bg-white/10 text-[#0e2418] dark:text-[#f8f8f3] hover:bg-[#0b2619]/18 dark:hover:bg-white/20 cursor-pointer"
                >
                  Title
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multiplayer Lobby Modal */}
      <MultiplayerModal
        open={mpOpen}
        onClose={() => setMpOpen(false)}
        playerName={mpPlayerName}
        onPlayerNameChange={setMpPlayerName}
        matchSets={matchSets}
        roomCode={roomCode}
        statusText={mpStatus}
        errorText={mpError}
        opponentConnected={opponentConnected}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
      />
    </div>
  );
}
