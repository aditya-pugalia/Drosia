// Slow-moving gradient behind the whole page.
// It starts from the page's --bg color, so it follows light and dark mode.
// If WebGL is unavailable, the plain background stays.

// ---------- LOOK (tweak these) ----------
const SPEED = 0.06          // very slow drift
const STRENGTH = 0.34       // how visible the colors are (0 = plain background)
const RESOLUTION = 0.25     // it's all soft color, so a small image stretched up is enough

const vertex = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const fragment = `
precision mediump float;
uniform vec2 size;
uniform vec3 bg;
uniform float time, strength;

void main() {
    vec2 uv = gl_FragCoord.xy / max(size.x, size.y) * 2.5;

    for (int i = 1; i < 4; i++) {
        float f = float(i);
        uv.x += 0.6 / f * sin(f * uv.y + time);
        uv.y += 0.6 / f * cos(f * uv.x + time * 0.7);
    }

    // soft pools of the module colors: blue, purple, orange
    float blue = pow(0.5 + 0.5 * sin(uv.x + uv.y * 0.5), 3.0);
    float purple = pow(0.5 + 0.5 * sin(uv.y * 1.2 - uv.x * 0.4 + 2.0), 3.0);
    float orange = pow(0.5 + 0.5 * sin(uv.x * 0.7 - uv.y + 4.0), 5.0);

    vec3 c = bg;
    c = mix(c, vec3(0.02, 0.35, 0.85), blue * strength);
    c = mix(c, vec3(0.55, 0.12, 0.75), purple * strength);
    c = mix(c, vec3(1.0, 0.5, 0.15), orange * strength * 0.7);

    // a touch of noise so the dark gradients don't show stripes
    c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.55) - 0.5) / 200.0;

    gl_FragColor = vec4(c, 1.0);
}
`

const canvas = document.createElement('canvas')
const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true })

function compile(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader))
    return shader
}

function start() {
    const program = gl.createProgram()
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)

    const uniform = (name) => gl.getUniformLocation(program, name)
    const uSize = uniform('size'), uBg = uniform('bg'), uTime = uniform('time'), uStrength = uniform('strength')

    canvas.className = 'page-shader'
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none'
    document.body.prepend(canvas)

    function readColor() {
        const probe = document.createElement('i')
        probe.style.color = 'var(--bg, #000)'
        document.body.append(probe)
        const rgb = getComputedStyle(probe).color.match(/[\d.]+/g).slice(0, 3).map(v => v / 255)
        probe.remove()
        gl.uniform3fv(uBg, rgb)
    }

    // sections with their own solid background (like .feats on the home page) would hide
    // the shader, so they get a copy of it, lined up with the one behind the page
    const covers = [...document.querySelectorAll('.feats')].map((section) => {
        const copy = document.createElement('canvas')
        copy.setAttribute('aria-hidden', 'true')
        copy.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none'
        section.style.isolation = 'isolate'
        section.prepend(copy)
        return { section, copy, ctx: copy.getContext('2d') }
    })

    function resize() {
        canvas.width = Math.ceil(innerWidth * RESOLUTION)
        canvas.height = Math.ceil(innerHeight * RESOLUTION)
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform2f(uSize, canvas.width, canvas.height)
    }

    function draw(ms) {
        gl.uniform1f(uTime, ms / 1000 * SPEED)
        gl.uniform1f(uStrength, STRENGTH)
        gl.drawArrays(gl.TRIANGLES, 0, 3)

        for (const { section, copy, ctx } of covers) {
            const box = section.getBoundingClientRect()
            if (box.bottom <= 0 || box.top >= innerHeight) continue
            const w = Math.ceil(section.clientWidth * RESOLUTION), h = Math.ceil(section.clientHeight * RESOLUTION)
            if (copy.width !== w || copy.height !== h) {
                copy.width = w
                copy.height = h
            }
            ctx.drawImage(canvas, -box.left * RESOLUTION, -box.top * RESOLUTION)
        }
    }

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const refresh = () => {
        resize()
        readColor()
        draw(still ? 20000 : performance.now())
    }
    refresh()
    addEventListener('resize', refresh)
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', refresh)

    if (still) {
        if (covers.length) addEventListener('scroll', () => draw(20000), { passive: true })
        return
    }

    // every frame while there are copies to keep lined up during scrolling, else ~20 a second
    let last = 0
    function loop(ms) {
        if (covers.length || ms - last > 48) {
            draw(ms)
            last = ms
        }
        requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
}

if (gl) start()
