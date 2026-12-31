import * as THREE from 'three';
import type { PlayerSide, ShotType } from './constants';

export interface TennisPlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  racketPivot: THREE.Group;
  shadow: THREE.Mesh;
  swingTimer: number;
  swingDuration: number;
  swingKind: ShotType;
  swingHandSide: 1 | -1; // 1 = forehand, -1 = backhand
  walkPhase: number;
}

/**
 * Builds a composite multi-part articulated 3D Wimbledon tennis player in classic all-white kit
 * with subtle purple/green/gold accents so players read crisply against the manicured green grass.
 */
export function createTennisPlayer(
  side: PlayerSide,
  accentHex: number,
  skinHex: number,
  hairHex: number,
  shadowTexture: THREE.CanvasTexture
): TennisPlayerRig {
  const root = new THREE.Group();
  root.name = `player_${side}`;

  const whiteKit = new THREE.MeshStandardMaterial({
    color: 0xf4f4ef,
    roughness: 0.78,
    metalness: 0.02,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.45,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.65,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e23,
    roughness: 0.25,
    metalness: 0.78,
  });
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xe6e6da,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });

  // Ground contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.68, 24),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  const body = new THREE.Group();
  root.add(body);

  // Legs (articulated hips -> knees/calves -> shoes)
  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.072, 0.42, 10), skinMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const shortsLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.26, 10), whiteKit);
    shortsLeg.position.y = -0.1;
    shortsLeg.castShadow = true;
    leg.add(shortsLeg);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.054, 0.38, 10), skinMat);
    calf.position.y = -0.58;
    calf.castShadow = true;
    leg.add(calf);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.14, 10), whiteKit);
    sock.position.y = -0.71;
    leg.add(sock);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.085, 0.26), whiteKit);
    shoe.position.set(0, -0.815, -0.05);
    shoe.castShadow = true;
    leg.add(shoe);

    const shoeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.134, 0.025, 0.16), accentMat);
    shoeAccent.position.set(0, -0.825, -0.04);
    leg.add(shoeAccent);

    return leg;
  };

  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  body.add(leftLeg, rightLeg);

  // Pelvis / Shorts block
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.24), whiteKit);
  pelvis.position.set(0, 0.88, 0);
  pelvis.castShadow = true;
  body.add(pelvis);

  // Torso (polo shirt with slight athletic taper + collar accent)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.56, 12), whiteKit);
  torso.scale.set(1.12, 1, 0.72);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;
  body.add(torso);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.28), accentMat);
  stripe.position.set(0, 1.32, 0);
  body.add(stripe);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.022, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.52, 0);
  body.add(collar);

  // Neck + Head + Hair + Headband
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), skinMat);
  neck.position.set(0, 1.56, 0);
  body.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), skinMat);
  head.position.set(0, 1.71, 0);
  head.castShadow = true;
  body.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.142, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 1.72, 0.015);
  hair.rotation.x = 0.2;
  body.add(hair);

  const headband = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.016, 8, 20), accentMat);
  headband.rotation.x = Math.PI / 2 - 0.12;
  headband.position.set(0, 1.745, 0);
  body.add(headband);

  // Left arm (balance / ball toss arm)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.27, 1.44, 0);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.3, 10), skinMat);
  lUpper.position.y = -0.15;
  lUpper.castShadow = true;
  leftArm.add(lUpper);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.066, 0.14, 10), whiteKit);
  lSleeve.position.y = -0.05;
  leftArm.add(lSleeve);
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.28, 10), skinMat);
  lFore.position.set(0, -0.36, -0.08);
  lFore.rotation.x = 0.55;
  leftArm.add(lFore);
  const lBand = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.055, 10), accentMat);
  lBand.position.set(0, -0.45, -0.14);
  lBand.rotation.x = 0.55;
  leftArm.add(lBand);
  body.add(leftArm);

  // Right arm (racket arm)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.27, 1.44, 0);
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.3, 10), skinMat);
  rUpper.position.y = -0.15;
  rUpper.castShadow = true;
  rightArm.add(rUpper);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.066, 0.14, 10), whiteKit);
  rSleeve.position.y = -0.05;
  rightArm.add(rSleeve);
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.28, 10), skinMat);
  rFore.position.set(0, -0.36, -0.1);
  rFore.rotation.x = 0.68;
  rightArm.add(rFore);
  const rBand = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.055, 10), accentMat);
  rBand.position.set(0, -0.45, -0.16);
  rBand.rotation.x = 0.68;
  rightArm.add(rBand);

  // Detailed multi-part racket
  const racketPivot = new THREE.Group();
  racketPivot.position.set(0, -0.47, -0.19);
  racketPivot.rotation.set(-0.55, 0, -0.12);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 8), whiteKit);
  grip.position.set(0, 0.06, -0.09);
  grip.rotation.x = Math.PI / 2;
  racketPivot.add(grip);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), frameMat);
  shaft.position.set(0, 0.06, -0.25);
  shaft.rotation.x = Math.PI / 2;
  racketPivot.add(shaft);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.012, 8, 22), frameMat);
  hoop.scale.set(0.84, 1.18, 1);
  hoop.position.set(0, 0.06, -0.48);
  hoop.rotation.x = Math.PI / 2;
  hoop.castShadow = true;
  racketPivot.add(hoop);

  const strings = new THREE.Mesh(new THREE.CircleGeometry(0.135, 18), stringMat);
  strings.scale.set(0.82, 1.15, 1);
  strings.position.set(0, 0.06, -0.48);
  strings.rotation.x = -Math.PI / 2;
  racketPivot.add(strings);

  rightArm.add(racketPivot);
  body.add(rightArm);

  // Far player faces +Z (toward near), Near player faces -Z (toward net)
  if (side === 'far') {
    body.rotation.y = Math.PI;
  }

  return {
    root,
    body,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    racketPivot,
    shadow,
    swingTimer: 0,
    swingDuration: 0.34,
    swingKind: 'topspin',
    swingHandSide: 1,
    walkPhase: 0,
  };
}

