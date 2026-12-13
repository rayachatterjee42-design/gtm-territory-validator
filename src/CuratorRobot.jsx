
import React, { useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, ContactShadows } from "@react-three/drei";
import * as THREE from "three";

function Robot({ working }) {
  const group = useRef();
  const head = useRef();
  const leftArm = useRef();
  const rightArm = useRef();
  const [blink, setBlink] = useState(false);

  const blinkTimer = useRef(0);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;

    if (group.current) {
      group.current.rotation.y = THREE.MathUtils.lerp(
        group.current.rotation.y,
        Math.sin(t * 0.6) * 0.18,
        0.05
      );
    }

    if (head.current) {
      head.current.rotation.y = Math.sin(t * 0.8) * 0.12;
      head.current.rotation.z = Math.sin(t * 0.7) * 0.035;
    }

    if (leftArm.current && rightArm.current) {
      const movement = working ? Math.sin(t * 8) * 0.35 : Math.sin(t * 1.5) * 0.08;
      leftArm.current.rotation.z = movement;
      rightArm.current.rotation.z = -movement;
    }

    blinkTimer.current += delta;

    if (blinkTimer.current > 3.5) {
      setBlink(true);
      blinkTimer.current = 0;
    }

    if (blinkTimer.current > 0.16 && blink) {
      setBlink(false);
    }
  });

  return (
    <group ref={group}>
      {/* BODY */}
      <mesh position={[0, -0.35, 0]}>
        <capsuleGeometry args={[0.38, 0.48, 8, 16]} />
        <meshStandardMaterial
          color="#e9f7ff"
          metalness={0.65}
          roughness={0.25}
        />
      </mesh>

      {/* CHEST LIGHT */}
      <mesh position={[0, -0.3, 0.37]}>
        <sphereGeometry args={[0.09, 24, 24]} />
        <meshStandardMaterial
          color="#00d9ff"
          emissive="#00bfff"
          emissiveIntensity={3}
        />
      </mesh>

      {/* HEAD */}
      <group ref={head} position={[0, 0.65, 0]}>
        <mesh>
          <sphereGeometry args={[0.55, 48, 48]} />
          <meshStandardMaterial
            color="#f4fbff"
            metalness={0.35}
            roughness={0.22}
          />
        </mesh>

        {/* FACE SCREEN */}
        <mesh position={[0, 0, 0.455]} scale={[0.83, 0.67, 0.12]}>
          <sphereGeometry args={[0.48, 40, 40]} />
          <meshStandardMaterial
            color="#09243d"
            metalness={0.3}
            roughness={0.15}
          />
        </mesh>

        {/* LEFT EYE */}
        <mesh position={[-0.19, 0.08, 0.55]} scale={[0.09, blink ? 0.015 : 0.12, 0.035]}>
          <sphereGeometry args={[1, 32, 32]} />
          <meshStandardMaterial
            color="#5ff7ff"
            emissive="#00dfff"
            emissiveIntensity={3}
          />
        </mesh>

        {/* RIGHT EYE */}
        <mesh position={[0.19, 0.08, 0.55]} scale={[0.09, blink ? 0.015 : 0.12, 0.035]}>
          <sphereGeometry args={[1, 32, 32]} />
          <meshStandardMaterial
            color="#5ff7ff"
            emissive="#00dfff"
            emissiveIntensity={3}
          />
        </mesh>

        {/* SMILE */}
        <mesh position={[0, -0.16, 0.56]}>
          <torusGeometry args={[0.075, 0.012, 8, 32, Math.PI]} />
          <meshBasicMaterial color="#5ff7ff" />
        </mesh>

        {/* ANTENNA */}
        <mesh position={[0, 0.57, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.18, 16]} />
          <meshStandardMaterial color="#bdefff" />
        </mesh>

        <mesh position={[0, 0.69, 0]}>
          <sphereGeometry args={[0.075, 24, 24]} />
          <meshStandardMaterial
            color="#00eaff"
            emissive="#00dfff"
            emissiveIntensity={3}
          />
        </mesh>
      </group>

      {/* LEFT ARM */}
      <group ref={leftArm} position={[-0.43, -0.15, 0]}>
        <mesh rotation={[0, 0, -0.35]} position={[-0.08, -0.12, 0]}>
          <capsuleGeometry args={[0.09, 0.3, 8, 16]} />
          <meshStandardMaterial color="#dff5ff" metalness={0.5} roughness={0.25} />
        </mesh>
        <mesh position={[-0.12, -0.31, 0]}>
          <sphereGeometry args={[0.12, 24, 24]} />
          <meshStandardMaterial color="#00cfff" metalness={0.4} />
        </mesh>
      </group>

      {/* RIGHT ARM */}
      <group ref={rightArm} position={[0.43, -0.15, 0]}>
        <mesh rotation={[0, 0, 0.35]} position={[0.08, -0.12, 0]}>
          <capsuleGeometry args={[0.09, 0.3, 8, 16]} />
          <meshStandardMaterial color="#dff5ff" metalness={0.5} roughness={0.25} />
        </mesh>
        <mesh position={[0.12, -0.31, 0]}>
          <sphereGeometry args={[0.12, 24, 24]} />
          <meshStandardMaterial color="#00cfff" metalness={0.4} />
        </mesh>
      </group>

      {/* LOWER BODY */}
      <mesh position={[0, -0.85, 0]}>
        <sphereGeometry args={[0.28, 32, 32]} />
        <meshStandardMaterial color="#c9edff" metalness={0.5} roughness={0.3} />
      </mesh>
    </group>
  );
}

export default function CuratorRobot({ working = false }) {
  return (
    <div
      style={{
        width: "190px",
        height: "220px",
        position: "relative",
        pointerEvents: "none",
      }}
    >
      <Canvas camera={{ position: [0, 0, 3.6], fov: 38 }}>
        <ambientLight intensity={1.5} />
        <directionalLight position={[3, 4, 5]} intensity={2} />
        <pointLight position={[0, 1, 2]} color="#00dfff" intensity={2} />

        <Float
          speed={working ? 4 : 1.5}
          rotationIntensity={0.15}
          floatIntensity={working ? 0.5 : 0.2}
        >
          <Robot working={working} />
        </Float>

        <ContactShadows
          position={[0, -1.3, 0]}
          opacity={0.3}
          scale={3}
          blur={2}
        />
      </Canvas>
    </div>
  );
}
