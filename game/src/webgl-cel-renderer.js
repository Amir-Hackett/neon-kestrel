// A small WebGL 2 renderer with no library: sky, mirrored harbour, city, inked aircraft, sprites, then
// bloom. It is handed a camera and a list of things to draw and knows nothing about the game.
import { IDENTITY, multiply, normalize, cross, perspective, viewMatrix, modelMatrix } from './vector-math.js';
import { FLOATS } from './low-poly-mesh-builder.js';
import * as glsl from './dusk-and-neon-shaders.js';

const FLIP_Y = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const SPRITE_FLOATS = 10;
const NO_TINT = [0, 0, 0, 0];
const RIM_WIDTH = 2.2;
const KEY_LIGHT = normalize([-0.25, 0.86, 0.42]);

function compile(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(program)}`);
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i += 1) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

function uploadMesh(gl, data) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  let offset = 0;
  [3, 3, 3, 4, 1].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
    offset += size;
  });
  gl.bindVertexArray(null);
  return { array, count: data.length / FLOATS };
}

export function createRenderer(canvas, meshes, signCanvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const programs = {
    solid: compile(gl, glsl.SOLID_VERTEX, glsl.SOLID_FRAGMENT), sky: compile(gl, glsl.SKY_VERTEX, glsl.SKY_FRAGMENT),
    water: compile(gl, glsl.WATER_VERTEX, glsl.WATER_FRAGMENT), sprite: compile(gl, glsl.SPRITE_VERTEX, glsl.SPRITE_FRAGMENT),
    blur: compile(gl, glsl.SKY_VERTEX, glsl.BLUR_FRAGMENT), finish: compile(gl, glsl.SKY_VERTEX, glsl.FINISH_FRAGMENT),
  };
  const models = {};
  for (const [name, data] of Object.entries(meshes)) models[name] = uploadMesh(gl, data);
  const empty = gl.createVertexArray();

  const signs = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, signs);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, signCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  const sprites = { array: gl.createVertexArray(), buffer: gl.createBuffer() };
  gl.bindVertexArray(sprites.array);
  gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buffer);
  let at = 0;
  [3, 2, 4, 1].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, SPRITE_FLOATS * 4, at * 4);
    at += size;
  });
  gl.bindVertexArray(null);

  let size = { w: 0, h: 0 };
  let scene = null;
  let shrunk = [];
  const target = (w, h) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame, w, h };
  };

  function resize(w, h) {
    if (w === size.w && h === size.h) return;
    size = { w, h };
    canvas.width = w;
    canvas.height = h;
    for (const t of [scene?.resolved, ...shrunk]) if (t) {
      gl.deleteTexture(t.texture);
      gl.deleteFramebuffer(t.frame);
    }
    if (scene) {
      gl.deleteRenderbuffer(scene.colour);
      gl.deleteRenderbuffer(scene.depth);
      gl.deleteFramebuffer(scene.frame);
    }
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const buffer = (format) => {
      const b = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      return b;
    };
    scene = { frame: gl.createFramebuffer(), colour: buffer(gl.RGBA8), depth: buffer(gl.DEPTH_COMPONENT24), resolved: target(w, h) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.frame);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, scene.colour);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, scene.depth);
    const part = (k) => [Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))];
    shrunk = [target(...part(3)), target(...part(3)), target(...part(10)), target(...part(10))];
  }

  function use(p, air) {
    gl.useProgram(p.program);
    const u = p.uniforms;
    if (u.uEye) gl.uniform3fv(u.uEye, air.eye);
    if (u.uSun) gl.uniform3fv(u.uSun, air.sun);
    if (u.uNight) gl.uniform1f(u.uNight, air.night);
    if (u.uTime) gl.uniform1f(u.uTime, air.time);
    if (u.uHaze) gl.uniform1f(u.uHaze, air.haze);
    if (u.uChart) gl.uniform1f(u.uChart, air.chart);
    if (u.uVeil) gl.uniform4fv(u.uVeil, air.veil);
    if (u.uFlash) gl.uniform1f(u.uFlash, air.flash);
    if (u.uHide) gl.uniform1f(u.uHide, air.hide);
    return u;
  }

  function drawSolids(air, viewProj, items) {
    const u = use(programs.solid, air);
    gl.uniformMatrix4fv(u.uViewProj, false, viewProj);
    gl.uniform3fv(u.uKey, KEY_LIGHT);
    gl.uniform2f(u.uPixel, 2 / size.w, 2 / size.h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, signs);
    gl.uniform1i(u.uSigns, 0);
    for (const item of items) {
      const model = models[item.model];
      gl.bindVertexArray(model.array);
      gl.uniformMatrix4fv(u.uModel, false, item.matrix);
      gl.uniform4fv(u.uTint, item.tint ?? NO_TINT);
      gl.uniform1f(u.uLift, item.lift ?? 0);
      gl.uniform4fv(u.uRim, NO_TINT);
      gl.uniform1f(u.uInk, 0);
      gl.cullFace(gl.BACK);
      gl.drawArrays(gl.TRIANGLES, 0, model.count);
      if (item.ink) {
        gl.uniform1f(u.uInk, item.ink);
        gl.cullFace(gl.FRONT);
        gl.drawArrays(gl.TRIANGLES, 0, model.count);
        if (item.rim) {
          // A second, wider hull in the gang's colour: an outline that is the same width at any range.
          gl.uniform4fv(u.uRim, item.rim);
          gl.uniform1f(u.uInk, item.ink + RIM_WIDTH);
          gl.drawArrays(gl.TRIANGLES, 0, model.count);
        }
      }
    }
    gl.cullFace(gl.BACK);
  }

  function drawSprites(viewProj, data, additive, crash) {
    if (data.length === 0) return;
    gl.useProgram(programs.sprite.program);
    gl.uniform4fv(programs.sprite.uniforms.uFloor, crash?.floor ?? NO_TINT);
    gl.uniform4fv(programs.sprite.uniforms.uWall, crash?.wall ?? NO_TINT);
    gl.uniformMatrix4fv(programs.sprite.uniforms.uViewProj, false, viewProj);
    if (additive) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(sprites.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / SPRITE_FLOATS);
  }

  function drawWater(air, viewProj) {
    const u = use(programs.water, air);
    gl.uniformMatrix4fv(u.uViewProj, false, viewProj);
    gl.uniform3fv(u.uEyeV, air.eye);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
  }

  function blurInto(from, to, dx, dy, first) {
    const u = programs.blur.uniforms;
    gl.useProgram(programs.blur.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, to.w, to.h);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform1i(u.uImage, 0);
    gl.uniform2f(u.uStep, dx / to.w, dy / to.h);
    gl.uniform1f(u.uFirst, first ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function finishFrame(hurt) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.frame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.resolved.frame);
    gl.blitFramebuffer(0, 0, size.w, size.h, 0, 0, size.w, size.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(empty);
    gl.activeTexture(gl.TEXTURE0);
    const [a, b, c, d] = shrunk;
    blurInto(scene.resolved, a, 1, 0, true);
    blurInto(a, b, 0, 1, false);
    blurInto(b, c, 1, 0, false);
    blurInto(c, d, 0, 1, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, size.w, size.h);
    const u = programs.finish.uniforms;
    gl.useProgram(programs.finish.program);
    [[scene.resolved, u.uImage], [b, u.uGlowNear], [d, u.uGlowFar]].forEach(([t, where], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t.texture);
      gl.uniform1i(where, i);
    });
    gl.uniform1f(u.uHurt, hurt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Draw one frame. `view` is {pos, fwd, up, fov}; `world` is {time, night, sun, items, smoke, glow, hurt}.
   * Returns the view-projection matrix, so the HUD can pin brackets onto things.
   */
  function draw(view, world) {
    const aspect = size.w / size.h;
    const project = perspective(view.fov, aspect, 1, 16000);
    const look = viewMatrix(view.pos, view.fwd, view.up);
    const viewProj = multiply(project, look);
    const air = { eye: view.pos, sun: world.sun, night: world.night, time: world.time, haze: world.haze ?? 1, chart: world.chart ?? 0, veil: world.veil ?? NO_TINT, flash: world.flash ?? 0, hide: world.hide ?? 0 };

    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.frame);
    gl.viewport(0, 0, size.w, size.h);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const s = use(programs.sky, air);
    const right = normalize(cross(view.fwd, view.up));
    gl.uniform3fv(s.uRight, right);
    gl.uniform3fv(s.uUp, cross(right, view.fwd));
    gl.uniform3fv(s.uForward, view.fwd);
    const lens = Math.tan(view.fov / 2);
    gl.uniform2f(s.uLens, lens * aspect, lens);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    const city = { model: 'city', matrix: IDENTITY };
    // The harbour's reflection is the city drawn once more, upside down, under half-clear water.
    gl.frontFace(gl.CW);
    drawSolids(air, multiply(viewProj, FLIP_Y), [city]);
    gl.frontFace(gl.CCW);
    drawWater(air, viewProj);
    drawSolids(air, viewProj, [city, { model: 'lowCity', matrix: IDENTITY }, ...world.items]);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    drawSprites(viewProj, world.smoke, false, world.crash);
    drawSprites(viewProj, world.glow, true, world.crash);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    finishFrame(world.hurt);
    return viewProj;
  }

  return { resize, draw, size: () => size };
}

/** A thing to draw: which model, where, and how heavy its ink line is. */
export const place = (model, pos, fwd, up, size = 1, ink = 0, tint = null) => ({ model, matrix: modelMatrix(pos, fwd, up, size), ink, tint });
