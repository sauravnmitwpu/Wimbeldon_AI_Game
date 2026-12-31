import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  chooseAgentServe,
  chooseAgentShot,
  computeAgentMoveTarget,
  createAgentMemory,
  DIFFICULTY_PROFILES,
  updateAgentMemory,
  type AgentMemory,
} from './aiAgent';
import { tennisAudio } from './audio';
import {
  BALL,
  COURT,
  PLAYER,
  WIMBLEDON_COLORS,
  type CameraPreset,
  type DifficultyLevel,
  type GameMode,
  type MatchSets,
  type MatchSpeed,
  type PlayerSide,
  type ShotType,
  type TeamTactic,
} from './constants';
import { buildWimbledonCourt } from './courtBuilder';
import type { MultiplayerClient, MpServerEvent } from './multiplayer';
import {
  createInitialBallState,
  getServePositions,
  getServiceBoxTarget,
  isInDoublesCourt,
  isInServiceBox,
  isInSinglesCourt,
  solveShotVelocity,
  stepBallPhysics,
} from './physics';
import type { MatchFormat } from './teams';
import {
  createTennisPlayer,
  triggerPlayerSwing,
  updateTennisPlayerAnimation,
} from './playerMesh';
import {
  awardPoint,
  createMatchScore,
  getServeSide,
  oppositeSide,
  recordServeFault,
  type MatchScore,
} from './scoring';
import { createContactShadowTexture } from './textures';

export interface CommentaryTrigger {
  eventType: string;
  score: MatchScore;
  rallyLength: number;
  shotType?: ShotType;
  ballSpeedKmh?: number;
}

export interface TennisCourtViewProps {
  phase: 'title' | 'playing' | 'paused' | 'gameover';
  theme: 'light' | 'dark';
  mode: GameMode;
  matchFormat: MatchFormat;
  nearDifficulty: DifficultyLevel;
  farDifficulty: DifficultyLevel;
  nearTactic: TeamTactic;
  farTactic: TeamTactic;
  matchSpeed: MatchSpeed;
  matchSets: MatchSets;
  cameraPreset: CameraPreset;
  nearName: string;
  farName: string;
  nearLeadLabel: string;
  nearPartnerLabel: string;
  farLeadLabel: string;
  farPartnerLabel: string;
  nearTeamColor: string;
  farTeamColor: string;
  nearTeamHex: number;
  farTeamHex: number;
  localSlot: PlayerSide;
  mpClient: MultiplayerClient | null;
  matchKey: number;
  onScoreChange: (score: MatchScore) => void;
  onCallBanner: (text: string, tone: 'neutral' | 'gold' | 'fault' | 'win') => void;
  onCommentaryTrigger: (trigger: CommentaryTrigger) => void;
  onMatchEnd: (score: MatchScore) => void;
  onAiMemoryUpdate: (mem: AgentMemory) => void;
  onBallSpeedUpdate: (kmh: number) => void;
  onShotConsumed: (side: PlayerSide) => void;
  nearShotQueueRef: React.MutableRefObject<ShotType | null>;
  farShotQueueRef: React.MutableRefObject<ShotType | null>;
  forceServeRef: React.MutableRefObject<PlayerSide | null>;
}

const _camTarget = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _daySky = new THREE.Color(0xcde2f2);
const _nightSky = new THREE.Color(0x0c1828);
const _dayHemiSky = new THREE.Color(0xd9ecff);
const _nightHemiSky = new THREE.Color(0x495b80);
const _dayHemiGround = new THREE.Color(0x264b29);
const _nightHemiGround = new THREE.Color(0x102819);
const _daySun = new THREE.Color(0xfff1d6);
const _nightFlood = new THREE.Color(0xeef5ff);

