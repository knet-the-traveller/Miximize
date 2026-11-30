const TAU = 2 * Math.PI;

// Each surface provides world coordinates; its UV coordinates follow the material.
function surface(vertices, columns, rows, point, material, printable = false) {
  const grid = Array.from({ length: rows + 1 }, (_, row) =>
    Array.from({ length: columns + 1 }, (_, column) => {
      const u = column / columns;
      const v = row / rows;
      return [...point(u, v), u, v, material, Number(printable)];
    })
  );
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const a = grid[row][column];
      const b = grid[row][column + 1];
      const c = grid[row + 1][column];
      const d = grid[row + 1][column + 1];
      vertices.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
}

function lathe(vertices, profile, material, printable = false) {
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1];
    const [r1, y1] = profile[i];
    surface(vertices, 80, printable ? 8 : 1, (u, v) => {
      const angle = (u - 0.5) * TAU;
      const radius = r0 + (r1 - r0) * v;
      return [radius * Math.sin(angle), y0 + (y1 - y0) * v, radius * Math.cos(angle)];
    }, material, printable);
  }
}

function mug(vertices) {
  lathe(vertices, [[0, -0.83], [0.67, -0.83], [0.73, -0.79], [0.75, -0.72]], 0);
  lathe(vertices, [[0.75, -0.72], [0.79, 0.76]], 0, true);
  lathe(vertices, [[0.79, 0.76], [0.785, 0.81], [0.756, 0.835], [0.718, 0.82], [0.697, 0.78],
    [0.67, -0.63], [0.59, -0.69], [0, -0.69]], 1);
  surface(vertices, 44, 16, (u, v) => {
    const angle = (u - 0.5) * Math.PI * 1.36;
    const tube = v * TAU;
    return [0.73 + (0.48 + 0.103 * Math.cos(tube)) * Math.cos(angle),
      (0.51 + 0.103 * Math.cos(tube)) * Math.sin(angle), 0.103 * Math.sin(tube)];
  }, 0);
}

function shirtPoint(u, v) {
  const angle = (u - 0.5) * TAU;
  const width = 0.71 + 0.075 * Math.pow(v, 4);
  const x = width * Math.sin(angle);
  const y = -1.04 + v * (1.99 + 0.13 * Math.abs(Math.sin(angle)));
  const folds = (0.018 + 0.025 * (1 - v)) * Math.cos(angle * 11 + v * 3);
  const depth = 0.215 + 0.04 * Math.sin(Math.PI * v) + folds;
  return [x, y + 0.014 * Math.sin(angle * 6) * (1 - v), depth * Math.cos(angle)];
}

function tshirt(vertices) {
  surface(vertices, 88, 34, shirtPoint, 0, true);
  surface(vertices, 72, 4, (u, v) => {
    const angle = (u - 0.5) * TAU;
    const [x, y, z] = shirtPoint(u, 1);
    const neckX = 0.34 * Math.sin(angle);
    const neckZ = 0.205 * Math.cos(angle);
    const neckY = 1.04 - 0.16 * Math.max(0, Math.cos(angle));
    return [x + (neckX - x) * v, y + (neckY - y) * v, z + (neckZ - z) * v];
  }, 0);
  surface(vertices, 72, 4, (u, v) => {
    const angle = u * TAU;
    return [(0.34 - 0.018 * v) * Math.sin(angle),
      1.04 - 0.16 * Math.max(0, Math.cos(angle)) - 0.028 * Math.sin(Math.PI * v),
      (0.207 - 0.017 * v) * Math.cos(angle)];
  }, 2);

  for (const side of [-1, 1]) {
    surface(vertices, 16, 36, (u, v) => {
      const angle = v * TAU;
      const cuff = 0.31 - 0.055 * u;
      return [side * (0.59 + 0.64 * u + 0.16 * Math.cos(angle)),
        0.69 - 0.34 * u + cuff * Math.cos(angle),
        (0.245 - 0.045 * u) * Math.sin(angle)];
    }, 0);
  }
}

