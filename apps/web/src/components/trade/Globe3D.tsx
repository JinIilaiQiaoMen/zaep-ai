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
  { id: "us", name: "美国", lat: 37.0902, lng: -95.7129, value: 45, color: "#38bdf8", revenue: 450000, orders: 320 },
  { id: "cn", name: "中国", lat: 35.8617, lng: 104.1954, value: 38, color: "#22d3ee", revenue: 380000, orders: 280 },
  { id: "de", name: "德国", lat: 51.1657, lng: 10.4515, value: 28, color: "#34d399", revenue: 280000, orders: 190 },
  { id: "uk", name: "英国", lat: 55.3781, lng: -3.4360, value: 22, color: "#a78bfa", revenue: 220000, orders: 165 },
  { id: "jp", name: "日本", lat: 36.2048, lng: 138.2529, value: 20, color: "#f472b6", revenue: 200000, orders: 145 },
  { id: "fr", name: "法国", lat: 46.2276, lng: 2.2137, value: 18, color: "#fbbf24", revenue: 180000, orders: 130 },
  { id: "au", name: "澳大利亚", lat: -25.2744, lng: 133.7751, value: 15, color: "#2dd4bf", revenue: 150000, orders: 105 },
  { id: "ca", name: "加拿大", lat: 56.1304, lng: -106.3468, value: 14, color: "#60a5fa", revenue: 140000, orders: 98 },
  { id: "br", name: "巴西", lat: -14.2350, lng: -51.9253, value: 12, color: "#4ade80", revenue: 120000, orders: 85 },
  { id: "in", name: "印度", lat: 20.5937, lng: 78.9629, value: 16, color: "#facc15", revenue: 160000, orders: 115 },
];

/** 出口枢纽：上海港 */
const EXPORT_HUB = { lat: 31.23, lng: 121.47 };
const EARTH_RADIUS = 2;
const TEXTURE_BASE = "/textures/";
const TRAIL_LENGTH = 3;

const latLngToVector3 = (lat: number, lng: number, radius: number): THREE.Vector3 => {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
};

