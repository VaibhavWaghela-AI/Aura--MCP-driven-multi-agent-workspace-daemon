import React, { useMemo, useRef, Suspense } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import * as THREE from "three";

/** Proper isometric "A": outer triangle silhouette with an inner triangular hole,
 * plus a horizontal crossbar. Extruded with soft bevels. */
function AShape() {
  const group = useRef();

  const { aShape, barShape } = useMemo(() => {
    // Outer "A" — pointed triangular letterform
    const outer = new THREE.Shape();
    outer.moveTo(0, 1.15);           // apex
    outer.lineTo(0.72, -1.05);       // bottom-right outer
    outer.lineTo(0.4, -1.05);        // bottom-right inner
    outer.lineTo(0.24, -0.55);       // right inside base
    outer.lineTo(-0.24, -0.55);      // left inside base
    outer.lineTo(-0.4, -1.05);       // bottom-left inner
    outer.lineTo(-0.72, -1.05);      // bottom-left outer
    outer.closePath();

    // Inner triangular negative-space (the hollow of the A)
    const hole = new THREE.Path();
    hole.moveTo(0, 0.72);
    hole.lineTo(0.22, -0.35);
    hole.lineTo(-0.22, -0.35);
    hole.closePath();
    outer.holes.push(hole);

    // Cross-bar
    const bar = new THREE.Shape();
    bar.moveTo(-0.3, -0.18);
    bar.lineTo(0.3, -0.18);
    bar.lineTo(0.28, -0.02);
    bar.lineTo(-0.28, -0.02);
    bar.closePath();

    return { aShape: outer, barShape: bar };
  }, []);

  const extrude = {
    depth: 0.28,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 4,
    curveSegments: 12,
  };

  useFrame(({ clock, mouse }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();
    group.current.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.6 + mouse.x * 0.35;
    group.current.rotation.x = 0.05 + Math.cos(t * 0.28) * 0.14 - mouse.y * 0.2;
    group.current.position.y = Math.sin(t * 0.9) * 0.06;
  });

  return (
    <group ref={group} scale={1.15}>
      {/* Core sculpted A */}
      <mesh castShadow>
        <extrudeGeometry args={[aShape, extrude]} />
        <meshPhysicalMaterial
          color={"#111111"}
          emissive={"#ffffff"}
          emissiveIntensity={0.6}
          metalness={0.9}
          roughness={0.15}
          clearcoat={1}
          clearcoatRoughness={0.15}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <extrudeGeometry args={[barShape, extrude]} />
        <meshPhysicalMaterial
          color={"#111111"}
          emissive={"#ffffff"}
          emissiveIntensity={0.6}
          metalness={0.9}
          roughness={0.15}
          clearcoat={1}
          toneMapped={false}
        />
      </mesh>

      {/* Wireframe glow outline (slightly larger) */}
      <mesh scale={1.035}>
        <extrudeGeometry args={[aShape, extrude]} />
        <meshBasicMaterial color={"#ffffff"} wireframe transparent opacity={0.15} toneMapped={false} />
      </mesh>
    </group>
  );
}

function OrbitRing({ radius = 1.6, tube = 0.008, color = "#ffffff", axis = [1, 0, 0], speed = 0.4, opacity = 0.55 }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (ref.current) {
      const t = clock.getElapsedTime();
      ref.current.rotation.z = t * speed;
    }
  });
  return (
    <group rotation={axis}>
      <mesh ref={ref}>
        <torusGeometry args={[radius, tube, 12, 128]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
      </mesh>
    </group>
  );
}

function OrbitingParticles() {
  const groupRef = useRef();
  const count = 14;
  const items = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        r: 1.7 + Math.random() * 0.7,
        angle: (i / count) * Math.PI * 2,
        yOff: (Math.random() - 0.5) * 0.6,
        speed: 0.15 + Math.random() * 0.3,
        size: 0.02 + Math.random() * 0.02,
        color: Math.random() > 0.5 ? "#ffffff" : "#aaaaaa",
      })),
    []
  );

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    groupRef.current.children.forEach((child, i) => {
      const it = items[i];
      const a = it.angle + t * it.speed;
      child.position.set(Math.cos(a) * it.r, it.yOff + Math.sin(a * 1.4) * 0.15, Math.sin(a) * it.r);
    });
    groupRef.current.rotation.y = t * 0.05;
  });

  return (
    <group ref={groupRef}>
      {items.map((it, i) => (
        <mesh key={i}>
          <sphereGeometry args={[it.size, 12, 12]} />
          <meshBasicMaterial color={it.color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function EnergyDisc() {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.rotation.z = t * 0.25;
    ref.current.material.opacity = 0.18 + Math.sin(t * 1.6) * 0.06;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI / 2, 0, 0]} position={[0, -1.15, 0]}>
      <ringGeometry args={[0.9, 1.35, 64]} />
      <meshBasicMaterial color={"#ffffff"} transparent opacity={0.12} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

export default function AuraLogo3D() {
  return (
    <div style={{ width: 360, height: 360 }} data-testid="aura-logo-3d">
      <Canvas
        camera={{ position: [0, 0.15, 3.6], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 1.8]}
      >
        <ambientLight intensity={0.28} />
        <pointLight position={[3, 2, 2]} intensity={8} color={"#ffffff"} />
        <pointLight position={[-3, -2, 2]} intensity={10} color={"#cccccc"} />
        <pointLight position={[0, -3, 2]} intensity={6} color={"#aaaaaa"} />
        <spotLight position={[0, 4, 3]} angle={0.55} penumbra={0.6} intensity={18} color={"#ffffff"} castShadow />

        <Suspense fallback={null}>
          <Float speed={1.2} rotationIntensity={0.4} floatIntensity={0.55}>
            <AShape />
          </Float>

          {/* orbiting neon rings on staggered axes */}
          <OrbitRing radius={1.55} tube={0.006} color={"#ffffff"} axis={[Math.PI / 2.2, 0.35, 0]} speed={0.35} opacity={0.55} />
          <OrbitRing radius={1.75} tube={0.004} color={"#cccccc"} axis={[Math.PI / 3, -0.6, 0.2]} speed={-0.28} opacity={0.4} />
          <OrbitRing radius={1.9} tube={0.003} color={"#ffffff"} axis={[-Math.PI / 4, 0.5, 0.1]} speed={0.2} opacity={0.3} />

          <OrbitingParticles />
          <EnergyDisc />
        </Suspense>
      </Canvas>
    </div>
  );
}
