import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, PerspectiveCamera, Sky, Environment, ContactShadows, useGLTF, useTexture } from '@react-three/drei';
import { Suspense, useRef, useState, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Link } from 'react-router-dom';
import { formatRupiah } from './format';
import { calculateFinancialAnalysis } from '../../finz/lib/ai-tools';
import type { FinancialAnalysis } from '../../finz/lib/ai-tools';
import type { StoredTransaction } from '../../finz/lib/storage';

// 3D Models and scene components
function FinzOffice() {
  return (
    <group>
      {/* Floor */}
      <mesh receiveShadow position={[0, -0.5, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#f8f7ff" roughness={0.8} />
      </mesh>

      {/* Walls */}
      <mesh receiveShadow position={[0, 2.5, -10]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 5]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>

      <mesh receiveShadow position={[-10, 2.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <planeGeometry args={[20, 5]} />
        <meshStandardMaterial color="#f0efff" roughness={0.9} side={THREE.DoubleSide} />
      </mesh>

      {/* Reception desk */}
      <ReceptionDesk position={[-2, 0, -3]} />

      {/* Work desks */}
      <WorkDesk position={[-6, 0, 2]} rotation={Math.PI / 6} />
      <WorkDesk position={[6, 0, 2]} rotation={-Math.PI / 6} />
      <WorkDesk position={[0, 0, 6]} rotation={Math.PI} />

      {/* Plants */}
      <Plant position={[-8, -0.5, -8]} />
      <Plant position={[8, -0.5, -8]} />
      <Plant position={[-8, -0.5, 8]} />
      <Plant position={[8, -0.5, 8]} />

      {/* Finz logo sign */}
      <FinzSign position={[0, 3, -9.5]} />

      {/* Floating particles */}
      <FloatingParticles />
    </group>
  );
}

function ReceptionDesk({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {/* Desk base */}
      <mesh castShadow receiveShadow position={[0, 0.5, 0]}>
        <boxGeometry args={[4, 1, 2]} />
        <meshStandardMaterial color="#6258f5" roughness={0.3} metalness={0.1} />
      </mesh>
      {/* Desk top */}
      <mesh castShadow receiveShadow position={[0, 1.2, 0]}>
        <boxGeometry args={[4.5, 0.15, 2.5]} />
        <meshStandardMaterial color="#4e45ea" roughness={0.2} metalness={0.2} />
      </mesh>
      {/* Finz logo on desk */}
      <mesh position={[0, 1.35, 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.5, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} />
      </mesh>
      <Html position={[0, 1.38, 1.15]} rotation={[-Math.PI / 2, 0, 0]} style={{ transform: 'translate(-50%, -50%)' }}>
        <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#4e45ea' }}>F</span>
      </Html>
    </group>
  );
}

function WorkDesk({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {/* Desk legs */}
      <mesh castShadow receiveShadow position={[-1.2, 0.35, -0.7]}>
        <cylinderGeometry args={[0.08, 0.08, 0.7]} />
        <meshStandardMaterial color="#6258f5" roughness={0.3} />
      </mesh>
      <mesh castShadow receiveShadow position={[1.2, 0.35, -0.7]}>
        <cylinderGeometry args={[0.08, 0.08, 0.7]} />
        <meshStandardMaterial color="#6258f5" roughness={0.3} />
      </mesh>
      <mesh castShadow receiveShadow position={[-1.2, 0.35, 0.7]}>
        <cylinderGeometry args={[0.08, 0.08, 0.7]} />
        <meshStandardMaterial color="#6258f5" roughness={0.3} />
      </mesh>
      <mesh castShadow receiveShadow position={[1.2, 0.35, 0.7]}>
        <cylinderGeometry args={[0.08, 0.08, 0.7]} />
        <meshStandardMaterial color="#6258f5" roughness={0.3} />
      </mesh>
      {/* Desk top */}
      <mesh castShadow receiveShadow position={[0, 0.75, 0]}>
        <boxGeometry args={[2.8, 0.1, 1.6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.6} />
      </mesh>
      {/* Laptop */}
      <mesh castShadow position={[-0.5, 0.85, -0.3]} rotation={[-0.3, 0, 0]}>
        <boxGeometry args={[1.2, 0.02, 0.8]} />
        <meshStandardMaterial color="#28263d" roughness={0.2} metalness={0.5} />
      </mesh>
      <mesh position={[-0.5, 0.86, 0.1]} rotation={[-0.3, 0, 0]}>
        <planeGeometry args={[1.1, 0.65]} />
        <meshBasicMaterial color="#e0dfff" transparent opacity={0.8} />
      </mesh>
      {/* Coffee cup */}
      <mesh castShadow position={[0.8, 0.85, 0.4]}>
        <cylinderGeometry args={[0.12, 0.12, 0.25]} />
        <meshStandardMaterial color="#fff8e7" roughness={0.4} />
      </mesh>
    </group>
  );
}

function Plant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Pot */}
      <mesh castShadow receiveShadow position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.3, 0.25, 0.4, 8]} />
        <meshStandardMaterial color="#8b7355" roughness={0.8} />
      </mesh>
      {/* Leaves */}
      <mesh castShadow receiveShadow position={[0, 0.6, 0]}>
        <coneGeometry args={[0.5, 1, 8]} />
        <meshStandardMaterial color="#25ae7f" roughness={0.7} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.0, 0]} scale={0.7}>
        <coneGeometry args={[0.5, 1, 8]} />
        <meshStandardMaterial color="#1e976f" roughness={0.7} />
      </mesh>
    </group>
  );
}

