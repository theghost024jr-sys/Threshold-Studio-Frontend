import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import lanternModel from '../assets/lantern-study.glb?url'
import './Lantern.css'

function flameGeometry(height, width) {
  return new THREE.LatheGeometry([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(width * 0.75, height * 0.15),
    new THREE.Vector2(width, height * 0.38),
    new THREE.Vector2(width * 0.65, height * 0.7),
    new THREE.Vector2(0, height),
  ], 24)
}

function forestEdge(scene) {
  const earth = new THREE.MeshStandardMaterial({ color: 0x30372b, roughness: 1 })
  const bark = new THREE.MeshStandardMaterial({ color: 0x514735, roughness: 1 })
  const stone = new THREE.MeshStandardMaterial({ color: 0x6a6855, roughness: 1 })
  const moss = new THREE.MeshStandardMaterial({ color: 0x526047, roughness: 1 })

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), earth)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const stones = [
    [-0.5, 3.8, 0.65], [0.7, 3, 0.48], [-0.7, 2.2, 0.5],
    [0.8, 1.4, 0.48], [-0.7, 0.4, 0.4], [0.7, -0.5, 0.4],
    [-0.45, -1.5, 0.37], [0.45, -2.4, 0.34], [-0.3, -3.2, 0.3],
    [0.3, -4, 0.28], [-0.2, -4.8, 0.26],
  ]
  stones.forEach(([x, z, size], index) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), index % 3 === 0 ? moss : stone)
    rock.position.set(x, 0.04, z)
    rock.scale.set(1.3, 0.23, 0.75)
    rock.rotation.y = index * 0.7
    rock.castShadow = true
    rock.receiveShadow = true
    scene.add(rock)
  })

  const trees = [
    [-3.6, 1.8, 0.45, 5.8], [3.8, 1.2, 0.55, 6.5],
    [-3, -2.3, 0.4, 5.5], [3.3, -3, 0.45, 6],
    [-2.7, -5.8, 0.32, 5], [2.8, -6.5, 0.35, 5.5],
    [-5, -4.5, 0.6, 7], [5, -5, 0.55, 7],
  ]
  trees.forEach(([x, z, radius, height], index) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius, height, 7), bark)
    trunk.position.set(x, height / 2, z)
    trunk.rotation.z = (index % 2 ? -1 : 1) * 0.045
    trunk.castShadow = true
    trunk.receiveShadow = true
    scene.add(trunk)

    for (let side = -1; side <= 1; side += 2) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, 0.65, z),
        new THREE.Vector3(x + side * 0.45, 0.22, z + 0.2),
        new THREE.Vector3(x + side * 1.1, 0.07, z + 0.7),
        new THREE.Vector3(x + side * 1.7, 0.03, z + 0.5),
      ])
      const root = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius * 0.22, 6, false), bark)
      root.castShadow = true
      root.receiveShadow = true
      scene.add(root)
    }
  })
}

