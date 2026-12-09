import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ThreeEvent, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei/web/Html';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_SEATS, SeatData } from '../../data/cinemaLayout';

interface CinemaSeatsProps {
  selectedSeatIds: string[];
  activePovSeatId: string;
  onToggleSeat: (seatId: string) => void;
  viewMode: 'pov' | 'overview';
  enableShadows: boolean;
}

// Restrained luxury theatrical 3D seat state colors
const COLOR_POV_BODY = new THREE.Color('#141921');
const COLOR_POV_HEAD = new THREE.Color('#1b242c');
const COLOR_AVAILABLE = new THREE.Color('#1f2836');
const COLOR_OCCUPIED = new THREE.Color('#28161a');
const COLOR_SELECTED = new THREE.Color('#dcdce0');
const COLOR_SELECTED_ACTIVE = new THREE.Color('#f5f5f7');
const COLOR_HOVER_AVAILABLE = new THREE.Color('#526074');

export const CinemaSeats: React.FC<CinemaSeatsProps> = memo(
  ({
    selectedSeatIds,
    activePovSeatId,
    onToggleSeat,
    viewMode,
    enableShadows,
  }) => {
    const { invalidate } = useThree();
    const count = ALL_SEATS.length;
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

    const bodyRef = useRef<THREE.InstancedMesh>(null);
    const headrestRef = useRef<THREE.InstancedMesh>(null);
    const frameRef = useRef<THREE.InstancedMesh>(null);
    const ringGeoRef = useRef<THREE.RingGeometry>(null);

    const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

    const selectedSeats = useMemo(
      () => ALL_SEATS.filter((s) => selectedSet.has(s.id)),
      [selectedSet]
    );

    const activePovSeat = useMemo(
      () => ALL_SEATS.find((s) => s.id === activePovSeatId) ?? ALL_SEATS[0],
      [activePovSeatId]
    );

    // 3 merged InstancedMesh geometries for all 276 seats (body, headrest, metallic frame)
    const { seatBodyGeo, headrestGeo, seatFrameGeo, materials } = useMemo(() => {
      const cushion = new THREE.BoxGeometry(0.47, 0.13, 0.45);
      cushion.rotateX(-0.06);
      cushion.translate(0, 0.39, -0.03);

      const backrest = new THREE.BoxGeometry(0.47, 0.72, 0.11);
      backrest.rotateX(0.2);
      backrest.translate(0, 0.67, 0.17);

      const mergedBody = mergeGeometries([cushion, backrest], false);
      cushion.dispose();
      backrest.dispose();

      const head = new THREE.BoxGeometry(0.45, 0.21, 0.13);
      head.rotateX(0.14);
      head.translate(0, 0.96, 0.23);

      const base = new THREE.BoxGeometry(0.28, 0.34, 0.28);
      base.translate(0, 0.17, 0.02);

      const leftArm = new THREE.BoxGeometry(0.075, 0.085, 0.42);
      leftArm.translate(-0.265, 0.58, -0.01);

      const rightArm = new THREE.BoxGeometry(0.075, 0.085, 0.42);
      rightArm.translate(0.265, 0.58, -0.01);

      const cup = new THREE.CylinderGeometry(0.044, 0.038, 0.08, 8);
      cup.translate(0.265, 0.59, -0.21);

      const mergedFrame = mergeGeometries([base, leftArm, rightArm, cup], false);
      base.dispose();
      leftArm.dispose();
      rightArm.dispose();
      cup.dispose();

      const mats = {
        body: new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.72,
          metalness: 0.1,
        }),
        headrest: new THREE.MeshStandardMaterial({
          color: '#ffffff',
          roughness: 0.44,
          metalness: 0.22,
        }),
        frame: new THREE.MeshStandardMaterial({
          color: '#12161b',
          roughness: 0.38,
          metalness: 0.52,
        }),
      };

      return {
        seatBodyGeo: mergedBody,
        headrestGeo: head,
        seatFrameGeo: mergedFrame,
        materials: mats,
      };
    }, []);

    useEffect(() => {
      return () => {
        seatBodyGeo.dispose();
        headrestGeo.dispose();
        seatFrameGeo.dispose();
        materials.body.dispose();
        materials.headrest.dispose();
        materials.frame.dispose();
      };
    }, [seatBodyGeo, headrestGeo, seatFrameGeo, materials]);

    // Populate static transforms once
    useEffect(() => {
      const dummy = new THREE.Object3D();
      ALL_SEATS.forEach((seat, i) => {
        dummy.position.set(seat.x, seat.floorY, seat.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyRef.current?.setMatrixAt(i, dummy.matrix);
        headrestRef.current?.setMatrixAt(i, dummy.matrix);
        frameRef.current?.setMatrixAt(i, dummy.matrix);
      });

      [bodyRef, headrestRef, frameRef].forEach((ref) => {
        if (ref.current) {
          ref.current.instanceMatrix.needsUpdate = true;
          ref.current.computeBoundingSphere();
        }
      });
      invalidate();
    }, [invalidate]);

    // Synchronize 3D seat colors with Available / Selected / Occupied states
    useEffect(() => {
      const c = new THREE.Color();
      const cHead = new THREE.Color();

      ALL_SEATS.forEach((seat, i) => {
        const isSelected = selectedSet.has(seat.id);
        const isActivePov = seat.id === activePovSeatId;
        const isHovered = hoveredIndex === i;

        if (viewMode === 'overview') {
          if (seat.status === 'occupied') {
            c.copy(COLOR_OCCUPIED);
            cHead.copy(COLOR_OCCUPIED).multiplyScalar(1.08);
          } else if (isSelected) {
            c.copy(isActivePov ? COLOR_SELECTED_ACTIVE : COLOR_SELECTED);
            cHead.copy(COLOR_SELECTED_ACTIVE);
          } else if (isHovered) {
            c.copy(COLOR_HOVER_AVAILABLE);
            cHead.copy(COLOR_HOVER_AVAILABLE).multiplyScalar(1.1);
          } else {
            c.copy(COLOR_AVAILABLE);
            cHead.copy(COLOR_AVAILABLE).multiplyScalar(1.16);
          }
        } else {
          // Photorealistic dark velvet inside Seat POV / Cinema Mode
          c.copy(COLOR_POV_BODY);
          cHead.copy(COLOR_POV_HEAD);
        }

        bodyRef.current?.setColorAt(i, c);
        headrestRef.current?.setColorAt(i, cHead);
      });

      [bodyRef, headrestRef].forEach((ref) => {
        if (ref.current && ref.current.instanceColor) {
          ref.current.instanceColor.needsUpdate = true;
        }
      });
      invalidate();
    }, [selectedSet, activePovSeatId, hoveredIndex, viewMode, invalidate]);

    const handleSeatClick = (e: ThreeEvent<MouseEvent>) => {
      if (e.instanceId === undefined) return;
      e.stopPropagation();
      const seat: SeatData | undefined = ALL_SEATS[e.instanceId];
      if (!seat || seat.status === 'occupied') return;
      onToggleSeat(seat.id);
    };

    const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
      if (viewMode !== 'overview') return;
      if (e.instanceId !== undefined) {
        e.stopPropagation();
        const seat = ALL_SEATS[e.instanceId];
        if (hoveredIndex !== e.instanceId) {
          setHoveredIndex(e.instanceId);
        }
        document.body.style.cursor =
          seat?.status === 'occupied' ? 'not-allowed' : 'pointer';
      }
    };

    const handlePointerOut = () => {
      if (hoveredIndex !== null) {
        setHoveredIndex(null);
      }
      document.body.style.cursor = 'auto';
    };

    const hoveredSeat =
      hoveredIndex !== null && viewMode === 'overview'
        ? ALL_SEATS[hoveredIndex]
        : null;

    return (
      <group name="cinema-seats">
        <instancedMesh
          ref={bodyRef}
          args={[seatBodyGeo, materials.body, count]}
          castShadow={enableShadows}
          receiveShadow={enableShadows}
          frustumCulled
          onClick={handleSeatClick}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
        />

        <instancedMesh
          ref={headrestRef}
          args={[headrestGeo, materials.headrest, count]}
          castShadow={enableShadows}
          receiveShadow={enableShadows}
          frustumCulled
          onClick={handleSeatClick}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
        />

        <instancedMesh
          ref={frameRef}
          args={[seatFrameGeo, materials.frame, count]}
          receiveShadow={enableShadows}
          frustumCulled
        />

        {/* Subtle floor rings under EVERY selected seat in Overview mode */}
        {viewMode === 'overview' &&
          selectedSeats.map((seat) => (
            <mesh
              key={`sel-ring-${seat.id}`}
              position={[seat.x, seat.floorY + 0.03, seat.z]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry ref={ringGeoRef} args={[0.25, 0.33, 20]} />
              <meshBasicMaterial
                color={seat.id === activePovSeatId ? '#ffffff' : '#d4d4d8'}
                side={THREE.DoubleSide}
                transparent
                opacity={seat.id === activePovSeatId ? 0.9 : 0.55}
              />
            </mesh>
          ))}

        {/* Clean pin above the active POV seat (when at least one seat is selected) */}
        {viewMode === 'overview' && selectedSeats.length > 0 && activePovSeat && (
          <Html
            position={[activePovSeat.x, activePovSeat.floorY + 1.5, activePovSeat.z]}
            center
            distanceFactor={14}
            zIndexRange={[18, 12]}
            style={{ pointerEvents: 'none' }}
          >
            <div className="seat-3d-pin">
              <span>{activePovSeat.id}</span>
            </div>
          </Html>
        )}

        {/* Hover label showing Seat ID + State */}
        {hoveredSeat && (
          <Html
            position={[hoveredSeat.x, hoveredSeat.floorY + 1.42, hoveredSeat.z]}
            center
            distanceFactor={14}
            zIndexRange={[18, 12]}
            style={{ pointerEvents: 'none' }}
          >
            <div className="seat-3d-hover">
              Seat {hoveredSeat.id}
              {hoveredSeat.status === 'occupied'
                ? ' · Occupied'
                : selectedSet.has(hoveredSeat.id)
                  ? ' · Selected'
                  : ' · Available'}
            </div>
          </Html>
        )}
      </group>
    );
  }
);