/** 光点贴图：径向渐变，用于流动光点与枢纽脉冲 */
function createGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.9)");
  g.addColorStop(0.5, "rgba(255,255,255,0.28)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/** 国家名称文字贴图 */
function createLabelTexture(text: string, color: string): { texture: THREE.CanvasTexture; aspect: number } {
  const pad = 6;
  const fontSize = 30;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `500 ${fontSize}px -apple-system, "Microsoft YaHei", sans-serif`;
  const width = Math.ceil(probe.measureText(text).width) + pad * 2;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = fontSize + pad * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.font = `500 ${fontSize}px -apple-system, "Microsoft YaHei", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(2,6,23,0.95)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.fillText(text, pad, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: canvas.width / canvas.height };
}

interface FlowComet {
  sprites: THREE.Sprite[];
  curve: THREE.QuadraticBezierCurve3;
  offset: number;
  speed: number;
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
  const raycasterRef = useRef(new THREE.Raycaster());
  const mouseRef = useRef(new THREE.Vector2());
  const earthRef = useRef<THREE.Mesh | null>(null);
  const cloudsRef = useRef<THREE.Mesh | null>(null);
  const globeGroupRef = useRef<THREE.Group | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const cometsRef = useRef<FlowComet[]>([]);
  const hubRingRef = useRef<THREE.Sprite | null>(null);
  const glowTextureRef = useRef<THREE.Texture | null>(null);
  const texturesRef = useRef<THREE.Texture[]>([]);
  const countryDataRef = useRef<CountryData[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [hoveredCountry, setHoveredCountry] = useState<CountryData | null>(null);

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

  /** 重建动态层：国家标记 + 名称 + 飞线 + 流动光点 + 枢纽脉冲 */
  const rebuildDynamicLayer = useCallback(() => {
    const globeGroup = globeGroupRef.current;
    if (!globeGroup || !glowTextureRef.current) return;

    if (dynamicGroupRef.current) {
      const stale = dynamicGroupRef.current;
      stale.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = (mesh as any).material as THREE.Material | THREE.Material[] | undefined;
        const disposeMat = (m: any) => {
          if (m.map && m.map !== glowTextureRef.current) m.map.dispose?.();
          m.dispose?.();
        };
        if (Array.isArray(mat)) mat.forEach(disposeMat);
        else if (mat) disposeMat(mat);
      });
      globeGroup.remove(stale);
      dynamicGroupRef.current = null;
    }

    const group = new THREE.Group();
    globeGroup.add(group);
    dynamicGroupRef.current = group;

    const countries = buildCountryList();
    countryDataRef.current = countries;
    const maxValue = Math.max(...countries.map((c) => c.value), 1);

    // 国家点位与名称
    const dotGeo = new THREE.SphereGeometry(1, 10, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    countries.forEach((country) => {
      const size = 0.016 + (country.value / maxValue) * 0.016;
      const dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.copy(latLngToVector3(country.lat, country.lng, EARTH_RADIUS * 1.012));
      dot.scale.setScalar(size);
      group.add(dot);

      const { texture, aspect } = createLabelTexture(country.name, "#cfe9ff");
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.92 })
      );
      const labelHeight = 0.14;
      sprite.scale.set(labelHeight * aspect, labelHeight, 1);
      sprite.position.copy(latLngToVector3(country.lat, country.lng, EARTH_RADIUS * 1.12));
      group.add(sprite);
    });

    // 飞线：上海港 → 各国，细亮弧线 + 流动光点
    const glowTexture = glowTextureRef.current;
    const comets: FlowComet[] = [];
    const hubPos = latLngToVector3(EXPORT_HUB.lat, EXPORT_HUB.lng, EARTH_RADIUS * 1.005);
    const headColor = new THREE.Color("#e6f7ff");
    const tailColor = new THREE.Color("#2f9bd8");

    countries
      .filter((c) => c.name !== "中国")
      .forEach((country) => {
        const end = latLngToVector3(country.lat, country.lng, EARTH_RADIUS * 1.005);
        const distance = hubPos.distanceTo(end);
        const height = EARTH_RADIUS * 1.005 + Math.max(0.34, distance * 0.42);
        const mid = hubPos.clone().add(end).multiplyScalar(0.5).normalize().multiplyScalar(height);
        const curve = new THREE.QuadraticBezierCurve3(hubPos.clone(), mid, end.clone());
        const weight = country.value / maxValue;

        const TUBULAR = 100;
        const RADIAL = 5;
        const tubeGeo = new THREE.TubeGeometry(curve, TUBULAR, 0.0028 + weight * 0.0022, RADIAL, false);
        const colors: number[] = [];
        for (let i = 0; i <= TUBULAR; i++) {
          const t = i / TUBULAR;
          const fade = Math.sin(Math.PI * t) * 0.72 + 0.1;
          const mixed = tailColor.clone().lerp(headColor, Math.sin(Math.PI * t));
          for (let j = 0; j <= RADIAL; j++) {
            colors.push(mixed.r * fade, mixed.g * fade, mixed.b * fade);
          }
        }
        tubeGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
        group.add(
          new THREE.Mesh(
            tubeGeo,
            new THREE.MeshBasicMaterial({
              vertexColors: true,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          )
        );

        // 流动光点：业务量越大，数量越多、速度越快
        const cometCount = 1 + Math.round(weight * 2);
        const headScale = 0.055 + weight * 0.035;
        for (let i = 0; i < cometCount; i++) {
          const sprites: THREE.Sprite[] = [];
          for (let k = 0; k <= TRAIL_LENGTH; k++) {
            const sprite = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: glowTexture,
                color: new THREE.Color("#bfe9ff"),
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            const s = headScale * (1 - k * 0.22);
            sprite.scale.set(s, s, 1);
            group.add(sprite);
            sprites.push(sprite);
          }
          comets.push({ sprites, curve, offset: i / cometCount, speed: 0.15 + weight * 0.16 });
        }
      });
    cometsRef.current = comets;

    // 枢纽核心 + 呼吸脉冲
    const hubCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: new THREE.Color("#e0fbff"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    hubCore.scale.set(0.2, 0.2, 1);
    hubCore.position.copy(hubPos);
    group.add(hubCore);

    const hubRing = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: new THREE.Color("#38e8ff"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      })
    );
    hubRing.position.copy(hubPos);
    group.add(hubRing);
    hubRingRef.current = hubRing;
  }, [buildCountryList]);

  const initScene = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) {
      console.warn("[Globe3D] Container has zero size, skipping init");
      return;
    }

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 400);
    // 初始视角对准出口枢纽（上海），保证一进页面就能看到飞线从枢纽射向各国
    camera.position.copy(latLngToVector3(EXPORT_HUB.lat, EXPORT_HUB.lng, 6.9));
    camera.position.y += 1.5;
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 光照：模拟太阳侧前方照射，形成昼夜分界
    const sun = new THREE.DirectionalLight(0xffffff, 3.4);
    sun.position.set(-6, 2.6, 7);
    scene.add(sun);
    scene.add(new THREE.AmbientLight(0x7aa8d8, 0.85));
    const fillLight = new THREE.DirectionalLight(0x1e40af, 0.5);
    fillLight.position.set(5, -3, -6);
    scene.add(fillLight);

    // 星空
    const starCount = 1800;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 45 + Math.random() * 40;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = r * Math.cos(phi);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          color: 0xcfe4ff,
          size: 0.5,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        })
      )
    );

    const globeGroup = new THREE.Group();
    globeGroup.rotation.z = 0.12;
    scene.add(globeGroup);
    globeGroupRef.current = globeGroup;

    // 地球贴图
    const loader = new THREE.TextureLoader();
    const earthMap = loader.load(`${TEXTURE_BASE}earth_atmos_2048.jpg`, () => setIsReady(true));
    earthMap.colorSpace = THREE.SRGBColorSpace;
    earthMap.anisotropy = 8;
    const earthSpecular = loader.load(`${TEXTURE_BASE}earth_specular_2048.jpg`);
    const earthNormal = loader.load(`${TEXTURE_BASE}earth_normal_2048.jpg`);
    const cloudsMap = loader.load(`${TEXTURE_BASE}earth_clouds_1024.png`);
    texturesRef.current = [earthMap, earthSpecular, earthNormal, cloudsMap];

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS, 96, 64),
      new THREE.MeshPhongMaterial({
        map: earthMap,
        specularMap: earthSpecular,
        normalMap: earthNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        specular: new THREE.Color(0x2a4a6b),
        shininess: 14,
      })
    );
    globeGroup.add(earth);
    earthRef.current = earth;

    // 云层
    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS * 1.006, 64, 48),
      new THREE.MeshLambertMaterial({
        map: cloudsMap,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    globeGroup.add(clouds);
    cloudsRef.current = clouds;

    // 大气光晕：贴边细亮 + 外层弥散
    const createAtmosphere = (radiusScale: number, power: number, alpha: number, color: string) =>
      new THREE.Mesh(
        new THREE.SphereGeometry(EARTH_RADIUS * radiusScale, 64, 48),
        new THREE.ShaderMaterial({
          vertexShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            uniform vec3 glowColor;
            uniform float glowPower;
            uniform float glowAlpha;
            void main() {
              float rim = 1.0 - abs(dot(vNormal, vViewDir));
              gl_FragColor = vec4(glowColor, pow(rim, glowPower) * glowAlpha);
            }
          `,
          uniforms: {
            glowColor: { value: new THREE.Color(color) },
            glowPower: { value: power },
            glowAlpha: { value: alpha },
          },
          transparent: true,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
          depthWrite: false,
        })
      );
    globeGroup.add(createAtmosphere(1.012, 16.0, 1.0, "#a8dcff"));
    globeGroup.add(createAtmosphere(1.1, 3.6, 0.36, "#3d8fd8"));

    glowTextureRef.current = createGlowTexture();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 4.4;
    controls.maxDistance = 12;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.28;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    const clock = new THREE.Clock();
    const animate = () => {
      frameIdRef.current = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();

      if (cloudsRef.current) cloudsRef.current.rotation.y = elapsed * 0.012;

      cometsRef.current.forEach((comet) => {
        const p = (elapsed * comet.speed + comet.offset) % 1;
        comet.sprites.forEach((sprite, k) => {
          const tk = Math.max(0, p - k * 0.02);
          sprite.position.copy(comet.curve.getPointAt(tk));
          const fade = Math.sin(Math.PI * tk) * 0.85 + 0.15;
          sprite.material.opacity = fade * (k === 0 ? 1 : Math.max(0, 1 - k * 0.25));
        });
      });

      const pulse = (elapsed * 0.5) % 1;
      if (hubRingRef.current) {
        hubRingRef.current.scale.setScalar(0.12 + pulse * 0.5);
        hubRingRef.current.material.opacity = 0.8 * (1 - pulse);
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // 悬停：射线打到球面后取最近国家
    const onMouseMove = (event: MouseEvent) => {
      const earthMesh = earthRef.current;
      if (!earthMesh) return;
      const rect = container.getBoundingClientRect();
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycasterRef.current.setFromCamera(mouseRef.current, camera);

      const hits = raycasterRef.current.intersectObject(earthMesh);
      if (hits.length > 0) {
        const point = hits[0].point.clone().normalize();
        let bestIndex = -1;
        let bestDot = 0.985;
        countryDataRef.current.forEach((country, index) => {
          const d = point.dot(latLngToVector3(country.lat, country.lng, 1).normalize());
          if (d > bestDot) {
            bestDot = d;
            bestIndex = index;
          }
        });
        if (bestIndex >= 0) {
          const country = countryDataRef.current[bestIndex];
          setHoveredCountry(country);
          onCountrySelectRef.current?.(country);
          return;
        }
      }
      setHoveredCountry(null);
      onCountrySelectRef.current?.(null);
    };
    container.addEventListener("mousemove", onMouseMove);

    const handleResize = () => {
      if (!containerRef.current) return;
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
    };
  }, []);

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
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose?.();
          const mat = (mesh as any).material as THREE.Material | THREE.Material[] | undefined;
          const disposeMat = (m: any) => {
            if (m.map && m.map !== glowTextureRef.current) m.map.dispose?.();
            m.dispose?.();
          };
          if (Array.isArray(mat)) mat.forEach(disposeMat);
          else if (mat) disposeMat(mat);
        });
      }
      texturesRef.current.forEach((t) => t.dispose());
      texturesRef.current = [];
      glowTextureRef.current?.dispose();
      glowTextureRef.current = null;
      cometsRef.current = [];
      hubRingRef.current = null;
      dynamicGroupRef.current = null;
      earthRef.current = null;
      cloudsRef.current = null;
      globeGroupRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
    };
  }, [initScene]);

  // 数据变化时重建标记、名称与飞线
  useEffect(() => {
    if (!globeGroupRef.current) return;
    rebuildDynamicLayer();
  }, [rebuildDynamicLayer]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative overflow-hidden"
      style={{
        background:
          "radial-gradient(760px 560px at 50% 44%, rgba(37,99,235,0.30) 0%, rgba(30,64,175,0.12) 42%, rgba(5,8,15,0) 70%)," +
          "radial-gradient(680px 540px at 16% 84%, rgba(109,40,217,0.26) 0%, rgba(5,8,15,0) 68%)," +
          "radial-gradient(620px 460px at 88% 14%, rgba(14,165,233,0.20) 0%, rgba(5,8,15,0) 68%)," +
          "linear-gradient(160deg, #071026 0%, #04070f 58%, #02040a 100%)",
      }}
    >
      {!isReady && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 tracking-widest">
          正在加载地球贴图…
        </div>
      )}
      {hoveredCountry && (
        <div className="absolute top-4 left-4 bg-[#060e1e]/85 backdrop-blur-md text-white p-3.5 rounded border border-sky-400/35 shadow-[0_0_24px_rgba(14,165,233,0.25)] z-10 min-w-[190px]">
          <h3 className="font-bold text-[15px] mb-2 text-sky-100">{hoveredCountry.name}</h3>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between gap-6">
              <span className="text-slate-400">营收</span>
              <span className="font-semibold text-sky-200">¥{(hoveredCountry.revenue / 10000).toFixed(1)}万</span>
            </div>
            <div className="flex justify-between gap-6">
              <span className="text-slate-400">订单</span>
              <span className="font-semibold text-sky-200">{hoveredCountry.orders}</span>
            </div>
            <div className="flex justify-between gap-6">
              <span className="text-slate-400">占比</span>
              <span className="font-semibold text-sky-200">{hoveredCountry.value}%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
