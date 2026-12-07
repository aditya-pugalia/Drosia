import './style.css'
import gsap from 'gsap'
import LocomotiveScroll from 'locomotive-scroll'

import * as THREE from 'three'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'


const canvas = document.querySelector('.brain')

const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true})
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
const scene = new THREE.Scene()
const camera =  new THREE.PerspectiveCamera(35, 1, 0.1, 100)

camera.position.set(0,0,6)

function resize(){
  const w = canvas.clientWidth, h = canvas.clientHeight
  renderer.setSize(w,h,false)
  camera.aspect = w/h
  camera.updateProjectionMatrix()
}
resize()
addEventListener('resize', resize)

scene.add(new THREE.AmbientLight(0xffffff, 1.2))

const sun = new THREE.DirectionalLight(0xffffff, 2)
sun.position.set(3,4,5)
scene.add(sun)

const flyBrain = new OBJLoader().parse(await (await fetch('./fly_brain_custom.obj')).text())
scene.add(flyBrain)
flyBrain.scale.setScalar(3.5)
flyBrain.traverse((o) => {
  if (o.isPoints) o.material.size = 1.7
})

const mouse = {x:0, y:0}
addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / innerWidth) * 2 -1
  mouse.y = (e.clientY / innerHeight) * 2 -1
})


renderer.setAnimationLoop(() => {
  renderer.render(scene, camera)
  flyBrain.rotation.y += (mouse.x * 0.3 - flyBrain.rotation.y) * 0.03
  flyBrain.rotation.x += (mouse.y * 0.1 - flyBrain.rotation.x) * 0.03

})

import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const title = document.querySelector('.title')
gsap.from(title, {
    yPercent: 30,
    duration: 1,
    opacity: 0.4,
    scale: 0.75,
    filter: 'blur(50px)',
    ease: 'power3.out',
    clearProps: 'opacity,filter'
})


const brain = document.querySelector('.brain')
const buttons = document.querySelector('.buttons')
const pill = document.querySelector('.pill')

gsap.from(brain, {
    y:100,
    duration: 0.6,
    opacity: 0.4,
    filter: 'blur(30px)',
    ease: 'power2.out'
})

gsap.from(buttons, {
    y:100,
    duration: 1.2,
    ease: 'power4.out'
})


const scroll = new LocomotiveScroll();

gsap.to('.pill', {
    scale: 1.1,
    opacity: 1,
    scrollTrigger: {
        trigger: '.hero',
        start: 'top top',
        end: '+=800',
        scrub: 'true',
        markers: 'true'
    },
})

const heroTl = gsap.timeline({
  scrollTrigger: {
    trigger: '.hero',
    start: 'top top',
    end: '+=200%',
    pin: true,
    pinSpacing: false,
    scrub: true,
    markers: true,
  },
})

heroTl.fromTo(['.brain'],
  { opacity: 1, filter: 'blur(0px)' },
  { opacity: 0, filter: 'blur(100px)', ease: 'none', immediateRender: false },
  0
)

import { SplitText } from 'gsap/SplitText'
gsap.registerPlugin(SplitText)

const splitTitle = SplitText.create(".title", {
  type: 'chars',
  mask: 'lines',
  linesClass: 'line++'
})
heroTl.fromTo(splitTitle, 
  {opacity:1, y: 0},
  {opacity: 0, y:10, stagger: 1, ease: 'none'},
  0
)

heroTl.fromTo('.buttons', 
  {opacity:1, y: 0},
  {opacity: 0, y:100, ease: 'none'},
  0
)

const ai = document.querySelector('.ai')

document.querySelector('.start')?.addEventListener('click', () => {
  window.location.assign('d.html')
})

document.querySelector('.log')?.addEventListener('click', () => {
  window.location.assign('auth.html')
})

gsap.set(ai, {opacity: 0, y:60, filter: 'blur(20px)'})

window.addEventListener('aiInView', (e) => {
  const {way} = e.detail

  if(way === 'enter'){
    gsap.to(ai, {
      opacity: 1, y:0, filter: 'blur(0px)',
      duration: 1.2, ease: 'power3.out', overwrite: 'auto'
    })
  }
  else {
    gsap.to(ai, {
      opacity: 0, y: 60, filter: 'blur(20px)',
      duration: 0.6, ease: 'power2.in', overwrite: 'auto'
    })
  }
})