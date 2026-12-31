// Official ITF Standard Lawn Tennis Court Dimensions (in meters)
// Coordinate convention:
//   X: width across court (left = -X, right = +X from near player's view)
//   Y: vertical height above grass surface (y = 0 is the grass plane)
//   Z: length along court (far player = -Z, net = 0, near player = +Z)

export const COURT = {
  length: 23.77,
  halfLength: 11.885, // Baseline at z = ±11.885 m
  singlesWidth: 8.23,
  halfSinglesWidth: 4.115, // Singles sideline at x = ±4.115 m
  doublesWidth: 10.97,
  halfDoublesWidth: 5.485, // Doubles sideline at x = ±5.485 m
  serviceLineDist: 6.40, // Service line at z = ±6.40 m from net
  netHeightCenter: 0.914, // 3 ft at center strap
  netHeightPost: 1.07, // 3 ft 6 in at posts
  netPostOffset: 0.914, // Posts stand 0.914 m outside doubles sidelines
  netPostX: 5.485 + 0.914, // 6.399 m
  lineWidth: 0.05, // Standard 50 mm chalk line
  baselineWidth: 0.10, // Baselines may be up to 100 mm
  runoffBack: 6.40, // Behind baselines (Grand Slam clearance)
  runoffSide: 3.66, // Outside doubles sidelines (Grand Slam clearance)
} as const;

export const BALL = {
  radius: 0.0335, // Official 6.7 cm diameter tennis ball
  mass: 0.057, // 57 grams
  gravity: 9.81, // m/s^2
  airDensity: 1.225, // kg/m^3 at Wimbledon summer sea level
  dragCoeff: 0.55, // Felt-fuzzy tennis ball drag coefficient
  magnusCoeff: 0.24, // Aerodynamic Magnus lift coefficient scaling
  // Grass court bounce properties (Wimbledon perennial ryegrass: 8mm cut)
  grassRestitution: 0.72, // Slightly lower vertical bounce than hard court
  grassFriction: 0.56, // Low friction -> faster, lower skid forward
  spinTransfer: 0.42, // Spin effect on post-bounce horizontal velocity
} as const;

export const PLAYER = {
  height: 1.84,
  baseSpeed: 6.8, // m/s sprinting speed on grass
  accel: 32.0,
  friction: 16.0,
  reachRadius: 1.68, // Strike reach horizontally
  reachHeightMin: 0.1,
  reachHeightMax: 2.95,
  nearDefaultZ: COURT.halfLength - 0.35,
  farDefaultZ: -(COURT.halfLength - 0.35),
  boundX: COURT.halfDoublesWidth + COURT.runoffSide - 0.6,
  boundZMin: 0.75,
  boundZMax: COURT.halfLength + COURT.runoffBack - 0.7,
} as const;

export const WIMBLEDON_COLORS = {
  greenPrimary: 0x006633,
  greenDark: 0x0b3b24,
  grassLightStripe: '#2e6f35',
  grassDarkStripe: '#245d2a',
  surroundGrass: '#1c4d28',
  purple: 0x3b1a5a,
  gold: 0xc9a227,
  chalk: 0xf7f7f2,
  ballYellow: 0xd4ec2c,
  netCord: 0xf5f5ee,
} as const;

export type ShotType = 'topspin' | 'slice' | 'flat' | 'lob' | 'drop' | 'serve';
export type DifficultyLevel = 'club' | 'tour' | 'champion';
export type TeamTactic = 'balanced' | 'serve_volley' | 'baseline' | 'aggressive';
export type MatchSpeed = 1 | 1.5 | 2;
export type CommentaryLang = 'en' | 'hi' | 'both';
export type PlayerSide = 'near' | 'far';
export type GameMode = 'auto' | 'multiplayer';
export type MatchSets = 1 | 3 | 5;
export type CameraPreset = 'behind' | 'broadcast' | 'low';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
