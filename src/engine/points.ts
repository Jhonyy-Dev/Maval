/*
 * Draws thousands of square points in one GPU call (WebGL 1). Used for the particle galaxy of the hero:
 * the 2D canvas would need a path with ~8,000 rectangles every frame.
 * Data per point, interleaved: x, y (CSS px), size (CSS px), r, g, b (0-1), alpha.
 */
const VS = `attribute vec2 p;attribute float s;attribute vec4 c;uniform vec2 res;uniform float dpr;varying vec4 vc;
void main(){vec2 q=p/res*2.0-1.0;gl_Position=vec4(q.x,-q.y,0.0,1.0);gl_PointSize=max(1.0,s*dpr);vc=c;}`;
const FS = `precision mediump float;varying vec4 vc;void main(){gl_FragColor=vec4(vc.rgb*vc.a,vc.a);}`;
export const STRIDE = 7;

export class Points {
  private gl: WebGLRenderingContext;
  private buf: WebGLBuffer;
  private uRes: WebGLUniformLocation;
  private uDpr: WebGLUniformLocation;
  private cap = 0;
  lost = false;

  static create(cv: HTMLCanvasElement): Points | null {
    try {
      const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      return gl ? new Points(cv, gl) : null;
    } catch {
      return null;
    }
  }

  private constructor(cv: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
    gl.useProgram(prog);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const attr = (name: string, size: number, off: number) => {
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, off * 4);
    };
    attr('p', 2, 0); attr('s', 1, 2); attr('c', 4, 3);
    this.uRes = gl.getUniformLocation(prog, 'res')!;
    this.uDpr = gl.getUniformLocation(prog, 'dpr')!;
    gl.enable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
  }

  /** Clears the layer and draws `count` points from `data`. `additive` makes them glow (dark theme). */
  draw(data: Float32Array, count: number, w: number, h: number, dpr: number, additive: boolean) {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) { this.lost = true; return; }
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!count) return;
    if (additive) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE);
    else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(this.uRes, w, h);
    gl.uniform1f(this.uDpr, dpr);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const view = data.subarray(0, count * STRIDE);
    if (count > this.cap) { this.cap = count; gl.bufferData(gl.ARRAY_BUFFER, view, gl.DYNAMIC_DRAW); }
    else gl.bufferSubData(gl.ARRAY_BUFFER, 0, view);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  clear() {
    const gl = this.gl;
    if (this.lost) return;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
}
