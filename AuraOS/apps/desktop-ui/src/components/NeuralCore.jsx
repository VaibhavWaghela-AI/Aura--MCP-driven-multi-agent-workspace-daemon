import React, { useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { OrbitControls, Sphere, Edges } from '@react-three/drei';
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader';
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils';

// --------------------------------------------------------
// Reactor Core Eyes (Blinking & Rotating)
// --------------------------------------------------------
const ReactorEyes = () => {
  const leftEyeRef = useRef();
  const rightEyeRef = useRef();
  const blinkRef = useRef({ nextBlink: 2.0, isBlinking: false, duration: 0.15, progress: 0 });

  useFrame((state, delta) => {
    const now = state.clock.getElapsedTime();
    let scaleY = 1.0;

    // Trigger Blinking
    if (now > blinkRef.current.nextBlink) {
      blinkRef.current.isBlinking = true;
      blinkRef.current.progress = 0;
      // 30% chance for a rapid double blink
      const isDouble = Math.random() > 0.7;
      blinkRef.current.nextBlink = now + (isDouble ? 0.25 : (2.0 + Math.random() * 4.0));
    }

    if (blinkRef.current.isBlinking) {
      blinkRef.current.progress += delta / blinkRef.current.duration;
      if (blinkRef.current.progress >= 1.0) {
        blinkRef.current.isBlinking = false;
      } else {
        // Ping-pong from 1.0 to 0.05 and back to 1.0
        scaleY = 1.0 - Math.sin(blinkRef.current.progress * Math.PI);
        scaleY = Math.max(0.02, scaleY);
      }
    }

    // Apply scale for blinking
    if (leftEyeRef.current) leftEyeRef.current.scale.y = scaleY;
    if (rightEyeRef.current) rightEyeRef.current.scale.y = scaleY;
    
    // Slowly rotate the outer reactor rings
    if (leftEyeRef.current) leftEyeRef.current.children[1].rotation.z += delta * 1.5;
    if (rightEyeRef.current) rightEyeRef.current.children[1].rotation.z -= delta * 1.5;
  });

  return (
    <>
      {/* Left Eye */}
      <group ref={leftEyeRef} position={[-0.50, 0.28, 1.15]}>
        <mesh>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color="#00ffff" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* Torus faces forward now */}
        <mesh>
          <torusGeometry args={[0.09, 0.015, 16, 32]} />
          <meshBasicMaterial color="#0088ff" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>
      {/* Right Eye */}
      <group ref={rightEyeRef} position={[0.50, 0.28, 1.15]}>
        <mesh>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color="#00ffff" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* Torus faces forward now */}
        <mesh>
          <torusGeometry args={[0.09, 0.015, 16, 32]} />
          <meshBasicMaterial color="#0088ff" transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
};