export default function Lantern() {
  const canvasRef = useRef(null)
  const lightRef = useRef({ x: 0, y: 0 })
  const turnRef = useRef(0)
  const viewpointRef = useRef(0)
  const hitBaseRef = useRef(() => false)
  const dragRef = useRef(null)
  const [light, setLight] = useState({ x: 0, y: 0 })
  const [turns, setTurns] = useState(0)
  const [viewpoint, setViewpoint] = useState(0)
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    } catch (error) {
      console.error('Lantern WebGL initialization failed:', error)
      let cancelled = false
      queueMicrotask(() => {
        if (!cancelled) setStatus('unavailable')
      })
      return () => { cancelled = true }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x101812)
    scene.fog = new THREE.Fog(0x101812, 8, 22)
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50)
    camera.position.set(0, 3.9, 9.5)
    camera.lookAt(0, 1.15, -1)
    forestEdge(scene)

    scene.add(new THREE.HemisphereLight(0x839d8b, 0x17130d, 0.45))
    const moonlight = new THREE.DirectionalLight(0x778d7b, 0.65)
    moonlight.position.set(-4, 6, -5)
    scene.add(moonlight)
    const flameLight = new THREE.PointLight(0xff9b37, 15, 5)
    flameLight.position.set(0, 1.05, 0)
    scene.add(flameLight)

    const clearingLight = new THREE.SpotLight(0xffb95f, 130, 13, Math.PI / 5, 0.7, 1.4)
    clearingLight.castShadow = true
    clearingLight.shadow.mapSize.set(1024, 1024)
    clearingLight.shadow.bias = -0.0005
    scene.add(clearingLight, clearingLight.target)

    const heart = new THREE.Group()
    const tip = new THREE.Group()
    heart.position.y = tip.position.y = 0.67
    scene.add(heart, tip)
    const outer = new THREE.Mesh(flameGeometry(1.05, 0.2), new THREE.MeshBasicMaterial({
      color: 0xf1954c, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide,
    }))
    const inner = new THREE.Mesh(flameGeometry(0.65, 0.105), new THREE.MeshBasicMaterial({ color: 0xffe6ad }))
    tip.add(outer)
    heart.add(inner)

    const lantern = new THREE.Group()
    scene.add(lantern)
    const baseHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.92, 0.4, 16),
      new THREE.MeshBasicMaterial(),
    )
    baseHit.position.y = 0.22
    baseHit.updateMatrixWorld()
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    hitBaseRef.current = (clientX, clientY) => {
      if (!lantern.children.length) return false
      const bounds = canvas.getBoundingClientRect()
      pointer.set((clientX - bounds.left) / bounds.width * 2 - 1, 1 - (clientY - bounds.top) / bounds.height * 2)
      raycaster.setFromCamera(pointer, camera)
      return raycaster.intersectObject(baseHit).length > 0
    }

    let disposed = false
    let handle = null
    let handleBaseRotation = null
    new GLTFLoader().load(lanternModel, (gltf) => {
      if (disposed) {
        gltf.scene.traverse((object) => {
          object.geometry?.dispose()
          if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose())
        })
        return
      }
      gltf.scene.traverse((object) => {
        if (object.isMesh) object.castShadow = true
      })
      handle = gltf.scene.getObjectByName('Handle')
      if (handle) handleBaseRotation = handle.quaternion.clone()
      else console.error('Lantern model is missing its handle.')
      lantern.add(gltf.scene)
      setStatus('ready')
    }, undefined, (error) => {
      console.error('Lantern model could not be loaded:', error)
      if (!disposed) setStatus('unavailable')
    })

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const resize = () => {
      const { clientWidth, clientHeight } = canvas
      if (!clientWidth || !clientHeight) return
      renderer.setSize(clientWidth, clientHeight, false)
      camera.aspect = clientWidth / clientHeight
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    const clock = new THREE.Clock()
    const lightPosition = new THREE.Vector3()
    const lightTarget = new THREE.Vector3()
    const handleAxis = new THREE.Vector3(0, 1, 0)
    const handleRotation = new THREE.Quaternion()
    let handleOffset = 0
    let frame
    const render = () => {
      const delta = Math.min(clock.getDelta(), 0.1)
      const rate = reducedMotion.matches ? 1 : 1 - Math.exp(-delta * 3)
      const { x, y } = lightRef.current
      const angle = THREE.MathUtils.degToRad(viewpointRef.current)
      camera.position.set(Math.sin(angle) * 10.5, 3.9, -1 + Math.cos(angle) * 10.5)
      camera.lookAt(0, 1.15, -1)
      const previousTurn = lantern.rotation.y
      lantern.rotation.y = reducedMotion.matches
        ? turnRef.current
        : Math.min(turnRef.current, lantern.rotation.y + delta * Math.PI)
      if (handle && handleBaseRotation) {
        const turnSpeed = delta > 0 ? (lantern.rotation.y - previousTurn) / delta : 0
        const targetOffset = reducedMotion.matches ? 0 : -turnSpeed * 0.09
        handleOffset = reducedMotion.matches
          ? 0
          : handleOffset + (targetOffset - handleOffset) * (1 - Math.exp(-delta * 6))
        handle.quaternion.copy(handleRotation.setFromAxisAngle(handleAxis, handleOffset)).multiply(handleBaseRotation)
      }
      const forestX = x * 3.5 + Math.sin(lantern.rotation.y) * 2
      const forestZ = -1 + y * 3 - (1 - Math.cos(lantern.rotation.y)) * 1.5
      clearingLight.position.lerp(lightPosition.set(forestX, 4.5, forestZ), rate)
      clearingLight.target.position.lerp(lightTarget.set(forestX, 0, forestZ), rate)
      heart.rotation.z += (-x * 0.25 - heart.rotation.z) * rate
      tip.rotation.z += (-x * 0.45 - tip.rotation.z) * (reducedMotion.matches ? 1 : 1 - Math.exp(-delta * 1.3))
      heart.rotation.x += (y * 0.2 - heart.rotation.x) * rate
      tip.rotation.x += (y * 0.35 - tip.rotation.x) * (reducedMotion.matches ? 1 : 1 - Math.exp(-delta * 1.3))
      renderer.render(scene, camera)
      frame = requestAnimationFrame(render)
    }
    render()

    return () => {
      disposed = true
      hitBaseRef.current = () => false
      cancelAnimationFrame(frame)
      observer.disconnect()
      baseHit.geometry.dispose()
      baseHit.material.dispose()
      clearingLight.dispose()
      scene.traverse((object) => {
        object.geometry?.dispose()
        if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose())
      })
      renderer.dispose()
    }
  }, [])

  function moveLight(x, y) {
    const next = { x: THREE.MathUtils.clamp(x, -1, 1), y: THREE.MathUtils.clamp(y, -1, 1) }
    lightRef.current = next
    setLight(next)
  }

  function startDrag(event) {
    if (event.button !== 0 || dragRef.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      light: lightRef.current, base: hitBaseRef.current(event.clientX, event.clientY), moved: false,
    }
  }

  function drag(event) {
    const start = dragRef.current
    if (!start || start.id !== event.pointerId) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) start.moved = true
    if (!start.moved) return
    const bounds = event.currentTarget.getBoundingClientRect()
    moveLight(start.light.x + (event.clientX - start.x) / bounds.width * 2,
      start.light.y + (event.clientY - start.y) / bounds.height * 2)
  }

  function endDrag(event) {
    const start = dragRef.current
    if (!start || start.id !== event.pointerId) return
    if (event.type === 'pointerup' && start.base && !start.moved &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) <= 7) turnLantern()
    dragRef.current = null
  }

  function turnLantern() {
    turnRef.current += Math.PI * 2.5
    setTurns((count) => count + 1)
  }

  return (
    <main className="lantern-room">
      <nav className="lantern-navigation" aria-label="Lantern paths">
        <Link className="lantern-return" to="/old-forest-trek">← Old Forest</Link>
        <Link className="lantern-return" to="/lanternroot-conservatory">Lanternroot Conservatory →</Link>
        <a className="lantern-return" href="/world-map.html">World Map</a>
      </nav>
      <div className="lantern-room-heading">
        <p>Between the forest and the roots</p>
        <h1>A light in the quiet.</h1>
        <p className="lantern-intro">The path thins. Something here is still burning.</p>
      </div>
      <div className="lantern-world">
        <canvas
          ref={canvasRef}
          className="lantern-canvas"
          aria-label="A lantern among forest roots. Pull around it to move the flame; click the base to turn it."
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        />
        {status === 'loading' && <p className="lantern-status">The lantern is coming into view.</p>}
        {status === 'unavailable' && <p className="lantern-status" role="alert">The lantern could not be displayed on this device.</p>}
        <div className="lantern-caption"><span>Pull around the lantern to move the flame.</span><span>Touch its base to turn it.</span></div>
      </div>
      <section className="lantern-guidance" aria-label="Move the light">
        <p>Where the light falls, the forest answers.</p>
        <button type="button" onClick={turnLantern} disabled={status !== 'ready'}>Turn the lantern</button>
        <label>
          Viewpoint
          <input
            type="range"
            min="-35"
            max="35"
            step="1"
            value={viewpoint}
            disabled={status !== 'ready'}
            aria-valuetext={viewpoint === 0 ? 'Straight on' : `${Math.abs(viewpoint)} degrees ${viewpoint < 0 ? 'left' : 'right'}`}
            onChange={(event) => {
              const next = Number(event.target.value)
              viewpointRef.current = next
              setViewpoint(next)
            }}
          />
        </label>
        <span className="lantern-sr-only" aria-live="polite">
          {turns > 0 && `Lantern turned ${turns} ${turns === 1 ? 'time' : 'times'}.`}
        </span>
        <details>
          <summary>Move the light without dragging</summary>
          <label>Across the path <input type="range" min="-1" max="1" step="0.02" value={light.x} onChange={(event) => moveLight(Number(event.target.value), light.y)} /></label>
          <label>Along the path <input type="range" min="-1" max="1" step="0.02" value={light.y} onChange={(event) => moveLight(light.x, Number(event.target.value))} /></label>
        </details>
      </section>
    </main>
  )
}
