import React, { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { AUDITORIUM_SPECS, ROW_CONFIGS } from '../../data/cinemaLayout';
import { QualitySettings } from '../../hooks/useDeviceProfile';

interface AuditoriumArchitectureProps {
  houseLights: boolean;
  cinemaMode: boolean;
  quality: QualitySettings;
}

function createSignTexture(
  label: string,
  bg: string,
  fg: string,
  width: number,
  height: number,
  fontSize: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = fg;
    ctx.lineWidth = Math.max(2, Math.round(width * 0.024));
    const pad = Math.max(3, Math.round(width * 0.03));
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
    ctx.fillStyle = fg;
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, width / 2, height / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper hook to populate a static InstancedMesh once and compute accurate frustum bounding sphere.
 */
function useStaticInstances(
  ref: React.RefObject<THREE.InstancedMesh>,
  transforms: Array<{
    pos: [number, number, number];
    rot?: [number, number, number];
    scale?: [number, number, number];
  }>
) {
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    transforms.forEach((t, i) => {
      dummy.position.set(t.pos[0], t.pos[1], t.pos[2]);
      if (t.rot) dummy.rotation.set(t.rot[0], t.rot[1], t.rot[2]);
      else dummy.rotation.set(0, 0, 0);
      if (t.scale) dummy.scale.set(t.scale[0], t.scale[1], t.scale[2]);
      else dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, transforms]);
}

export const AuditoriumArchitecture: React.FC<AuditoriumArchitectureProps> = memo(
  ({ houseLights, cinemaMode, quality }) => {
    const { invalidate } = useThree();
    const {
      roomWidthM,
      roomDepthM,
      frontCeilingHeightM,
      backCeilingHeightM,
      screenWidthM,
      screenHeightM,
      screenCenterY,
      screenCurveSagittaM,
      rowSpacingZ,
      seatPitchX,
    } = AUDITORIUM_SPECS;

    const halfW = roomWidthM / 2;

    // Light refs for demand-driven smooth dimmer transitions
    const hemiLightRef = useRef<THREE.HemisphereLight>(null);
    const houseDirLightRef = useRef<THREE.DirectionalLight>(null);
    const redFillLeftRef = useRef<THREE.PointLight>(null);
    const redFillRightRef = useRef<THREE.PointLight>(null);
    const redBackLeftRef = useRef<THREE.PointLight>(null);
    const doomAccentLightRef = useRef<THREE.PointLight>(null);

    // InstancedMesh refs (drastically cuts draw calls from ~115 to ~20!)
    const wallPanelsRef = useRef<THREE.InstancedMesh>(null);
    const wallTrimRef = useRef<THREE.InstancedMesh>(null);
    const wallSconcesRef = useRef<THREE.InstancedMesh>(null);
    const ceilingRibsRef = useRef<THREE.InstancedMesh>(null);
    const speakersRef = useRef<THREE.InstancedMesh>(null);
    const rearPanelsRef = useRef<THREE.InstancedMesh>(null);
    const riserNosingsRef = useRef<THREE.InstancedMesh>(null);
    const emeraldLedsRef = useRef<THREE.InstancedMesh>(null);
    const crimsonLedsRef = useRef<THREE.InstancedMesh>(null);
    const handrailsRef = useRef<THREE.InstancedMesh>(null);

    // Shared material pool (reused across all geometry, cleanly disposed on unmount)
    const materials = useMemo(() => {
      return {
        carpetDarkA: new THREE.MeshStandardMaterial({
          color: '#090b0f',
          roughness: 0.95,
          metalness: 0.04,
        }),
        carpetDarkB: new THREE.MeshStandardMaterial({
          color: '#07090c',
          roughness: 0.95,
          metalness: 0.04,
        }),
        obsidianVelvet: new THREE.MeshStandardMaterial({
          color: '#040507',
          roughness: 0.97,
          metalness: 0.03,
        }),
        wallShell: new THREE.MeshStandardMaterial({
          color: '#080a0d',
          roughness: 0.9,
          metalness: 0.14,
        }),
        acousticPanel: new THREE.MeshStandardMaterial({
          color: '#0d1213',
          roughness: 0.68,
          metalness: 0.36,
        }),
        gunmetal: new THREE.MeshStandardMaterial({
          color: '#171c21',
          roughness: 0.44,
          metalness: 0.62,
        }),
        ceilingRib: new THREE.MeshStandardMaterial({
          color: '#0d1014',
          roughness: 0.68,
          metalness: 0.42,
        }),
        speakerBody: new THREE.MeshStandardMaterial({
          color: '#12161b',
          roughness: 0.62,
          metalness: 0.42,
        }),
        crimsonSconce: new THREE.MeshStandardMaterial({
          color: '#2b090d',
          emissive: new THREE.Color('#dc2626'),
          emissiveIntensity: 0.85,
          roughness: 0.28,
          metalness: 0.4,
        }),
        emeraldLed: new THREE.MeshStandardMaterial({
          color: '#14532d',
          emissive: new THREE.Color('#10b981'),
          emissiveIntensity: 0.92,
          roughness: 0.25,
        }),
        emeraldTrim: new THREE.MeshStandardMaterial({
          color: '#0d2920',
          emissive: new THREE.Color('#10b981'),
          emissiveIntensity: 0.2,
          roughness: 0.3,
          metalness: 0.72,
        }),
        crimsonLed: new THREE.MeshStandardMaterial({
          color: '#450a0a',
          emissive: new THREE.Color('#dc2626'),
          emissiveIntensity: 0.75,
          roughness: 0.3,
        }),
        boothGlass: new THREE.MeshStandardMaterial({
          color: '#07120e',
          emissive: new THREE.Color('#6ee7b7'),
          emissiveIntensity: 0.5,
          roughness: 0.08,
          metalness: 0.9,
        }),
      };
    }, []);

    // Shared unit BoxGeometry for instanced panels/ribs/LEDs (1 geometry buffer in GPU!)
    const unitBoxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

    // Curved matte velvet screen surround
    const prosceniumCurveGeo = useMemo(() => {
      const segs = 28;
      const padX = 1.4;
      const padY = 0.85;
      const geo = new THREE.PlaneGeometry(
        screenWidthM + padX * 2,
        screenHeightM + padY * 2,
        segs,
        1
      );
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const u = x / (screenWidthM / 2);
        pos.setZ(i, screenCurveSagittaM * Math.min(1.15, u * u) - 0.18);
      }
      geo.computeVertexNormals();
      return geo;
    }, [screenWidthM, screenHeightM, screenCurveSagittaM]);

    // Lightweight resolution-scaled procedural textures (properly disposed on change/unmount)
    const textures = useMemo(() => {
      const s = quality.signTextureScale;
      const exitSign = createSignTexture(
        'EXIT',
        '#041f12',
        '#34d399',
        Math.round(192 * s),
        Math.round(84 * s),
        Math.round(46 * s)
      );
      const rowBadges: Record<string, THREE.CanvasTexture> = {};
      const badgePx = Math.round(96 * s);
      const badgeFont = Math.round(54 * s);
      for (const r of ROW_CONFIGS) {
        rowBadges[r.label] = createSignTexture(
          r.label,
          '#060c0a',
          '#34d399',
          badgePx,
          badgePx,
          badgeFont
        );
      }
      return { exitSign, rowBadges };
    }, [quality.signTextureScale]);

    // Dispose GPU resources cleanly
    useEffect(() => {
      return () => {
        unitBoxGeo.dispose();
        prosceniumCurveGeo.dispose();
        Object.values(materials).forEach((m) => m.dispose());
      };
    }, [unitBoxGeo, prosceniumCurveGeo, materials]);

    useEffect(() => {
      return () => {
        textures.exitSign.dispose();
        Object.values(textures.rowBadges).forEach((t) => t.dispose());
      };
    }, [textures]);

    // Trigger demand-based re-render whenever lighting/quality state changes
    useEffect(() => {
      invalidate();
    }, [houseLights, cinemaMode, quality, invalidate]);

    // Demand-based smooth theatrical dimmer animation (stops rendering immediately once settled!)
    useFrame((_, delta) => {
      const dt = Math.min(delta, 0.05);
      const speed = 1 - Math.exp(-3.4 * dt);
      let needsMoreFrames = false;

      const lerpToward = (current: number, target: number): number => {
        if (Math.abs(current - target) < 0.004) return target;
        needsMoreFrames = true;
        return THREE.MathUtils.lerp(current, target, speed);
      };

      const targetHemi = houseLights ? 1.15 : cinemaMode ? 0.1 : 0.24;
      const targetDir = houseLights ? 1.2 : 0.0;
      const targetRedFill = houseLights ? 4.8 : cinemaMode ? 3.8 : 4.2;
      const targetDoomGlow = houseLights ? 2.4 : cinemaMode ? 4.4 : 3.2;

      if (hemiLightRef.current) {
        hemiLightRef.current.intensity = lerpToward(
          hemiLightRef.current.intensity,
          targetHemi
        );
      }
      if (houseDirLightRef.current) {
        houseDirLightRef.current.intensity = lerpToward(
          houseDirLightRef.current.intensity,
          targetDir
        );
      }
      if (redFillLeftRef.current) {
        redFillLeftRef.current.intensity = lerpToward(
          redFillLeftRef.current.intensity,
          targetRedFill
        );
      }
      if (redFillRightRef.current) {
        redFillRightRef.current.intensity = lerpToward(
          redFillRightRef.current.intensity,
          targetRedFill
        );
      }
      if (redBackLeftRef.current) {
        redBackLeftRef.current.intensity = lerpToward(
          redBackLeftRef.current.intensity,
          targetRedFill * 0.85
        );
      }
      if (doomAccentLightRef.current) {
        doomAccentLightRef.current.intensity = lerpToward(
          doomAccentLightRef.current.intensity,
          targetDoomGlow
        );
      }

      materials.crimsonSconce.emissiveIntensity = lerpToward(
        materials.crimsonSconce.emissiveIntensity,
        houseLights ? 1.1 : cinemaMode ? 0.72 : 0.85
      );
      materials.emeraldLed.emissiveIntensity = lerpToward(
        materials.emeraldLed.emissiveIntensity,
        houseLights ? 0.65 : cinemaMode ? 0.85 : 1.0
      );
      materials.emeraldTrim.emissiveIntensity = lerpToward(
        materials.emeraldTrim.emissiveIntensity,
        cinemaMode ? 0.24 : 0.14
      );
      materials.boothGlass.emissiveIntensity = lerpToward(
        materials.boothGlass.emissiveIntensity,
        cinemaMode ? 0.65 : 0.35
      );

      if (needsMoreFrames) {
        invalidate();
      }
    });

    // Precompute stepped risers & instanced architectural transforms
    const leftWalkwayAisleX = -9.95 * seatPitchX;
    const upperStairLeftX = -10.45 * seatPitchX;
    const upperStairRightX = -9.4 * seatPitchX;
    const rightWallAisleX = 12.6 * seatPitchX;

    const {
      risers,
      nosingTransforms,
      emeraldLedTransforms,
      crimsonLedTransforms,
      handrailTransforms,
      wallPanelTransforms,
      wallTrimTransforms,
      sconceTransforms,
      ceilingRibTransforms,
      speakerTransforms,
      rearPanelTransforms,
    } = useMemo(() => {
      const rList = ROW_CONFIGS.map((row, idx) => {
        const nextZ =
          idx < ROW_CONFIGS.length - 1
            ? ROW_CONFIGS[idx + 1].z - rowSpacingZ * 0.48
            : roomDepthM;
        const startZ = row.z - rowSpacingZ * 0.48;
        const depth = nextZ - startZ;
        const height = Math.max(0.08, row.floorY + 0.12);
        return {
          label: row.label,
          startZ,
          centerZ: startZ + depth / 2,
          centerY: row.floorY - height / 2,
          depth,
          height,
          floorY: row.floorY,
          hasLeftWing: row.hasLeftWing,
          rowIndex: row.rowIndex,
        };
      });

      const nosings: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
      const emLeds: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
      const crLeds: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
      const rails: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];

      for (const r of rList) {
        if (r.rowIndex > 0) {
          nosings.push({
            pos: [0, r.floorY - 0.015, r.startZ + 0.015],
            scale: [roomWidthM - 0.2, 0.032, 0.032],
          });
        }
        if (r.rowIndex > 0 && r.rowIndex <= 7) {
          emLeds.push({
            pos: [leftWalkwayAisleX - 0.7, r.floorY + 0.008, r.startZ + 0.04],
            scale: [1.05, 0.012, 0.022],
          });
        }
        if (r.hasLeftWing) {
          emLeds.push({
            pos: [
              (upperStairLeftX + upperStairRightX) / 2,
              r.floorY + 0.008,
              r.startZ + 0.04,
            ],
            scale: [0.9, 0.012, 0.022],
          });
          rails.push({
            pos: [upperStairLeftX - 0.06, r.floorY + 0.42, r.centerZ],
            scale: [0.04, 0.84, 0.04],
          });
        }
        if (r.rowIndex > 0 && r.rowIndex < 11) {
          crLeds.push({
            pos: [rightWallAisleX + 0.5, r.floorY + 0.008, r.startZ + 0.04],
            scale: [0.42, 0.011, 0.018],
          });
        }
      }

      const wPanels: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
      const wTrim: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
      const wSconces: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];

      let idx = 0;
      for (let z = 1.6; z <= roomDepthM - 1.2; z += 1.95) {
        const t = z / roomDepthM;
        const floorApprox = THREE.MathUtils.lerp(0, 4.0, Math.max(0, (z - 3.5) / 13.5));
        const ceilApprox = THREE.MathUtils.lerp(frontCeilingHeightM, backCeilingHeightM, t);
        const panelHeight = Math.max(2.6, ceilApprox - floorApprox - 1.2);
        const panelCenterY = floorApprox + 0.8 + panelHeight / 2;

        wPanels.push(
          { pos: [-halfW + 0.09, panelCenterY, z], scale: [0.16, panelHeight, 1.48] },
          { pos: [halfW - 0.09, panelCenterY, z], scale: [0.16, panelHeight, 1.48] }
        );

        if (idx % 2 === 0) {
          wTrim.push(
            { pos: [-halfW + 0.18, panelCenterY, z], scale: [0.02, panelHeight * 0.72, 0.03] },
            { pos: [halfW - 0.18, panelCenterY, z], scale: [0.02, panelHeight * 0.72, 0.03] }
          );
        } else {
          wSconces.push(
            { pos: [-halfW + 0.19, floorApprox + 2.55, z + 0.97], scale: [0.055, 0.92, 0.085] },
            { pos: [halfW - 0.19, floorApprox + 2.55, z + 0.97], scale: [0.055, 0.92, 0.085] }
          );
        }
        idx++;
      }

      const cRibs: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [];
      for (let z = 1.5; z <= roomDepthM - 1.0; z += 2.2) {
        const t = z / roomDepthM;
        const y = THREE.MathUtils.lerp(frontCeilingHeightM, backCeilingHeightM, t) - 0.18;
        cRibs.push({ pos: [0, y, z], scale: [roomWidthM - 0.4, 0.32, 0.24] });
      }

      const spks: Array<{
        pos: [number, number, number];
        rot: [number, number, number];
        scale: [number, number, number];
      }> = [];
      [4.5, 8.2, 11.9, 15.4].forEach((z, i) => {
        const y = 4.9 + i * 0.55;
        spks.push(
          { pos: [-halfW + 0.28, y, z], rot: [0, 0, -0.22], scale: [0.34, 0.56, 0.42] },
          { pos: [halfW - 0.28, y, z], rot: [0, 0, 0.22], scale: [0.34, 0.56, 0.42] }
        );
      });
      if (quality.showCeilingSpeakers) {
        [5.2, 9.2, 13.2].forEach((z) => {
          const t = z / roomDepthM;
          const y = THREE.MathUtils.lerp(frontCeilingHeightM, backCeilingHeightM, t) - 0.36;
          spks.push(
            { pos: [-3.6, y, z], rot: [0.18, 0, -0.15], scale: [0.48, 0.24, 0.62] },
            { pos: [3.6, y, z], rot: [0.18, 0, 0.15], scale: [0.48, 0.24, 0.62] }
          );
        });
      }

      const rPanels = [-5.6, -2.8, 0, 2.8, 5.6].map((xPos) => ({
        pos: [xPos, 5.6, roomDepthM - 0.08] as [number, number, number],
        scale: [2.3, 2.4, 0.12] as [number, number, number],
      }));

      return {
        risers: rList,
        nosingTransforms: nosings,
        emeraldLedTransforms: emLeds,
        crimsonLedTransforms: crLeds,
        handrailTransforms: rails,
        wallPanelTransforms: wPanels,
        wallTrimTransforms: wTrim,
        sconceTransforms: wSconces,
        ceilingRibTransforms: cRibs,
        speakerTransforms: spks,
        rearPanelTransforms: rPanels,
      };
    }, [
      rowSpacingZ,
      roomDepthM,
      roomWidthM,
      frontCeilingHeightM,
      backCeilingHeightM,
      halfW,
      leftWalkwayAisleX,
      upperStairLeftX,
      upperStairRightX,
      rightWallAisleX,
      quality.showCeilingSpeakers,
    ]);

    useStaticInstances(riserNosingsRef, nosingTransforms);
    useStaticInstances(emeraldLedsRef, emeraldLedTransforms);
    useStaticInstances(crimsonLedsRef, crimsonLedTransforms);
    useStaticInstances(handrailsRef, handrailTransforms);
    useStaticInstances(wallPanelsRef, wallPanelTransforms);
    useStaticInstances(wallTrimRef, wallTrimTransforms);
    useStaticInstances(wallSconcesRef, sconceTransforms);
    useStaticInstances(ceilingRibsRef, ceilingRibTransforms);
    useStaticInstances(speakersRef, speakerTransforms);
    useStaticInstances(rearPanelsRef, rearPanelTransforms);

    const ceilingSlopeAngle = Math.atan2(
      frontCeilingHeightM - backCeilingHeightM,
      roomDepthM
    );
    const ceilingLength = Math.hypot(
      roomDepthM,
      frontCeilingHeightM - backCeilingHeightM
    );
    const midCeilingY = (frontCeilingHeightM + backCeilingHeightM) / 2;

    return (
      <group name="auditorium-architecture">
        {/* Front flat floor & velvet proscenium stage platform */}
        <mesh
          position={[0, -0.06, 2.0]}
          material={materials.carpetDarkB}
          receiveShadow={quality.enableShadows}
        >
          <boxGeometry args={[roomWidthM, 0.12, 4.6]} />
        </mesh>
        <mesh
          position={[0, 0.28, 0.65]}
          material={materials.obsidianVelvet}
          receiveShadow={quality.enableShadows}
        >
          <boxGeometry args={[roomWidthM - 0.4, 0.56, 1.5]} />
        </mesh>
        <mesh position={[0, 0.565, 1.38]} material={materials.emeraldTrim}>
          <boxGeometry args={[screenWidthM + 0.4, 0.016, 0.028]} />
        </mesh>

        {/* Stepped Stadium Floor Risers + Aisle Row Badges */}
        {risers.map((r) => (
          <group key={r.label}>
            <mesh
              position={[0, r.centerY, r.centerZ]}
              material={
                r.rowIndex % 2 === 0 ? materials.carpetDarkA : materials.carpetDarkB
              }
              receiveShadow={quality.enableShadows}
            >
              <boxGeometry args={[roomWidthM, r.height, r.depth]} />
            </mesh>
            <mesh
              position={[
                r.rowIndex === 11
                  ? -halfW + 0.45
                  : r.hasLeftWing
                    ? upperStairRightX - 0.08
                    : leftWalkwayAisleX - 0.12,
                r.floorY + 0.012,
                r.startZ + 0.42,
              ]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <planeGeometry args={[0.24, 0.24]} />
              <meshBasicMaterial
                map={textures.rowBadges[r.label]}
                transparent
                opacity={houseLights ? 0.85 : 0.45}
              />
            </mesh>
          </group>
        ))}

        {/* Batched Instanced Architectural Details (10 draw calls instead of ~105!) */}
        <instancedMesh
          ref={riserNosingsRef}
          args={[unitBoxGeo, materials.gunmetal, nosingTransforms.length]}
        />
        <instancedMesh
          ref={emeraldLedsRef}
          args={[unitBoxGeo, materials.emeraldLed, emeraldLedTransforms.length]}
        />
        <instancedMesh
          ref={crimsonLedsRef}
          args={[unitBoxGeo, materials.crimsonLed, crimsonLedTransforms.length]}
        />
        <instancedMesh
          ref={handrailsRef}
          args={[unitBoxGeo, materials.gunmetal, handrailTransforms.length]}
        />
        <instancedMesh
          ref={wallPanelsRef}
          args={[unitBoxGeo, materials.acousticPanel, wallPanelTransforms.length]}
          receiveShadow={quality.enableShadows}
        />
        <instancedMesh
          ref={wallTrimRef}
          args={[unitBoxGeo, materials.emeraldTrim, wallTrimTransforms.length]}
        />
        <instancedMesh
          ref={wallSconcesRef}
          args={[unitBoxGeo, materials.crimsonSconce, sconceTransforms.length]}
        />
        <instancedMesh
          ref={ceilingRibsRef}
          args={[unitBoxGeo, materials.ceilingRib, ceilingRibTransforms.length]}
        />
        <instancedMesh
          ref={speakersRef}
          args={[unitBoxGeo, materials.speakerBody, speakerTransforms.length]}
        />
        <instancedMesh
          ref={rearPanelsRef}
          args={[unitBoxGeo, materials.acousticPanel, rearPanelTransforms.length]}
        />

        {/* Room Shell Surfaces (reusing shared materials) */}
        <mesh position={[0, frontCeilingHeightM / 2, -0.45]} material={materials.obsidianVelvet}>
          <planeGeometry args={[roomWidthM + 0.4, frontCeilingHeightM + 1]} />
        </mesh>
        <mesh
          geometry={prosceniumCurveGeo}
          position={[0, screenCenterY, 0]}
          material={materials.obsidianVelvet}
        />
        <mesh position={[-halfW + 0.75, frontCeilingHeightM / 2, 0.55]} material={materials.obsidianVelvet}>
          <boxGeometry args={[1.55, frontCeilingHeightM, 0.7]} />
        </mesh>
        <mesh position={[halfW - 0.75, frontCeilingHeightM / 2, 0.55]} material={materials.obsidianVelvet}>
          <boxGeometry args={[1.55, frontCeilingHeightM, 0.7]} />
        </mesh>
        <mesh
          position={[-halfW, frontCeilingHeightM / 2, roomDepthM / 2]}
          rotation={[0, Math.PI / 2, 0]}
          material={materials.wallShell}
        >
          <planeGeometry args={[roomDepthM + 1, frontCeilingHeightM + 1]} />
        </mesh>
        <mesh
          position={[halfW, frontCeilingHeightM / 2, roomDepthM / 2]}
          rotation={[0, -Math.PI / 2, 0]}
          material={materials.wallShell}
        >
          <planeGeometry args={[roomDepthM + 1, frontCeilingHeightM + 1]} />
        </mesh>
        <mesh
          position={[0, backCeilingHeightM / 2 + 0.5, roomDepthM]}
          rotation={[0, Math.PI, 0]}
          material={materials.carpetDarkB}
        >
          <planeGeometry args={[roomWidthM + 0.4, backCeilingHeightM + 1.5]} />
        </mesh>
        <mesh
          position={[0, midCeilingY, roomDepthM / 2]}
          rotation={[Math.PI / 2 + ceilingSlopeAngle, 0, 0]}
          material={materials.obsidianVelvet}
        >
          <planeGeometry args={[roomWidthM + 0.4, ceilingLength + 0.6]} />
        </mesh>

        {/* Projection Booth Window high on Rear Wall */}
        <group position={[0, 7.65, roomDepthM - 0.08]}>
          <mesh material={materials.gunmetal}>
            <boxGeometry args={[2.2, 0.85, 0.14]} />
          </mesh>
          <mesh position={[0, 0, -0.06]} material={materials.boothGlass}>
            <planeGeometry args={[1.95, 0.62]} />
          </mesh>
        </group>

        {/* Left & Right Emergency Exit Signs */}
        <group position={[-halfW + 0.06, 2.0, 9.6]}>
          <mesh material={materials.obsidianVelvet}>
            <boxGeometry args={[0.14, 2.4, 1.5]} />
          </mesh>
          <mesh position={[0.12, 1.48, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.52, 0.22]} />
            <meshBasicMaterial
              map={textures.exitSign}
              transparent
              opacity={cinemaMode ? 0.65 : 0.88}
            />
          </mesh>
        </group>
        <group position={[halfW - 0.06, 1.35, 2.8]}>
          <mesh material={materials.obsidianVelvet}>
            <boxGeometry args={[0.14, 2.3, 1.2]} />
          </mesh>
          <mesh position={[-0.12, 1.42, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[0.52, 0.22]} />
            <meshBasicMaterial
              map={textures.exitSign}
              transparent
              opacity={cinemaMode ? 0.65 : 0.88}
            />
          </mesh>
        </group>

        {/* Quality-Scaled Dramatic Theatrical Lighting */}
        <hemisphereLight
          ref={hemiLightRef}
          args={['#202a2e', '#050608', houseLights ? 1.15 : 0.24]}
        />

        {/* Fitted Directional House Light (casts efficient 1024 shadow map ONLY on High desktop) */}
        <directionalLight
          ref={houseDirLightRef}
          position={[0, 9.2, 10]}
          intensity={houseLights ? 1.2 : 0}
          color="#eef4f2"
          castShadow={quality.enableShadows}
          shadow-mapSize-width={quality.shadowMapSize}
          shadow-mapSize-height={quality.shadowMapSize}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
          shadow-camera-near={1}
          shadow-camera-far={24}
          shadow-bias={-0.0005}
        />

        {/* Medium & High: Dramatic Crimson Sconce & Doom Emerald Architectural Fill Lights */}
        {quality.maxPointLights >= 3 && (
          <>
            <pointLight
              ref={redFillLeftRef}
              position={[-halfW + 1.4, 5.5, 9.5]}
              intensity={4.2}
              distance={16}
              decay={2}
              color="#d92638"
            />
            <pointLight
              ref={redFillRightRef}
              position={[halfW - 1.4, 5.5, 9.5]}
              intensity={4.2}
              distance={16}
              decay={2}
              color="#d92638"
            />
          </>
        )}

        {/* High Only: Extra Deep Back Crimson & Doom Emerald Stairwell Undertone */}
        {quality.maxPointLights >= 5 && (
          <>
            <pointLight
              ref={redBackLeftRef}
              position={[halfW - 1.4, 6.8, 14.5]}
              intensity={3.6}
              distance={14}
              decay={2}
              color="#c81e30"
            />
            <pointLight
              ref={doomAccentLightRef}
              position={[-5.4, 3.6, 11.4]}
              intensity={3.5}
              distance={14}
              decay={2}
              color="#10b981"
            />
          </>
        )}
      </group>
    );
  }
);
