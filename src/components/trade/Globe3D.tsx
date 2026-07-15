"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface CountryData {
  id: string;
  name: string;
  lat: number;
  lng: number;
  value: number;
  color: string;
  revenue: number;
  orders: number;
}

const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  美国: { lat: 37.0902, lng: -95.7129 },
  中国: { lat: 35.8617, lng: 104.1954 },
  德国: { lat: 51.1657, lng: 10.4515 },
  英国: { lat: 55.3781, lng: -3.4360 },
  日本: { lat: 36.2048, lng: 138.2529 },
  法国: { lat: 46.2276, lng: 2.2137 },
  澳大利亚: { lat: -25.2744, lng: 133.7751 },
  加拿大: { lat: 56.1304, lng: -106.3468 },
  巴西: { lat: -14.2350, lng: -51.9253 },
  印度: { lat: 20.5937, lng: 78.9629 },
  韩国: { lat: 35.9078, lng: 127.7669 },
  俄罗斯: { lat: 61.5240, lng: 105.3188 },
  意大利: { lat: 41.8719, lng: 12.5674 },
  西班牙: { lat: 40.4637, lng: -3.7492 },
  墨西哥: { lat: 23.6345, lng: -102.5528 },
  新加坡: { lat: 1.3521, lng: 103.8198 },
  阿联酋: { lat: 23.4241, lng: 53.8478 },
  南非: { lat: -30.5595, lng: 22.9375 },
  荷兰: { lat: 52.1326, lng: 5.2913 },
  瑞士: { lat: 46.8182, lng: 8.2275 },
};

const DEFAULT_COUNTRY_DATA: CountryData[] = [
  { id: "us", name: "美国", lat: 37.0902, lng: -95.7129, value: 45, color: "#3b82f6", revenue: 450000, orders: 320 },
  { id: "cn", name: "中国", lat: 35.8617, lng: 104.1954, value: 38, color: "#ef4444", revenue: 380000, orders: 280 },
  { id: "de", name: "德国", lat: 51.1657, lng: 10.4515, value: 28, color: "#10b981", revenue: 280000, orders: 190 },
  { id: "uk", name: "英国", lat: 55.3781, lng: -3.4360, value: 22, color: "#f59e0b", revenue: 220000, orders: 165 },
  { id: "jp", name: "日本", lat: 36.2048, lng: 138.2529, value: 20, color: "#8b5cf6", revenue: 200000, orders: 145 },
  { id: "fr", name: "法国", lat: 46.2276, lng: 2.2137, value: 18, color: "#ec4899", revenue: 180000, orders: 130 },
  { id: "au", name: "澳大利亚", lat: -25.2744, lng: 133.7751, value: 15, color: "#14b8a6", revenue: 150000, orders: 105 },
  { id: "ca", name: "加拿大", lat: 56.1304, lng: -106.3468, value: 14, color: "#0ea5e9", revenue: 140000, orders: 98 },
  { id: "br", name: "巴西", lat: -14.2350, lng: -51.9253, value: 12, color: "#22c55e", revenue: 120000, orders: 85 },
  { id: "in", name: "印度", lat: 20.5937, lng: 78.9629, value: 16, color: "#eab308", revenue: 160000, orders: 115 },
];

const latLngToVector3 = (lat: number, lng: number, radius: number): THREE.Vector3 => {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
};

// 预渲染星空纹理，减少点粒子数量
function createStarTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 1.5 + 0.3;
    const alpha = Math.random() * 0.7 + 0.3;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

interface Globe3DProps {
  data?: CountryData[];
  onCountrySelect?: (data: CountryData | null) => void;
}

