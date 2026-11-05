// Drop-in fly brain for three.js: 5,500 real EM neurons (Virtual Fly Brain, JRC2018U) as lit, colored beads.
//
//   import { loadFlyBrain } from './FlyBrain.js';
//   const brain = await loadFlyBrain('./dense.bin', './dense_labels.json', { settings: { saturation: 1.6 } });
//   scene.add(brain);
//
// The brain fits a box about 2 units wide, centred on the origin, so a camera at z ~ 2.3 frames it.
// Change a look at any time with brain.userData.apply({ saturation: 2, beadSize: 0.009 }).
// Call brain.userData.setPixelHeight(innerHeight) on window resize.
import * as THREE from 'three';

export const DEFAULT_SETTINGS = {
  beadSize: 0.0075,   // bead diameter, world units
  saturation: 1.45,   // colour intensity multiplier (1 = plain, 2+ = neon)
  brightness: 1.0,    // overall light level
  hueShift: 0.0,      // 0..1 rotates every neuron's colour around the wheel
  ambient: 0.38,      // unlit floor of each bead
  diffuse: 0.8,       // how strongly the light shades beads
  shine: 0.25,        // glossy highlight strength
  shineSharpness: 24, // highlight tightness
};

export async function loadFlyBrain(binUrl = './dense.bin', labelsUrl = './dense_labels.json', { pixelHeight = innerHeight, settings = {} } = {}) {
  const [buf, labels] = await Promise.all([
    fetch(binUrl).then((r) => r.arrayBuffer()),
    labelsUrl ? fetch(labelsUrl).then((r) => r.json()) : [],
  ]);
  const count = new Uint32Array(buf, 0, 1)[0];
  const geo = new THREE.BufferGeometry();
  // u16 positions, normalised 0..1 on upload and expanded to -1.1..1.1 in the vertex shader
  geo.setAttribute('position', new THREE.BufferAttribute(new Uint16Array(buf, 4, count * 3), 3, true));
  geo.setAttribute('nid', new THREE.BufferAttribute(new Uint16Array(buf, 4 + count * 6, count), 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);

  const uniforms = {
    uScale: { value: pixelHeight },
    uSize: { value: 0 }, uSat: { value: 0 }, uBright: { value: 0 }, uHue: { value: 0 },
    uAmb: { value: 0 }, uDiff: { value: 0 }, uShine: { value: 0 }, uShineN: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float nid;
      uniform float uSize, uScale, uHue;
      varying vec3 vCol;
      vec3 hsv2rgb(vec3 c) {
        vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
        return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
      }
      void main() {
        vec4 mv = modelViewMatrix * vec4(position * 2.2 - 1.1, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uScale / -mv.z * 1.6;
        vCol = hsv2rgb(vec3(fract(nid * 0.61803399 + uHue), 0.9, 0.97));
      }`,
    fragmentShader: /* glsl */ `
      uniform float uSat, uBright, uAmb, uDiff, uShine, uShineN;
      varying vec3 vCol;
      void main() {
        vec2 c = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(c, c);
        if (r2 > 1.0) discard;
        vec3 n = vec3(c.x, -c.y, sqrt(1.0 - r2));
        vec3 l = normalize(vec3(0.45, 0.6, 0.65));
        float diff = clamp(dot(n, l), 0.0, 1.0);
        float spec = pow(clamp(dot(reflect(-l, n), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), uShineN);
        vec3 col = vCol * (uAmb + uDiff * diff) * uBright;
        float grey = dot(col, vec3(0.299, 0.587, 0.114));
        col = clamp(mix(vec3(grey), col, uSat), 0.0, 1.0) + uShine * spec;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  const current = { ...DEFAULT_SETTINGS };
  const apply = (s = {}) => {
    Object.assign(current, s);
    uniforms.uSize.value = current.beadSize;
    uniforms.uSat.value = current.saturation;
    uniforms.uBright.value = current.brightness;
    uniforms.uHue.value = current.hueShift;
    uniforms.uAmb.value = current.ambient;
    uniforms.uDiff.value = current.diffuse;
    uniforms.uShine.value = current.shine;
    uniforms.uShineN.value = current.shineSharpness;
    return current;
  };
  apply(settings);
  points.userData = {
    labels, // labels[i] is the name of neuron i
    count,
    settings: current,
    apply,
    setPixelHeight: (h) => (uniforms.uScale.value = h),
  };
  return points;
}
