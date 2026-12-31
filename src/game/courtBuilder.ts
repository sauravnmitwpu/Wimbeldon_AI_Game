import * as THREE from 'three';
import { COURT, WIMBLEDON_COLORS } from './constants';
import { getNetHeightAtX } from './physics';
import {
  createBackstopBannerTexture,
  createCourtTexture,
  createNetTexture,
  createScoreboardFacadeTexture,
} from './textures';

/**
 * Builds the Wimbledon Centre Court stadium environment around exact ITF court dimensions.
 */
export function buildWimbledonCourt(
  scene: THREE.Scene,
  maxAnisotropy: number
): { dispose: () => void } {
  const disposables: Array<{ dispose: () => void }> = [];

  // Endless surrounding manicured estate turf so nothing floats in empty void
  const outerLawnGeo = new THREE.PlaneGeometry(180, 180);
  const outerLawnMat = new THREE.MeshStandardMaterial({
    color: 0x1a4725,
    roughness: 0.94,
    metalness: 0.0,
  });
  const outerLawn = new THREE.Mesh(outerLawnGeo, outerLawnMat);
  outerLawn.rotation.x = -Math.PI / 2;
  outerLawn.position.y = -0.025;
  outerLawn.receiveShadow = true;
  scene.add(outerLawn);
  disposables.push(outerLawnGeo, outerLawnMat);

  // Official Regulation Lawn Court + Runoff Apron
  const { map: courtMap, bumpMap: courtBump } = createCourtTexture(maxAnisotropy);
  const totalW = COURT.doublesWidth + COURT.runoffSide * 2;
  const totalL = COURT.length + COURT.runoffBack * 2;
  const courtGeo = new THREE.PlaneGeometry(totalW, totalL);
  const courtMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: courtMap,
    bumpMap: courtBump,
    bumpScale: 0.015,
    roughness: 0.88,
    metalness: 0.02,
  });
  const courtMesh = new THREE.Mesh(courtGeo, courtMat);
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.position.y = 0;
  courtMesh.receiveShadow = true;
  scene.add(courtMesh);
  disposables.push(courtGeo, courtMat, courtMap, courtBump);

  // Catenary Tennis Net (0.914m center strap -> 1.07m at posts)
  const netSegments = 24;
  const netGeo = new THREE.PlaneGeometry(COURT.netPostX * 2, 1, netSegments, 1);
  const posAttr = netGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const localY = posAttr.getY(i); // +0.5 top, -0.5 bottom
    const h = getNetHeightAtX(x);
    posAttr.setY(i, localY > 0 ? h : 0.01);
  }
  netGeo.computeVertexNormals();

  const netTex = createNetTexture(maxAnisotropy);
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    alphaTest: 0.2,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.05,
  });
  const netMesh = new THREE.Mesh(netGeo, netMat);
  netMesh.castShadow = true;
  scene.add(netMesh);
  disposables.push(netGeo, netMat, netTex);

  // Solid White Top Net Tape Tube for sharp silhouette read
  const tapePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const x = -COURT.netPostX + (i / 20) * (COURT.netPostX * 2);
    tapePts.push(new THREE.Vector3(x, getNetHeightAtX(x), 0));
  }
  const tapeCurve = new THREE.CatmullRomCurve3(tapePts);
  const tapeGeo = new THREE.TubeGeometry(tapeCurve, 24, 0.024, 8, false);
  const tapeMat = new THREE.MeshStandardMaterial({
    color: WIMBLEDON_COLORS.netCord,
    roughness: 0.65,
    metalness: 0.05,
  });
  const tapeMesh = new THREE.Mesh(tapeGeo, tapeMat);
  tapeMesh.castShadow = true;
  scene.add(tapeMesh);
  disposables.push(tapeGeo, tapeMat);

  // Center Strap
  const strapGeo = new THREE.BoxGeometry(0.055, COURT.netHeightCenter, 0.018);
  const strapMesh = new THREE.Mesh(strapGeo, tapeMat);
  strapMesh.position.set(0, COURT.netHeightCenter / 2, 0);
  scene.add(strapMesh);
  disposables.push(strapGeo);

  // Net Posts with Brass Finials
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x0c4024,
    roughness: 0.35,
    metalness: 0.65,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: WIMBLEDON_COLORS.gold,
    roughness: 0.25,
    metalness: 0.9,
  });
  const postGeo = new THREE.CylinderGeometry(0.06, 0.065, COURT.netHeightPost, 14);
  const capGeo = new THREE.SphereGeometry(0.068, 12, 10);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(sx * COURT.netPostX, COURT.netHeightPost / 2, 0);
    post.castShadow = true;
    scene.add(post);

    const cap = new THREE.Mesh(capGeo, brassMat);
    cap.position.set(sx * COURT.netPostX, COURT.netHeightPost + 0.02, 0);
    scene.add(cap);
  }
  disposables.push(postGeo, capGeo, postMat, brassMat);

  // Perimeter Backstop Walls with Classic Wimbledon Branding
  const bannerTex = createBackstopBannerTexture(maxAnisotropy);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bannerTex,
    roughness: 0.85,
    metalness: 0.02,
  });
  const sideWallMat = new THREE.MeshStandardMaterial({
    color: 0x0e3c23,
    roughness: 0.85,
    metalness: 0.04,
  });

  const backWallH = 2.05;
  const backWallGeo = new THREE.BoxGeometry(totalW + 0.6, backWallH, 0.3);
  for (const sz of [-1, 1]) {
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(0, backWallH / 2, sz * (totalL / 2 + 0.15));
    backWall.receiveShadow = true;
    scene.add(backWall);
  }

  const sideWallGeo = new THREE.BoxGeometry(0.3, backWallH * 0.72, totalL + 0.3);
  for (const sx of [-1, 1]) {
    const sideWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    sideWall.position.set(sx * (totalW / 2 + 0.15), (backWallH * 0.72) / 2, 0);
    sideWall.receiveShadow = true;
    scene.add(sideWall);
  }
  disposables.push(backWallGeo, sideWallGeo, wallMat, sideWallMat, bannerTex);

  // Umpire Chair (composite grounded Wimbledon emerald chair with full canopy poles)
  const umpire = new THREE.Group();
  umpire.position.set(-COURT.netPostX - 1.35, 0, 0);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0c3d22, roughness: 0.45, metalness: 0.3 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4b2f, roughness: 0.72, metalness: 0.02 });
  const legGeo = new THREE.CylinderGeometry(0.036, 0.04, 2.02, 8);
  for (const lx of [-0.32, 0.32]) {
    for (const lz of [-0.35, 0.35]) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(lx, 1.01, lz);
      leg.castShadow = true;
      umpire.add(leg);
    }
  }
  // Cross brace rungs
  const rungGeo = new THREE.BoxGeometry(0.64, 0.04, 0.04);
  for (let ry = 0.45; ry <= 1.65; ry += 0.4) {
    const rung = new THREE.Mesh(rungGeo, frameMat);
    rung.position.set(0, ry, 0.35);
    umpire.add(rung);
  }
  // Full-height canopy support posts connecting deck cleanly to canopy roof
  const canopyPoleGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.24, 8);
  for (const lx of [-0.34, 0.34]) {
    for (const lz of [-0.36, 0.36]) {
      const pole = new THREE.Mesh(canopyPoleGeo, frameMat);
      pole.position.set(lx, 2.62, lz);
      umpire.add(pole);
    }
  }
  const seatDeck = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.88), woodMat);
  seatDeck.position.set(0, 2.0, 0);
  umpire.add(seatDeck);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.58, 0.08), frameMat);
  seatBack.position.set(-0.34, 2.34, 0);
  seatBack.rotation.y = Math.PI / 2;
  umpire.add(seatBack);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf4f4ee, roughness: 0.72 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.09, 1.04), canopyMat);
  canopy.position.set(0, 3.24, 0);
  canopy.castShadow = true;
  umpire.add(canopy);
  scene.add(umpire);
  disposables.push(legGeo, rungGeo, canopyPoleGeo, frameMat, woodMat, canopyMat);

  // Centre Court Stepped Stadium Stands (Green & Purple Tiers)
  const standGreen = new THREE.MeshStandardMaterial({ color: 0x164a2d, roughness: 0.82, metalness: 0.05 });
  const standPurple = new THREE.MeshStandardMaterial({ color: 0x381c52, roughness: 0.8, metalness: 0.05 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6d9d2, roughness: 0.9, metalness: 0.0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe6e8e4, roughness: 0.52, metalness: 0.35 });

  // Build tiered bowl on Far, Left, Right sides (keeping Near open enough for clean behind-player camera)
  const addStandBank = (
    width: number,
    depth: number,
    x: number,
    z: number,
    rotY: number,
    tiers: number
  ) => {
    const bank = new THREE.Group();
    bank.position.set(x, 0, z);
    bank.rotation.y = rotY;
    for (let t = 0; t < tiers; t++) {
      const h = 1.65 + t * 1.15;
      const tier = new THREE.Mesh(
        new THREE.BoxGeometry(width, 1.15, depth),
        t % 3 === 1 ? standPurple : standGreen
      );
      tier.position.set(0, h, -t * (depth * 0.92));
      tier.receiveShadow = true;
      bank.add(tier);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, 0.18), concreteMat);
      rail.position.set(0, h + 0.55, -t * (depth * 0.92) + depth * 0.45);
      bank.add(rail);
    }
    // Roof overhang above upper tier
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 2, 0.55, depth * (tiers + 1.4)), roofMat);
    roof.position.set(0, 1.65 + tiers * 1.18 + 3.4, -depth * (tiers * 0.42));
    bank.add(roof);
    scene.add(bank);
  };

  addStandBank(40, 2.2, 0, -21.5, 0, 7); // Far Royal Box Stand
  addStandBank(44, 2.2, -13.5, -2.5, Math.PI / 2, 6); // West Stand
  addStandBank(44, 2.2, 13.5, -2.5, -Math.PI / 2, 6); // East Stand
  addStandBank(40, 2.2, 0, 24.5, Math.PI, 4); // South lower terrace (behind camera)

  // Packed instanced spectator rows (shoulders + heads scale, muted Wimbledon summer attire)
  const specCount = 680;
  const specGeo = new THREE.CapsuleGeometry(0.18, 0.28, 4, 6);
  const specMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0 });
  const spectators = new THREE.InstancedMesh(specGeo, specMat, specCount);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = [0xebe8df, 0xd8cbb2, 0x3b234e, 0x224a35, 0x5c6f7e, 0x8b6f4e, 0x9eb2bd, 0xc7baa2];
  let idx = 0;

  // Far Royal Box Stand rows
  for (let tier = 0; tier < 6 && idx < specCount; tier++) {
    for (let x = -17.5; x <= 17.5 && idx < specCount; x += 0.92) {
      if ((Math.round(x * 7 + tier * 3) % 5) === 0) continue; // subtle seat gaps
      dummy.position.set(x + ((tier % 2) * 0.25), 2.38 + tier * 1.15, -21.5 - tier * 2.02);
      dummy.scale.set(0.92 + ((idx * 13) % 10) * 0.02, 0.85 + ((idx * 7) % 10) * 0.03, 0.78);
      dummy.updateMatrix();
      spectators.setMatrixAt(idx, dummy.matrix);
      col.setHex(palette[(idx * 5 + tier) % palette.length]);
      spectators.setColorAt(idx, col);
      idx++;
    }
  }
  // West & East Side Stand rows
  for (let side = -1; side <= 1; side += 2) {
    for (let tier = 0; tier < 5 && idx < specCount; tier++) {
      for (let z = -19.5; z <= 12 && idx < specCount; z += 1.05) {
        if ((Math.round(z * 3 + tier) % 4) === 0) continue;
        dummy.position.set(
          side * (13.5 + tier * 2.02),
          2.38 + tier * 1.15,
          z
        );
        dummy.scale.set(0.78, 0.84 + ((idx * 11) % 10) * 0.03, 0.95);
        dummy.updateMatrix();
        spectators.setMatrixAt(idx, dummy.matrix);
        col.setHex(palette[(idx * 3 + tier) % palette.length]);
        spectators.setColorAt(idx, col);
        idx++;
      }
    }
  }
  spectators.count = idx;
  spectators.instanceMatrix.needsUpdate = true;
  if (spectators.instanceColor) spectators.instanceColor.needsUpdate = true;
  spectators.computeBoundingSphere();
  scene.add(spectators);
  disposables.push(specGeo, specMat, standGreen, standPurple, concreteMat, roofMat);

  // Far-end classic emerald stadium scoreboard facade with analog Wimbledon clock
  const sbGroup = new THREE.Group();
  sbGroup.position.set(0, 10.6, -24.5);
  const sbTex = createScoreboardFacadeTexture(maxAnisotropy);
  const sbSideMat = new THREE.MeshStandardMaterial({ color: 0x0b2a19, roughness: 0.5, metalness: 0.25 });
  const sbFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sbTex,
    roughness: 0.48,
    metalness: 0.12,
  });
  const sbFrame = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 3.05, 0.42),
    [sbSideMat, sbSideMat, sbSideMat, sbSideMat, sbFrontMat, sbSideMat]
  );
  sbGroup.add(sbFrame);
  const sbTrim = new THREE.Mesh(
    new THREE.BoxGeometry(12.45, 0.14, 0.48),
    new THREE.MeshStandardMaterial({ color: WIMBLEDON_COLORS.gold, roughness: 0.3, metalness: 0.85 })
  );
  sbTrim.position.y = 1.56;
  sbGroup.add(sbTrim);
  scene.add(sbGroup);
  disposables.push(sbTex, sbSideMat, sbFrontMat);

  // Decorative perimeter Wimbledon flower boxes (purple & white hydrangeas)
  const bushGeo = new THREE.SphereGeometry(0.45, 8, 8);
  const whiteFlower = new THREE.MeshStandardMaterial({ color: 0xf4f4ec, roughness: 0.9 });
  const purpleFlower = new THREE.MeshStandardMaterial({ color: 0x6c468f, roughness: 0.9 });
  for (let x = -10; x <= 10; x += 2.5) {
    const f = new THREE.Mesh(bushGeo, Math.abs(Math.round(x)) % 2 === 0 ? whiteFlower : purpleFlower);
    f.position.set(x, 0.35, -18.5);
    f.scale.set(1.15, 0.72, 0.85);
    scene.add(f);
  }
  disposables.push(bushGeo, whiteFlower, purpleFlower);

  return {
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