export default function Globe3D({ data, onCountrySelect }: Globe3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const frameIdRef = useRef<number>(0);
  const [hoveredCountry, setHoveredCountry] = useState<CountryData | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());
  const instancedMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const globeGroupRef = useRef<THREE.Group | null>(null);
  const countryDataRef = useRef<CountryData[]>([]);

  const onCountrySelectRef = useRef(onCountrySelect);
  onCountrySelectRef.current = onCountrySelect;

  const buildCountryList = useCallback((): CountryData[] => {
    if (data && data.length > 0) {
      return data.map((d) => {
        const coords = COUNTRY_COORDS[d.name] || { lat: 0, lng: 0 };
        return { ...d, lat: d.lat || coords.lat, lng: d.lng || coords.lng };
      });
    }
    return DEFAULT_COUNTRY_DATA;
  }, [data]);

  // 使用 InstancedMesh 实例化渲染标记点，显著减少 Draw Call
  const updateMarkers = useCallback((globeGroup: THREE.Group) => {
    if (instancedMeshRef.current) {
      globeGroup.remove(instancedMeshRef.current);
      instancedMeshRef.current.geometry.dispose();
      instancedMeshRef.current.material.dispose();
      instancedMeshRef.current = null;
    }

    const countryList = buildCountryList();
    countryDataRef.current = countryList;
    const maxValue = Math.max(...countryList.map((c) => c.value), 1);

    // 基础几何体：半球形标记
    const baseGeometry = new THREE.SphereGeometry(1, 16, 16);
    const baseMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.9,
    });

    const instancedMesh = new THREE.InstancedMesh(baseGeometry, baseMaterial, countryList.length);
    instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    instancedMeshRef.current = instancedMesh;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    countryList.forEach((country, index) => {
      const pos = latLngToVector3(country.lat, country.lng, 2.05);
      const normalizedValue = country.value / maxValue;
      const scale = 0.02 + normalizedValue * 0.06;

      dummy.position.copy(pos);
      dummy.scale.set(scale, scale, scale);
      dummy.lookAt(new THREE.Vector3(0, 0, 0));
      dummy.updateMatrix();

      instancedMesh.setMatrixAt(index, dummy.matrix);
      color.set(country.color);
      instancedMesh.setColorAt(index, color);
    });

    instancedMesh.instanceMatrix.needsUpdate = true;
    if (instancedMesh.instanceColor) {
      instancedMesh.instanceColor.needsUpdate = true;
    }

    // 将国家数据绑定到 InstancedMesh userData 中，用于 raycaster 查找
    instancedMesh.userData = { countries: countryList };
    globeGroup.add(instancedMesh);
  }, [buildCountryList]);

  const initScene = useCallback(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    if (width === 0 || height === 0) {
      console.warn("[Globe3D] Container has zero size, skipping init");
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f172a");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 0, 6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const pointLight1 = new THREE.PointLight(0xffffff, 1);
    pointLight1.position.set(10, 10, 10);
    scene.add(pointLight1);

    // 使用预渲染星空纹理 + 单个SphereGeometry 替代 5000 个点粒子
    const starTexture = createStarTexture();
    const starsGeometry = new THREE.SphereGeometry(60, 32, 32);
    const starsMaterial = new THREE.MeshBasicMaterial({
      map: starTexture,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.8,
    });
    const stars = new THREE.Mesh(starsGeometry, starsMaterial);
    scene.add(stars);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);
    globeGroupRef.current = globeGroup;

    // 降低地球几何体分段数，从64降到48
    const earthGeom = new THREE.SphereGeometry(2, 48, 48);
    const earthMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.8, metalness: 0.2 });
    globeGroup.add(new THREE.Mesh(earthGeom, earthMat));

    const wireGeom = new THREE.SphereGeometry(2.02, 48, 48);
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.1, wireframe: true });
    globeGroup.add(new THREE.Mesh(wireGeom, wireMat));

    updateMarkers(globeGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 4;
    controls.maxDistance = 10;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.5;
    controlsRef.current = controls;

    const animate = () => {
      frameIdRef.current = requestAnimationFrame(animate);
      globeGroup.rotation.y += 0.001;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onMouseMove = (event: MouseEvent) => {
      if (!container || !camera || !scene) return;
      const rect = container.getBoundingClientRect();
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(mouseRef.current, camera);

      if (instancedMeshRef.current) {
        const intersects = raycasterRef.current.intersectObject(instancedMeshRef.current);
        if (intersects.length > 0 && intersects[0].instanceId !== undefined) {
          const instanceId = intersects[0].instanceId;
          const country = countryDataRef.current[instanceId];
          if (country) {
            setHoveredCountry(country);
            onCountrySelectRef.current?.(country);
          }
        } else {
          setHoveredCountry(null);
          onCountrySelectRef.current?.(null);
        }
      }
    };
    container.addEventListener("mousemove", onMouseMove);

    const handleResize = () => {
      if (!containerRef.current || !camera || !renderer) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("mousemove", onMouseMove);
      starTexture.dispose();
    };
  }, [updateMarkers]);

  useEffect(() => {
    const cleanup = initScene();
    return () => {
      cleanup?.();
      if (frameIdRef.current) cancelAnimationFrame(frameIdRef.current);
      if (rendererRef.current) {
        if (containerRef.current && rendererRef.current.domElement?.parentNode === containerRef.current) {
          containerRef.current.removeChild(rendererRef.current.domElement);
        }
        rendererRef.current.dispose();
      }
      controlsRef.current?.dispose();
      if (sceneRef.current) {
        sceneRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material?.dispose();
            }
          }
        });
      }
      instancedMeshRef.current = null;
      globeGroupRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
    };
  }, [initScene]);

  useEffect(() => {
    if (globeGroupRef.current) {
      updateMarkers(globeGroupRef.current);
    }
  }, [data, updateMarkers]);

  return (
    <div className="w-full h-full relative" ref={containerRef}>
      {hoveredCountry && (
        <div className="absolute top-4 left-4 bg-black/90 backdrop-blur-md text-white p-4 rounded-lg border border-white/10 z-10">
          <h3 className="font-bold text-lg mb-2">{hoveredCountry.name}</h3>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-400">营收</span>
              <span className="font-semibold">${(hoveredCountry.revenue / 1000).toFixed(1)}K</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">订单</span>
              <span className="font-semibold">{hoveredCountry.orders}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">占比</span>
              <span className="font-semibold">{hoveredCountry.value}%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
