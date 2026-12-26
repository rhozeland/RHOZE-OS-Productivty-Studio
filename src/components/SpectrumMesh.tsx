import { useEffect, useRef } from "react";

/** Same fluid mesh as rhozeland.com Start a project: white, light blue, and light yellow. */
const VERT = "attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }";
const FRAG = [
  "precision mediump float;",
  "uniform vec2 uRes; uniform float uTime;",
  "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }",
  "float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);",
  "  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }",
  "float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }",
  "void main(){",
  "  vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;",
  "  vec2 p = (uv - .5) * vec2(asp, 1.);",
  "  float t = uTime * .055;",
  "  vec2 q = vec2(fbm(p * .92 + vec2(t, -t * .58)), fbm(p * .92 + vec2(4.1, 1.6) - t * .46));",
  "  vec2 r = vec2(fbm(p * .92 + 2.85 * q + vec2(1.4, 8.6) + t * .26), fbm(p * .92 + 2.85 * q.yx + vec2(7.8, 2.4) - t * .21));",
  "  float field = fbm(p * .70 + 3.15 * r);",
  "  float fold = fbm(p * .52 + 2.35 * r.yx + vec2(-t * .16, t * .12));",
  "  float silk = sin((p.x * 1.55 + p.y * 1.05 + r.x * 2.8) * 2.35 + t * 1.35);",
  "  float band = smoothstep(.18, .74, field + silk * .12);",
  "  float wash = smoothstep(.26, .78, fold + silk * .06);",
  "  vec3 white = vec3(.986, .989, .993);",
  "  vec3 blue = vec3(.690, .838, .918);",
  "  vec3 blueSoft = vec3(.792, .888, .938);",
  "  vec3 yellow = vec3(.958, .910, .700);",
  "  vec3 col = white;",
  "  col = mix(col, blueSoft, band * .62);",
  "  col = mix(col, blue, smoothstep(.42, .90, field) * .40);",
  "  col = mix(col, yellow, wash * .50);",
  "  col = mix(col, blueSoft, smoothstep(.52, .92, field * .55 + fold * .55) * .22);",
  "  float left = smoothstep(-.18, .72, uv.x);",
  "  col = mix(white, col, .52 + .48 * left);",
  "  col += (hash(gl_FragCoord.xy) - .5) * .026;",
  "  gl_FragColor = vec4(col, 1.);",
  "}",
].join("\n");

function markFallback(canvas: HTMLCanvasElement) {
  canvas.dataset.fallback = "true";
}

function readContext(canvas: HTMLCanvasElement) {
  try {
    return canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  } catch {
    return null;
  }
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function linkProgram(gl: WebGLRenderingContext) {
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs) return null;
  if (!fs) return null;
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  return prog;
}

function bindQuad(gl: WebGLRenderingContext) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(gl.getParameter(gl.CURRENT_PROGRAM), "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
}

function startSpectrum(canvas: HTMLCanvasElement) {
  const gl = readContext(canvas);
  if (!gl) {
    markFallback(canvas);
    return () => {};
  }
  if (!linkProgram(gl)) {
    markFallback(canvas);
    return () => {};
  }
  bindQuad(gl);
  const uRes = gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM), "uRes");
  const uTime = gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM), "uTime");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const scale = coarse ? 0.75 : 0.85;
  const fpsCap = coarse ? 30 : 45;
  const t0 = performance.now();
  let raf = 0;
  let last = 0;
  let visible = true;

  const draw = (now: number) => {
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, (now - t0) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const resize = () => {
    const w = Math.max(1, Math.round(innerWidth * scale));
    const h = Math.max(1, Math.round(innerHeight * scale));
    if (canvas.width !== w) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    } else if (canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    if (reduce) draw(t0 + 12000);
  };
  const loop = (now: number) => {
    raf = 0;
    if (!visible) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 1000 / fpsCap - 1) return;
    last = now;
    draw(now);
  };
  const onVis = () => {
    visible = !document.hidden;
    if (!visible) return;
    if (reduce) return;
    if (raf) return;
    loop(performance.now());
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    visible = false;
    markFallback(canvas);
  };

  resize();
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVis);
  canvas.addEventListener("webglcontextlost", onLost);
  if (!reduce) loop(performance.now());
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVis);
    canvas.removeEventListener("webglcontextlost", onLost);
  };
}

export default function SpectrumMesh() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    return startSpectrum(canvas);
  }, []);

  return <canvas ref={ref} className="spectrum-bg" aria-hidden="true" />;
}
