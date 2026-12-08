// Moving chrome gradients, drawn by one WebGL shader.
// Each target keeps its CSS color: the shader reads it and builds the chrome from it.
// If WebGL is unavailable, nothing changes and the solid colors stay.

const TARGETS = [
    '.card', '.level', '.achievements',            // dashboard
    '.bar span', '.dot.done', '.stack span:last-child', '.net i'   // lessons and quizzes
].join(',')

// ---------- LOOK (tweak these) ----------
const SPEED = 0.35          // how fast the metal flows
const SCALE = 260           // size of the swirls in px (bigger = wider bands)
const RESOLUTION = 0.6      // render size relative to the element (lower = faster, softer)

const vertex = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const fragment = `
precision mediump float;
uniform vec3 color;
uniform float time, seed, px, calm;

// turns the hue a little, to get a second color for the gradient
vec3 hueShift(vec3 c, float a) {
    vec3 k = vec3(0.57735);
    return c * cos(a) + cross(k, c) * sin(a) + k * dot(k, c) * (1.0 - cos(a));
}

void main() {
    vec2 uv = gl_FragCoord.xy * px + seed;

    // warp the coordinates over and over: this makes the liquid folds
    for (int i = 1; i < 4; i++) {
        float f = float(i);
        uv.x += 0.45 / f * sin(f * 1.9 * uv.y + time + seed);
        uv.y += 0.45 / f * cos(f * 1.6 * uv.x - time * 0.8);
    }

    float wave = sin(uv.x * 2.2 + uv.y * 1.4);
    float blend = 0.5 + 0.5 * sin(uv.y * 1.3 - uv.x * 0.7 + time * 0.5);
    vec3 second = clamp(hueShift(color, 0.7), 0.0, 1.0);
    vec3 luma = vec3(0.299, 0.587, 0.114);
    second += max(0.0, dot(color, luma) - dot(second, luma));        // never darker than the first color
    vec3 base = mix(color, second, blend);

    // chrome = soft shade, then bright reflections with sharp edges
    // the shade stays shallow so dark text on the cards keeps its contrast:
    // at 0.78 the blue module fell to ~2.9:1, at 0.88 it holds above 4.5:1
    // calm (0..1) flattens all three for surfaces that carry a lot of text
    vec3 c = mix(base * mix(0.88, 0.95, calm), base, smoothstep(-1.0, 0.1, wave));
    c = mix(c, mix(base, vec3(1.0), mix(0.6, 0.2, calm)), smoothstep(0.35, 0.95, wave));
    c += pow(max(0.0, sin(uv.x * 4.4 - uv.y * 2.0)), 18.0) * mix(0.45, 0.08, calm);   // thin glints

    gl_FragColor = vec4(c, 1.0);
}
`

const glCanvas = document.createElement('canvas')
const gl = glCanvas.getContext('webgl', { antialias: false })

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

    // one triangle that covers the whole screen
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)

    const uniform = (name) => gl.getUniformLocation(program, name)
    const uColor = uniform('color'), uTime = uniform('time'), uSeed = uniform('seed'), uPx = uniform('px'), uCalm = uniform('calm')

    const found = new Map()   // element -> its canvas and color

    function prepare(el) {
        const style = getComputedStyle(el)
        const rgb = style.backgroundColor.match(/[\d.]+/g).slice(0, 3).map(v => v / 255)
        const canvas = document.createElement('canvas')
        canvas.setAttribute('aria-hidden', 'true')
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;border-radius:inherit;pointer-events:none'
        if (style.position === 'static') el.style.position = 'relative'
        el.style.isolation = 'isolate'      // keeps the canvas behind the text but above the solid color
        el.prepend(canvas)
        // the dashboard cards hold a whole lesson list, so their metal is kept quiet
        const calm = el.matches('.card') ? 1 : 0
        const item = { canvas, ctx: canvas.getContext('2d'), rgb, calm, seed: found.size * 1.7 }
        found.set(el, item)
        return item
    }

    const targets = [...document.querySelectorAll(TARGETS)]

    function draw(ms) {
        for (const el of targets) {
            // skip lesson and quiz screens that aren't showing
            if (!el.checkVisibility({ visibilityProperty: true })) continue
            const w = Math.ceil(el.clientWidth * RESOLUTION), h = Math.ceil(el.clientHeight * RESOLUTION)
            if (!w || !h) continue

            const item = found.get(el) || prepare(el)
            if (item.canvas.width !== w || item.canvas.height !== h) {
                item.canvas.width = w
                item.canvas.height = h
            }
            if (glCanvas.width < w) glCanvas.width = w
            if (glCanvas.height < h) glCanvas.height = h

            gl.viewport(0, 0, w, h)
            gl.uniform3fv(uColor, item.rgb)
            gl.uniform1f(uTime, ms / 1000 * SPEED)
            gl.uniform1f(uSeed, item.seed)
            gl.uniform1f(uCalm, item.calm)
            gl.uniform1f(uPx, 1 / (SCALE * RESOLUTION))
            gl.drawArrays(gl.TRIANGLES, 0, 3)
            item.ctx.drawImage(glCanvas, 0, glCanvas.height - h, w, h, 0, 0, w, h)
        }
    }

    // people who ask for less motion get a still chrome gradient
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still) {
        const redraw = () => requestAnimationFrame(() => draw(4000))
        addEventListener('hashchange', redraw)
        addEventListener('resize', redraw)
        addEventListener('change', redraw)
        redraw()
        return
    }

    let last = 0
    function loop(ms) {
        if (ms - last > 30) {       // about 30 frames a second is plenty for slow metal
            draw(ms)
            last = ms
        }
        requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
}

if (gl) start()
