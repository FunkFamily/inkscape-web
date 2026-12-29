/* WebGPU compositor with a WebGL2 fallback. Tiles are uploaded as textures. */
(function (global) {
  const VERT = `
struct VSOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@location(0) pos: vec2f, @location(1) uv: vec2f) -> VSOut {
  var o: VSOut;
  o.pos = vec4f(pos, 0.0, 1.0);
  o.uv = uv;
  return o;
}
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@fragment fn fs(v: VSOut) -> @location(0) vec4f {
  return textureSample(tex, samp, v.uv);
}`;

  async function createWebGPU(canvas) {
    if (!navigator.gpu) return null;
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const ctx = canvas.getContext("webgpu");
    if (!ctx) return null;
    const format = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device, format, alphaMode: "opaque" });
    const module = device.createShaderModule({ code: VERT });
    const pipeline = device.createRenderPipeline({
      layout: "auto",
      vertex: {
        module,
        entryPoint: "vs",
        buffers: [{
          arrayStride: 16,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x2" },
            { shaderLocation: 1, offset: 8, format: "float32x2" },
          ],
        }],
      },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    });
    const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    const textures = new Map();

    function upload(id, source, dirty) {
      let rec = textures.get(id);
      const w = source.width;
      const h = source.height;
      if (!rec || rec.w !== w || rec.h !== h) {
        if (rec) rec.tex.destroy();
        rec = {
          w, h,
          tex: device.createTexture({
            size: [w, h],
            format: "rgba8unorm",
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
          }),
        };
        textures.set(id, rec);
        dirty = true;
      }
      if (dirty) {
        const ctx2d = source.getContext("2d");
        const pixels = ctx2d.getImageData(0, 0, w, h);
        device.queue.writeTexture(
          { texture: rec.tex },
          pixels.data,
          { bytesPerRow: w * 4, rowsPerImage: h },
          { width: w, height: h }
        );
      }
      return rec.tex;
    }

    return {
      kind: "webgpu",
      canvas,
      device,
      resize(width, height) {
        canvas.width = width;
        canvas.height = height;
        ctx.configure({ device, format, alphaMode: "opaque" });
      },
      async presentOk() {
        this.resize(64, 64);
        this.draw([], 64, 64);
        await device.queue.onSubmittedWorkDone();
        const copy = document.createElement("canvas");
        copy.width = 64;
        copy.height = 64;
        const probe = copy.getContext("2d");
        probe.drawImage(canvas, 0, 0);
        const px = probe.getImageData(8, 8, 1, 1).data;
        return px[3] > 0;
      },
      draw(tiles, viewW, viewH) {
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [{
            view: ctx.getCurrentTexture().createView(),
            clearValue: { r: 0.85, g: 0.87, b: 0.89, a: 1 },
            loadOp: "clear",
            storeOp: "store",
          }],
        });
        pass.setPipeline(pipeline);
        tiles.forEach((tile) => {
          const tex = upload(tile.id, tile.canvas, tile.dirty !== false);
          const bind = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: sampler },
              { binding: 1, resource: tex.createView() },
            ],
          });
          const x0 = (tile.dx / viewW) * 2 - 1;
          const y0 = 1 - (tile.dy / viewH) * 2;
          const x1 = ((tile.dx + tile.dw) / viewW) * 2 - 1;
          const y1 = 1 - ((tile.dy + tile.dh) / viewH) * 2;
          const verts = new Float32Array([
            x0, y0, 0, 0,
            x1, y0, 1, 0,
            x0, y1, 0, 1,
            x0, y1, 0, 1,
            x1, y0, 1, 0,
            x1, y1, 1, 1,
          ]);
          const buf = device.createBuffer({ size: verts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
          device.queue.writeBuffer(buf, 0, verts);
          pass.setBindGroup(0, bind);
          pass.setVertexBuffer(0, buf);
          pass.draw(6);
        });
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
      drop(id) {
        const rec = textures.get(id);
        if (rec) {
          rec.tex.destroy();
          textures.delete(id);
        }
      },
    };
  }

  function createWebGL2(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
    if (!gl) return null;
    const vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, `#version 300 es
      in vec2 pos; in vec2 uv; out vec2 vUv;
      void main(){ vUv = uv; gl_Position = vec4(pos,0.0,1.0); }`);
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, `#version 300 es
      precision mediump float; in vec2 vUv; uniform sampler2D tex; out vec4 color;
      void main(){ color = texture(tex, vUv); }`);
    gl.compileShader(fs);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, "pos");
    gl.bindAttribLocation(prog, 1, "uv");
    gl.linkProgram(prog);
    const buf = gl.createBuffer();
    const textures = new Map();

    function upload(id, source, dirty) {
      let rec = textures.get(id);
      if (!rec) {
        rec = { tex: gl.createTexture(), ready: false };
        textures.set(id, rec);
        dirty = true;
      }
      gl.bindTexture(gl.TEXTURE_2D, rec.tex);
      if (dirty || !rec.ready) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        rec.ready = true;
      }
      return rec.tex;
    }

    return {
      kind: "webgl2",
      canvas,
      resize(width, height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      },
      draw(tiles, viewW, viewH) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0.85, 0.87, 0.89, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
        tiles.forEach((tile) => {
          const tex = upload(tile.id, tile.canvas, tile.dirty);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          const x0 = (tile.dx / viewW) * 2 - 1;
          const y0 = 1 - (tile.dy / viewH) * 2;
          const x1 = ((tile.dx + tile.dw) / viewW) * 2 - 1;
          const y1 = 1 - ((tile.dy + tile.dh) / viewH) * 2;
          const verts = new Float32Array([
            x0, y0, 0, 0,
            x1, y0, 1, 0,
            x0, y1, 0, 1,
            x0, y1, 0, 1,
            x1, y0, 1, 0,
            x1, y1, 1, 1,
          ]);
          gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STREAM_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        });
      },
      drop(id) {
        const rec = textures.get(id);
        if (rec) {
          gl.deleteTexture(rec.tex);
          textures.delete(id);
        }
      },
    };
  }

  function replaceCanvas(oldCanvas) {
    const next = oldCanvas.cloneNode(false);
    next.id = oldCanvas.id;
    oldCanvas.replaceWith(next);
    return next;
  }

  global.CanvasGPU = {
    async create(canvas) {
      try {
        const gpu = await createWebGPU(canvas);
        if (gpu && await gpu.presentOk()) return gpu;
      } catch (err) {
        console.warn("WebGPU unavailable, using WebGL2", err);
      }
      const fresh = canvas.isConnected ? replaceCanvas(canvas) : canvas;
      const gl = createWebGL2(fresh);
      if (!gl) throw new Error("Neither WebGPU nor WebGL2 is available in this browser.");
      return gl;
    },
  };
})(window);
