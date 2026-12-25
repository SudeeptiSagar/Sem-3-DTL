import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seatsPerRow, seatsPerSide, type Condition } from '../data'
import { canvasTexture, picture, screenSheet, showPicture } from './screens'

export type Seat = { id: string; condition: Condition; heat: number }
export type View = 'home' | 'above' | 'side' | 'student' | 'staff' | 'teacher'
type Options = {
  reduced: boolean
  /** Decorative scenes, such as the sign-in page, ignore the pointer. */
  decor?: boolean
  onHover?: (id: string) => void
  onSelect?: (id: string) => void
  /** The person took over the camera. */
  onTakeover?: () => void
}
type SeatState = {
  id: string; x: number; z: number; condition: Condition; heat: number; bootAt: number; level: number; height: number
}
type Tween = { from: number; length: number; run: (k: number) => void; done?: () => void; camera?: boolean }

const pitchX = 1.5
const pitchZ = 2.25
const aisle = 2.6
const room = { half: 10, back: -7.7, front: 8.2, tall: 3.3 }
const door = new THREE.Vector3(0, 0, room.front)
/** Spent sparks wait far overhead, behind every camera angle. */
const sparkRest = 9999
const tint: Record<Condition, THREE.Color> = {
  Working: new THREE.Color('#7fe08a'), 'Under Maintenance': new THREE.Color('#ffb02e'), 'Not working': new THREE.Color('#ff3b22'),
}
/** Moves a part into place, so that several can be joined into one shape. */
const part = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, tilt = 0) => (geometry.index ? geometry.toNonIndexed() : geometry).rotateX(tilt).translate(x, y, z)
const ease = (k: number) => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2

/** Seats 1–25 are left of the pathway and 26–50 right, counted from the row nearest the door. */
export function seatSpot(index: number) {
  const place = index % seatsPerSide
  const row = Math.floor(place / seatsPerRow)
  const column = place % seatsPerRow
  const x = index < seatsPerSide ? -aisle / 2 - (seatsPerRow - column - .5) * pitchX : aisle / 2 + (column + .5) * pitchX
  return { x, z: 3.1 - row * pitchZ }
}

/** The 3D lab. One room is built and handed from page to page, so moving between pages stays instant. */
export class LabScene {
  private host?: HTMLElement
  private options: Options = { reduced: false }
  private size = ''
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(34, 1, .1, 160)
  private controls: OrbitControls
  private sheet = screenSheet()
  private seats: SeatState[] = []
  private roomKey = ''
  private hit!: THREE.InstancedMesh
  private screens!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private glow!: THREE.InstancedMesh
  private halo!: THREE.InstancedMesh
  private lampHalo!: THREE.Sprite
  private leds!: THREE.InstancedMesh
  private columns!: THREE.InstancedMesh
  private beams = new Map<string, THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>>()
  private pins = new Map<HTMLElement, THREE.Vector3>()
  private tweens: Tween[] = []
  private hemi = new THREE.HemisphereLight('#cfe6ff', '#4a5a3a', 1)
  private sun = new THREE.DirectionalLight('#fff', 1)
  private lamp = new THREE.PointLight('#ffb968', 0, 9, 1.6)
  private spill = [-5, 5].map(x => { const light = new THREE.PointLight('#a5efc0', 0, 14, 1.2); light.position.set(x, 2.3, -1.4); return light })
  private panes: THREE.MeshBasicMaterial[] = []
  private board!: { texture: THREE.CanvasTexture; context: CanvasRenderingContext2D; text: string; material: THREE.MeshStandardMaterial; parts: THREE.Mesh[] }
  private hands: THREE.Object3D[] = []
  private marker = new THREE.Group()
  private route: { mesh: THREE.Mesh; texture: THREE.Texture } | null = null
  private sparks: { points: THREE.Points; position: Float32Array; color: Float32Array; velocity: Float32Array; life: Float32Array; next: number }
  private day = 0
  private dayTarget = 0
  private heat = false
  private filter: Condition | '' = ''
  private hovered = -1
  private selected = ''
  private pointer = new THREE.Vector2(9, 9)
  private pressed: { x: number; y: number } | null = null
  private ray = new THREE.Raycaster()
  private frame = 0
  private last = 0
  private time = 0
  private visible = false
  /** Pixels drawn per page pixel: fewer while the view moves, then more than the screen has, for smooth edges, once it stops. */
  private moving = Math.min(window.devicePixelRatio, 1)
  private still = 2
  private gaps: number[] = []
  private pace = 0
  private steady = false
  private ready = false
  private observers: { disconnect: () => void }[] = []
  private clockAt = () => Date.now()

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false
    const canvas = this.renderer.domElement
    canvas.setAttribute('aria-hidden', 'true')
    this.scene.background = new THREE.Color()

    this.controls = new OrbitControls(this.camera, canvas)
    Object.assign(this.controls, { enableDamping: true, dampingFactor: .07, minDistance: 1.6, maxDistance: 60, maxPolarAngle: 1.47, enableZoom: false })
    // Vertical swipes keep scrolling the page. Horizontal ones turn the room.
    canvas.style.touchAction = 'pan-y'

