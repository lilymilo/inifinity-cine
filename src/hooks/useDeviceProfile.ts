import { useEffect, useMemo, useState } from 'react';

export type QualityPreset = 'low' | 'medium' | 'high';

export interface QualitySettings {
  preset: QualityPreset;
  dpr: [number, number];
  antialias: boolean;
  enableShadows: boolean;
  shadowMapSize: number;
  maxPointLights: number; // 1 = low, 3 = medium, 5 = high
  volumetricBeam: boolean;
  dynamicScreenPulse: boolean; // Throttled cinema light pulse during playback
  showCeilingSpeakers: boolean;
  signTextureScale: number; // 0.5 (low), 0.75 (med), 1.0 (high)
}

export interface DeviceProfile {
  width: number;
  height: number;
  aspect: number;
  isMobile: boolean;
  isTablet: boolean;
  isPortrait: boolean;
  isTouch: boolean;
  isLowPower: boolean;
  recommendedPreset: QualityPreset;
}

function readDeviceProfile(): DeviceProfile {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const height = typeof window !== 'undefined' ? window.innerHeight : 900;
  const aspect = width / Math.max(1, height);
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const minDim = Math.min(width, height);
  const isMobile = minDim < 640 || (isTouch && width < 820);
  const isTablet = !isMobile && (minDim < 960 || (isTouch && width < 1180));
  const isPortrait = height > width;

  const cores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 6;
  const navMem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
      : 4;

  const isLowPower = (isMobile && (cores <= 4 || navMem <= 4)) || cores <= 2;

  let recommendedPreset: QualityPreset = 'high';
  if (isLowPower) {
    recommendedPreset = 'low';
  } else if (isMobile || isTablet || cores <= 6) {
    recommendedPreset = 'medium';
  }

  return {
    width,
    height,
    aspect,
    isMobile,
    isTablet,
    isPortrait,
    isTouch,
    isLowPower,
    recommendedPreset,
  };
}

export function resolveQualitySettings(
  preset: QualityPreset,
  device: DeviceProfile
): QualitySettings {
  if (preset === 'low') {
    return {
      preset: 'low',
      dpr: [1, 1],
      antialias: false,
      enableShadows: false,
      shadowMapSize: 512,
      maxPointLights: 1,
      volumetricBeam: false,
      dynamicScreenPulse: false,
      showCeilingSpeakers: false,
      signTextureScale: 0.5,
    };
  }

  if (preset === 'medium') {
    return {
      preset: 'medium',
      dpr: device.isMobile ? [1, 1.35] : [1, 1.5],
      antialias: !device.isMobile,
      enableShadows: false,
      shadowMapSize: 512,
      maxPointLights: 3,
      volumetricBeam: !device.isMobile,
      dynamicScreenPulse: !device.isMobile,
      showCeilingSpeakers: true,
      signTextureScale: 0.75,
    };
  }

  return {
    preset: 'high',
    dpr: device.isMobile ? [1, 1.6] : [1, 2],
    antialias: true,
    enableShadows: !device.isMobile,
    shadowMapSize: 1024,
    maxPointLights: 5,
    volumetricBeam: true,
    dynamicScreenPulse: true,
    showCeilingSpeakers: true,
    signTextureScale: 1.0,
  };
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => readDeviceProfile());

  useEffect(() => {
    let rafId = 0;
    const handleResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setProfile(readDeviceProfile());
      });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return profile;
}

export function useQualitySettings(
  preset: QualityPreset,
  device: DeviceProfile
): QualitySettings {
  return useMemo(() => resolveQualitySettings(preset, device), [preset, device]);
}