export function triggerPlayerSwing(rig: TennisPlayerRig, kind: ShotType, forehandSide: 1 | -1): void {
  rig.swingKind = kind;
  rig.swingHandSide = forehandSide;
  rig.swingDuration = kind === 'serve' ? 0.52 : kind === 'drop' ? 0.36 : 0.32;
  rig.swingTimer = rig.swingDuration;
}

/**
 * Animate running gait, ready bounce, and expressive swing windup/follow-through.
 */
export function updateTennisPlayerAnimation(
  rig: TennisPlayerRig,
  speed: number,
  dt: number,
  elapsed: number,
  isServingIdle = false
): void {
  const speedNorm = Math.min(1, speed / 6.2);

  if (speedNorm > 0.08) {
    rig.walkPhase += dt * (4.5 + speed * 1.45);
    const legSwing = Math.sin(rig.walkPhase) * 0.62 * speedNorm;
    rig.leftLeg.rotation.x = legSwing;
    rig.rightLeg.rotation.x = -legSwing;
    rig.body.position.y = Math.abs(Math.sin(rig.walkPhase * 2)) * 0.055 * speedNorm;
  } else {
    // Athletic ready bounce
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0.14, 10, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -0.14, 10, dt);
    rig.body.position.y = Math.sin(elapsed * 4.2) * 0.02;
  }

  if (rig.swingTimer > 0) {
    rig.swingTimer = Math.max(0, rig.swingTimer - dt);
    const p = 1 - rig.swingTimer / rig.swingDuration; // 0 -> 1

    if (rig.swingKind === 'serve') {
      // Overhead serve toss + trophy snap + follow-through
      if (p < 0.38) {
        const k = p / 0.38;
        rig.leftArm.rotation.x = -2.4 * k;
        rig.rightArm.rotation.x = -2.5 * k;
        rig.rightArm.rotation.z = -0.35 * k;
        rig.body.position.y = 0.06 * Math.sin(k * Math.PI);
      } else {
        const k = (p - 0.38) / 0.62;
        rig.leftArm.rotation.x = -2.4 * (1 - k);
        rig.rightArm.rotation.x = -2.5 + 3.4 * k;
        rig.rightArm.rotation.z = -0.35 + 0.85 * k;
        rig.body.position.y = 0.24 * Math.sin(Math.min(1, k * 1.4) * Math.PI);
      }
    } else {
      // Forehand / backhand whip swing curve
      const dir = rig.swingHandSide;
      const swingCurve = Math.sin(p * Math.PI);
      const sweep = -1.25 + p * 2.55;
      rig.rightArm.rotation.x = -0.85 - swingCurve * 0.7;
      rig.rightArm.rotation.y = dir * sweep * 0.95;
      rig.rightArm.rotation.z = rig.swingKind === 'slice' ? 0.35 : -0.15;
      rig.leftArm.rotation.x = -0.45 * swingCurve;
    }
  } else if (isServingIdle) {
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.35, 8, dt);
    rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, 0.1, 8, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 8, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.85 + Math.sin(elapsed * 2.5) * 0.06, 8, dt);
  } else {
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.22 + Math.sin(rig.walkPhase) * 0.22 * speedNorm, 10, dt);
    rig.rightArm.rotation.y = THREE.MathUtils.damp(rig.rightArm.rotation.y, 0, 10, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0.08, 10, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.25 - Math.sin(rig.walkPhase) * 0.25 * speedNorm, 10, dt);
  }
}