function FinzSign({ position }: { position: [number, number, number] }) {
  const { scene } = useThree();
  const [hover, setHover] = useState(false);
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.1;
      meshRef.current.position.y = position[1] + Math.sin(state.clock.getElapsedTime() * 2) * 0.1;
    }
  });

  return (
    <group position={position}>
      <mesh
        ref={meshRef}
        castShadow
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
        scale={hover ? 1.1 : 1}
      >
        <torusGeometry args={[1, 0.15, 16, 32]} />
        <meshStandardMaterial
          color="#6258f5"
          roughness={0.2}
          metalness={0.3}
          emissive="#6258f5"
          emissiveIntensity={hover ? 0.3 : 0.1}
        />
      </mesh>
      <Html position={[0, 0, 0]} style={{ transform: 'translate(-50%, -50%)', pointerEvents: 'none' }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          width: '60px', 
          height: '60px',
          background: 'linear-gradient(135deg, #847bff, #4e45ea)',
          borderRadius: '50%',
          boxShadow: '0 8px 32px rgba(98, 88, 245, 0.4)',
        }}>
          <span style={{ 
            fontSize: '28px', 
            fontWeight: '800', 
            color: '#fff',
            textShadow: '0 2px 4px rgba(0,0,0,0.2)',
          }}>F</span>
        </div>
      </Html>
    </group>
  );
}

function FloatingParticles() {
  const particles = useMemo(() => 
    Array.from({ length: 50 }, (_, i) => ({
      id: i,
      x: (Math.random() - 0.5) * 20,
      y: Math.random() * 5,
      z: (Math.random() - 0.5) * 20,
      speed: 0.05 + Math.random() * 0.1,
      phase: Math.random() * Math.PI * 2,
    }))
  , []);

  return (
    <group>
      {particles.map((p) => (
        <Particle key={p.id} {...p} />
      ))}
    </group>
  );
}

