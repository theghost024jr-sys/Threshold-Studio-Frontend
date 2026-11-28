import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import lanternModel from '../assets/lantern-study.glb?url'
import './Lantern.css'

const directions = [
  { id: 'left', label: 'Left', angle: 0.55 },
  { id: 'still', label: 'Still', angle: 0 },
  { id: 'right', label: 'Right', angle: -0.55 },
  { id: 'between', label: 'Between', angle: 0 },
]

function flameGeometry(height, width) {
  const points = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(width * 0.75, height * 0.15),
    new THREE.Vector2(width, height * 0.38),
    new THREE.Vector2(width * 0.65, height * 0.7),
    new THREE.Vector2(0, height),
  ]
  return new THREE.LatheGeometry(points, 24)
}

export default function Lantern() {
  const canvasRef = useRef(null)
  const directionRef = useRef('still')
  const [direction, setDirection] = useState('still')
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch (error) {
      console.error('Lantern WebGL initialization failed:', error)
      setStatus('unavailable')
      return undefined
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50)
    camera.position.set(5, 3.2, 7)
    const controls = new OrbitControls(camera, canvas)
    controls.target.set(0, 1.65, 0)
    controls.enablePan = false
    controls.enableZoom = false
    controls.minPolarAngle = Math.PI * 0.28
    controls.maxPolarAngle = Math.PI * 0.6
    controls.update()

    scene.add(new THREE.HemisphereLight(0x9caea1, 0x23170c, 1.1))
    const key = new THREE.DirectionalLight(0xffd48d, 2.8)
    key.position.set(-4, 5, 3)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x859e9a, 1.2)
    fill.position.set(4, 2, -4)
    scene.add(fill)
    const flameLight = new THREE.PointLight(0xff9b37, 12, 4)
    flameLight.position.set(0, 1.05, 0)
    scene.add(flameLight)

    const heart = new THREE.Group()
    const tip = new THREE.Group()
    heart.position.y = tip.position.y = 0.67
    scene.add(heart, tip)
    const outer = new THREE.Mesh(flameGeometry(1.05, 0.2), new THREE.MeshBasicMaterial({
      color: 0xf1954c, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide,
    }))
    const inner = new THREE.Mesh(flameGeometry(0.65, 0.105), new THREE.MeshBasicMaterial({
      color: 0xffe6ad,
    }))
    const leftTongue = new THREE.Mesh(flameGeometry(0.9, 0.12), new THREE.MeshBasicMaterial({
      color: 0xf3b466, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide,
    }))
    const rightTongue = leftTongue.clone()
    rightTongue.material = leftTongue.material.clone()
    leftTongue.position.y = rightTongue.position.y = 0.67
    leftTongue.visible = rightTongue.visible = false
    scene.add(leftTongue, rightTongue)
    tip.add(outer)
    heart.add(inner)

    let model
    let disposed = false
    new GLTFLoader().load(lanternModel, (gltf) => {
      if (disposed) {
        gltf.scene.traverse((object) => {
          object.geometry?.dispose()
          if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose())
        })
        return
      }
      model = gltf.scene
      scene.add(model)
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
    let frame
    const render = () => {
      const delta = Math.min(clock.getDelta(), 0.1)
      const elapsed = clock.elapsedTime
      const current = directions.find((item) => item.id === directionRef.current)
      const between = current.id === 'between'
      const target = current.angle
      leftTongue.visible = rightTongue.visible = between
      outer.material.opacity = between ? 0.2 : 0.62
      const pull = reducedMotion.matches ? 0 : Math.sin(elapsed * 1.05) * 0.13
      leftTongue.rotation.z = 0.37 + pull
      rightTongue.rotation.z = -0.37 + pull
      const heartRate = reducedMotion.matches ? 1 : 1 - Math.exp(-delta * 2.8)
      const tipRate = reducedMotion.matches ? 1 : 1 - Math.exp(-delta * 1.1)
      heart.rotation.z += (target - heart.rotation.z) * heartRate
      tip.rotation.z += (target - tip.rotation.z) * tipRate
      renderer.render(scene, camera)
      frame = requestAnimationFrame(render)
    }
    render()

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      controls.dispose()
      scene.traverse((object) => {
        object.geometry?.dispose()
        if (object.material) (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose())
      })
      renderer.dispose()
    }
  }, [])

  function choose(id) {
    directionRef.current = id
    setDirection(id)
  }

  return (
    <main className="lantern-room">
      <nav className="lantern-navigation" aria-label="Lantern paths">
        <a className="lantern-return" href="/world-map.html">← World Map</a>
        <Link className="lantern-return" to="/lanternroot-conservatory">Lanternroot Conservatory →</Link>
      </nav>
      <div className="lantern-room-heading">
        <p>Threshold / a visual exploration</p>
        <h1>Lantern</h1>
      </div>
      <div className="lantern-world">
        <canvas ref={canvasRef} className="lantern-canvas" aria-label="Three-dimensional lantern. Drag to turn your view." />
        {status === 'loading' && <p className="lantern-status">The lantern is coming into view.</p>}
        {status === 'unavailable' && <p className="lantern-status" role="alert">The lantern could not be displayed on this device.</p>}
        <div className="lantern-caption"><span>A flame held in the dark.</span><span>Drag to look around</span></div>
      </div>
      <section className="lantern-choices" aria-label="Explore the flame">
        <p>Let the light move</p>
        <div>
          {directions.map((item) => (
            <button type="button" key={item.id} aria-pressed={direction === item.id} onClick={() => choose(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <small>A visual possibility, not a reading of the traveler.</small>
      </section>
    </main>
  )
}