    this.buildRoom()
    this.join()
    this.buildSystems()
    this.sparks = this.buildSparks()
    this.buildLights()
    this.listen()
    // Nothing that casts a shadow ever moves, so shadows are drawn once.
    this.renderer.shadowMap.needsUpdate = true
    // Preparing the shaders freezes the page if drawing starts first, so let them finish in the background.
    void this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined).then(() => {
      this.ready = true
      this.host?.prepend(canvas)
      this.wake()
    })
  }

  /** Moves the room onto a page, as if you had just walked in. */
  show(host: HTMLElement, options: Options) {
    this.host = host
    this.options = options
    this.controls.enabled = !options.decor
    // The sign-in page sets its headline over the back wall, so the board stays out of the way there.
    this.board.parts.forEach(mesh => { mesh.visible = !options.decor })
    this.roomKey = this.size = ''
    this.day = this.dayTarget = 0; this.heat = false; this.filter = ''; this.clockAt = () => Date.now()
    this.seats.forEach(seat => { seat.level = seat.height = 0; seat.bootAt = Infinity })
    this.select(''); this.clearRoute()
    if (this.ready) host.prepend(this.renderer.domElement)
    this.visible = true
    this.resize()
    this.place('home')
    const size = new ResizeObserver(() => this.resize())
    size.observe(host)
    const seen = new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; this.wake() })
    seen.observe(host)
    // Keeps the wall clock right while the room is still.
    const minute = window.setInterval(this.wake, 30000)
    this.observers = [size, seen, { disconnect: () => window.clearInterval(minute) }]
  }

  /** Puts the room away until another page needs it. */
  hide() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.visible = false
    this.observers.forEach(observer => observer.disconnect())
    this.tweens = []; this.pressed = null; this.hovered = -1; this.pointer.set(9, 9)
    this.renderer.domElement.remove()
    this.host = undefined
  }

  // ---------------------------------------------------------------- building

  private add<T extends THREE.Object3D>(object: T, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.scene) {
    object.position.set(x, y, z); parent.add(object); return object
  }
  private box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D, radius = 0) {
    const mesh = new THREE.Mesh(radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d), material)
    mesh.castShadow = mesh.receiveShadow = true
    return this.add(mesh, x, y, z, parent)
  }

  private buildRoom() {
    const { half, back, front, tall } = room
    const depth = front - back
    const middle = (front + back) / 2
    const tiles = canvasTexture(256, 256, c => {
      c.fillStyle = '#c3cbbb'; c.fillRect(0, 0, 256, 256)
      for (let i = 0; i < 4; i++) { c.fillStyle = ['#c9d1c1', '#bcc5b4', '#c0c9b8', '#cdd4c6'][i]; c.fillRect(i % 2 * 128 + 1, Math.floor(i / 2) * 128 + 1, 126, 126) }
    })
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping
    tiles.repeat.set(half, depth / 2)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, depth), new THREE.MeshLambertMaterial({ map: tiles }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    this.add(floor, 0, 0, middle)
    const slab = new THREE.MeshLambertMaterial({ color: '#8d9a83' })
    this.box(half * 2 + .3, .5, depth + .3, slab, 0, -.26, middle, undefined, .08)

    // Runner along the pathway.
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(aisle - .9, depth - 1.2), new THREE.MeshLambertMaterial({ color: '#5f7f52' }))
    runner.rotation.x = -Math.PI / 2; runner.receiveShadow = true
    this.add(runner, 0, .008, middle + .3)

    // Walls face inwards, so whichever one is between you and the room disappears.
    const wall = new THREE.MeshLambertMaterial({ color: '#dfe6d6' })
    const plane = (w: number, h: number, x: number, y: number, z: number, turn: number, material: THREE.Material = wall) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
      mesh.rotation.y = turn; mesh.receiveShadow = true
      return this.add(mesh, x, y, z)
    }
    plane(half * 2, tall, 0, tall / 2, back, 0)
    plane(depth, tall, -half, tall / 2, middle, Math.PI / 2)
    plane(depth, tall, half, tall / 2, middle, -Math.PI / 2)
    const beside = half - .8
    plane(beside, tall, -half + beside / 2, tall / 2, front, Math.PI)
    plane(beside, tall, half - beside / 2, tall / 2, front, Math.PI)
    plane(1.6, tall - 2.4, 0, 2.4 + (tall - 2.4) / 2, front, Math.PI)
    const trim = new THREE.MeshLambertMaterial({ color: '#3d5a3a' })
    this.box(.1, .16, depth, trim, -half, .08, middle)
    this.box(.1, .16, depth, trim, half, .08, middle)
    this.box(half * 2, .16, .1, trim, 0, .08, back)
    this.box(beside, .16, .1, trim, -half + beside / 2, .08, front)
    this.box(beside, .16, .1, trim, half - beside / 2, .08, front)

    // Windows on the left wall.
    ;[-4.6, .2, 5].forEach(z => {
      const pane = new THREE.MeshBasicMaterial({ color: '#fff' })
      this.panes.push(pane)
      plane(3, 1.55, -half + .012, 1.95, z, Math.PI / 2, wall)
      plane(1.38, 1.4, -half + .02, 1.95, z - .73, Math.PI / 2, pane)
      plane(1.38, 1.4, -half + .02, 1.95, z + .73, Math.PI / 2, pane)
    })

    // Door, standing open.
    const wood = new THREE.MeshStandardMaterial({ color: '#a9743f', roughness: .6 })
    this.box(.12, 2.45, .16, trim, -.84, 1.22, front)
    this.box(.12, 2.45, .16, trim, .84, 1.22, front)
    this.box(1.8, .12, .16, trim, 0, 2.42, front)
    const leaf = this.add(new THREE.Group(), -.78, 0, front)
    this.box(1.5, 2.32, .06, wood, .75, 1.17, 0, leaf)
    this.box(.05, .05, .16, new THREE.MeshStandardMaterial({ color: '#e8e2c8', roughness: .3, metalness: .6 }), 1.38, 1.1, 0, leaf)
    leaf.rotation.y = 1.95

    // Teacher's desk, on your right as you come in.
    const oak = new THREE.MeshStandardMaterial({ color: '#c08a52', roughness: .55 })
    const dark = new THREE.MeshStandardMaterial({ color: '#23292b', roughness: .45, metalness: .2 })
    const desk = this.add(new THREE.Group(), 5.1, 0, 6.1)
    this.box(3, .08, 1.05, oak, 0, .8, 0, desk, .03)
    this.box(.75, .74, .92, oak, -1.05, .4, 0, desk)
    this.box(.75, .74, .92, oak, 1.05, .4, 0, desk)
    this.box(1.4, .5, .04, oak, 0, .5, -.44, desk)
    this.box(.95, .58, .05, dark, .1, 1.3, -.18, desk, .02)
    this.box(.06, .2, .06, dark, .1, .93, -.2, desk)
    this.box(.3, .02, .2, dark, .1, .85, -.18, desk)
    this.box(.5, .02, .17, dark, .1, .85, .2, desk)
    const teacherScreen = new THREE.PlaneGeometry(.88, .5)
    showPicture(teacherScreen.attributes.uv, 0, 2)
    this.add(new THREE.Mesh(teacherScreen, new THREE.MeshBasicMaterial({ map: this.sheet })), .1, 1.3, -.15, desk)
    this.box(.42, .06, .3, new THREE.MeshStandardMaterial({ color: '#d5fb77', roughness: .7 }), -.85, .87, .1, desk)
    this.box(.38, .05, .28, new THREE.MeshStandardMaterial({ color: '#f0ede0', roughness: .8 }), -.83, .925, .1, desk).rotation.y = .2
    const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: .35, metalness: .55 })
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .55), brass)
    this.add(post, 1.1, 1.1, -.1, desk)
    this.add(new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .03, 20), brass), 1.1, .855, -.1, desk)
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.2, .22, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#ffcf87', emissive: '#ff9d3c', emissiveIntensity: .9, side: THREE.DoubleSide }))
    this.add(shade, 1.1, 1.42, -.1, desk)
    this.lamp.position.set(6.2, 1.75, 6)
    this.scene.add(this.lamp)

    // Whiteboard carrying the lab's name and live count, and a clock that follows the time machine.
    const canvas = document.createElement('canvas')
    canvas.width = 1280; canvas.height = 288
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8
    const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#fff', emissiveIntensity: .3, roughness: .3 })
    const frame = this.box(9.3, 2.2, .06, new THREE.MeshStandardMaterial({ color: '#93a08a', roughness: .5 }), 0, 1.95, back + .03)
    frame.castShadow = false
    const face = this.add(new THREE.Mesh(new THREE.PlaneGeometry(9.1, 2.05), material), 0, 1.95, back + .07)
    this.board = { texture, context: canvas.getContext('2d')!, text: '', material, parts: [frame, face] }
    const clock = this.add(new THREE.Group(), 7.1, 2.3, back + .05)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.62, .62, .08, 40), dark)
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(.55, .55, .09, 40), new THREE.MeshStandardMaterial({ color: '#f7f8ee', emissive: '#f7f8ee', emissiveIntensity: .16 }))
    rim.rotation.x = dial.rotation.x = Math.PI / 2
    clock.add(rim, dial)
    for (let i = 0; i < 12; i++) {
      const tick = this.box(.03, i % 3 ? .06 : .11, .01, dark, Math.sin(i * Math.PI / 6) * .46, Math.cos(i * Math.PI / 6) * .46, .055, clock)
      tick.rotation.z = -i * Math.PI / 6
    }
    ;[[.05, .28], [.03, .42]].forEach(([w, length]) => {
      const hand = this.add(new THREE.Group(), 0, 0, .07, clock)
      this.box(w, length, .012, dark, 0, length / 2 - .03, 0, hand)
      this.hands.push(hand)
    })

    // Split AC on the right wall, because every lab has one.
    this.box(.32, .42, 1.5, new THREE.MeshStandardMaterial({ color: '#f3f5ee', roughness: .5 }), half - .17, 2.75, -1, undefined, .06)
  }

  /** Joins the fixed pieces that share a material, so the room is drawn in a few steps instead of a hundred. */
  private join() {
    const groups = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]>()
    this.scene.updateMatrixWorld(true)
    this.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh) || this.hands.some(hand => hand === object.parent)) return
      const key = [object.material.uuid, object.castShadow, object.receiveShadow].join()
      groups.set(key, [...groups.get(key) ?? [], object])
    })
    groups.forEach(pieces => {
      if (pieces.length < 2) return
      const [{ material, castShadow, receiveShadow }] = pieces
      const joined = new THREE.Mesh(mergeGeometries(pieces.map(piece => part(piece.geometry, 0, 0, 0).applyMatrix4(piece.matrixWorld))), material)
      Object.assign(joined, { castShadow, receiveShadow })
      pieces.forEach(piece => piece.removeFromParent())
      this.scene.add(joined)
    })
  }

  private instances(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, put: (o: THREE.Object3D, i: number) => void, shadow = true) {
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    const dummy = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1)
      put(dummy, i); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.castShadow = mesh.receiveShadow = shadow
    mesh.frustumCulled = false
    this.scene.add(mesh)
    return mesh
  }

  private buildSystems() {
    const total = seatsPerSide * 2
    const spots = Array.from({ length: total }, (_, i) => seatSpot(i))
    const wood = new THREE.MeshStandardMaterial({ color: '#c99a63', roughness: .5 })
    const leg = new THREE.MeshLambertMaterial({ color: '#55624f' })
    const dark = new THREE.MeshStandardMaterial({ color: '#262c2e', roughness: .42, metalness: .25 })
    const keys = new THREE.MeshLambertMaterial({ color: '#3a4244' })
    const fabric = new THREE.MeshLambertMaterial({ color: '#4f7f4a' })
    const rows = total / seatsPerRow
    const wide = seatsPerRow * pitchX
    const bench = (i: number) => spots[i * seatsPerRow + 2]
    const kit = (...parts: THREE.BufferGeometry[]) => mergeGeometries(parts)
    const soft = (w: number, h: number, d: number, radius: number) => new RoundedBoxGeometry(w, h, d, 1, radius)
    const hard = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
    this.instances(soft(wide - .06, .06, .95, .02), wood, rows, (o, i) => o.position.set(bench(i).x, .74, bench(i).z))
    this.instances(kit(part(hard(wide - .3, .42, .04), 0, .5, -.4), ...[-1, 0, 1].map(n => part(hard(.06, .72, .8), n * (wide / 2 - .12), .36, 0))), leg, rows,
      (o, i) => o.position.set(bench(i).x, 0, bench(i).z))
    const tilt = -.07
    const seat = (o: THREE.Object3D, i: number) => { o.position.set(spots[i].x, 0, spots[i].z) }
    // Monitor, stand, foot and tower.
    this.instances(kit(part(soft(.98, .6, .05, .025), 0, 1.22, -.16, tilt), part(hard(.07, .22, .05), 0, .87, -.2), part(hard(.32, .02, .2), 0, .78, -.18), part(soft(.17, .44, .42, .02), .63, .99, -.12)), dark, total, seat)
    // Keyboard and mouse.
    this.instances(kit(part(hard(.52, .025, .18), -.04, .785, .2), part(soft(.07, .03, .11, .012), .34, .785, .21)), keys, total, seat)
    // Chairs are nudged a little differently, as people leave them.
    const chair = (o: THREE.Object3D, i: number) => { o.rotation.y = Math.sin(i * 12.9) * .28; o.position.set(spots[i].x + Math.sin(i * 5) * .06, 0, spots[i].z + .82) }
    this.instances(kit(part(soft(.5, .08, .46, .035), 0, .47, 0), part(soft(.46, .42, .06, .028), 0, .8, .23)), fabric, total, chair)
    this.instances(kit(part(new THREE.CylinderGeometry(.03, .03, .4, 6), 0, .24, 0), part(new THREE.CylinderGeometry(.24, .26, .04, 5), 0, .04, 0)), dark, total, chair)

    // Number plates on the bench, matching the last digits of the computer ID.
    const plates = canvasTexture(1280, 480, c => {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 62px "Manrope Variable", Manrope, sans-serif'
      for (let i = 0; i < total; i++) {
        const x = i % 10 * 128; const y = Math.floor(i / 10) * 96
        c.fillStyle = '#20301c'; c.fillRect(x, y, 128, 96); c.fillStyle = '#eefbd0'; c.fillText(String(i + 1), x + 64, y + 52)
      }
    })
    const plate = new THREE.BufferGeometry()
    const position: number[] = []; const uv: number[] = []; const index: number[] = []
    spots.forEach(({ x, z }, i) => {
      const u = i % 10 / 10; const v = 1 - Math.floor(i / 10) / 5
      const left = x - .62; const front = z + .4
      position.push(left, .775, front, left + .26, .775, front, left + .26, .775, front - .2, left, .775, front - .2)
      uv.push(u, v - .2, u + .1, v - .2, u + .1, v, u, v)
      index.push(...[0, 1, 2, 0, 2, 3].map(n => n + i * 4))
    })
    plate.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    plate.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    plate.setIndex(index)
    this.scene.add(new THREE.Mesh(plate, new THREE.MeshBasicMaterial({ map: plates, color: '#b9c4b0' })))

    // All the screens are one shape. Each one's picture and brightness live in its corners.
    const glass = mergeGeometries(spots.map(({ x, z }) => new THREE.PlaneGeometry(.92, .53).rotateX(tilt).translate(x, 1.222, z - .133)))
    glass.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(total * 12), 3))
    this.screens = this.add(new THREE.Mesh(glass, new THREE.MeshBasicMaterial({ map: this.sheet, vertexColors: true })))
    this.seats = spots.map(spot => ({ ...spot, id: '', condition: 'Working', heat: 0, bootAt: Infinity, level: 0, height: 0 }))

    const halo = canvasTexture(128, 128, c => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
      g.addColorStop(0, '#fff'); g.addColorStop(.4, '#777'); g.addColorStop(1, '#000')
      c.fillStyle = g; c.fillRect(0, 0, 128, 128)
    })
    // Light falling on each desk, and a halo around each screen. Painted glow costs far less than a glow effect over the whole picture.
    const shine = { map: halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }
    this.glow = this.instances(new THREE.PlaneGeometry(1.9, 1.7), new THREE.MeshBasicMaterial(shine), total,
      (o, i) => { o.position.set(spots[i].x, .79, spots[i].z + .3); o.rotation.x = -Math.PI / 2 }, false)
    this.halo = this.instances(new THREE.PlaneGeometry(2.1, 1.6), new THREE.MeshBasicMaterial(shine), total,
      (o, i) => { o.position.set(spots[i].x, 1.24, spots[i].z - .19); o.rotation.x = tilt }, false)
    this.lampHalo = this.add(new THREE.Sprite(new THREE.SpriteMaterial({ ...shine, color: '#ffb968' })), 6.2, 1.4, 6.05)
    this.lampHalo.scale.setScalar(2.6)
    this.leds = this.instances(new THREE.BoxGeometry(.04, .04, .01), new THREE.MeshBasicMaterial(), total, (o, i) => o.position.set(spots[i].x + .63, 1.12, spots[i].z + .093), false)
    this.columns = this.instances(new RoundedBoxGeometry(.62, 1, .5, 2, .04), new THREE.MeshBasicMaterial({ map: canvasTexture(4, 64, c => { const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#fff'); g.addColorStop(1, '#8a8a8a'); c.fillStyle = g; c.fillRect(0, 0, 4, 64) }) }), total, () => {}, false)
    this.columns.visible = false
    this.hit = this.instances(new THREE.BoxGeometry(1.42, 1.5, 1.5), new THREE.MeshBasicMaterial(), total, (o, i) => o.position.set(spots[i].x, .8, spots[i].z + .15), false)
    this.hit.visible = false
    this.hit.computeBoundingSphere()

    const line = new THREE.MeshBasicMaterial({ color: '#e6ff9e', transparent: true })
    for (let i = 0; i < 4; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(.98, .028, 8, 24, 1.05), line)
      arc.rotation.set(-Math.PI / 2, 0, i * Math.PI / 2)
      this.marker.add(arc)
    }
    this.marker.visible = false
    this.scene.add(this.marker)

    // Hidden samples, so the shaders for beams, walking routes and ripples are ready before they are needed.
    ;[this.beamFade, null].forEach(map => {
      const sample = new THREE.Mesh(this.beamShape, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
      sample.visible = false
      this.scene.add(sample)
    })
  }

  private buildSparks() {
    const count = 260
    const position = new Float32Array(count * 3).fill(sparkRest)
    const color = new Float32Array(count * 3)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: .07, vertexColors: true, transparent: true, depthWrite: false }))
    points.frustumCulled = false
    this.scene.add(points)
    return { points, position, color, velocity: new Float32Array(count * 3), life: new Float32Array(count), next: 0 }
  }

  private buildLights() {
    this.scene.add(this.hemi, this.sun, this.sun.target, ...this.spill)
    this.sun.position.set(-13, 15, 7)
    this.sun.target.position.set(0, 0, -.5)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -.0004
    this.sun.shadow.normalBias = .03
    Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 2, far: 42 })
  }

  private listen() {
    const canvas = this.renderer.domElement
    const on = (type: 'pointermove' | 'pointerdown' | 'pointerup' | 'pointerleave', run: (event: PointerEvent) => void) =>
      canvas.addEventListener(type, event => { if (!this.options.decor) run(event) })
    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      this.pointer.set((event.clientX - box.left) / box.width * 2 - 1, 1 - (event.clientY - box.top) / box.height * 2)
      this.point()
    }
    on('pointermove', move)
    on('pointerdown', event => { move(event); this.pressed = { x: event.clientX, y: event.clientY }; this.controls.enableZoom = true })
    on('pointerup', event => {
      const still = this.pressed && Math.hypot(event.clientX - this.pressed.x, event.clientY - this.pressed.y) < 6
      this.pressed = null
      if (!still) return
      move(event)
      this.options.onSelect?.(this.seats[this.hovered]?.id ?? '')
    })
    // The wheel zooms only after you click the room, so scrolling past it still scrolls the page.
    on('pointerleave', () => { this.pointer.set(9, 9); this.controls.enableZoom = false; this.point() })
    this.controls.addEventListener('start', () => { this.stopCamera(); this.options.onTakeover?.() })
    this.controls.addEventListener('change', this.wake)
    // The graphics driver can drop a page's picture. Redraw it once it returns.
    canvas.addEventListener('webglcontextrestored', () => { this.renderer.shadowMap.needsUpdate = true; this.wake() })
  }

  private resize() {
    const { clientWidth: w = 0, clientHeight: h = 0 } = this.host ?? {}
    if (!w || !h || this.size === `${w}x${h}`) return
    this.size = `${w}x${h}`
    const before = this.camera.aspect
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.still = Math.min(Math.max(window.devicePixelRatio * 1.4, 2), 3, Math.max(1, Math.sqrt(4.5e6 / (w * h))))
    this.renderer.setSize(w, h)
    if (Math.abs(before - this.camera.aspect) > .15 && !this.selected) this.place('home')
    // Resizing clears the canvas, so refill it before the browser shows it.
    this.draw(this.still)
  }

  // ---------------------------------------------------------------- camera

  private pose(view: View): [THREE.Vector3, THREE.Vector3] {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
    const reach = Math.max(1, 1.62 / this.camera.aspect)
    if (view === 'above') return [v(0, 29 * reach, 1.2), v(0, 0, .3)]
    if (view === 'side') return [v(-17 * reach, 10 * reach, 13 * reach), v(0, .2, -.2)]
    if (view === 'student') return [v(-8.6, 4.4, 8.6), v(-4.1, 3, .6)]
    if (view === 'staff') { const spot = this.seats[16]; return [v(spot.x + 3, 3.9, spot.z + 5.4), v(spot.x - .1, 3.1, spot.z)] }
    if (view === 'teacher') return [v(9.6, 6.4, 13.4), v(1.9, 3.3, -.6)]
    // On a phone the room fits the width, so look down more steeply to fill the height.
    if (this.camera.aspect < 1.1) return [v(0, 24 * reach, 14.5 * reach), v(0, 0, 1.1)]
    return [v(0, 17.2 * reach, 24.6 * reach), v(0, 0, 1.5 + .35 * reach)]
  }
  private place(view: View) { const [at, to] = this.pose(view); this.camera.position.copy(at); this.controls.target.copy(to); this.controls.update() }
  private stopCamera() { this.tweens = this.tweens.filter(tween => !tween.camera) }

  private fly(at: THREE.Vector3, to: THREE.Vector3, length = 1.5, done?: () => void) {
    this.stopCamera()
    if (this.options.reduced) { this.camera.position.copy(at); this.controls.target.copy(to); this.wake(); done?.(); return }
    const fromAt = this.camera.position.clone(); const fromTo = this.controls.target.clone()
    const lift = Math.min(3, fromAt.distanceTo(at) * .09)
    this.tween(length, k => {
      const e = ease(k)
      this.camera.position.lerpVectors(fromAt, at, e); this.camera.position.y += Math.sin(e * Math.PI) * lift
      this.controls.target.lerpVectors(fromTo, to, e)
    }, done, true)
  }
  private tween(length: number, run: Tween['run'], done?: () => void, camera = false) { this.tweens.push({ from: this.time, length, run, done, camera }); this.wake() }

  view(view: View, length = 1.7) { const [at, to] = this.pose(view); this.fly(at, to, length) }
  zoom(by: number) {
    const to = this.controls.target
    const offset = this.camera.position.clone().sub(to)
    this.fly(to.clone().add(offset.setLength(THREE.MathUtils.clamp(offset.length() * by, 2.2, 55))), to.clone(), .45)
  }

  /** Marks a system and, unless told to stay put, flies to it. */
  select(id: string, move = true) {
    this.selected = id
    // Seats have no id until the first lab is loaded, so an empty id must not match one.
    const seat = id ? this.seats.find(item => item.id === id) : undefined
    this.marker.visible = Boolean(seat)
    this.wake()
    if (!seat) return
    this.marker.position.set(seat.x, .05, seat.z + .25)
    if (!this.options.reduced) this.tween(.7, k => { const e = 1 - (1 - k) ** 3; this.marker.scale.setScalar(1.9 - e * .9); this.marker.rotation.y = e * 1.6 })
    if (move) this.fly(new THREE.Vector3(seat.x * .86 + .5, 3.5, seat.z + 5.4), new THREE.Vector3(seat.x + .35, .95, seat.z), 1.4)
  }

  // ---------------------------------------------------------------- state

  /** Shows a lab. A new lab boots its screens in a wave from the door. Otherwise only the changes play out. */
  setRoom(key: string, seats: Seat[], quiet = false) {
    const fresh = key !== this.roomKey
    this.roomKey = key
    seats.forEach((next, i) => {
      const seat = this.seats[i]
      if (!seat) return
      const changed = !fresh && seat.condition !== next.condition
      seat.id = next.id; seat.heat = next.heat; seat.condition = next.condition
      if (fresh) { seat.level = 0; seat.bootAt = this.options.reduced ? 0 : this.time + .35 + (3.1 - seat.z) * .13 + Math.abs(seat.x) * .045 }
      if (fresh || changed) {
        showPicture(this.screens.geometry.attributes.uv, i * 4, next.condition === 'Working' ? (i * 7 + Math.floor(i / 5)) % picture.working : next.condition === 'Not working' ? picture.dead : picture.repair)
        this.light(seat)
        if (changed && !quiet) this.announce(seat)
      }
    })
    if (fresh) { this.clearRoute(); for (const id of [...this.beams.keys()]) if (!seats.some(seat => seat.id === id)) this.unlight(id) }
    const working = seats.filter(seat => seat.condition === 'Working').length
    const text = `${key}|${working}|${seats.length}`
    if (text !== this.board.text) { this.board.text = text; this.writeBoard(key, working, seats.length) }
    this.wake()
  }

  private writeBoard(lab: string, working: number, total: number) {
    const { context: c, texture } = this.board
    c.fillStyle = '#f8faf1'; c.fillRect(0, 0, 1280, 288)
    c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillStyle = '#1f3a22'
    c.font = '800 128px "Manrope Variable", Manrope, sans-serif'; c.fillText(lab, 54, 158)
    c.font = '700 52px "Manrope Variable", Manrope, sans-serif'; c.fillStyle = '#4c7a2d'; c.fillText(`${working} of ${total} systems working`, 58, 236)
    for (let i = 0; i < total; i++) {
      c.fillStyle = i < working ? '#7fb23f' : '#e2553d'
      c.fillRect(880 + i % 10 * 35, 66 + Math.floor(i / 10) * 35, 25, 25)
    }
    texture.needsUpdate = true
  }

  /** A beam of light over each system that needs attention: red when it is not working, amber while it is being fixed. */
  private light(seat: SeatState) {
    this.unlight(seat.id)
    if (seat.condition === 'Working') return
    const beam = new THREE.Mesh(this.beamShape, new THREE.MeshBasicMaterial({ map: this.beamFade, color: tint[seat.condition], transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
    this.beams.set(seat.id, this.add(beam, seat.x, 2.55, seat.z - .1))
  }
  private unlight(id: string) {
    const beam = this.beams.get(id)
    if (beam) { this.beams.delete(id); this.scene.remove(beam); beam.material.dispose() }
  }

  private beamShape = new THREE.CylinderGeometry(.34, .3, 3.6, 28, 1, true)
  private beamFade = canvasTexture(4, 128, c => { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); c.clearRect(0, 0, 4, 128); c.fillStyle = g; c.fillRect(0, 0, 4, 128) })

  /** A ripple across the floor marks a live change. */
  private announce(seat: SeatState) {
    if (this.options.reduced) return
    const color = tint[seat.condition]
    for (let n = 0; n < 2; n++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(.965, 1, 72), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
      ring.rotation.x = -Math.PI / 2
      this.add(ring, seat.x, .06, seat.z).visible = false
      window.setTimeout(() => {
        ring.visible = true
        this.tween(2, k => { ring.scale.setScalar(.6 + (1 - (1 - k) ** 3) * 4.2); ring.material.opacity = 1 - k }, () => { this.scene.remove(ring); ring.geometry.dispose(); ring.material.dispose() })
      }, n * 260)
    }
    for (let i = 0; i < 46; i++) this.emit(seat.x, 1.3, seat.z, color, 2.6, 2.4)
  }
  private emit(x: number, y: number, z: number, color: THREE.Color, spread: number, up: number) {
    const s = this.sparks; const i = s.next = (s.next + 1) % s.life.length
    s.position.set([x, y, z], i * 3); s.color.set([color.r * 1.6, color.g * 1.6, color.b * 1.6], i * 3)
    s.velocity.set([(Math.random() - .5) * spread, up * (.4 + Math.random()), (Math.random() - .5) * spread], i * 3); s.life[i] = .6 + Math.random() * .6
    this.wake()
  }

  setHeat(on: boolean) { this.heat = on; this.wake() }
  setFilter(condition: Condition | '') { this.filter = condition; this.wake() }
  setDay(on: boolean, instant = false) { this.dayTarget = on ? 1 : 0; if (instant || this.options.reduced) this.day = this.dayTarget; this.wake() }
  setClock(at: () => number) { this.clockAt = at; this.wake() }
  /** Keeps an HTML label over a point in the room. */
  pin(element: HTMLElement, index: number | 'door' | 'desk', height = 1.62) {
    const seat = typeof index === 'number' ? seatSpot(index) : null
    this.pins.set(element, seat ? new THREE.Vector3(seat.x, height, seat.z - .1) : index === 'door' ? new THREE.Vector3(0, 2.6, door.z) : new THREE.Vector3(5.1, 1.75, 6))
    this.placePins()
    return () => { this.pins.delete(element) }
  }

  // ---------------------------------------------------------------- walking routes

  private routePoints(id: string) {
    const seat = this.seats.find(item => item.id === id)
    if (!seat) return null
    const lane = seat.z + 1.28
    const turn = Math.sign(seat.x) * .55
    const curve = new THREE.CurvePath<THREE.Vector3>()
    const v = (x: number, z: number) => new THREE.Vector3(x, .035, z)
    curve.add(new THREE.LineCurve3(v(0, door.z + 1.6), v(0, lane + .55)))
    curve.add(new THREE.QuadraticBezierCurve3(v(0, lane + .55), v(0, lane), v(turn, lane)))
    curve.add(new THREE.LineCurve3(v(turn, lane), v(seat.x, lane)))
    return { seat, curve }
  }
  showRoute(id: string) {
    this.clearRoute()
    const found = this.routePoints(id)
    if (!found) return
    const points = found.curve.getSpacedPoints(120)
    const length = found.curve.getLength()
    const position: number[] = []; const uv: number[] = []; const index: number[] = []
    points.forEach((point, i) => {
      const along = points[Math.min(i + 1, 120)].clone().sub(points[Math.max(i - 1, 0)]).normalize()
      const across = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(.23)
      position.push(point.x - across.x, point.y, point.z - across.z, point.x + across.x, point.y, point.z + across.z)
      uv.push(i / 120 * length / .7, 0, i / 120 * length / .7, 1)
      if (i < 120) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    const texture = canvasTexture(64, 64, c => { c.lineWidth = 13; c.strokeStyle = '#eaffab'; c.lineJoin = 'miter'; c.beginPath(); c.moveTo(16, 8); c.lineTo(42, 32); c.lineTo(16, 56); c.stroke() })
    texture.wrapS = THREE.RepeatWrapping
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
    this.scene.add(mesh)
    this.route = { mesh, texture }
    if (!this.options.reduced) this.tween(1.3, k => geometry.setDrawRange(0, Math.floor(ease(k) * 120) * 6))
  }
  clearRoute() {
    if (!this.route) return
    this.scene.remove(this.route.mesh); this.route.mesh.geometry.dispose(); this.route.texture.dispose(); this.route = null
    this.wake()
  }
  /** Walks you from the door to a system at eye level. */
  walk(id: string, done?: () => void) {
    const found = this.routePoints(id)
    if (!found) return
    this.showRoute(id)
    this.selected = id
    const { seat, curve } = found
    const screen = new THREE.Vector3(seat.x, 1.16, seat.z - .13)
    const end = new THREE.Vector3(seat.x, 1.62, seat.z + 1.75)
    if (this.options.reduced) { this.fly(end, screen, 0, done); return }
    const eye = (k: number) => { const p = curve.getPointAt(Math.min(1, k)); return new THREE.Vector3(p.x, 1.66, p.z + .3) }
    this.fly(new THREE.Vector3(0, 1.75, door.z + 3.6), new THREE.Vector3(0, 1.3, 0), 1.5, () => {
      const length = 1.8 + curve.getLength() * .27
      this.tween(length, k => {
        const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
        const at = eye(e); at.y += Math.sin(this.time * 9) * .022 * Math.sin(k * Math.PI)
        const lead = eye(Math.min(1, e + .16)).setY(1.35); lead.z -= .6
        const arrive = THREE.MathUtils.smoothstep(e, .74, 1)
        const start = 1 - THREE.MathUtils.smoothstep(e, 0, .12)
        at.lerp(end, arrive); at.z += start * 2.1
        this.camera.position.copy(at)
        this.controls.target.lerpVectors(lead, screen, arrive)
      }, done, true)
    })
  }

  // ---------------------------------------------------------------- frame

  /** Finds the system under the pointer. */
  private point() {
    if (this.pressed) return
    this.ray.setFromCamera(this.pointer, this.camera)
    const [found] = Math.abs(this.pointer.x) > 1 ? [] : this.ray.intersectObject(this.hit)
    const hovered = found?.instanceId ?? -1
    if (hovered === this.hovered) return
    this.hovered = hovered
    this.renderer.domElement.style.cursor = hovered < 0 ? 'grab' : 'pointer'
    this.options.onHover?.(this.seats[hovered]?.id ?? '')
  }

  /** Starts drawing. The loop stops by itself once everything has settled, so a still room uses no power. */
  private wake = () => {
    if (this.frame || !this.visible || !this.ready) return
    this.last = 0
    this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    const gap = this.last ? now - this.last : 16
    this.last = now
    const dt = Math.min(gap / 1000, .05)
    this.time += dt

    for (const tween of [...this.tweens]) {
      const k = tween.length ? Math.min(1, (this.time - tween.from) / tween.length) : 1
      tween.run(k)
      if (k === 1) { this.tweens = this.tweens.filter(item => item !== tween); tween.done?.() }
    }
    const before = this.camera.position.clone()
    this.controls.update()
    const turning = before.distanceTo(this.camera.position) > .003
    if (!this.options.decor) this.point()
    const dimming = this.updateLight(dt)
    const changing = this.updateSeats(dt)
    const sparking = this.updateSparks(dt)
    const clock = new Date(this.clockAt())
    const minutes = clock.getMinutes() + clock.getSeconds() / 60
    this.hands[0].rotation.z = -(clock.getHours() % 12 + minutes / 60) * Math.PI / 6
    this.hands[1].rotation.z = -minutes * Math.PI / 30
    if (this.route && this.tweens.length) this.route.texture.offset.x -= dt * 1.1

    const busy = this.visible && (this.tweens.length > 0 || turning || dimming || changing || sparking)
    this.draw(busy ? this.moving : this.still)
    if (busy) this.watchSpeed(gap)
    this.frame = busy ? requestAnimationFrame(this.tick) : 0
  }

  private draw(sharpness: number) {
    if (!this.ready) return
    if (this.renderer.getPixelRatio() !== sharpness) this.renderer.setPixelRatio(sharpness)
    this.renderer.render(this.scene, this.camera)
    this.placePins()
  }

  private updateLight(dt: number) {
    const dimming = Math.abs(this.dayTarget - this.day) > .002
    this.day = dimming ? this.day + (this.dayTarget - this.day) * Math.min(1, dt * 3.2) : this.dayTarget
    const d = this.day
    const mix = THREE.MathUtils.lerp
    ;(this.scene.background as THREE.Color).lerpColors(night.sky, daylight.sky, d)
    this.hemi.intensity = mix(.32, 1.75, d)
    this.sun.color.lerpColors(night.sun, daylight.sun, d); this.sun.intensity = mix(.75, 2.5, d)
    this.lamp.intensity = mix(16, 1, d)
    const lit = this.seats.reduce((sum, seat) => sum + (seat.condition === 'Working' ? seat.level : 0), 0) / this.seats.length
    this.spill.forEach(light => { light.intensity = mix(5.5, 0, d) * lit * (this.heat ? .5 : 1) })
    this.panes.forEach(pane => pane.color.lerpColors(night.pane, daylight.pane, d))
    this.board.material.emissiveIntensity = mix(.42, .1, d)
    this.lampHalo.material.opacity = mix(.8, 0, d)
    return dimming
  }

  private updateSeats(dt: number) {
    const color = new THREE.Color()
    const dummy = new THREE.Object3D()
    const most = Math.max(1, ...this.seats.map(seat => seat.heat))
    const lights = this.screens.geometry.attributes.color
    let changing = false
    this.columns.visible = this.heat || this.seats.some(seat => seat.height > .01)
    this.seats.forEach((seat, i) => {
      const shown = !this.filter || this.filter === seat.condition
      const goal = this.time < seat.bootAt ? 0 : (shown ? 1 : .1) * (this.heat ? .28 : 1)
      const settled = Math.abs(goal - seat.level) < .004
      seat.level = settled ? goal : seat.level + (goal - seat.level) * Math.min(1, dt * 7)
      // A brief flash as each screen powers on.
      const boot = this.time - seat.bootAt
      if (!settled || (boot < .3 && boot > -Infinity)) changing = true
      const flash = boot > 0 && boot < .3 && seat.condition === 'Working' ? 1 + Math.sin(boot / .3 * Math.PI) * 1.2 : 1
      const bright = THREE.MathUtils.lerp(1.35, 1.1, this.day)
      for (let corner = 0; corner < 4; corner++) lights.setXYZ(i * 4 + corner, ...new Array<number>(3).fill(seat.level * flash * bright) as [number, number, number])
      const strength = seat.level * (1 - this.day * .85) * (seat.condition === 'Working' ? .26 : .7)
      this.glow.setColorAt(i, color.copy(tint[seat.condition]).multiplyScalar(strength))
      this.halo.setColorAt(i, color.multiplyScalar(1.5))
      this.leds.setColorAt(i, color.copy(tint[seat.condition]).multiplyScalar(seat.level * 1.6))

      const height = this.heat ? .04 + seat.heat / most * 2.7 : 0
      const growing = Math.abs(height - seat.height) > .005
      if (growing) changing = true
      seat.height = growing ? seat.height + (height - seat.height) * Math.min(1, dt * 5) : height
      dummy.position.set(seat.x, .77 + seat.height / 2, seat.z + .02)
      dummy.scale.set(seat.heat && seat.height > .01 ? 1 : .0001, Math.max(seat.height, .0001), 1)
      dummy.updateMatrix(); this.columns.setMatrixAt(i, dummy.matrix)
      this.columns.setColorAt(i, color.lerpColors(heatLow, heatHigh, Math.min(1, (seat.heat - 1) / Math.max(1, most - 1))))

      const beam = this.beams.get(seat.id)
      // Up close the beacon steps aside so it doesn't hide the row behind.
      if (beam) beam.material.opacity = THREE.MathUtils.lerp(.22, 1, THREE.MathUtils.smoothstep(this.camera.position.distanceTo(beam.position), 5, 13)) * seat.level * (this.heat ? 0 : THREE.MathUtils.lerp(.5, .42, this.day))
    })
    ;[this.glow, this.halo, this.leds, this.columns].forEach(mesh => { mesh.instanceColor!.needsUpdate = true })
    this.columns.instanceMatrix.needsUpdate = true
    lights.needsUpdate = true
    return changing
  }

  private updateSparks(dt: number) {
    const { points, position, velocity, life } = this.sparks
    if (!life.some(left => left > 0)) return false
    for (let i = 0; i < life.length; i++) {
      if (life[i] <= 0) continue
      life[i] -= dt
      velocity[i * 3 + 1] -= 6 * dt
      for (let a = 0; a < 3; a++) position[i * 3 + a] += velocity[i * 3 + a] * dt
      if (life[i] <= 0) position[i * 3 + 1] = sparkRest
    }
    points.geometry.attributes.position.needsUpdate = true
    points.geometry.attributes.color.needsUpdate = true
    return true
  }

  private placePins() {
    const { clientWidth: w = 0, clientHeight: h = 0 } = this.host ?? {}
    const point = new THREE.Vector3()
    this.pins.forEach((at, element) => {
      point.copy(at).project(this.camera)
      const inside = point.z < 1 && Math.abs(point.x) < 1.05 && Math.abs(point.y) < 1.05
      element.style.visibility = inside ? 'visible' : 'hidden'
      element.style.transform = `translate(${(point.x * .5 + .5) * w}px, ${(.5 - point.y * .5) * h}px)`
    })
  }

  /** Draws fewer pixels while moving on computers that can't keep up. */
  private watchSpeed(gap: number) {
    if (this.steady || gap > 250) return
    this.gaps.push(gap)
    if (this.gaps.length < 30) return
    const typical = this.gaps.sort((a, b) => a - b)[15]
    this.gaps = []
    if (this.pace && typical > this.pace * .88) {
      // Fewer pixels made no difference, so something else sets the pace, such as a battery saver. Take them back.
      this.moving += .15
      this.steady = true
    } else if (typical > 21 && this.moving > .75) {
      this.pace = typical
      this.moving -= .15
    } else this.pace = 0
  }
}

const night = { sky: new THREE.Color('#122524'), sun: new THREE.Color('#8db4ff'), pane: new THREE.Color('#39598c') }
const daylight = { sky: new THREE.Color('#dfe8d9'), sun: new THREE.Color('#fff1d6'), pane: new THREE.Color('#ffffff') }
const heatLow = new THREE.Color('#ffcf57')
const heatHigh = new THREE.Color('#ff2f14')