function Particle({ x, y, z, speed, phase }: { x: number; y: number; z: number; speed: number; phase: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const clock = useThree((state) => state.clock);

  useFrame(() => {
    if (ref.current) {
      const time = clock.getElapsedTime();
      ref.current.position.x = x + Math.sin(time * speed + phase) * 0.5;
      ref.current.position.y = y + Math.cos(time * speed + phase) * 0.3;
      ref.current.position.z = z + Math.sin(time * speed * 0.7 + phase) * 0.5;
      ref.current.rotation.y += 0.01;
    }
  });

  return (
    <mesh ref={ref} position={[x, y, z]}>
      <octahedronGeometry args={[0.08, 0]} />
      <meshStandardMaterial 
        color="#6258f5" 
        transparent 
        opacity={0.6} 
        emissive="#6258f5" 
        emissiveIntensity={0.2}
      />
    </mesh>
  );
}

// Camera controller for smooth movement
function CameraController() {
  const { camera } = useThree();
  const [target, setTarget] = useState(new THREE.Vector3(0, 1.5, 0));
  const [currentTarget, setCurrentTarget] = useState(new THREE.Vector3(0, 1.5, 0));

  useFrame(() => {
    currentTarget.lerp(target, 0.05);
    camera.position.lerp(new THREE.Vector3(currentTarget.x, currentTarget.y + 4, currentTarget.z + 8), 0.05);
    camera.lookAt(currentTarget);
  });

  return { setTarget };
}

// Main Office Scene with Canvas
export function OfficeScene({ transactions = [], analysis }: { transactions?: StoredTransaction[]; analysis?: FinancialAnalysis }) {
  const { setTarget } = CameraController();

  return (
    <div style={{ width: '100%', height: '100vh', position: 'relative' }}>
      <Canvas
        camera={{ position: [0, 5.5, 8], fov: 50 }}
        shadows
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        style={{ outline: 'none' }}
      >
        <Sky sunPosition={[0, 1, 0]} turbidity={2} rayleigh={1} mieCoefficient={0.005} mieDirectionalG={0.8} />
        <Environment preset="city" background={false} />
        <ambientLight intensity={0.8} color="#fff8f0" />
        <directionalLight 
          position={[5, 10, 5]} 
          intensity={2} 
          castShadow 
          shadow-mapSize-width={2048} 
          shadow-mapSize-height={2048}
          shadow-camera-far={30}
          shadow-camera-left={-15}
          shadow-camera-right={15}
          shadow-camera-top={15}
          shadow-camera-bottom={-15}
          color="#fffde7"
        />
        <hemisphereLight groundColor="#e8e7f0" color="#fff8f0" intensity={0.5} />
        
        <Suspense fallback={<LoadingScene />}>
          <FinzOffice />
          <ContactShadows opacity={0.15} scale={20} blur={2} />
        </Suspense>
        
        <OrbitControls 
          enablePan={true} 
          enableZoom={true} 
          enableRotate={true}
          minDistance={3}
          maxDistance={20}
          minPolarAngle={0.2}
          maxPolarAngle={Math.PI / 2 - 0.1}
          target={[0, 1.5, 0]}
        />
      </Canvas>
      
      {/* Floating button to open Finz app */}
      <FloatingFinzButton transactions={transactions} analysis={analysis} />
    </div>
  );
}

function LoadingScene() {
  return (
    <group>
      <mesh position={[0, 1.5, 0]}>
        <torusGeometry args={[1, 0.15, 16, 32]} />
        <meshStandardMaterial color="#6258f5" roughness={0.2} metalness={0.3} />
      </mesh>
    </group>
  );
}

// Floating button component
function FloatingFinzButton({ transactions = [], analysis }: { transactions?: StoredTransaction[]; analysis?: FinancialAnalysis }) {
  const balance = analysis?.totalBalance ?? 0;
  const income = analysis?.income ?? 0;
  const expense = analysis?.expense ?? 0;

  return (
    <div style={{
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      zIndex: 1000,
      pointerEvents: 'auto',
    }}>
      <Link
        to="/finz"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '16px 24px',
          background: 'linear-gradient(135deg, #6258f5, #4e45ea)',
          borderRadius: '16px',
          boxShadow: '0 8px 32px rgba(98, 88, 245, 0.4), 0 0 0 1px rgba(255,255,255,0.1)',
          textDecoration: 'none',
          color: '#fff',
          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
          fontSize: '15px',
          fontWeight: '700',
          letterSpacing: '-0.3px',
          transition: 'transform 0.2s, box-shadow 0.2s',
          border: 'none',
          cursor: 'pointer',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-2px) scale(1.02)';
          e.currentTarget.style.boxShadow = '0 12px 40px rgba(98, 88, 245, 0.5), 0 0 0 1px rgba(255,255,255,0.15)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0) scale(1)';
          e.currentTarget.style.boxShadow = '0 8px 32px rgba(98, 88, 245, 0.4), 0 0 0 1px rgba(255,255,255,0.1)';
        }}
      >
        <span style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '40px',
          height: '40px',
          background: 'rgba(255,255,255,0.2)',
          borderRadius: '12px',
          backdropFilter: 'blur(10px)',
          fontSize: '20px',
          fontWeight: '800',
        }}>F</span>
        <span>Buka Aplikasi Finz</span>
      </Link>
      
      {/* Quick stats preview */}
      <div style={{
        position: 'absolute',
        bottom: '80px',
        right: '0',
        width: '280px',
        background: 'rgba(255,255,255,0.95)',
        backdropFilter: 'blur(20px)',
        borderRadius: '16px',
        padding: '16px',
        boxShadow: '0 8px 32px rgba(40, 38, 61, 0.12)',
        border: '1px solid rgba(233, 231, 240, 0.5)',
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
          <span style={{ fontSize: '11px', fontWeight: '700', color: '#9390a9', letterSpacing: '0.5px', textTransform: 'uppercase' }}>Saldo Saat Ini</span>
          <span style={{ fontSize: '18px', fontWeight: '800', color: '#28263d' }}>{formatRupiah(balance)}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          <div style={{ padding: '8px', background: '#f0fdf4', borderRadius: '8px' }}>
            <div style={{ fontSize: '10px', fontWeight: '700', color: '#25ae7f', letterSpacing: '0.5px', textTransform: 'uppercase' }}>Pemasukan</div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: '#25ae7f' }}>{formatRupiah(income)}</div>
          </div>
          <div style={{ padding: '8px', background: '#fef2f2', borderRadius: '8px' }}>
            <div style={{ fontSize: '10px', fontWeight: '700', color: '#dc6d61', letterSpacing: '0.5px', textTransform: 'uppercase' }}>Pengeluaran</div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: '#dc6d61' }}>{formatRupiah(expense)}</div>
          </div>
        </div>
        <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e9e7f0', fontSize: '11px', color: '#89869a', textAlign: 'center' }}>
          {transactions.length} transaksi · {analysis ? `${analysis.transactionCount} bulan ini` : 'Memuat...'}
        </div>
      </div>
    </div>
  );
}