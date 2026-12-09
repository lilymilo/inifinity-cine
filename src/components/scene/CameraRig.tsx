import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { AUDITORIUM_SPECS, SeatData } from '../../data/cinemaLayout';

interface CameraRigProps {
  seat: SeatData;
  viewMode: 'pov' | 'overview';
  resetSignal: number;
  lookLocked: boolean;
  isPortrait: boolean;
}

const OVERVIEW_POS_DESKTOP = new THREE.Vector3(-7.4, 7.9, 16.2);
const OVERVIEW_POS_PORTRAIT = new THREE.Vector3(0.0, 8.8, 17.2);
const OVERVIEW_TARGET = new THREE.Vector3(0.2, 3.0, 6.8);
const OVERVIEW_TARGET_PORTRAIT = new THREE.Vector3(0.0, 3.4, 5.2);

export const CameraRig: React.FC<CameraRigProps> = ({
  seat,
  viewMode,
  resetSignal,
  lookLocked,
  isPortrait,
}) => {
  const { camera, gl, size, invalidate } = useThree();
  const orbitRef = useRef<OrbitControlsImpl>(null);

  const headOffsetRef = useRef({ yaw: 0, pitch: 0 });
  const targetHeadOffsetRef = useRef({ yaw: 0, pitch: 0 });
  const zoomScaleRef = useRef(1.0);
  const targetZoomScaleRef = useRef(1.0);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const lastSinglePosRef = useRef<{ x: number; y: number } | null>(null);

  const isResettingOverviewRef = useRef(false);
  const currentLookAtRef = useRef(
    new THREE.Vector3(0, AUDITORIUM_SPECS.screenCenterY, AUDITORIUM_SPECS.screenZ)
  );
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true;
      if (viewMode === 'overview') {
        const startPos = isPortrait ? OVERVIEW_POS_PORTRAIT : OVERVIEW_POS_DESKTOP;
        const startTarget = isPortrait ? OVERVIEW_TARGET_PORTRAIT : OVERVIEW_TARGET;
        camera.position.copy(startPos);
        camera.lookAt(startTarget);
        currentLookAtRef.current.copy(startTarget);
      } else {
        camera.position.set(seat.x, seat.eyeY, seat.z);
        camera.lookAt(0, AUDITORIUM_SPECS.screenCenterY, AUDITORIUM_SPECS.screenZ);
        currentLookAtRef.current.set(
          0,
          AUDITORIUM_SPECS.screenCenterY,
          AUDITORIUM_SPECS.screenZ
        );
      }
      invalidate();
    }
  }, [camera, seat, viewMode, isPortrait, invalidate]);

  // Wake demand renderer whenever seat, viewMode, orientation, or reset changes
  useEffect(() => {
    targetHeadOffsetRef.current = { yaw: 0, pitch: 0 };
    targetZoomScaleRef.current = 1.0;
    if (viewMode === 'overview') {
      isResettingOverviewRef.current = true;
    }
    invalidate();
  }, [seat.id, resetSignal, viewMode, lookLocked, isPortrait, size.width, size.height, invalidate]);

  // Touch-safe drag & pinch-to-zoom for First-Person POV mode (wakes demand renderer on input)
  useEffect(() => {
    const dom = gl.domElement;

    const getPinchDistance = () => {
      const pts = Array.from(activePointersRef.current.values());
      if (pts.length < 2) return null;
      return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (viewMode !== 'pov' || lookLocked) return;
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointersRef.current.size === 1) {
        lastSinglePosRef.current = { x: e.clientX, y: e.clientY };
        lastPinchDistRef.current = null;
      } else if (activePointersRef.current.size === 2) {
        lastPinchDistRef.current = getPinchDistance();
        lastSinglePosRef.current = null;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (viewMode !== 'pov' || lookLocked) return;
      if (!activePointersRef.current.has(e.pointerId)) return;
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        const dist = getPinchDistance();
        if (dist !== null && lastPinchDistRef.current !== null) {
          const delta = dist - lastPinchDistRef.current;
          targetZoomScaleRef.current = THREE.MathUtils.clamp(
            targetZoomScaleRef.current - delta * 0.0018,
            0.84,
            1.14
          );
          invalidate();
        }
        lastPinchDistRef.current = dist;
      } else if (activePointersRef.current.size === 1 && lastSinglePosRef.current) {
        const dx = e.clientX - lastSinglePosRef.current.x;
        const dy = e.clientY - lastSinglePosRef.current.y;
        lastSinglePosRef.current = { x: e.clientX, y: e.clientY };

        const sensitivity = e.pointerType === 'touch' ? 0.0032 : 0.0024;
        targetHeadOffsetRef.current.yaw = THREE.MathUtils.clamp(
          targetHeadOffsetRef.current.yaw - dx * sensitivity,
          -1.2,
          1.2
        );
        targetHeadOffsetRef.current.pitch = THREE.MathUtils.clamp(
          targetHeadOffsetRef.current.pitch - dy * sensitivity,
          -0.48,
          0.7
        );
        invalidate();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) {
        lastPinchDistRef.current = null;
      }
      if (activePointersRef.current.size === 1) {
        const [remaining] = Array.from(activePointersRef.current.values());
        lastSinglePosRef.current = { x: remaining.x, y: remaining.y };
      } else if (activePointersRef.current.size === 0) {
        lastSinglePosRef.current = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (viewMode !== 'pov' || lookLocked) return;
      targetZoomScaleRef.current = THREE.MathUtils.clamp(
        targetZoomScaleRef.current + e.deltaY * 0.00035,
        0.84,
        1.14
      );
      invalidate();
    };

    const onDoubleClick = () => {
      if (viewMode === 'pov') {
        targetHeadOffsetRef.current = { yaw: 0, pitch: 0 };
        targetZoomScaleRef.current = 1.0;
        invalidate();
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    dom.addEventListener('dblclick', onDoubleClick);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('dblclick', onDoubleClick);
    };
  }, [gl, viewMode, lookLocked, invalidate]);

  useEffect(() => {
    const controls = orbitRef.current;
    if (!controls) return;
    const onStart = () => {
      isResettingOverviewRef.current = false;
    };
    const onChange = () => {
      invalidate();
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('change', onChange);
    return () => {
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('change', onChange);
    };
  }, [viewMode, invalidate]);

  const tempTargetPos = useRef(new THREE.Vector3());
  const tempBaseDir = useRef(new THREE.Vector3());
  const tempLookPoint = useRef(new THREE.Vector3());
  const tempQuatYaw = useRef(new THREE.Quaternion());
  const tempQuatPitch = useRef(new THREE.Quaternion());
  const upAxis = useRef(new THREE.Vector3(0, 1, 0));
  const rightAxis = useRef(new THREE.Vector3());

  // Demand-based frame stepping: calls invalidate() ONLY while camera is gliding/settling, then 0 FPS idle!
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const smoothPos = 1 - Math.exp(-6.2 * dt);
    const smoothLook = 1 - Math.exp(-11.5 * dt);
    let moving = false;

    if (Math.abs(zoomScaleRef.current - targetZoomScaleRef.current) > 0.001) {
      zoomScaleRef.current = THREE.MathUtils.lerp(
        zoomScaleRef.current,
        targetZoomScaleRef.current,
        smoothLook
      );
      moving = true;
    } else {
      zoomScaleRef.current = targetZoomScaleRef.current;
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = size.width / Math.max(1, size.height);
      let basePovFov = 54;
      if (aspect < 1.35) {
        const minHalfH = THREE.MathUtils.degToRad(38);
        const computedVFov = THREE.MathUtils.radToDeg(
          2 * Math.atan(Math.tan(minHalfH) / Math.max(0.42, aspect))
        );
        basePovFov = THREE.MathUtils.clamp(computedVFov, 54, 90);
      }

      const overviewFov = aspect < 1.0 ? 78 : 48;
      const desiredFov =
        viewMode === 'pov' ? basePovFov * zoomScaleRef.current : overviewFov;

      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, desiredFov, smoothPos);
        camera.updateProjectionMatrix();
        moving = true;
      } else if (camera.fov !== desiredFov) {
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      }
    }

    if (viewMode === 'pov') {
      tempTargetPos.current.set(seat.x, seat.eyeY, seat.z);
      if (camera.position.distanceToSquared(tempTargetPos.current) > 0.00004) {
        camera.position.lerp(tempTargetPos.current, smoothPos);
        moving = true;
      } else {
        camera.position.copy(tempTargetPos.current);
      }

      if (
        Math.abs(headOffsetRef.current.yaw - targetHeadOffsetRef.current.yaw) > 0.0008 ||
        Math.abs(headOffsetRef.current.pitch - targetHeadOffsetRef.current.pitch) > 0.0008
      ) {
        headOffsetRef.current.yaw = THREE.MathUtils.lerp(
          headOffsetRef.current.yaw,
          targetHeadOffsetRef.current.yaw,
          smoothLook
        );
        headOffsetRef.current.pitch = THREE.MathUtils.lerp(
          headOffsetRef.current.pitch,
          targetHeadOffsetRef.current.pitch,
          smoothLook
        );
        moving = true;
      } else {
        headOffsetRef.current.yaw = targetHeadOffsetRef.current.yaw;
        headOffsetRef.current.pitch = targetHeadOffsetRef.current.pitch;
      }

      tempBaseDir.current
        .set(
          0 - camera.position.x,
          AUDITORIUM_SPECS.screenCenterY - camera.position.y,
          AUDITORIUM_SPECS.screenZ - camera.position.z
        )
        .normalize();

      tempQuatYaw.current.setFromAxisAngle(upAxis.current, headOffsetRef.current.yaw);
      tempBaseDir.current.applyQuaternion(tempQuatYaw.current);

      rightAxis.current
        .crossVectors(tempBaseDir.current, upAxis.current)
        .normalize();
      tempQuatPitch.current.setFromAxisAngle(
        rightAxis.current,
        headOffsetRef.current.pitch
      );
      tempBaseDir.current.applyQuaternion(tempQuatPitch.current);

      tempLookPoint.current
        .copy(camera.position)
        .addScaledVector(tempBaseDir.current, 12);

      if (currentLookAtRef.current.distanceToSquared(tempLookPoint.current) > 0.0002) {
        currentLookAtRef.current.lerp(tempLookPoint.current, smoothLook);
        moving = true;
      } else {
        currentLookAtRef.current.copy(tempLookPoint.current);
      }
      camera.lookAt(currentLookAtRef.current);
    } else if (viewMode === 'overview' && orbitRef.current) {
      if (isResettingOverviewRef.current) {
        const targetPos = isPortrait ? OVERVIEW_POS_PORTRAIT : OVERVIEW_POS_DESKTOP;
        const targetLook = isPortrait ? OVERVIEW_TARGET_PORTRAIT : OVERVIEW_TARGET;
        camera.position.lerp(targetPos, smoothPos);
        orbitRef.current.target.lerp(targetLook, smoothPos);
        if (
          camera.position.distanceTo(targetPos) < 0.05 &&
          orbitRef.current.target.distanceTo(targetLook) < 0.05
        ) {
          camera.position.copy(targetPos);
          orbitRef.current.target.copy(targetLook);
          isResettingOverviewRef.current = false;
        } else {
          moving = true;
        }
        orbitRef.current.update();
      }
    }

    if (moving) {
      invalidate();
    }
  });

  return viewMode === 'overview' ? (
    <OrbitControls
      ref={orbitRef}
      makeDefault
      enableDamping
      dampingFactor={0.09}
      enableZoom
      enablePan
      minDistance={3.8}
      maxDistance={21}
      maxPolarAngle={Math.PI * 0.49}
      minPolarAngle={0.14}
      rotateSpeed={0.75}
      zoomSpeed={0.85}
      target={
        isPortrait
          ? [
              OVERVIEW_TARGET_PORTRAIT.x,
              OVERVIEW_TARGET_PORTRAIT.y,
              OVERVIEW_TARGET_PORTRAIT.z,
            ]
          : [OVERVIEW_TARGET.x, OVERVIEW_TARGET.y, OVERVIEW_TARGET.z]
      }
    />
  ) : null;
};