function canopyPoint(u, v, offset = 0) {
  const angle = (u - 0.5) * TAU;
  const panel = (u * 8) % 1;
  const scallop = 0.04 * Math.sin(Math.PI * panel);
  const radius = v * (1.39 - scallop);
  return [Math.sin(angle) * radius, 0.92 - 0.77 * Math.pow(v, 1.7) - scallop * v + offset,
    Math.cos(angle) * radius];
}

function umbrella(vertices) {
  surface(vertices, 128, 28, canopyPoint, 0, true);
  for (let panel = 0; panel < 8; panel++) {
    surface(vertices, 2, 22, (u, v) => canopyPoint((panel + u * 0.014) / 8, v, 0.003), 2);
  }
  lathe(vertices, [[0.025, -0.89], [0.025, 0.98], [0.019, 1.04], [0, 1.05]], 3);
  surface(vertices, 36, 16, (u, v) => {
    const angle = -u * Math.PI * 1.17;
    const tube = v * TAU;
    return [-0.16 + (0.16 + 0.05 * Math.cos(tube)) * Math.cos(angle),
      -0.87 + (0.16 + 0.05 * Math.cos(tube)) * Math.sin(angle), 0.05 * Math.sin(tube)];
  }, 2);
}

function tumbler(vertices) {
  lathe(vertices, [[0, -1.14], [0.45, -1.14], [0.49, -1.1]], 2);
  lathe(vertices, [[0.49, -1.1], [0.58, 0.86]], 0, true);
  lathe(vertices, [[0.58, 0.86], [0.59, 0.91], [0.59, 0.96]], 3);
  lathe(vertices, [[0.59, 0.96], [0.6, 1.0], [0.59, 1.08], [0.54, 1.13],
    [0.2, 1.13], [0.17, 1.17], [0, 1.17]], 2);
}

function totebag(vertices) {
  function bagPoint(u, v) {
    const angle = (u - 0.5) * TAU;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    return [Math.sign(x) * Math.pow(Math.abs(x), 0.37) * (0.74 + 0.08 * v),
      -1.07 + 1.58 * v + 0.035 * Math.cos(angle * 2) * v,
      Math.sign(z) * Math.pow(Math.abs(z), 0.38) * (0.27 - 0.09 * v)];
  }

  surface(vertices, 96, 24, bagPoint, 0, true);
  surface(vertices, 96, 1, (u, v) => {
    const [x, y, z] = bagPoint(u, 0);
    return [x * v, y, z * v];
  }, 0);
  surface(vertices, 96, 1, (u, v) => {
    const [x, y, z] = bagPoint(u, 1);
    return [x * (1 - 0.04 * v), y - 0.02 * v, z * (1 - 0.2 * v)];
  }, 2);

  for (const side of [-1, 1]) {
    surface(vertices, 48, 12, (u, v) => {
      const angle = u * Math.PI;
      const tube = v * TAU;
      return [(0.42 + 0.049 * Math.cos(tube)) * Math.cos(angle),
        0.35 + (0.8 + 0.049 * Math.cos(tube)) * Math.pow(Math.sin(angle), 0.65),
        side * (0.19 + 0.07 * Math.sin(angle)) + 0.015 * Math.sin(tube)];
    }, 0);
  }
}

function bookLayer(vertices, width, height, back, front, material, printable = false, centerX = 0) {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const depth = front - back;
  surface(vertices, 1, 1, (u, v) => [centerX + (u - 0.5) * width, (v - 0.5) * height, front],
    material, printable);
  surface(vertices, 1, 1, (u, v) => [centerX + (u - 0.5) * width, (v - 0.5) * height, back], material);

  for (const side of [-1, 1]) {
    surface(vertices, 1, 1, (u, v) => [centerX + side * halfWidth, (v - 0.5) * height, back + u * depth],
      material);
    surface(vertices, 1, 1, (u, v) => [centerX + (u - 0.5) * width, side * halfHeight, back + v * depth],
      material);
  }
}

