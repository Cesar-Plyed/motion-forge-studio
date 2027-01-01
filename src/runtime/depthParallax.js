// Efecto 3D con una imagen y su mapa de profundidad (claro = cerca). Sin librerías.
export function depthParallax(container, { image, depth, strength = 0.03, mode = 'mouse' }) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;height:auto';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Imagen con efecto de profundidad');
  container.appendChild(canvas);
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
  if (!gl) {
    const img = Object.assign(new Image(), { src: image, alt: '', style: 'width:100%' });
    canvas.replaceWith(img);
    return () => img.remove();
  }

  const program = gl.createProgram();
  [
    [gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x+1.0,1.0-p.y)/2.0;gl_Position=vec4(p,0.0,1.0);}'],
    [gl.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D img,map;uniform vec2 off;uniform float zoom;varying vec2 uv;void main(){vec2 c=(uv-0.5)*zoom+0.5;float d=texture2D(map,c).r-0.5;gl_FragColor=texture2D(img,c+off*d);}'],
  ].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const off = uniform('off');
  gl.uniform1f(uniform('zoom'), 1 - Math.abs(strength) * 2); // oculta los bordes

  let alive = true;
  const draw = (x, y) => {
    gl.uniform2f(off, x * strength, y * strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const load = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`No se pudo cargar ${src}`));
      img.src = src;
    });
  const texture = (unit, name, img) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.uniform1i(uniform(name), unit);
  };
  Promise.all([load(image), load(depth)])
    .then(([img, map]) => {
      if (!alive) return;
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // Las texturas de cualquier tamaño deben caber en la tarjeta gráfica.
      const fit = (source, filter = 'none') => {
        const c = document.createElement('canvas');
        c.width = canvas.width;
        c.height = canvas.height;
        const ctx = c.getContext('2d');
        ctx.filter = filter; // suaviza los bordes del mapa para evitar halos
        ctx.drawImage(source, 0, 0, c.width, c.height);
        return c;
      };
      texture(0, 'img', fit(img));
      texture(1, 'map', fit(map, `blur(${Math.ceil(canvas.width / 150)}px)`));
      draw(0, 0);
      if (mode === 'scroll') onScroll();
    })
    .catch((err) => console.error(err));

  const clamp = (n) => Math.max(-1, Math.min(1, n));
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    draw(clamp(((e.clientX - r.left) / r.width) * 2 - 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const onScroll = () => {
    const r = canvas.getBoundingClientRect();
    draw(0, clamp(((r.top + r.height / 2) / innerHeight) * 2 - 1));
  };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [event, handler] = mode === 'scroll' ? ['scroll', onScroll] : ['pointermove', onMove];
  if (!still) addEventListener(event, handler, true);

  return () => {
    alive = false;
    removeEventListener(event, handler, true);
    canvas.remove();
  };
}
