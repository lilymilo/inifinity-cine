import React, { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei/web/Html';
import { Play } from 'lucide-react';
import { AUDITORIUM_SPECS } from '../../data/cinemaLayout';
import { YouTubeController } from '../../hooks/useYouTubePlayer';
import { QualitySettings } from '../../hooks/useDeviceProfile';

interface CinemaScreenProps {
  youtube: YouTubeController;
  cinemaMode: boolean;
  houseLights: boolean;
  allowScreenPointer: boolean;
  quality: QualitySettings;
  onManualPlay: () => void;
}

const VIDEO_CSS_WIDTH = 1280;
const VIDEO_CSS_HEIGHT = 720;
const VIDEO_DISTANCE_FACTOR = 3.555;
const VIDEO_WORLD_WIDTH = (VIDEO_CSS_WIDTH * VIDEO_DISTANCE_FACTOR) / 400; // ~11.38 m
const VIDEO_WORLD_HEIGHT = (VIDEO_CSS_HEIGHT * VIDEO_DISTANCE_FACTOR) / 400; // ~6.40 m

export const CinemaScreen: React.FC<CinemaScreenProps> = memo(
  ({
    youtube,
    cinemaMode,
    houseLights,
    allowScreenPointer,
    quality,
    onManualPlay,
  }) => {
    const { invalidate } = useThree();
    const { screenWidthM, screenHeightM, screenCenterY, roomDepthM } =
      AUDITORIUM_SPECS;

    const bounceCenterRef = useRef<THREE.PointLight>(null);
    const bounceLeftRef = useRef<THREE.PointLight>(null);
    const bounceRightRef = useRef<THREE.PointLight>(null);
    const beamMatRef = useRef<THREE.MeshBasicMaterial>(null);

    const lightLevelRef = useRef(0.4);
    const pulsePhaseRef = useRef(0);

    // Shared materials (properly disposed on unmount)
    const materials = useMemo(() => {
      return {
        backing: new THREE.MeshStandardMaterial({
          color: '#0a0c10',
          emissive: new THREE.Color('#0d1614'),
          emissiveIntensity: 0.4,
          roughness: 0.62,
          metalness: 0.18,
        }),
        bezel: new THREE.MeshStandardMaterial({
          color: '#090b0f',
          roughness: 0.55,
          metalness: 0.6,
        }),
        velvetMask: new THREE.MeshStandardMaterial({
          color: '#040507',
          roughness: 0.97,
          metalness: 0.04,
        }),
        railAccent: new THREE.MeshStandardMaterial({
          color: '#163026',
          emissive: new THREE.Color('#10b981'),
          emissiveIntensity: 0.25,
          roughness: 0.3,
          metalness: 0.8,
        }),
      };
    }, []);

    useEffect(() => {
      return () => {
        Object.values(materials).forEach((m) => m.dispose());
      };
    }, [materials]);

    const beamConfig = useMemo(() => {
      const start = new THREE.Vector3(0, 7.65, roomDepthM - 0.15);
      const end = new THREE.Vector3(0, screenCenterY, 0.35);
      const dir = end.clone().sub(start);
      const length = dir.length();
      const mid = start.clone().addScaledVector(dir, 0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, -1, 0),
        dir.clone().normalize()
      );
      return { mid, length, quat };
    }, [roomDepthM, screenCenterY]);

    const sideMaskWidth = Math.max(
      0.2,
      (screenWidthM - VIDEO_WORLD_WIDTH) / 2 + 0.15
    );
    const sideMaskOffsetX = VIDEO_WORLD_WIDTH / 2 + sideMaskWidth / 2 - 0.04;

    // Trigger single transition invalidate when playback or lighting state changes
    useEffect(() => {
      invalidate();
    }, [youtube.isPlaying, cinemaMode, houseLights, quality, invalidate]);

    // Lightweight throttled screen bounce pulse (~8 Hz ONLY on Medium/High desktop while playing!).
    // On Low/Mobile or when paused: 0 Hz WebGL work so the device devotes full resources to YouTube decoding!
    useEffect(() => {
      if (!youtube.isPlaying || !quality.dynamicScreenPulse) return;
      const timer = window.setInterval(() => {
        pulsePhaseRef.current += 0.22;
        invalidate();
      }, 125);
      return () => window.clearInterval(timer);
    }, [youtube.isPlaying, quality.dynamicScreenPulse, invalidate]);

    useFrame((_, delta) => {
      const dt = Math.min(delta, 0.05);
      const targetLevel = youtube.isPlaying
        ? 1.0
        : cinemaMode
          ? 0.55
          : houseLights
            ? 0.32
            : 0.44;

      let settling = false;
      if (Math.abs(lightLevelRef.current - targetLevel) > 0.006) {
        lightLevelRef.current = THREE.MathUtils.lerp(
          lightLevelRef.current,
          targetLevel,
          1 - Math.exp(-3.6 * dt)
        );
        settling = true;
      } else {
        lightLevelRef.current = targetLevel;
      }

      const lvl = lightLevelRef.current;
      const t = pulsePhaseRef.current;
      const flickerA =
        youtube.isPlaying && quality.dynamicScreenPulse
          ? 0.9 + 0.1 * Math.sin(t * 1.4)
          : 1.0;
      const flickerB =
        youtube.isPlaying && quality.dynamicScreenPulse
          ? 0.9 + 0.1 * Math.cos(t * 1.1)
          : 1.0;

      if (bounceCenterRef.current) {
        bounceCenterRef.current.intensity =
          24 * lvl * flickerA * (houseLights ? 0.65 : 1.0);
      }
      if (bounceLeftRef.current) {
        bounceLeftRef.current.intensity = 13 * lvl * flickerB;
      }
      if (bounceRightRef.current) {
        bounceRightRef.current.intensity = 13 * lvl * flickerA;
      }
      if (beamMatRef.current) {
        const targetOp = houseLights ? 0.006 : youtube.isPlaying ? 0.03 : 0.015;
        if (Math.abs(beamMatRef.current.opacity - targetOp) > 0.001) {
          beamMatRef.current.opacity = THREE.MathUtils.lerp(
            beamMatRef.current.opacity,
            targetOp,
            1 - Math.exp(-3.5 * dt)
          );
          settling = true;
        }
      }

      materials.backing.emissiveIntensity = youtube.isPlaying ? 0.65 : 0.28;
      materials.railAccent.emissiveIntensity = cinemaMode ? 0.32 : 0.18;

      if (settling) {
        invalidate();
      }
    });

    return (
      <group name="cinema-projection-screen">
        {/* Matte silver projection backing plane */}
        <mesh position={[0, screenCenterY, 0.02]} material={materials.backing}>
          <planeGeometry
            args={[VIDEO_WORLD_WIDTH + 0.08, VIDEO_WORLD_HEIGHT + 0.08]}
          />
        </mesh>

        {/* Top & bottom brushed gunmetal trim bezels */}
        <mesh
          position={[0, screenCenterY + VIDEO_WORLD_HEIGHT / 2 + 0.07, 0.06]}
          material={materials.bezel}
        >
          <boxGeometry args={[VIDEO_WORLD_WIDTH + 0.28, 0.14, 0.12]} />
        </mesh>
        <mesh
          position={[0, screenCenterY - VIDEO_WORLD_HEIGHT / 2 - 0.07, 0.06]}
          material={materials.bezel}
        >
          <boxGeometry args={[VIDEO_WORLD_WIDTH + 0.28, 0.14, 0.12]} />
        </mesh>

        {/* Matte Black Velvet Side Masking Curtains framing the 16:9 trailer */}
        <mesh
          position={[-sideMaskOffsetX, screenCenterY, 0.12]}
          material={materials.velvetMask}
        >
          <boxGeometry args={[sideMaskWidth, screenHeightM + 0.45, 0.18]} />
        </mesh>
        <mesh
          position={[sideMaskOffsetX, screenCenterY, 0.12]}
          material={materials.velvetMask}
        >
          <boxGeometry args={[sideMaskWidth, screenHeightM + 0.45, 0.18]} />
        </mesh>

        {/* Subtle Doom-emerald metallic edge trim along masking rails */}
        <mesh
          position={[-VIDEO_WORLD_WIDTH / 2 - 0.05, screenCenterY, 0.22]}
          material={materials.railAccent}
        >
          <boxGeometry args={[0.025, VIDEO_WORLD_HEIGHT, 0.02]} />
        </mesh>
        <mesh
          position={[VIDEO_WORLD_WIDTH / 2 + 0.05, screenCenterY, 0.22]}
          material={materials.railAccent}
        >
          <boxGeometry args={[0.025, VIDEO_WORLD_HEIGHT, 0.02]} />
        </mesh>

        {/* Official YouTube Trailer Embedded Directly onto the 3D Projection Plane */}
        <Html
          transform
          position={[0, screenCenterY, 0.09]}
          distanceFactor={VIDEO_DISTANCE_FACTOR}
          zIndexRange={[10, 1]}
          pointerEvents={allowScreenPointer ? 'auto' : 'none'}
        >
          <div
            className="yt-cinema-surface"
            style={{
              width: `${VIDEO_CSS_WIDTH}px`,
              height: `${VIDEO_CSS_HEIGHT}px`,
            }}
          >
            <div ref={youtube.containerRef} className="yt-player-host" />
            <div className="yt-projection-vignette" />

            {!youtube.hasStarted && (
              <div className="yt-standby-overlay">
                <div className="yt-standby-kicker">Cinépolis Ekalokasari</div>
                <div className="yt-standby-title">AVENGERS: DOOMSDAY</div>
                <button
                  type="button"
                  className="yt-standby-play-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onManualPlay();
                  }}
                >
                  <Play size={22} fill="currentColor" strokeWidth={1.5} />
                  <span>Play Trailer</span>
                </button>
              </div>
            )}
          </div>
        </Html>

        {/* Primary Central Screen Bounce Light (always active, lightweight) */}
        <pointLight
          ref={bounceCenterRef}
          position={[0, screenCenterY - 0.2, 2.4]}
          intensity={14}
          distance={24}
          decay={1.65}
          color="#d2e8e1"
        />

        {/* Secondary Doom-Emerald & Crimson Side Screen Bounce (High preset only) */}
        {quality.maxPointLights >= 5 && (
          <>
            <pointLight
              ref={bounceLeftRef}
              position={[-4.4, screenCenterY - 0.4, 2.0]}
              intensity={9}
              distance={18}
              decay={1.8}
              color="#22996a"
            />
            <pointLight
              ref={bounceRightRef}
              position={[4.4, screenCenterY - 0.4, 2.0]}
              intensity={9}
              distance={18}
              decay={1.8}
              color="#c42836"
            />
          </>
        )}

        {/* Subtle Volumetric Projector Beam (Medium Desktop / High only) */}
        {quality.volumetricBeam && (
          <mesh position={beamConfig.mid} quaternion={beamConfig.quat}>
            <cylinderGeometry args={[0.28, 3.2, beamConfig.length, 16, 1, true]} />
            <meshBasicMaterial
              ref={beamMatRef}
              color="#a7d4c8"
              transparent
              opacity={0.016}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}
      </group>
    );
  }
);