function notebook(vertices) {
  bookLayer(vertices, 1.48, 2.1, 0.13, 0.2, 0, true);
  bookLayer(vertices, 1.48, 2.1, -0.2, -0.13, 0);
  bookLayer(vertices, 1.39, 2.0, -0.13, 0.13, 4);
  surface(vertices, 18, 1, (u, v) => [
    -0.69 - 0.075 * Math.sin(u * Math.PI), (v - 0.5) * 2.1, 0.2 * Math.cos(u * Math.PI)
  ], 0);
  bookLayer(vertices, 0.09, 2.13, 0.19, 0.215, 2, false, 0.53);
}

function pins(vertices) {
  // Build the bezel and clasp around an axis, then turn the axis towards the viewer.
  lathe(vertices, [[0, -0.15], [0.24, -0.15], [0.24, -0.24], [0.15, -0.34], [0, -0.34]], 3);
  lathe(vertices, [[0, -0.13], [0.88, -0.13], [0.97, -0.09], [1, -0.025],
    [1, 0.045], [0.95, 0.1], [0.9, 0.1], [0.88, 0.075]], 0);
  for (let i = 0; i < vertices.length; i += 7) {
    const y = vertices[i + 1];
    vertices[i + 1] = -vertices[i + 2];
    vertices[i + 2] = y;
  }
  surface(vertices, 60, 60, (u, v) => {
    const x = 2 * u - 1;
    const y = 2 * v - 1;
    return [0.89 * x * Math.sqrt(1 - y * y / 2),
      0.89 * y * Math.sqrt(1 - x * x / 2), 0.075 + 0.03 * (1 - Math.max(x * x, y * y))];
  }, 0, true);
}

const models = [
  { id: "tshirt", build: tshirt, printArea: [0.5, 0.67, 0.22, 0.33, 1] },
  { id: "mug", build: mug, printArea: [0.5, 0.52, 0.23, 0.62, 1.15] },
  { id: "umbrella", build: umbrella, printArea: [0.559, 0.72, 0.096, 0.43, 1.1] },
  { id: "tumbler", build: tumbler, printArea: [0.5, 0.54, 0.28, 0.52, 0.86] },
  { id: "totebag", build: totebag, printArea: [0.5, 0.48, 0.11, 0.65, 0.87] },
  { id: "pins", build: pins, printArea: [0.5, 0.5, 0.61, 0.61, 1] },
  { id: "notebook", build: notebook, printArea: [0.44, 0.59, 0.52, 0.41, 0.89] }
];

const vertexShader = `
  attribute vec3 position;
  attribute vec2 uv;
  attribute vec2 finish;
  uniform vec2 rotation;
  uniform vec2 frame;
  varying vec3 viewPosition;
  varying vec2 texCoord;
  varying vec2 surfaceFinish;

  void main() {
    float cy = cos(rotation.x), sy = sin(rotation.x);
    float cx = cos(rotation.y), sx = sin(rotation.y);
    vec3 turned = vec3(cy * position.x + sy * position.z, position.y,
      -sy * position.x + cy * position.z);
    viewPosition = vec3(turned.x, cx * turned.y - sx * turned.z, sx * turned.y + cx * turned.z);
    float perspective = 1.0 - viewPosition.z * 0.16;
    gl_Position = vec4(viewPosition.xy * frame, -viewPosition.z * 0.25, perspective);
    texCoord = uv;
    surfaceFinish = finish;
  }
`;