// --------------------------------------------------------
// Voice Core (Glows inside the mouth when speaking)
// --------------------------------------------------------
const VoiceCore = ({ isSpeaking }) => {
  const coreRef = useRef();

  useFrame((state) => {
    if (!coreRef.current) return;
    
    if (isSpeaking) {
      // Violent, massive pulsing to simulate vocal cords firing
      const t = state.clock.getElapsedTime();
      const pulse = (Math.sin(t * 60) + 1) / 2; // 0 to 1 rapidly
      const scale = 1.0 + pulse * 2.5; // Scales from 1.0 to 3.5
      
      coreRef.current.scale.set(scale * 1.8, scale * 0.8, scale);
      coreRef.current.material.opacity = 0.5 + pulse * 0.5;
    } else {
      // Faint ambient glow when silent
      coreRef.current.scale.set(1.5, 0.4, 1.0);
      coreRef.current.material.opacity = 0.3;
    }
  });

  return (
    <group position={[0, -0.9, 1.25]}>
      <mesh ref={coreRef}>
        <sphereGeometry args={[0.15, 16, 16]} />
        {/* depthTest={false} allows the glow to shine THROUGH the wireframe jaw */}
        <meshBasicMaterial color="#00ffff" transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
};

// --------------------------------------------------------
// Custom Shader for Pulsing Aura Edges
// --------------------------------------------------------
const pulseShader = {
  uniforms: {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color("#00ffff") },
    uIsSpeaking: { value: 0.0 }
  },
  vertexShader: `
    varying vec3 vPos;
    void main() {
      vPos = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uIsSpeaking;
    varying vec3 vPos;
    void main() {
      // Scanning pulse aura effect
      float speed = 2.5 + uIsSpeaking * 15.0; // Faster when speaking
      float intensity = 0.25 + uIsSpeaking * 0.75; // Brighter when speaking
      float baseAlpha = 0.05 + uIsSpeaking * 0.15; // Higher baseline glow when speaking
      
      float pulse = (sin(vPos.y * 3.0 - uTime * speed) + 1.0) * 0.5;
      // Fade out at the very bottom neck area
      float fade = smoothstep(-1.5, -0.5, vPos.y);
      float alpha = (baseAlpha + pulse * intensity) * fade;
      gl_FragColor = vec4(uColor, alpha);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false
};

// --------------------------------------------------------
// Background Glow / Aura
// --------------------------------------------------------
const BackgroundAura = () => {
  const shader = useMemo(() => ({
    uniforms: {
      color: { value: new THREE.Color("#0088ff") }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 color;
      varying vec2 vUv;
      void main() {
        // Radial gradient from center
        float dist = distance(vUv, vec2(0.5));
        float alpha = smoothstep(0.5, 0.0, dist) * 0.4; // Soft glow, 40% max opacity
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }), []);

  return (
    <mesh position={[0, 0, -4]} scale={[12, 12, 1]}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial attach="material" {...shader} />
    </mesh>
  );
};

// --------------------------------------------------------
// The Core Nodes (Plexus Head)
// --------------------------------------------------------
const NeuralNodes = ({ isSpeaking }) => {
  const meshRef = useRef();
  const edgesMatRef = useRef();
  
  // Load the detailed head model
  const obj = useLoader(OBJLoader, '/head.obj');

  const { geometry } = useMemo(() => {
    let geo = null;
    obj.traverse((child) => {
      if (child.isMesh && child.geometry && !geo) {
        geo = child.geometry.clone();
      }
    });
    
    if (!geo) return { geometry: null };

    // Center and scale to fit the camera beautifully
    geo.center();
    geo.computeBoundingSphere();
    const radius = geo.boundingSphere.radius;
    const targetScale = 3.2 / radius; 
    geo.scale(targetScale, targetScale, targetScale);
    geo.translate(0, -0.2, 0); // Shift slightly
    
    // Convert to a true low-poly mesh using SimplifyModifier
    try {
      geo = mergeVertices(geo);
      const modifier = new SimplifyModifier();
      const vertexCount = geo.attributes.position.count;
      
      // Reverted to 85% because user loved these polygons!
      const removeCount = Math.floor(vertexCount * 0.85); 
      geo = modifier.modify(geo, removeCount);
      
      geo.computeVertexNormals(); // recompute lighting normals
    } catch (e) {
      console.warn("Could not simplify mesh:", e);
    }
    
    return { geometry: geo };
  }, [obj]);

  // Generate a soft glowing circle texture for the plexus points
  const circleTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(32, 32, 32, 0, Math.PI * 2);
    ctx.fill();
    return new THREE.CanvasTexture(canvas);
  }, []);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (meshRef.current) {
      // Completely still when not speaking, just facing forward.
      meshRef.current.rotation.y = 0;
      meshRef.current.rotation.x = 0;
      
      if (isSpeaking) {
         // Intense microscopic vibration simulating vocal cords
         const speechScale = 1.0 + Math.sin(t * 40) * 0.005;
         meshRef.current.scale.set(speechScale, speechScale, speechScale);
         meshRef.current.position.y = Math.sin(t * 50) * 0.01;
      } else {
         meshRef.current.scale.set(1, 1, 1);
         meshRef.current.position.y = 0;
      }
    }
    // Animate the aura pulse shader
    if (edgesMatRef.current) {
      edgesMatRef.current.uniforms.uTime.value = t;
      // Smoothly transition the speaking uniform
      const target = isSpeaking ? 1.0 : 0.0;
      edgesMatRef.current.uniforms.uIsSpeaking.value += (target - edgesMatRef.current.uniforms.uIsSpeaking.value) * 0.1;
    }
  });

  if (!geometry) return null;

  return (
    <group ref={meshRef}>
      <BackgroundAura />
      <ReactorEyes />
      <VoiceCore isSpeaking={isSpeaking} />
      
      {/* Invisible Depth Occluder to cleanly block the back faces and lines */}
      <mesh geometry={geometry} renderOrder={-1}>
        <meshBasicMaterial colorWrite={false} depthWrite={true} side={THREE.FrontSide} />
      </mesh>

      {/* Faceted Translucent Faces */}
      <mesh geometry={geometry}>
        <meshStandardMaterial 
          color="#00aaff"
          transparent
          opacity={0.4}
          roughness={0.2}
          metalness={0.8}
          flatShading={true}
          side={THREE.FrontSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
        {/* Reverted threshold to 20 */}
        <Edges threshold={20}>
          <shaderMaterial 
            ref={edgesMatRef}
            attach="material"
            depthTest={true}
            {...pulseShader}
          />
        </Edges>
      </mesh>

      {/* Plexus Vertices (Glowing Dots) - much smaller and dimmer */}
      <points geometry={geometry}>
        <pointsMaterial 
          size={0.03} 
          map={circleTexture}
          color="#00ffff" 
          transparent 
          opacity={0.25}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={true}
        />
      </points>
    </group>
  );
};

// --------------------------------------------------------
// Floating Background Data Particles
// --------------------------------------------------------
const DataParticles = () => {
  const ref = useRef();
  
  const { positions, colors } = useMemo(() => {
    const count = 400;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const cCyan = new THREE.Color("#00e5ff");
    const cDark = new THREE.Color("#004455");
    
    for (let i = 0; i < count; i++) {
      pos[i*3] = (Math.random() - 0.5) * 15;
      pos[i*3+1] = (Math.random() - 0.5) * 15;
      pos[i*3+2] = (Math.random() - 0.5) * 15 - 5;
      
      const isCyan = Math.random() > 0.5;
      col[i*3] = isCyan ? cCyan.r : cDark.r;
      col[i*3+1] = isCyan ? cCyan.g : cDark.g;
      col[i*3+2] = isCyan ? cCyan.b : cDark.b;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.rotation.y = t * 0.05;
    ref.current.position.y = Math.sin(t * 0.1) * 0.5;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" array={positions} count={positions.length / 3} itemSize={3} />
        <bufferAttribute attach="attributes-color" array={colors} count={colors.length / 3} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial size={0.06} vertexColors transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
};

// --------------------------------------------------------
// Main Component
// --------------------------------------------------------
export default function NeuralCore({ isThinking = false, isSpeaking = false }) {
  return (
    <div className="absolute inset-0 z-0 pointer-events-auto">
      <Canvas camera={{ position: [0, 0, 8], fov: 45 }}>
        <color attach="background" args={['#030305']} />
        <fog attach="fog" args={['#030305', 4, 15]} />

        {/* Studio Lighting to illuminate the faceted faces - Dimmed significantly */}
        <ambientLight intensity={0.2} color="#00e5ff" />
        <directionalLight position={[5, 5, 5]} intensity={1} color="#ffffff" />
        <directionalLight position={[-5, -5, 2]} intensity={0.5} color="#00aaff" />
        <pointLight position={[0, 0, 5]} intensity={0.5} color="#00ffff" />

        <group>
          <DataParticles />
          <React.Suspense fallback={null}>
             <NeuralNodes isSpeaking={isSpeaking} />
          </React.Suspense>
        </group>
      </Canvas>
    </div>
  );
}
