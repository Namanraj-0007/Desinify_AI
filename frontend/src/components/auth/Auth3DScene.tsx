import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'

function DesignObject() {
  const object = useRef<THREE.Group>(null)
  const orbit = useRef<THREE.Group>(null)
  const target = useRef({ x: -0.16, y: 0.35 })
  const reducedMotion = useRef(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const host = document.querySelector('.auth-3d-canvas')
    if (!host) return
    const handleKey = (event: Event) => {
      const key = (event as CustomEvent<string>).detail
      if (key === 'ArrowLeft') target.current.y -= 0.2
      if (key === 'ArrowRight') target.current.y += 0.2
      if (key === 'ArrowUp') target.current.x = THREE.MathUtils.clamp(target.current.x - 0.2, -0.9, 0.9)
      if (key === 'ArrowDown') target.current.x = THREE.MathUtils.clamp(target.current.x + 0.2, -0.9, 0.9)
    }
    const handleDrag = (event: Event) => {
      if (!object.current) return
      const { dx, dy } = (event as CustomEvent<{ dx: number; dy: number }>).detail
      target.current.x = THREE.MathUtils.clamp(object.current.rotation.x + dy * 0.008, -0.9, 0.9)
      target.current.y = object.current.rotation.y + dx * 0.008
    }
    host.addEventListener('auth-model-key', handleKey)
    host.addEventListener('auth-model-drag', handleDrag)
    return () => {
      host.removeEventListener('auth-model-key', handleKey)
      host.removeEventListener('auth-model-drag', handleDrag)
    }
  }, [])

  useFrame((_, delta) => {
    if (!object.current || !orbit.current) return
    const step = Math.min(delta, 0.05)
    object.current.rotation.x = THREE.MathUtils.damp(object.current.rotation.x, target.current.x, 5, step)
    object.current.rotation.y = THREE.MathUtils.damp(object.current.rotation.y, target.current.y + (reducedMotion.current ? 0 : performance.now() * 0.00008), 4, step)
    if (!reducedMotion.current) orbit.current.rotation.z += step * 0.12
  })

  return (
    <group ref={object}>
      <mesh castShadow>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#d77a59" roughness={0.3} metalness={0.32} flatShading />
      </mesh>
      <mesh rotation={[0.2, 0.4, 0.1]} scale={0.67}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#e8d7b9" roughness={0.24} metalness={0.45} wireframe />
      </mesh>
      <group ref={orbit}>
        <mesh rotation={[Math.PI / 2.7, 0.2, 0]}>
          <torusGeometry args={[1.48, 0.018, 8, 72]} />
          <meshStandardMaterial color="#a9a58f" metalness={0.65} roughness={0.38} />
        </mesh>
        <mesh rotation={[0.4, Math.PI / 2.2, 0.7]}>
          <torusGeometry args={[1.62, 0.012, 8, 72]} />
          <meshStandardMaterial color="#d77a59" metalness={0.4} roughness={0.42} />
        </mesh>
      </group>
      <mesh position={[1.17, 0.48, 0.2]} scale={0.11}>
        <octahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#e9c08e" metalness={0.55} roughness={0.25} />
      </mesh>
      <mesh position={[-1.22, -0.5, -0.05]} scale={0.085}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#e8d7b9" metalness={0.3} roughness={0.3} />
      </mesh>
    </group>
  )
}

export default function Auth3DScene() {
  const pointer = useRef({ active: false, x: 0, y: 0 })

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    pointer.current = { active: true, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointer.current.active) return
    const dx = event.clientX - pointer.current.x
    const dy = event.clientY - pointer.current.y
    pointer.current = { ...pointer.current, x: event.clientX, y: event.clientY }
    event.currentTarget.dispatchEvent(new CustomEvent('auth-model-drag', { detail: { dx, dy } }))
  }
  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    pointer.current.active = false
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  return (
    <div
      className="auth-3d-canvas"
      role="application"
      aria-label="Interactive three dimensional design object. Drag to rotate; use arrow keys when focused."
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onLostPointerCapture={() => { pointer.current.active = false }}
      onKeyDown={(event) => {
        if (event.key.startsWith('Arrow')) {
          event.preventDefault()
          event.currentTarget.dispatchEvent(new CustomEvent('auth-model-key', { detail: event.key }))
        }
      }}
    >
      <Canvas
        camera={{ position: [0, 0, 4.7], fov: 38 }}
        dpr={[1, 1.35]}
        gl={{ alpha: true, antialias: false, powerPreference: 'low-power', stencil: false, depth: true }}
        onCreated={({ gl }) => { gl.setClearColor('#000000', 0) }}
      >
        <ambientLight intensity={1.15} />
        <directionalLight position={[3, 4, 5]} intensity={2.1} color="#fff0d9" />
        <pointLight position={[-3, -2, 1]} intensity={1.1} color="#d77a59" />
        <Suspense fallback={null}><DesignObject /></Suspense>
      </Canvas>
    </div>
  )
}