const fragmentShader = `
  #extension GL_OES_standard_derivatives : enable
  precision mediump float;
  uniform vec3 baseColor;
  uniform sampler2D artwork;
  uniform vec4 printArea;
  uniform vec2 artworkScale;
  uniform float model;
  varying vec3 viewPosition;
  varying vec2 texCoord;
  varying vec2 surfaceFinish;

  void main() {
    vec3 normal = normalize(cross(dFdx(viewPosition), dFdy(viewPosition)));
    vec3 light = normalize(vec3(-0.55, 0.75, 1.0));
    float diffuse = max(0.0, dot(normal, light));
    bool polished = model == 1.0 || model == 5.0;
    float gloss = pow(max(0.0, dot(normal, normalize(light + vec3(0, 0, 1)))), polished ? 35.0 : 17.0);
    vec3 color = baseColor;

    if (surfaceFinish.x == 1.0) color = mix(baseColor, vec3(0.95), 0.62);
    if (surfaceFinish.x == 2.0) color *= 0.44;
    if (surfaceFinish.x == 3.0) color = vec3(0.42, 0.45, 0.50);

    if (surfaceFinish.x == 4.0) {
      color = vec3(0.92, 0.87, 0.76) * (0.94 + 0.06 * sin(texCoord.y * 190.0));
    }

    if (model == 2.0 && surfaceFinish.x == 0.0) {
      float panel = fract(texCoord.x * 8.0);
      color *= 0.92 + 0.08 * sin(panel * 3.14159);
    }
    if ((model == 0.0 || model == 2.0 || model == 4.0 || model == 6.0) && surfaceFinish.x == 0.0) {
      color *= 0.98 + 0.02 * sin(texCoord.x * 600.0) * sin(texCoord.y * 430.0);
    }

    vec2 logoUV = (texCoord - printArea.xy) / (printArea.zw * artworkScale) + 0.5;
    if (surfaceFinish.y == 1.0 && all(greaterThanEqual(logoUV, vec2(0))) && all(lessThanEqual(logoUV, vec2(1)))) {
      vec4 ink = texture2D(artwork, vec2(logoUV.x, 1.0 - logoUV.y));
      color = mix(color, ink.rgb, ink.a);
    }

    gl_FragColor = vec4(color * (0.54 + diffuse * 0.52) + gloss * (polished ? 0.24 : 0.09), 1.0);
  }
`;

export function createMockupRenderer(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl?.getExtension("OES_standard_derivatives")) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);

  const uniform = Object.fromEntries(
    ["rotation", "frame", "baseColor", "printArea", "artworkScale", "model"].map(name =>
      [name, gl.getUniformLocation(program, name)])
  );
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, size, offset] of [["position", 3, 0], ["uv", 2, 12], ["finish", 2, 20]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset);
  }

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const logoCanvas = document.createElement("canvas");
  const logoContext = logoCanvas.getContext("2d");
  let aspect = 1;
  let vertexCount = 0;
  let model = models[0];

  function setLogo(image) {
    if (!image) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return;
    }
    aspect = image.naturalWidth / image.naturalHeight;
    const width = Math.max(1, Math.round(512 * Math.min(1, aspect)));
    const height = Math.max(1, Math.round(512 * Math.min(1, 1 / aspect)));
    logoCanvas.width = width;
    logoCanvas.height = height;
    logoContext.drawImage(image, 0, 0, width, height);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, logoCanvas);
  }
  setLogo(null);

  function setProduct(next) {
    const index = models.findIndex(item => item.id === next);
    model = models[index];
    const vertices = [];
    model.build(vertices);
    vertexCount = vertices.length / 7;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.uniform1f(uniform.model, index);
  }

  function draw({ yaw, pitch, color, size }) {
    const dpi = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * dpi);
    const height = Math.round(canvas.clientHeight * dpi);
    if (!width || !height) return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniform.rotation, yaw, pitch);
    const scale = Math.min(width, height) * 0.73;
    gl.uniform2f(uniform.frame, scale / width, scale / height);
    const rgb = color.slice(1).match(/../g).map(component => parseInt(component, 16) / 255);
    gl.uniform3fv(uniform.baseColor, rgb);

    const [u, v, widthUV, heightUV, areaAspect] = model.printArea;
    gl.uniform4f(uniform.printArea, u, v, widthUV, heightUV);
    gl.uniform2f(uniform.artworkScale, size * Math.min(1, aspect / areaAspect),
      size * Math.min(1, areaAspect / aspect));
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
  }

  return { setProduct, setLogo, draw };
}