export const TennisCourtView: React.FC<TennisCourtViewProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelNearRef = useRef<HTMLDivElement | null>(null);
  const labelNearPartnerRef = useRef<HTMLDivElement | null>(null);
  const labelFarRef = useRef<HTMLDivElement | null>(null);
  const labelFarPartnerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard (matches Three.js skill requirements)
    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    // Scene, Sky, Horizon Fog & Studio Environment
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde2f2);
    scene.fog = new THREE.FogExp2(0xcde2f2, 0.0082);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      260
    );
    camera.position.set(0, 8.2, 23.5);
    camera.lookAt(0, 1.0, 0);

    // Balanced London summer outdoor lighting (warm sun key + cool sky hemisphere fill + rim)
    const hemi = new THREE.HemisphereLight(0xd9ecff, 0x264b29, 0.92);
    scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xfff1d6, 2.05);
    sunKey.position.set(16, 26, 12);
    if (!isSoftwareGl) {
      sunKey.castShadow = true;
      sunKey.shadow.mapSize.set(1024, 1024);
      sunKey.shadow.camera.left = -16;
      sunKey.shadow.camera.right = 16;
      sunKey.shadow.camera.top = 22;
      sunKey.shadow.camera.bottom = -22;
      sunKey.shadow.camera.near = 2;
      sunKey.shadow.camera.far = 75;
      sunKey.shadow.bias = -0.0005;
      sunKey.shadow.normalBias = 0.02;
    }
    scene.add(sunKey);

    const rimLight = new THREE.DirectionalLight(0xbad7f2, 0.55);
    rimLight.position.set(-14, 12, -20);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const courtAssets = buildWimbledonCourt(scene, maxAniso);
    const shadowTex = createContactShadowTexture();

    // Articulated Wimbledon Players (Team Emerald near vs Team Imperial far, plus doubles partners)
    const nearRig = createTennisPlayer('near', propsRef.current.nearTeamHex, 0xc98f63, 0x1d1612, shadowTex);
    const farRig = createTennisPlayer('far', propsRef.current.farTeamHex, 0xe4b896, 0x2d2119, shadowTex);
    const nearPartnerRig = createTennisPlayer('near', propsRef.current.nearTeamHex, 0xe6be9a, 0x4b2f1c, shadowTex);
    const farPartnerRig = createTennisPlayer('far', propsRef.current.farTeamHex, 0xdcb08a, 0x171412, shadowTex);
    scene.add(nearRig.root, farRig.root, nearPartnerRig.root, farPartnerRig.root);

    // Tennis Ball & Dynamic Shadow Disc
    const ballMat = new THREE.MeshStandardMaterial({
      color: WIMBLEDON_COLORS.ballYellow,
      emissive: 0x384200,
      emissiveIntensity: 0.25,
      roughness: 0.72,
      metalness: 0.02,
    });
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL.radius * 2.05, 16, 14), // Slightly enhanced broadcast readability
      ballMat
    );
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 16),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.022;
    scene.add(ballShadow);

    // Pooled Trail Buffer (zero-GC)
    const trailLen = 22;
    const trailPositions = new Float32Array(trailLen * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xe6ff47,
      transparent: true,
      opacity: 0.62,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine);

    // Serve Target Ring on Grass
    const targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 28),
      new THREE.MeshBasicMaterial({
        color: 0xc9a227,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    targetRing.rotation.x = -Math.PI / 2;
    targetRing.position.y = 0.028;
    scene.add(targetRing);

    // Bounce Call Footprint Ring (Hawk-Eye IN/OUT mark)
    const bounceRingMat = new THREE.MeshBasicMaterial({
      color: 0x39d353,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const bounceRing = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.22, 24), bounceRingMat);
    bounceRing.rotation.x = -Math.PI / 2;
    bounceRing.position.y = 0.032;
    scene.add(bounceRing);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // ---- Simulation State (decoupled from React) ----
    let score = createMatchScore(propsRef.current.matchSets, 'near');
    let ball = createInitialBallState();
    let nearPos = { x: 1.35, z: PLAYER.nearDefaultZ };
    let farPos = { x: -1.35, z: PLAYER.farDefaultZ };
    let nearPartnerPos = { x: -2.4, z: 4.9 };
    let farPartnerPos = { x: 2.4, z: -4.9 };
    let nearVel = { x: 0, z: 0 };
    let farVel = { x: 0, z: 0 };
    let nearPartnerVel = { x: 0, z: 0 };
    let farPartnerVel = { x: 0, z: 0 };
    let agentMemoryNear = createAgentMemory();
    let agentMemoryFar = createAgentMemory();
    let rallyCount = 0;
    let pointPhase: 'serve_wait' | 'rally' | 'point_pause' = 'serve_wait';
    let pointPauseTimer = 0;
    let aiServeDelay = 0.9;
    let serveAimOffset = 0;
    let hitstopTimer = 0;
    let trauma = 0;
    let bounceRingAlpha = 0;
    let lastMatchKey = propsRef.current.matchKey;
    let lastSentMpTs = 0;
    let swingCooldownNear = 0;
    let swingCooldownFar = 0;
    let lastBallSpeedKmh = 0;

    const resetTrail = (x: number, y: number, z: number) => {
      for (let i = 0; i < trailLen; i++) {
        trailPositions[i * 3] = x;
        trailPositions[i * 3 + 1] = y;
        trailPositions[i * 3 + 2] = z;
      }
      trailGeo.attributes.position.needsUpdate = true;
    };

    const pushTrail = (x: number, y: number, z: number) => {
      for (let i = trailLen - 1; i > 0; i--) {
        trailPositions[i * 3] = trailPositions[(i - 1) * 3];
        trailPositions[i * 3 + 1] = trailPositions[(i - 1) * 3 + 1];
        trailPositions[i * 3 + 2] = trailPositions[(i - 1) * 3 + 2];
      }
      trailPositions[0] = x;
      trailPositions[1] = y;
      trailPositions[2] = z;
      trailGeo.attributes.position.needsUpdate = true;
    };

    const positionForNextServe = () => {
      const serveSide = getServeSide(score);
      const { serverPos, receiverPos } = getServePositions(score.server, serveSide);
      if (score.server === 'near') {
        nearPos = { ...serverPos };
        farPos = { ...receiverPos };
      } else {
        farPos = { ...serverPos };
        nearPos = { ...receiverPos };
      }
      nearVel = { x: 0, z: 0 };
      farVel = { x: 0, z: 0 };
      serveAimOffset = 0;
      rallyCount = 0;
      ball = createInitialBallState();
      ball.active = false;
      ball.serveTargetSide = serveSide;
      const handX = score.server === 'near' ? nearPos.x - 0.35 : farPos.x + 0.35;
      const handZ = score.server === 'near' ? nearPos.z - 0.45 : farPos.z + 0.45;
      ball.pos = { x: handX, y: 1.08, z: handZ };
      resetTrail(handX, 1.08, handZ);
      pointPhase = 'serve_wait';
      aiServeDelay = 0.65;
    };

    const resetMatch = () => {
      score = createMatchScore(propsRef.current.matchSets, 'near');
      agentMemoryNear = createAgentMemory();
      agentMemoryFar = createAgentMemory();
      bounceRingAlpha = 0;
      bounceRingMat.opacity = 0;
      positionForNextServe();
      propsRef.current.onScoreChange(score);
      propsRef.current.onCallBanner('Love all. Play!', 'neutral');
      propsRef.current.onAiMemoryUpdate(agentMemoryFar);
    };

    const showBounceRing = (x: number, z: number, isIn: boolean) => {
      bounceRing.position.set(x, 0.032, z);
      bounceRingMat.color.setHex(isIn ? 0x39d353 : 0xef4444);
      bounceRingAlpha = 1.0;
    };

    const emitPointEnd = (
      winner: PlayerSide,
      banner: string,
      eventType: string,
      tone: 'neutral' | 'gold' | 'fault' | 'win',
      opts?: { isAce?: boolean; isDoubleFault?: boolean; isWinner?: boolean; unforcedError?: boolean }
    ) => {
      if (pointPhase === 'point_pause') return;
      pointPhase = 'point_pause';
      pointPauseTimer = 1.45;
      ball.active = false;

      // Update AI contextual learning memory
      agentMemoryFar = updateAgentMemory(agentMemoryFar, winner === 'far', nearPos.x);
      agentMemoryNear = updateAgentMemory(agentMemoryNear, winner === 'near', farPos.x);
      propsRef.current.onAiMemoryUpdate(agentMemoryFar);

      const { score: nextScore, events } = awardPoint(score, winner, {
        isAce: opts?.isAce,
        isDoubleFault: opts?.isDoubleFault,
        isWinner: opts?.isWinner,
        isUnforcedError: opts?.unforcedError,
        nearName: propsRef.current.nearName,
        farName: propsRef.current.farName,
      });
      score = nextScore;
      propsRef.current.onScoreChange(score);

      let displayBanner = banner;
      if (events.matchWonBy) {
        const wName = events.matchWonBy === 'near' ? propsRef.current.nearName : propsRef.current.farName;
        displayBanner = `Game, Set & Match · ${wName}`;
        tennisAudio.playUmpireChime(true);
        tennisAudio.playCrowdApplause(true);
      } else if (events.setWonBy) {
        displayBanner = `Set · ${score.lastCallText}`;
        tennisAudio.playUmpireChime(false);
        tennisAudio.playCrowdApplause(true);
      } else if (events.gameWonBy) {
        displayBanner = `Game · ${score.lastCallText}`;
        tennisAudio.playUmpireChime(false);
        tennisAudio.playCrowdApplause(true);
      } else if (events.isMatchPoint) {
        displayBanner = `${banner} · Match Point`;
        tennisAudio.playCrowdApplause(false);
      } else if (events.isSetPoint) {
        displayBanner = `${banner} · Set Point`;
        tennisAudio.playCrowdApplause(false);
      } else if (events.isBreakPoint) {
        displayBanner = `${banner} · Break Point`;
        tennisAudio.playCrowdApplause(false);
      } else if (opts?.isAce || opts?.isWinner) {
        tennisAudio.playCrowdApplause(true);
      } else {
        tennisAudio.playCrowdApplause(false);
      }

      propsRef.current.onCallBanner(displayBanner, events.matchWonBy ? 'win' : tone);
      propsRef.current.onCommentaryTrigger({
        eventType: events.matchWonBy
          ? 'championship_point'
          : events.isTiebreakStart
            ? 'tiebreak_start'
            : events.gameWonBy
              ? 'game_won'
              : events.isDeuce
                ? 'deuce'
                : eventType,
        score,
        rallyLength: rallyCount,
        shotType: ball.lastShotType ?? undefined,
        ballSpeedKmh: lastBallSpeedKmh,
      });

      if (events.matchWonBy) {
        setTimeout(() => {
          propsRef.current.onMatchEnd(score);
        }, 700);
      }

      // Broadcast point award in real-time multiplayer if local hit caused it
      if (propsRef.current.mode === 'multiplayer' && propsRef.current.mpClient) {
        propsRef.current.mpClient.send({
          type: 'point_awarded',
          winner,
          reason: displayBanner,
          isAce: opts?.isAce,
          isDoubleFault: opts?.isDoubleFault,
          isWinner: opts?.isWinner,
        });
      }
    };

    const executeServe = (
      server: PlayerSide,
      target: { x: number; y: number; z: number },
      power = 1.0,
      sideSpin = 0,
      broadcastMp = true
    ) => {
      const sPos = server === 'near' ? nearPos : farPos;
      const start = { x: sPos.x + (server === 'near' ? 0.15 : -0.15), y: 2.48, z: sPos.z };
      const { vel, spin } = solveShotVelocity(start, target, 'serve', power, sideSpin);

      ball.pos = { ...start };
      ball.vel = { ...vel };
      ball.spin = { ...spin };
      ball.bouncesInCourt = 0;
      ball.lastHitter = server;
      ball.lastShotType = 'serve';
      ball.touchedNetThisFlight = false;
      ball.isServe = true;
      ball.serveTargetSide = getServeSide(score);
      ball.active = true;
      ball.lastBouncePos = null;
      rallyCount = 1;
      pointPhase = 'rally';
      lastBallSpeedKmh = Math.hypot(vel.x, vel.y, vel.z) * 3.6;
      propsRef.current.onBallSpeedUpdate(Math.round(lastBallSpeedKmh));

      triggerPlayerSwing(server === 'near' ? nearRig : farRig, 'serve', 1);
      tennisAudio.playRacketHit('serve', 1.15);
      trauma = Math.min(0.45, trauma + 0.16);
      hitstopTimer = 0.03;
      resetTrail(start.x, start.y, start.z);

      if (server === 'near') swingCooldownNear = 0.45;
      else swingCooldownFar = 0.45;

      if (broadcastMp && propsRef.current.mode === 'multiplayer' && propsRef.current.mpClient) {
        propsRef.current.mpClient.send({
          type: 'ball_hit',
          pos: ball.pos,
          vel: ball.vel,
          spin: ball.spin,
          shotType: 'serve',
          isServe: true,
          serveTargetSide: ball.serveTargetSide,
        });
      }
    };

    const executeGroundstroke = (
      hitter: PlayerSide,
      shotType: ShotType,
      target: { x: number; y: number; z: number },
      power = 1.0,
      sideSpin = 0,
      broadcastMp = true
    ) => {
      const hPos = hitter === 'near' ? nearPos : farPos;
      const start = {
        x: ball.pos.x,
        y: Math.max(0.55, Math.min(2.15, ball.pos.y)),
        z: ball.pos.z,
      };
      const { vel, spin } = solveShotVelocity(start, target, shotType, power, sideSpin);

      ball.vel = { ...vel };
      ball.spin = { ...spin };
      ball.bouncesInCourt = 0;
      ball.lastHitter = hitter;
      ball.lastShotType = shotType;
      ball.touchedNetThisFlight = false;
      ball.isServe = false;
      ball.active = true;
      rallyCount += 1;
      lastBallSpeedKmh = Math.hypot(vel.x, vel.y, vel.z) * 3.6;
      propsRef.current.onBallSpeedUpdate(Math.round(lastBallSpeedKmh));

      const forehandSide: 1 | -1 =
        hitter === 'near'
          ? ball.pos.x >= hPos.x
            ? 1
            : -1
          : ball.pos.x <= hPos.x
            ? 1
            : -1;
      triggerPlayerSwing(hitter === 'near' ? nearRig : farRig, shotType, forehandSide);
      tennisAudio.playRacketHit(shotType, shotType === 'flat' ? 1.15 : 0.95);
      if (shotType === 'flat') {
        trauma = Math.min(0.45, trauma + 0.14);
        hitstopTimer = 0.028;
      }

      if (hitter === 'near') swingCooldownNear = 0.36;
      else swingCooldownFar = 0.36;

      if (broadcastMp && propsRef.current.mode === 'multiplayer' && propsRef.current.mpClient) {
        propsRef.current.mpClient.send({
          type: 'ball_hit',
          pos: ball.pos,
          vel: ball.vel,
          spin: ball.spin,
          shotType,
          isServe: false,
        });
      }
    };

    // Multiplayer incoming event listener
    let unsubMp: (() => void) | null = null;
    if (propsRef.current.mpClient) {
      unsubMp = propsRef.current.mpClient.onEvent((ev: MpServerEvent) => {
        if (ev.type === 'player_state') {
          if (ev.senderSlot === 'far') {
            farPos.x = ev.x;
            farPos.z = ev.z;
          } else {
            nearPos.x = ev.x;
            nearPos.z = ev.z;
          }
        } else if (ev.type === 'ball_hit') {
          ball.pos = { ...ev.pos };
          ball.vel = { ...ev.vel };
          ball.spin = { ...ev.spin };
          ball.bouncesInCourt = 0;
          ball.lastHitter = ev.senderSlot;
          ball.lastShotType = ev.shotType;
          ball.touchedNetThisFlight = false;
          ball.isServe = ev.isServe;
          if (ev.serveTargetSide) ball.serveTargetSide = ev.serveTargetSide;
          ball.active = true;
          pointPhase = 'rally';
          rallyCount += 1;
          triggerPlayerSwing(ev.senderSlot === 'near' ? nearRig : farRig, ev.shotType, 1);
          tennisAudio.playRacketHit(ev.shotType, 1.0);
        } else if (ev.type === 'point_awarded') {
          if (pointPhase !== 'point_pause') {
            pointPhase = 'point_pause';
            pointPauseTimer = 1.45;
            ball.active = false;
            const res = awardPoint(score, ev.winner, {
              isAce: ev.isAce,
              isDoubleFault: ev.isDoubleFault,
              isWinner: ev.isWinner,
              nearName: propsRef.current.nearName,
              farName: propsRef.current.farName,
            });
            score = res.score;
            propsRef.current.onScoreChange(score);
            propsRef.current.onCallBanner(ev.reason, 'neutral');
          }
        } else if (ev.type === 'rematch') {
          resetMatch();
        }
      });
    }

    // Initialize starting match state
    resetMatch();

    // ResizeObserver for crisp container fitting
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // ---- Main Animation Loop ----
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let titleOrbitAngle = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      const cur = propsRef.current;

      // Reset match when parent increments matchKey
      if (cur.matchKey !== lastMatchKey) {
        lastMatchKey = cur.matchKey;
        resetMatch();
      }

      // Smooth Day (Light) / Floodlit Night (Dark) Centre Court atmosphere transition
      const isDark = cur.theme === 'dark';
      const skyBg = scene.background as THREE.Color;
      skyBg.lerp(isDark ? _nightSky : _daySky, Math.min(1, dt * 6));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(skyBg);
        scene.fog.density = THREE.MathUtils.damp(scene.fog.density, isDark ? 0.0115 : 0.0082, 6, dt);
      }
      hemi.color.lerp(isDark ? _nightHemiSky : _dayHemiSky, Math.min(1, dt * 6));
      hemi.groundColor.lerp(isDark ? _nightHemiGround : _dayHemiGround, Math.min(1, dt * 6));
      hemi.intensity = THREE.MathUtils.damp(hemi.intensity, isDark ? 0.56 : 0.92, 6, dt);
      sunKey.color.lerp(isDark ? _nightFlood : _daySun, Math.min(1, dt * 6));
      sunKey.intensity = THREE.MathUtils.damp(sunKey.intensity, isDark ? 1.55 : 2.05, 6, dt);
      rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, isDark ? 1.05 : 0.55, 6, dt);
      ballMat.emissiveIntensity = THREE.MathUtils.damp(ballMat.emissiveIntensity, isDark ? 0.62 : 0.25, 6, dt);
      renderer.toneMappingExposure = THREE.MathUtils.damp(renderer.toneMappingExposure, isDark ? 1.04 : 1.08, 6, dt);

      const isDoubles = cur.matchFormat === 'doubles' && cur.mode !== 'multiplayer';
      nearPartnerRig.root.visible = isDoubles;
      farPartnerRig.root.visible = isDoubles;

      // Helper to project floating player nameplate above head in screen space (zero React setState)
      const updateLabel = (
        el: HTMLDivElement | null,
        wx: number,
        wy: number,
        wz: number,
        visible: boolean
      ) => {
        if (!el) return;
        if (!visible) {
          el.style.opacity = '0';
          return;
        }
        _projVec.set(wx, wy, wz).project(camera);
        if (_projVec.z < -1 || _projVec.z > 1) {
          el.style.opacity = '0';
          return;
        }
        const cw = container.clientWidth || window.innerWidth;
        const ch = container.clientHeight || window.innerHeight;
        const sx = (_projVec.x * 0.5 + 0.5) * cw;
        const sy = (-_projVec.y * 0.5 + 0.5) * ch;
        el.style.opacity = '1';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      };

      // Fade Hawk-Eye bounce ring
      if (bounceRingAlpha > 0) {
        bounceRingAlpha = Math.max(0, bounceRingAlpha - dt * 0.65);
        bounceRingMat.opacity = bounceRingAlpha * 0.85;
        const sc = 1 + (1 - bounceRingAlpha) * 0.9;
        bounceRing.scale.set(sc, sc, 1);
      }

      trauma = Math.max(0, trauma - dt * 1.9);

      if (cur.phase === 'title') {
        // Live Centre Court camera flyover on Title screen
        titleOrbitAngle += dt * 0.14;
        camera.position.set(
          Math.sin(titleOrbitAngle) * 14.5,
          7.6 + Math.sin(elapsed * 0.35) * 0.8,
          Math.cos(titleOrbitAngle * 0.6) * 19.5 + 4
        );
        camera.lookAt(0, 1.3, -1.5);
        targetRing.visible = false;
        nearRig.root.position.set(nearPos.x, 0, nearPos.z);
        farRig.root.position.set(farPos.x, 0, farPos.z);
        nearPartnerRig.root.position.set(-2.5, 0, 5.2);
        farPartnerRig.root.position.set(2.5, 0, -5.2);
        updateTennisPlayerAnimation(nearRig, 0, dt, elapsed, true);
        updateTennisPlayerAnimation(farRig, 0, dt, elapsed, false);
        updateTennisPlayerAnimation(nearPartnerRig, 0, dt, elapsed, false);
        updateTennisPlayerAnimation(farPartnerRig, 0, dt, elapsed, false);
        ballMesh.position.set(ball.pos.x, ball.pos.y, ball.pos.z);
        ballShadow.position.set(ball.pos.x, 0.022, ball.pos.z);
        updateLabel(labelNearRef.current, 0, 0, 0, false);
        updateLabel(labelNearPartnerRef.current, 0, 0, 0, false);
        updateLabel(labelFarRef.current, 0, 0, 0, false);
        updateLabel(labelFarPartnerRef.current, 0, 0, 0, false);
      } else if (cur.phase === 'playing') {
        const speedDt = dt * cur.matchSpeed;

        // Hitstop freezes physics briefly while keeping animations & shake alive
        let simDt = speedDt;
        if (hitstopTimer > 0) {
          hitstopTimer = Math.max(0, hitstopTimer - dt);
          simDt = 0;
        }

        swingCooldownNear = Math.max(0, swingCooldownNear - speedDt);
        swingCooldownFar = Math.max(0, swingCooldownFar - speedDt);

        const isLocalNear = cur.mode !== 'multiplayer' || cur.localSlot === 'near';

        if (pointPhase === 'point_pause') {
          pointPauseTimer -= speedDt;
          if (pointPauseTimer <= 0 && !score.matchWinner) {
            positionForNextServe();
          }
          targetRing.visible = false;
        } else if (pointPhase === 'serve_wait') {
          const serveSide = getServeSide(score);
          const serverDifficulty =
            score.server === 'near' ? cur.nearDifficulty : cur.farDifficulty;
          const serverTactic = score.server === 'near' ? cur.nearTactic : cur.farTactic;

          const forcedServer = cur.forceServeRef.current;
          const forceNow = forcedServer === score.server;
          if (forcedServer) cur.forceServeRef.current = null;

          // Subtle ball bounce anticipation while preparing automated serve
          const serverX = score.server === 'near' ? nearPos.x : farPos.x;
          ball.pos.x = serverX + (score.server === 'near' ? -0.35 : 0.35);
          ball.pos.y = 1.08 + Math.sin(elapsed * 5.2) * 0.05;
          ball.pos.z = score.server === 'near' ? nearPos.z - 0.45 : farPos.z + 0.45;
          targetRing.visible = true;
          const previewTarget = getServiceBoxTarget(score.server, serveSide, 0);
          targetRing.position.set(previewTarget.x, 0.032, previewTarget.z);
          targetRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.07);

          aiServeDelay -= speedDt;
          const canServe =
            cur.mode !== 'multiplayer' || (score.server === 'near' && isLocalNear) || (score.server === 'far' && !isLocalNear);

          if ((aiServeDelay <= 0 || forceNow) && canServe) {
            targetRing.visible = false;
            const servePlan = chooseAgentServe(
              score.server,
              serveSide,
              serverDifficulty,
              score.serveFaults > 0,
              Math.random,
              serverTactic
            );
            executeServe(score.server, servePlan.target, servePlan.power, servePlan.sideSpin);
          }
        } else if (pointPhase === 'rally') {
          targetRing.visible = false;

          // ---- Automated Team AI Movement ----
          const movePlayerAI = (
            pos: { x: number; z: number },
            vel: { x: number; z: number },
            side: PlayerSide,
            oppPos: { x: number; z: number },
            mem: AgentMemory,
            diff: DifficultyLevel,
            tactic: TeamTactic
          ) => {
            const target = computeAgentMoveTarget(
              ball,
              side,
              { x: oppPos.x, y: 0, z: oppPos.z },
              diff,
              mem,
              tactic
            );
            const prof = DIFFICULTY_PROFILES[diff];
            const dx = target.x - pos.x;
            const dz = target.z - pos.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.12) {
              const spd = Math.min(prof.moveSpeed, dist * 5.2);
              vel.x = THREE.MathUtils.damp(vel.x, (dx / dist) * spd, 12, speedDt);
              vel.z = THREE.MathUtils.damp(vel.z, (dz / dist) * spd, 12, speedDt);
            } else {
              vel.x = THREE.MathUtils.damp(vel.x, 0, 12, speedDt);
              vel.z = THREE.MathUtils.damp(vel.z, 0, 12, speedDt);
            }
            pos.x = Math.max(-PLAYER.boundX, Math.min(PLAYER.boundX, pos.x + vel.x * speedDt));
            const nextZ = pos.z + vel.z * speedDt;
            pos.z =
              side === 'near'
                ? Math.max(PLAYER.boundZMin, Math.min(PLAYER.boundZMax, nextZ))
                : Math.max(-PLAYER.boundZMax, Math.min(-PLAYER.boundZMin, nextZ));
          };

          if (cur.mode !== 'multiplayer' || isLocalNear) {
            movePlayerAI(
              nearPos,
              nearVel,
              'near',
              farPos,
              agentMemoryNear,
              cur.nearDifficulty,
              cur.nearTactic
            );
          }

          if (cur.mode !== 'multiplayer' || !isLocalNear) {
            movePlayerAI(
              farPos,
              farVel,
              'far',
              nearPos,
              agentMemoryFar,
              cur.farDifficulty,
              cur.farTactic
            );
          }

          // ---- Physics Substeps ----
          const substeps = 4;
          const subDt = simDt / substeps;
          for (let s = 0; s < substeps && pointPhase === 'rally'; s++) {
            const ev = stepBallPhysics(ball, subDt);

            if (ev.hitNet) {
              tennisAudio.playNetHit();
              if (!ev.netCordClip && ball.lastHitter) {
                if (ball.isServe) {
                  // Serve fault
                  const fRes = recordServeFault(score);
                  if (fRes.isDoubleFault) {
                    emitPointEnd(oppositeSide(ball.lastHitter), 'Double Fault', 'double_fault', 'fault', {
                      isDoubleFault: true,
                    });
                  } else {
                    score = fRes.score;
                    propsRef.current.onScoreChange(score);
                    propsRef.current.onCallBanner('Fault · Net', 'fault');
                    pointPhase = 'point_pause';
                    pointPauseTimer = 0.95;
                    ball.active = false;
                  }
                } else {
                  emitPointEnd(oppositeSide(ball.lastHitter), 'Net', 'unforced_error', 'fault', {
                    unforcedError: true,
                  });
                }
              }
            }

            if (ev.bounced && ev.bouncePos && ball.lastHitter) {
              tennisAudio.playBounce(Math.min(1, Math.hypot(ball.vel.x, ball.vel.y) / 14));
              const targetHalf = oppositeSide(ball.lastHitter);

              if (ball.bouncesInCourt === 1) {
                if (ball.isServe) {
                  const inBox = isInServiceBox(ev.bouncePos, targetHalf, ball.serveTargetSide);
                  showBounceRing(ev.bouncePos.x, ev.bouncePos.z, inBox);

                  if (ball.touchedNetThisFlight && inBox) {
                    propsRef.current.onCallBanner('Let · Replay Serve', 'neutral');
                    pointPhase = 'point_pause';
                    pointPauseTimer = 0.85;
                    ball.active = false;
                  } else if (!inBox) {
                    const fRes = recordServeFault(score);
                    if (fRes.isDoubleFault) {
                      emitPointEnd(targetHalf, 'Double Fault', 'double_fault', 'fault', {
                        isDoubleFault: true,
                      });
                    } else {
                      score = fRes.score;
                      propsRef.current.onScoreChange(score);
                      propsRef.current.onCallBanner('Fault · Second Serve', 'fault');
                      pointPhase = 'point_pause';
                      pointPauseTimer = 0.95;
                      ball.active = false;
                    }
                  }
                } else {
                  const inCourt = isDoubles
                    ? isInDoublesCourt(ev.bouncePos, targetHalf)
                    : isInSinglesCourt(ev.bouncePos, targetHalf);
                  showBounceRing(ev.bouncePos.x, ev.bouncePos.z, inCourt);
                  if (!inCourt) {
                    emitPointEnd(targetHalf, 'Out', 'unforced_error', 'fault', {
                      unforcedError: true,
                    });
                  }
                }
              } else if (ball.bouncesInCourt >= 2) {
                const isAce = ball.isServe && rallyCount === 1;
                emitPointEnd(
                  ball.lastHitter,
                  isAce ? 'Ace!' : 'Winner!',
                  isAce ? 'ace' : 'winner',
                  'gold',
                  { isAce, isWinner: !isAce }
                );
              }
            }

            if (ev.outOfBounds && ball.lastHitter) {
              if (ball.bouncesInCourt === 0) {
                if (ball.isServe) {
                  const fRes = recordServeFault(score);
                  if (fRes.isDoubleFault) {
                    emitPointEnd(oppositeSide(ball.lastHitter), 'Double Fault', 'double_fault', 'fault', {
                      isDoubleFault: true,
                    });
                  } else {
                    score = fRes.score;
                    propsRef.current.onScoreChange(score);
                    propsRef.current.onCallBanner('Fault · Long', 'fault');
                    pointPhase = 'point_pause';
                    pointPauseTimer = 0.95;
                    ball.active = false;
                  }
                } else {
                  emitPointEnd(oppositeSide(ball.lastHitter), 'Out', 'unforced_error', 'fault', {
                    unforcedError: true,
                  });
                }
              } else {
                const isAce = ball.isServe && rallyCount === 1;
                emitPointEnd(ball.lastHitter, isAce ? 'Ace!' : 'Winner!', isAce ? 'ace' : 'winner', 'gold', {
                  isAce,
                  isWinner: !isAce,
                });
              }
            }
          }

          // ---- Automated Team AI Strike Checks (honors each team's queued coach shot!) ----
          const checkAiStrike = (
            side: PlayerSide,
            pos: { x: number; z: number },
            oppPos: { x: number; z: number },
            mem: AgentMemory,
            cd: number,
            diff: DifficultyLevel,
            tactic: TeamTactic,
            queueRef: React.MutableRefObject<ShotType | null>
          ) => {
            if (cd > 0 || !ball.active || ball.lastHitter === side) return;
            const isIncoming = (side === 'far' && ball.vel.z < 0) || (side === 'near' && ball.vel.z > 0);
            if (!isIncoming) return;
            const d = Math.hypot(ball.pos.x - pos.x, ball.pos.z - pos.z);
            const okHeight = ball.pos.y >= 0.08 && ball.pos.y <= 2.45;
            if (d <= PLAYER.reachRadius && okHeight && (ball.bouncesInCourt >= 1 || Math.abs(pos.z) < 4.5)) {
              const forced = queueRef.current;
              const decision = chooseAgentShot(
                { x: pos.x, y: 0, z: pos.z },
                { x: oppPos.x, y: 0, z: oppPos.z },
                side,
                diff,
                mem,
                Math.random,
                tactic,
                forced
              );
              if (forced) {
                queueRef.current = null;
                cur.onShotConsumed(side);
              }
              mem.lastChosenShot = decision.policyKey;
              executeGroundstroke(side, decision.shotType, decision.target, decision.power, decision.sideSpin);
            }
          };

          if (cur.mode !== 'multiplayer' || isLocalNear) {
            checkAiStrike(
              'near',
              nearPos,
              farPos,
              agentMemoryNear,
              swingCooldownNear,
              cur.nearDifficulty,
              cur.nearTactic,
              cur.nearShotQueueRef
            );
          }

          if (cur.mode !== 'multiplayer' || !isLocalNear) {
            checkAiStrike(
              'far',
              farPos,
              nearPos,
              agentMemoryFar,
              swingCooldownFar,
              cur.farDifficulty,
              cur.farTactic,
              cur.farShotQueueRef
            );
          }
        }

        // Send throttled player state in Multiplayer (~20Hz)
        if (cur.mode === 'multiplayer' && cur.mpClient && now - lastSentMpTs > 50) {
          lastSentMpTs = now;
          const p = isLocalNear ? nearPos : farPos;
          cur.mpClient.send({ type: 'player_state', x: p.x, z: p.z });
        }

        // Update doubles partner positioning & subtle net volley animation
        if (isDoubles) {
          const nTargetX = -Math.sign(nearPos.x || 1) * 2.55 + Math.sin(elapsed * 0.8) * 0.25;
          const nTargetZ =
            pointPhase === 'serve_wait'
              ? 4.4
              : Math.max(2.6, Math.min(6.4, (cur.nearTactic === 'serve_volley' ? 3.2 : 4.3) + ball.pos.z * 0.08));
          nearPartnerVel.x = THREE.MathUtils.damp(nearPartnerVel.x, (nTargetX - nearPartnerPos.x) * 3.8, 8, speedDt);
          nearPartnerVel.z = THREE.MathUtils.damp(nearPartnerVel.z, (nTargetZ - nearPartnerPos.z) * 3.8, 8, speedDt);
          nearPartnerPos.x += nearPartnerVel.x * speedDt;
          nearPartnerPos.z += nearPartnerVel.z * speedDt;

          const fTargetX = -Math.sign(farPos.x || -1) * 2.55 + Math.cos(elapsed * 0.8) * 0.25;
          const fTargetZ =
            pointPhase === 'serve_wait'
              ? -4.4
              : Math.min(-2.6, Math.max(-6.4, (cur.farTactic === 'serve_volley' ? -3.2 : -4.3) + ball.pos.z * 0.08));
          farPartnerVel.x = THREE.MathUtils.damp(farPartnerVel.x, (fTargetX - farPartnerPos.x) * 3.8, 8, speedDt);
          farPartnerVel.z = THREE.MathUtils.damp(farPartnerVel.z, (fTargetZ - farPartnerPos.z) * 3.8, 8, speedDt);
          farPartnerPos.x += farPartnerVel.x * speedDt;
          farPartnerPos.z += farPartnerVel.z * speedDt;

          // Allow doubles net partner to poach volley close balls (honoring queued shot)
          if (pointPhase === 'rally' && ball.active && ball.pos.y < 2.2) {
            if (swingCooldownNear <= 0 && ball.lastHitter === 'far' && ball.vel.z > 0 && Math.hypot(ball.pos.x - nearPartnerPos.x, ball.pos.z - nearPartnerPos.z) < 1.35) {
              const forced = cur.nearShotQueueRef.current;
              const decision = chooseAgentShot(
                { x: nearPartnerPos.x, y: 0, z: nearPartnerPos.z },
                { x: farPos.x, y: 0, z: farPos.z },
                'near',
                cur.nearDifficulty,
                agentMemoryNear,
                Math.random,
                cur.nearTactic,
                forced ?? 'slice'
              );
              if (forced) {
                cur.nearShotQueueRef.current = null;
                cur.onShotConsumed('near');
              }
              executeGroundstroke('near', decision.shotType, decision.target, 0.96, 0.2);
              triggerPlayerSwing(nearPartnerRig, decision.shotType, 1);
            }
            if (swingCooldownFar <= 0 && ball.lastHitter === 'near' && ball.vel.z < 0 && Math.hypot(ball.pos.x - farPartnerPos.x, ball.pos.z - farPartnerPos.z) < 1.35) {
              const forced = cur.farShotQueueRef.current;
              const decision = chooseAgentShot(
                { x: farPartnerPos.x, y: 0, z: farPartnerPos.z },
                { x: nearPos.x, y: 0, z: nearPos.z },
                'far',
                cur.farDifficulty,
                agentMemoryFar,
                Math.random,
                cur.farTactic,
                forced ?? 'slice'
              );
              if (forced) {
                cur.farShotQueueRef.current = null;
                cur.onShotConsumed('far');
              }
              executeGroundstroke('far', decision.shotType, decision.target, 0.96, -0.2);
              triggerPlayerSwing(farPartnerRig, decision.shotType, 1);
            }
          }
        }

        // Update 3D Rigs & Ball
        nearRig.root.position.set(nearPos.x, 0, nearPos.z);
        farRig.root.position.set(farPos.x, 0, farPos.z);
        nearPartnerRig.root.position.set(nearPartnerPos.x, 0, nearPartnerPos.z);
        farPartnerRig.root.position.set(farPartnerPos.x, 0, farPartnerPos.z);
        updateTennisPlayerAnimation(
          nearRig,
          Math.hypot(nearVel.x, nearVel.z),
          dt,
          elapsed,
          pointPhase === 'serve_wait' && score.server === 'near'
        );
        updateTennisPlayerAnimation(
          farRig,
          Math.hypot(farVel.x, farVel.z),
          dt,
          elapsed,
          pointPhase === 'serve_wait' && score.server === 'far'
        );
        if (isDoubles) {
          updateTennisPlayerAnimation(nearPartnerRig, Math.hypot(nearPartnerVel.x, nearPartnerVel.z), dt, elapsed, false);
          updateTennisPlayerAnimation(farPartnerRig, Math.hypot(farPartnerVel.x, farPartnerVel.z), dt, elapsed, false);
        }

        // Update projected player nameplates above heads
        updateLabel(labelNearRef.current, nearPos.x, 2.22, nearPos.z, true);
        updateLabel(labelFarRef.current, farPos.x, 2.22, farPos.z, true);
        updateLabel(labelNearPartnerRef.current, nearPartnerPos.x, 2.22, nearPartnerPos.z, isDoubles);
        updateLabel(labelFarPartnerRef.current, farPartnerPos.x, 2.22, farPartnerPos.z, isDoubles);

        ballMesh.position.set(ball.pos.x, Math.max(BALL.radius, ball.pos.y), ball.pos.z);
        ballShadow.position.set(ball.pos.x, 0.022, ball.pos.z);
        const hScale = Math.max(0.4, 1 - ball.pos.y * 0.14);
        ballShadow.scale.setScalar(hScale);
        if (ball.active) {
          pushTrail(ball.pos.x, ball.pos.y, ball.pos.z);
        }

        // Smooth Broadcast Camera Tracking
        const shakeX = (Math.random() - 0.5) * trauma * trauma * 0.35;
        const shakeY = (Math.random() - 0.5) * trauma * trauma * 0.25;
        const trackX = isLocalNear ? nearPos.x * 0.28 + ball.pos.x * 0.14 : farPos.x * 0.28 + ball.pos.x * 0.14;

        if (cur.cameraPreset === 'behind') {
          const zDir = isLocalNear ? 1 : -1;
          _camPos.set(trackX + shakeX, 6.85 + shakeY, zDir * 22.8);
          _lookAt.set(ball.pos.x * 0.22, 0.45, -zDir * 1.8);
        } else if (cur.cameraPreset === 'broadcast') {
          _camPos.set(trackX * 0.65 + shakeX, 11.4 + shakeY, 24.0);
          _lookAt.set(ball.pos.x * 0.15, 0.5, -1.2);
        } else {
          const zDir = isLocalNear ? 1 : -1;
          _camPos.set(trackX * 0.8 + shakeX, 3.8 + shakeY, zDir * 18.8);
          _lookAt.set(ball.pos.x * 0.3, 0.85, -zDir * 3.8);
        }

        _camTarget.copy(_camPos);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTarget.x, 5.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTarget.y, 5.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTarget.z, 5.2, dt);
        camera.lookAt(_lookAt);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      if (unsubMp) unsubMp();
      courtAssets.dispose();
      shadowTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="fixed inset-0 w-full h-full">
      <div ref={mountRef} data-testid="court-canvas-mount" className="w-full h-full" />
      {/* Floating World-Projected Player Nameplates */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div
          ref={labelNearRef}
          className="absolute top-0 left-0 px-2 py-0.5 rounded text-[10.5px] font-semibold whitespace-nowrap border shadow-sm transition-opacity duration-150"
          style={{
            opacity: 0,
            backgroundColor: props.theme === 'dark' ? 'rgba(9, 28, 19, 0.9)' : 'rgba(255, 255, 255, 0.92)',
            borderColor: props.nearTeamColor,
            color: props.theme === 'dark' ? '#f8f8f3' : '#0b2619',
          }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
            style={{ backgroundColor: props.nearTeamColor }}
          />
          {props.nearLeadLabel}
        </div>
        <div
          ref={labelNearPartnerRef}
          className="absolute top-0 left-0 px-2 py-0.5 rounded text-[10.5px] font-semibold whitespace-nowrap border shadow-sm transition-opacity duration-150"
          style={{
            opacity: 0,
            backgroundColor: props.theme === 'dark' ? 'rgba(9, 28, 19, 0.9)' : 'rgba(255, 255, 255, 0.92)',
            borderColor: props.nearTeamColor,
            color: props.theme === 'dark' ? '#f8f8f3' : '#0b2619',
          }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
            style={{ backgroundColor: props.nearTeamColor }}
          />
          {props.nearPartnerLabel}
        </div>
        <div
          ref={labelFarRef}
          className="absolute top-0 left-0 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap border shadow-sm transition-opacity duration-150"
          style={{
            opacity: 0,
            backgroundColor: props.theme === 'dark' ? 'rgba(31, 14, 48, 0.9)' : 'rgba(255, 255, 255, 0.92)',
            borderColor: props.farTeamColor,
            color: props.theme === 'dark' ? '#f8f8f3' : '#2c1343',
          }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
            style={{ backgroundColor: props.farTeamColor }}
          />
          {props.farLeadLabel}
        </div>
        <div
          ref={labelFarPartnerRef}
          className="absolute top-0 left-0 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap border shadow-sm transition-opacity duration-150"
          style={{
            opacity: 0,
            backgroundColor: props.theme === 'dark' ? 'rgba(31, 14, 48, 0.9)' : 'rgba(255, 255, 255, 0.92)',
            borderColor: props.farTeamColor,
            color: props.theme === 'dark' ? '#f8f8f3' : '#2c1343',
          }}
        >
          <span
            className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
            style={{ backgroundColor: props.farTeamColor }}
          />
          {props.farPartnerLabel}
        </div>
      </div>
    </div>
  );
};
