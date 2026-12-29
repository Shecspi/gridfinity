import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { requestPreview } from '@/geometry/geometryClient';
import type { BinDims } from '@/geometry/protocol';

interface Preview3DProps {
  dims: BinDims | null;
}

interface SceneState {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
}

type PreviewState = 'empty' | 'loading' | 'ready' | 'error';

export function Preview3D({ dims }: Preview3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SceneState | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<PreviewState>('empty');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError('3D-превью недоступно в этом браузере');
      return;
    }
    setWebglError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);
    camera.position.set(120, 140, 200);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.rotateSpeed = 0.8;
    controls.zoomSpeed = 0.8;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x9c968c, 1.15));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.7);
    keyLight.position.set(140, 260, 180);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.5);
    fillLight.position.set(-180, 90, -140);
    scene.add(fillLight);

    const mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({
        color: 0xe3dfd6,
        roughness: 0.85,
        metalness: 0.02,
        flatShading: true,
      }),
    );
    mesh.visible = false;
    scene.add(mesh);

    sceneRef.current = { renderer, scene, camera, controls, mesh };

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      mesh.geometry.dispose();
      mesh.material.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (dims === null) {
      const state = sceneRef.current;
      if (state) state.mesh.visible = false;
      setPreviewState('empty');
      setErrorMessage(null);
      return;
    }
    let cancelled = false;
    setPreviewState('loading');
    setErrorMessage(null);
    requestPreview({ w: dims.w, d: dims.d, h: dims.h })
      .then((response) => {
        if (cancelled) return;
        const state = sceneRef.current;
        if (!state) return;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(response.positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(response.indices, 1));
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        const previous = state.mesh.geometry;
        state.mesh.geometry = geometry;
        previous.dispose();
        state.mesh.visible = true;

        const box = geometry.boundingBox;
        if (box) {
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const radius = size.length() / 2;
          const fov = THREE.MathUtils.degToRad(state.camera.fov);
          const distance = (radius / Math.sin(fov / 2)) * 1.12;
          const direction = new THREE.Vector3(1.0, 0.62, 1.2).normalize();
          state.camera.position.copy(center).addScaledVector(direction, distance);
          state.camera.near = Math.max(0.5, distance / 100);
          state.camera.far = Math.max(2000, distance * 10);
          state.camera.updateProjectionMatrix();
          state.controls.target.copy(center);
          state.controls.minDistance = distance * 0.45;
          state.controls.maxDistance = distance * 2.2;
          state.controls.update();
        }
        setPreviewState('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setPreviewState('error');
        setErrorMessage(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [dims?.w, dims?.d, dims?.h]);

  const failed = webglError !== null || previewState === 'error';
  const stateAttribute = failed ? 'error' : previewState;

  return (
    <div
      className="preview-grid relative h-[318px] overflow-hidden rounded-[10px] border border-border"
      data-testid="preview-3d"
      data-preview-state={stateAttribute}
    >
      <div ref={containerRef} className="absolute inset-0" />
      <span className="pointer-events-none absolute left-2.5 top-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A8A29E]">
        3D
      </span>
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-xs text-muted-foreground">
          {webglError ?? `Не удалось построить 3D-превью${errorMessage ? `: ${errorMessage}` : ''}`}
        </div>
      ) : previewState === 'loading' ? (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
          Готовим 3D…
        </div>
      ) : previewState === 'ready' ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[11.5px] text-[#A8A29E]">
          Потяните, чтобы повернуть
        </div>
      ) : null}
    </div>
  );
}
