import React, { Component, ErrorInfo, memo, ReactNode, Suspense } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { SeatData } from '../../data/cinemaLayout';
import { DeviceProfile, QualitySettings } from '../../hooks/useDeviceProfile';
import { YouTubeController } from '../../hooks/useYouTubePlayer';
import { AuditoriumArchitecture } from './AuditoriumArchitecture';
import { CinemaSeats } from './CinemaSeats';
import { CinemaScreen } from './CinemaScreen';
import { CameraRig } from './CameraRig';

export interface CinemaCanvasProps {
  activePovSeat: SeatData;
  selectedSeatIds: string[];
  onToggleSeat: (seatId: string) => void;
  viewMode: 'pov' | 'overview';
  cinemaMode: boolean;
  houseLights: boolean;
  lookLocked: boolean;
  allowScreenPointer: boolean;
  resetSignal: number;
  device: DeviceProfile;
  quality: QualitySettings;
  youtube: YouTubeController;
  onManualPlay: () => void;
}

class WebGLErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('WebGL Cinema Simulator Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="webgl-fallback">
          <h2>WebGL Renderer Unavailable</h2>
          <p>
            {this.state.message ||
              'Please enable hardware acceleration / WebGL in your browser.'}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export const CinemaCanvas: React.FC<CinemaCanvasProps> = memo(
  ({
    activePovSeat,
    selectedSeatIds,
    onToggleSeat,
    viewMode,
    cinemaMode,
    houseLights,
    lookLocked,
    allowScreenPointer,
    resetSignal,
    device,
    quality,
    youtube,
    onManualPlay,
  }) => {
    return (
      <div
        className={`cinema-canvas-wrapper ${
          viewMode === 'pov' && lookLocked ? 'is-look-locked' : ''
        }`}
      >
        <WebGLErrorBoundary>
          <Canvas
            frameloop="demand"
            shadows={quality.enableShadows}
            dpr={quality.dpr}
            gl={{
              antialias: quality.antialias,
              preserveDrawingBuffer: false,
              powerPreference: device.isMobile ? 'default' : 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.04,
            }}
            camera={{
              position: [activePovSeat.x, activePovSeat.eyeY, activePovSeat.z],
              fov: 54,
              near: 0.14,
              far: 45,
            }}
          >
            <color attach="background" args={['#040507']} />
            <fog attach="fog" args={['#040507', 20, 38]} />

            <Suspense fallback={null}>
              <AuditoriumArchitecture
                houseLights={houseLights}
                cinemaMode={cinemaMode}
                quality={quality}
              />
              <CinemaScreen
                youtube={youtube}
                cinemaMode={cinemaMode}
                houseLights={houseLights}
                allowScreenPointer={allowScreenPointer}
                quality={quality}
                onManualPlay={onManualPlay}
              />
              <CinemaSeats
                selectedSeatIds={selectedSeatIds}
                activePovSeatId={activePovSeat.id}
                onToggleSeat={onToggleSeat}
                viewMode={viewMode}
                enableShadows={quality.enableShadows}
              />
              <CameraRig
                seat={activePovSeat}
                viewMode={viewMode}
                resetSignal={resetSignal}
                lookLocked={lookLocked}
                isPortrait={device.isPortrait}
              />
            </Suspense>
          </Canvas>
        </WebGLErrorBoundary>
      </div>
    );
  }
);

export default CinemaCanvas;
