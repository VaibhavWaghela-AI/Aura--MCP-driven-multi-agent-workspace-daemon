import React, { useMemo, useRef, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Points, PointMaterial } from "@react-three/drei";
import * as THREE from "three";

/** Deep spatial starfield — a very slow drift toward the camera + horizontal spin. */
function DeepStars() {
  const ref = useRef();
  const positions = useMemo(() => {
    const N = 1500;
    const arr = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 6 + Math.random() * 18;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.55;
      arr[i * 3 + 2] = -r * Math.cos(phi);
    }
    return arr;
  }, []);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.rotation.y = t * 0.012;
    ref.current.rotation.x = Math.sin(t * 0.05) * 0.05;
  });
  return (
    <group ref={ref}>
      <Points positions={positions} frustumCulled>
        <PointMaterial
          transparent
          size={0.035}
          sizeAttenuation
          depthWrite={false}
          color={"#ffffff"}
          opacity={0.7}
        />
      </Points>
    </group>
  );
}

/** Infinite perspective grid — the classic tron/synthwave floor. */
function GridFloor() {
  const ref = useRef();
  const material = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color("#ffffff") },
        uColorB: { value: new THREE.Color("#880020") },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        float gridLine(vec2 uv, float lw) {
          vec2 g = abs(fract(uv - 0.5) - 0.5);
          vec2 d = fwidth(uv);
          vec2 line = smoothstep(vec2(lw) + d, vec2(lw) - d, g);
          return max(line.x, line.y);
        }
        void main() {
          // scroll toward camera along v
          vec2 uv = vec2(vUv.x * 40.0, vUv.y * 40.0 - uTime * 0.6);
          float g = gridLine(uv, 0.02);
          // horizon fade
          float fade = smoothstep(0.0, 0.55, vUv.y) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
          // color gradient
          vec3 col = mix(uColorA, uColorB, vUv.y);
          float alpha = g * fade * 0.35;
          if (alpha < 0.001) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    return m;
  }, []);

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = clock.getElapsedTime();
  });

  return (
    <mesh ref={ref} rotation={[-Math.PI / 2.1, 0, 0]} position={[0, -3.4, -6]} material={material}>
      <planeGeometry args={[40, 40, 1, 1]} />
    </mesh>
  );
}

/** Slowly drifting neon nebula planes (billboard) — cheap depth cue. */
function Nebulas() {
  const g = useRef();
  useFrame(({ clock }) => {
    if (!g.current) return;
    const t = clock.getElapsedTime();
    g.current.children.forEach((m, i) => {
      m.position.x = Math.sin(t * 0.05 + i) * 3;
      m.rotation.z = t * 0.02 * (i + 1);
    });
  });
  const items = [
    { z: -8, s: 10, c: "#ffffff", o: 0.05 },
    { z: -10, s: 14, c: "#dddddd", o: 0.04 },
    { z: -14, s: 18, c: "#aaaaaa", o: 0.035 },
  ];
  return (
    <group ref={g}>
      {items.map((it, i) => (
        <mesh key={i} position={[0, 0, it.z]}>
          <planeGeometry args={[it.s, it.s]} />
          <meshBasicMaterial color={it.c} transparent opacity={it.o} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Floating wireframe polyhedra scattered in the scene. */
function FloatingPolys() {
  const items = useMemo(
    () =>
      Array.from({ length: 10 }).map(() => ({
        pos: [
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 4,
          -3 - Math.random() * 8,
        ],
        s: 0.15 + Math.random() * 0.35,
        rotation: [Math.random() * Math.PI, Math.random() * Math.PI, 0],
        speed: (Math.random() - 0.5) * 0.5,
        color: Math.random() > 0.85 ? "#ff003c" : (Math.random() > 0.5 ? "#ffffff" : "#aaaaaa"),
        kind: Math.floor(Math.random() * 3),
      })),
    []
  );
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.children.forEach((m, i) => {
      m.rotation.x = t * items[i].speed;
      m.rotation.y = t * items[i].speed * 0.7;
      m.position.y = items[i].pos[1] + Math.sin(t * 0.35 + i) * 0.2;
    });
  });
  return (
    <group ref={ref}>
      {items.map((it, i) => (
        <mesh key={i} position={it.pos}>
          {it.kind === 0 && <icosahedronGeometry args={[it.s, 0]} />}
          {it.kind === 1 && <octahedronGeometry args={[it.s, 0]} />}
          {it.kind === 2 && <tetrahedronGeometry args={[it.s, 0]} />}
          <meshBasicMaterial color={it.color} wireframe transparent opacity={0.35} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function BackgroundScene() {
  return (
    <div
      aria-hidden="true"
      data-testid="aura-bg-3d"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
      }}
    >
      <Canvas
        camera={{ position: [0, 0.4, 5], fov: 55 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        dpr={[1, 1.6]}
      >
        <ambientLight intensity={0.2} />
        <Suspense fallback={null}>
          <DeepStars />
          <Nebulas />
          <GridFloor />
          <FloatingPolys />
        </Suspense>
      </Canvas>
    </div>
  );
}
