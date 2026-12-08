import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Eye, Radio, RotateCcw } from 'lucide-react';
import { PassageInference } from '../engine/verificationEngine';
import {
  ApiConnectionStatus,
  IrSensorEvent,
  OperatingMode,
  RfidReadEvent,
  SystemOperationalStatus,
} from '../types/receiving';

type CameraPreset = 'overview' | 'portal' | 'pallet' | 'top';

export interface DockPortal3DProps {
  dockDoorId: string;
  stackLight: 'Green' | 'Amber' | 'Red';
  operationalStatus: SystemOperationalStatus;
  connectionStatus: ApiConnectionStatus;
  operatingMode: OperatingMode;
  passage: PassageInference;
  irEvents: IrSensorEvent[];
  recentReads: RfidReadEvent[];
  expectedCartonCount?: number;
  observedCartonCount?: number;
}

interface LiveSceneSnapshot {
  stackLight: 'Green' | 'Amber' | 'Red';
  passageDirection: PassageInference['direction'];
  ir1Active: boolean;
  ir2Active: boolean;
  antCounts: Record<1 | 2 | 3 | 4, number>;
  showRfCones: boolean;
}

interface PickedComponentInfo {
  name: string;
  role: string;
  detail: string;
}

function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#E5E9F0';
  ctx.fillRect(0, 0, 512, 512);

  // Concrete expansion grid lines
  ctx.strokeStyle = '#CFD7E3';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle concrete grain
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(148,163,184,0.14)' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCartonTexture(labelCode: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Corrugated kraft paper base
  ctx.fillStyle = '#CFA16E';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle vertical corrugation lines
  ctx.fillStyle = 'rgba(120, 74, 34, 0.08)';
  for (let x = 0; x < 256; x += 8) {
    ctx.fillRect(x, 0, 2, 256);
  }

  // Packing tape seam
  ctx.fillStyle = 'rgba(218, 190, 148, 0.72)';
  ctx.fillRect(0, 22, 256, 18);

  // White RFID/Shipping barcode label
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(36, 76, 184, 108);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 76, 184, 108);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(labelCode, 48, 104);

  // Barcode stripes
  for (let i = 0; i < 24; i++) {
    const w = i % 3 === 0 ? 4 : 2;
    ctx.fillRect(48 + i * 6.6, 118, w, 46);
  }

  // UHF RFID indicator corner
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(178, 86, 30, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('RFID', 181, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createDoorSignTexture(doorName: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(doorName.toUpperCase(), 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export const DockPortal3D: React.FC<DockPortal3DProps> = ({
  dockDoorId,
  stackLight,
  operationalStatus,
  connectionStatus,
  operatingMode,
  passage,
  irEvents,
  recentReads,
  expectedCartonCount = 5,
  observedCartonCount = 5,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [showRfCones, setShowRfCones] = useState<boolean>(true);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);
  const [selectedInfo, setSelectedInfo] = useState<PickedComponentInfo | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState<boolean>(false);

  const latestIr1 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-1');
  const latestIr2 = [...irEvents].reverse().find((e) => e.sensorId === 'IR-2');

  const antCounts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const r of recentReads) {
    antCounts[r.antenna] = (antCounts[r.antenna] || 0) + r.readCount;
  }

  const snapshotRef = useRef<LiveSceneSnapshot>({
    stackLight,
    passageDirection: passage.direction,
    ir1Active: latestIr1?.state === 'Interrupted',
    ir2Active: latestIr2?.state === 'Interrupted',
    antCounts,
    showRfCones,
  });

  snapshotRef.current = {
    stackLight,
    passageDirection: passage.direction,
    ir1Active: latestIr1?.state === 'Interrupted',
    ir2Active: latestIr2?.state === 'Interrupted',
    antCounts,
    showRfCones,
  };

  const presetTriggerRef = useRef<((preset: CameraPreset) => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [stackLight, passage.direction, irEvents, recentReads, showRfCones]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const gl = renderer.getContext();
    const debugInfo = gl?.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererStr);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 360);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EEF2F7');
    scene.fog = new THREE.Fog('#EEF2F7', 16, 42);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 640) / (container.clientHeight || 360),
      0.1,
      80
    );
    camera.position.set(5.6, 3.8, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.6;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(0, 1.25, 0);
    controls.update();

    // Lighting: 1 Hemisphere + 1 shadow-casting warm Key Directional + 1 subtle cool Fill
    const hemiLight = new THREE.HemisphereLight(0xf0f6ff, 0xcbd5e1, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.2);
    keyLight.position.set(5.5, 8.5, 6.0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    fillLight.position.set(-5, 4, -4);
    scene.add(fillLight);

    // Disposable resource registry
    const textures: THREE.Texture[] = [];
    const materials: THREE.Material[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const interactiveMeshes: THREE.Object3D[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const registerInteractive = (
      obj: THREE.Object3D,
      info: PickedComponentInfo
    ) => {
      obj.userData.componentInfo = info;
      interactiveMeshes.push(obj);
    };

    // 1. Warehouse Concrete Receiving Floor + Safety Lane Stripes
    const floorTex = createFloorTexture(maxAniso);
    textures.push(floorTex);
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.85,
        metalness: 0.05,
      })
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(18, 18)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const stripeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.55,
        metalness: 0.05,
      })
    );
    for (const sideX of [-1.75, 1.75]) {
      const lane = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.12, 0.008, 6.2)),
        stripeMat
      );
      lane.position.set(sideX, 0.004, 0.2);
      lane.receiveShadow = true;
      scene.add(lane);
    }

    // 2. Warehouse Back Wall + Dock Door 04 Roll-up Bay
    const wallGroup = new THREE.Group();
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.8,
        metalness: 0.05,
      })
    );
    const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 4.4, 0.35)), wallMat);
    leftWall.position.set(-4.35, 2.2, -2.55);
    leftWall.receiveShadow = true;
    wallGroup.add(leftWall);

    const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.5, 4.4, 0.35)), wallMat);
    rightWall.position.set(4.35, 2.2, -2.55);
    rightWall.receiveShadow = true;
    wallGroup.add(rightWall);

    const headerWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 1.1, 0.35)), wallMat);
    headerWall.position.set(0, 3.85, -2.55);
    wallGroup.add(headerWall);

    // Dock Door Roll-up Slats
    const doorSlatMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    for (let i = 0; i < 8; i++) {
      const slat = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(4.0, 0.24, 0.08)),
        doorSlatMat
      );
      slat.position.set(0, 1.45 + i * 0.26, -2.5);
      slat.receiveShadow = true;
      wallGroup.add(slat);
    }

    // Dock Door Sign
    const doorSignTex = createDoorSignTexture(dockDoorId, maxAniso);
    textures.push(doorSignTex);
    const signMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.75, 0.42, 0.08)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: doorSignTex,
          roughness: 0.35,
          metalness: 0.1,
        })
      )
    );
    signMesh.position.set(0, 3.82, -2.33);
    registerInteractive(signMesh, {
      name: dockDoorId,
      role: 'Dock Bay Boundary',
      detail: 'Primary inbound receiving bay door equipped with UHF portal & IR optical gates.',
    });
    wallGroup.add(signMesh);
    scene.add(wallGroup);

    // 3. 4-Antenna UHF RFID Portal Arch + Controller Enclosure
    const portalGroup = new THREE.Group();
    const metalFrameMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.32,
        metalness: 0.72,
      })
    );
    const antennaFaceMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d4ed8,
        roughness: 0.28,
        metalness: 0.15,
      })
    );

    const leftPost = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 2.95, 0.24)),
      metalFrameMat
    );
    leftPost.position.set(-1.55, 1.475, -0.35);
    leftPost.castShadow = true;
    leftPost.receiveShadow = true;
    portalGroup.add(leftPost);

    const rightPost = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 2.95, 0.24)),
      metalFrameMat
    );
    rightPost.position.set(1.55, 1.475, -0.35);
    rightPost.castShadow = true;
    rightPost.receiveShadow = true;
    portalGroup.add(rightPost);

    const topBeam = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(3.46, 0.22, 0.28)),
      metalFrameMat
    );
    topBeam.position.set(0, 2.96, -0.35);
    topBeam.castShadow = true;
    portalGroup.add(topBeam);

    // Antenna Panels (ANT-1..4)
    const antSpecs: Array<{
      id: 1 | 2 | 3 | 4;
      label: string;
      pos: [number, number, number];
      size: [number, number, number];
      coneRot: [number, number, number];
      conePos: [number, number, number];
    }> = [
      {
        id: 1,
        label: 'ANT-1 (Left Lower)',
        pos: [-1.42, 1.05, -0.35],
        size: [0.08, 0.65, 0.28],
        coneRot: [0, 0, -Math.PI / 2],
        conePos: [-0.82, 1.05, -0.35],
      },
      {
        id: 2,
        label: 'ANT-2 (Right Lower)',
        pos: [1.42, 1.05, -0.35],
        size: [0.08, 0.65, 0.28],
        coneRot: [0, 0, Math.PI / 2],
        conePos: [0.82, 1.05, -0.35],
      },
      {
        id: 3,
        label: 'ANT-3 (Overhead Center)',
        pos: [0, 2.82, -0.35],
        size: [0.72, 0.08, 0.28],
        coneRot: [Math.PI, 0, 0],
        conePos: [0, 2.15, -0.35],
      },
      {
        id: 4,
        label: 'ANT-4 (Inner Right Upper)',
        pos: [1.42, 2.05, -0.35],
        size: [0.08, 0.55, 0.28],
        coneRot: [0, 0, Math.PI / 2],
        conePos: [0.82, 2.0, -0.35],
      },
    ];

    const rfConeMeshes: Array<{ id: 1 | 2 | 3 | 4; mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    for (const spec of antSpecs) {
      const panel = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(...spec.size)),
        antennaFaceMat
      );
      panel.position.set(...spec.pos);
      registerInteractive(panel, {
        name: spec.label,
        role: 'Circularly Polarized UHF Antenna',
        detail: 'Captures EPC Gen2 tag backscatter during pallet portal transit.',
      });
      portalGroup.add(panel);

      const coneMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x3b82f6,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const cone = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.45, 1.15, 20, 1, true)),
        coneMat
      );
      cone.position.set(...spec.conePos);
      cone.rotation.set(...spec.coneRot);
      portalGroup.add(cone);
      rfConeMeshes.push({ id: spec.id, mesh: cone, mat: coneMat });
    }

    // Gateway Controller Box on Right Post
    const gatewayBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.42, 0.22)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.4,
          metalness: 0.5,
        })
      )
    );
    gatewayBox.position.set(1.78, 1.38, -0.35);
    gatewayBox.castShadow = true;
    registerInteractive(gatewayBox, {
      name: 'UHF Reader Edge Controller',
      role: '4-Port Impinj/Gateway Controller',
      detail: 'Aggregates tag EPC reads, RSSI telemetry, and IR timestamps for Live API polling.',
    });
    portalGroup.add(gatewayBox);

    // 4. 3-Tier Stack Light Tower (Red / Amber / Green) on Top-Right of Portal
    const towerPole = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 16)),
      metalFrameMat
    );
    towerPole.position.set(1.55, 3.25, -0.35);
    portalGroup.add(towerPole);

    const makeBeaconMat = (baseColor: number) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: baseColor,
          emissive: baseColor,
          emissiveIntensity: 0.1,
          roughness: 0.22,
          metalness: 0.1,
        })
      );

    const redBeaconMat = makeBeaconMat(0xef4444);
    const amberBeaconMat = makeBeaconMat(0xf59e0b);
    const greenBeaconMat = makeBeaconMat(0x10b981);

    const redTier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 20)),
      redBeaconMat
    );
    redTier.position.set(1.55, 3.74, -0.35);
    const amberTier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 20)),
      amberBeaconMat
    );
    amberTier.position.set(1.55, 3.59, -0.35);
    const greenTier = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 20)),
      greenBeaconMat
    );
    greenTier.position.set(1.55, 3.44, -0.35);

    for (const tier of [redTier, amberTier, greenTier]) {
      registerInteractive(tier, {
        name: 'Portal Stack Light Tower',
        role: 'Real-Time Dock Gate Indicator',
        detail: 'Reflects live API connectivity, reverse-gate safety holds, and ASN verification state.',
      });
      portalGroup.add(tier);
    }

    scene.add(portalGroup);

    // 5. IR-1 (Outer) and IR-2 (Inner) Optical Break-Beam Stanchions & Beams
    const irStanchionMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.35,
        metalness: 0.25,
      })
    );
    const irBeam1Mat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.65 })
    );
    const irBeam2Mat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.65 })
    );

    const buildIrGate = (zPos: number, idLabel: string, beamMat: THREE.MeshBasicMaterial) => {
      for (const xSide of [-1.45, 1.45]) {
        const bollard = new THREE.Mesh(
          trackGeo(new THREE.CylinderGeometry(0.055, 0.07, 1.12, 16)),
          irStanchionMat
        );
        bollard.position.set(xSide, 0.56, zPos);
        bollard.castShadow = true;
        registerInteractive(bollard, {
          name: idLabel,
          role: 'Optical Break-Beam Photoeye',
          detail:
            idLabel.includes('IR-1')
              ? 'Outer gate sensor: triggers first during normal Inbound dock entry.'
              : 'Inner gate sensor: triggers before IR-1 on hazardous Reverse / Outbound passage.',
        });
        scene.add(bollard);
      }
      const beam = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 2.86, 12)),
        beamMat
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.set(0, 0.78, zPos);
      scene.add(beam);
    };

    buildIrGate(0.85, 'IR-1 (Outer Break-Beam)', irBeam1Mat);
    buildIrGate(-1.35, 'IR-2 (Inner Break-Beam)', irBeam2Mat);

    // 6. Wooden Pallet + Labeled Cartons + Pallet Jack Assembly (animated along Z)
    const palletGroup = new THREE.Group();
    const woodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb08968,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    const palletDeck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.24, 0.08, 1.08)),
      woodMat
    );
    palletDeck.position.set(0, 0.12, 0);
    palletDeck.castShadow = true;
    palletDeck.receiveShadow = true;
    palletGroup.add(palletDeck);

    for (const rx of [-0.48, 0, 0.48]) {
      const runner = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.12, 0.08, 1.06)),
        woodMat
      );
      runner.position.set(rx, 0.04, 0);
      runner.castShadow = true;
      palletGroup.add(runner);
    }

    // Cartons on Pallet
    const cartonSlots: Array<{ label: string; pos: [number, number, number]; size: [number, number, number] }> = [
      { label: 'EPC001', pos: [-0.3, 0.42, 0.22], size: [0.5, 0.5, 0.46] },
      { label: 'EPC002', pos: [0.28, 0.42, 0.22], size: [0.5, 0.5, 0.46] },
      { label: 'EPC003', pos: [-0.3, 0.42, -0.26], size: [0.5, 0.5, 0.44] },
      { label: 'EPC004', pos: [0.28, 0.42, -0.26], size: [0.5, 0.5, 0.44] },
      { label: 'EPC005', pos: [0.0, 0.9, 0.0], size: [0.58, 0.46, 0.5] },
    ];

    cartonSlots.forEach((slot) => {
      const tex = createCartonTexture(slot.label, maxAniso);
      textures.push(tex);
      const cMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.78,
          metalness: 0.02,
        })
      );
      const box = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(...slot.size)),
        cMat
      );
      box.position.set(...slot.pos);
      box.castShadow = true;
      box.receiveShadow = true;
      registerInteractive(box, {
        name: `Carton (${slot.label})`,
        role: 'UHF-Tagged Shipment Unit',
        detail: `Observed ${observedCartonCount}/${expectedCartonCount} expected cartons · Direction: ${passage.direction}.`,
      });
      palletGroup.add(box);
    });

    // Pallet Jack Handle & Forks
    const jackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xea580c,
        roughness: 0.35,
        metalness: 0.45,
      })
    );
    const jackStem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 1.05, 12)),
      jackMat
    );
    jackStem.position.set(0, 0.62, 0.72);
    jackStem.rotation.x = 0.24;
    jackStem.castShadow = true;
    palletGroup.add(jackStem);

    const jackGrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.34, 0.05, 0.06)),
      metalFrameMat
    );
    jackGrip.position.set(0, 1.12, 0.85);
    palletGroup.add(jackGrip);

    palletGroup.position.set(0, 0, 0.3);
    scene.add(palletGroup);

    // Camera Presets
    const applyPreset = (preset: CameraPreset) => {
      if (preset === 'overview') {
        camera.position.set(5.6, 3.8, 6.2);
        controls.target.set(0, 1.25, 0);
      } else if (preset === 'portal') {
        camera.position.set(0.35, 2.1, 4.9);
        controls.target.set(0, 1.45, -0.35);
      } else if (preset === 'pallet') {
        camera.position.set(2.5, 1.65, 2.75);
        controls.target.set(0, 0.65, palletGroup.position.z);
      } else {
        camera.position.set(0, 7.6, 2.1);
        controls.target.set(0, 0.6, -0.2);
      }
      controls.update();
      requestRender();
    };
    presetTriggerRef.current = applyPreset;

    // Raycaster for click inspection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      if (hits.length > 0) {
        const info = hits[0].object.userData.componentInfo as PickedComponentInfo | undefined;
        if (info) setSelectedInfo(info);
      } else {
        setSelectedInfo(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(220, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // Animation / Demand-Render Loop
    let animFrame = 0;
    let lastTime = performance.now();
    let dirty = true;

    const requestRender = () => {
      dirty = true;
    };
    requestRenderRef.current = requestRender;

    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('change', onControlChange);

    const tick = (now: number) => {
      animFrame = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const snap = snapshotRef.current;

      // Stack light beacon intensities
      redBeaconMat.emissiveIntensity = snap.stackLight === 'Red' ? 2.4 : 0.08;
      amberBeaconMat.emissiveIntensity = snap.stackLight === 'Amber' ? 2.2 : 0.08;
      greenBeaconMat.emissiveIntensity = snap.stackLight === 'Green' ? 2.3 : 0.08;

      // IR beam color & opacity
      irBeam1Mat.color.setHex(snap.ir1Active ? 0xef4444 : 0x0ea5e9);
      irBeam1Mat.opacity = snap.ir1Active ? 0.92 : 0.5;
      irBeam2Mat.color.setHex(snap.ir2Active ? 0xef4444 : 0x0ea5e9);
      irBeam2Mat.opacity = snap.ir2Active ? 0.92 : 0.5;

      // RF cone visibility & read activity scaling
      for (const coneObj of rfConeMeshes) {
        coneObj.mesh.visible = snap.showRfCones;
        const count = snap.antCounts[coneObj.id] || 0;
        const activeBoost = count > 0 ? Math.min(0.32, 0.14 + count * 0.015) : 0.07;
        coneObj.mat.opacity = activeBoost;
        coneObj.mat.color.setHex(count > 0 ? 0x2563eb : 0x94a3b8);
      }

      // Smoothly damp pallet Z-position based on IR passage direction
      const targetZ =
        snap.passageDirection === 'Inbound'
          ? -1.25
          : snap.passageDirection === 'Outbound / Reverse'
          ? 1.15
          : snap.passageDirection === 'Indeterminate'
          ? -0.25
          : 0.35;

      const prevZ = palletGroup.position.z;
      palletGroup.position.z = THREE.MathUtils.damp(prevZ, targetZ, 4.5, dt);
      const moving = Math.abs(palletGroup.position.z - targetZ) > 0.005;

      const controlsUpdated = controls.update();
      if (dirty || moving || controlsUpdated || !isSoftwareGl) {
        renderer.render(scene, camera);
        dirty = false;
      }
    };

    // Initial synchronous draw for immediate frame readiness
    renderer.render(scene, camera);
    animFrame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animFrame);
      resizeObserver.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [dockDoorId, expectedCartonCount, observedCartonCount, passage.direction]);

  const handlePresetClick = (preset: CameraPreset) => {
    setCameraPreset(preset);
    presetTriggerRef.current?.(preset);
  };

  if (webglUnsupported) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
        3D WebGL context is unavailable in this browser environment. Telemetry status: {operationalStatus} · Stack Light: {stackLight}.
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl border border-[#EBECEF] bg-[#F7F7F9] overflow-hidden shadow-2xs">
      {/* Top-Left Compact 3D Telemetry Readout */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2 pointer-events-none pr-3">
        <span className="px-2.5 py-1 rounded-xl bg-white/95 border border-[#EBECEF] text-[11px] font-semibold text-[#252525] shadow-2xs">
          {dockDoorId} · Stack Light:{' '}
          <strong
            className={
              stackLight === 'Green'
                ? 'text-[#0E834B]'
                : stackLight === 'Red'
                ? 'text-[#B92D32]'
                : 'text-[#9A6B00]'
            }
          >
            {stackLight}
          </strong>
        </span>
        <span className="px-2.5 py-1 rounded-xl bg-white/95 border border-[#EBECEF] text-[11px] font-mono text-[#777777] shadow-2xs">
          {operationalStatus} · {passage.direction}
        </span>
      </div>

      {/* Top-Right Selected Component Card */}
      {selectedInfo && (
        <div
          role="region"
          aria-label="Selected 3D Component Details"
          className="absolute top-14 sm:top-3 right-3 z-10 max-w-xs bg-white border border-[#EBECEF] rounded-xl p-3 shadow-sm text-xs space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[#252525]">{selectedInfo.name}</span>
            <button
              type="button"
              onClick={() => setSelectedInfo(null)}
              className="text-[#777777] hover:text-[#252525] cursor-pointer text-[11px] font-semibold px-2 py-1"
            >
              Close
            </button>
          </div>
          <div className="text-[11px] font-semibold text-[#FF5A1F]">
            {selectedInfo.role}
          </div>
          <p className="text-[11px] text-[#777777] leading-snug">
            {selectedInfo.detail}
          </p>
        </div>
      )}

      {/* Three.js Canvas Mount */}
      <div
        ref={mountRef}
        className="w-full h-[290px] sm:h-[400px] cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D warehouse dock-door RFID portal model"
      />

      {/* Collapsible Bottom Control Dock (solid bg) */}
      <div className="border-t border-[#EBECEF] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-[#777777]">
          <Eye className="w-3.5 h-3.5 text-[#777777] shrink-0" aria-hidden="true" />
          <span className="font-semibold text-[#252525]">3D Dock Portal View</span>
          {!controlsCollapsed && (
            <span className="text-[11px] text-[#777777] hidden md:inline">
              · Drag to orbit, scroll to zoom, click any component to inspect
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!controlsCollapsed && (
            <>
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'portal', label: 'Portal Gate' },
                  { id: 'pallet', label: 'Pallet' },
                  { id: 'top', label: 'Top Plan' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset.id)}
                  className={`min-h-[38px] sm:min-h-[30px] px-3 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                    cameraPreset === preset.id
                      ? 'bg-[#FFF0E8] border-[#FFD6C4] text-[#FF5A1F]'
                      : 'bg-white border-[#EBECEF] text-[#252525] hover:bg-[#F7F7F9]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setShowRfCones((v) => !v)}
                className={`min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1 px-3 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors ${
                  showRfCones
                    ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                    : 'bg-white border-[#EBECEF] text-[#252525] hover:bg-[#F7F7F9]'
                }`}
              >
                <Radio className="w-3 h-3" aria-hidden="true" />
                <span>RF Beams</span>
              </button>

              <button
                type="button"
                onClick={() => handlePresetClick('overview')}
                className="min-h-[38px] sm:min-h-[30px] min-w-[38px] sm:min-w-[30px] inline-flex items-center justify-center px-2 py-1 rounded-full border border-[#EBECEF] bg-white text-[11px] font-medium text-[#777777] hover:bg-[#F7F7F9] cursor-pointer"
                aria-label="Reset 3D camera"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setControlsCollapsed((v) => !v)}
            className="min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#EBECEF] bg-[#F7F7F9] text-[11px] font-semibold text-[#252525] hover:bg-[#EBECEF] cursor-pointer"
          >
            {controlsCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Explicit disconnected notice strip when offline in live mode */}
      {operatingMode === 'live' && connectionStatus.state === 'error' && (
        <div className="bg-[#FDECEC] border-t border-[#F8C4C6] px-4 py-1.5 text-[11px] font-semibold text-[#B92D32]">
          3D Stack Light set to Red Fault: {connectionStatus.message}
        </div>
      )}
    </div>
  );
};
