import "./ui.js";
import { getProductById } from "./products.js";
import { readFileAsBase64 } from "./storage.js";
import { createMockupRenderer } from "./mockup-renderer.js";

const canvas = document.getElementById("mockup-view");
const color = document.getElementById("mockup-color");
const upload = document.getElementById("mockup-logo");
const size = document.getElementById("mockup-size");
const error = document.getElementById("mockup-error");
const remove = document.getElementById("mockup-remove");
const choices = document.querySelectorAll("[data-product]");
const views = {
  tshirt: [-0.18, 0.12],
  mug: [-0.29, 0.28],
  umbrella: [-0.28, 0.34],
  tumbler: [-0.23, 0.26],
  totebag: [-0.32, 0.12],
  pins: [-0.36, 0.2],
  notebook: [-0.38, 0.18]
};
let product = "tshirt";
let yaw;
let pitch;
let drag;
let renderer;

try {
  renderer = createMockupRenderer(canvas);
} catch (error) {
  console.error("Could not start the 3D preview", error);
}

function draw() {
  renderer?.draw({ yaw, pitch, color: color.value, size: Number(size.value) / 100 });
}

function resetView() {
  [yaw, pitch] = views[product];
  draw();
}

function chooseProduct(button) {
  product = button.dataset.product;
  choices.forEach(choice => choice.setAttribute("aria-pressed", String(choice === button)));
  document.getElementById("mockup-product-title").textContent = button.textContent;
  document.getElementById("mockup-product-link").href = `product.html?id=prod-${product}`;
  const catalogProduct = getProductById(`prod-${product}`);
  const swatches = catalogProduct?.customizationOptions?.colors?.filter(
    swatch => /^#[0-9a-f]{6}$/i.test(swatch.hex)
  );
  const options = swatches?.length ? swatches : [{ name: "Navy", hex: "#1e3a8a" }];
  color.replaceChildren(...options.map(swatch => new Option(swatch.name, swatch.hex)));
  renderer?.setProduct(product);
  resetView();
}

for (const choice of choices) {
  choice.addEventListener("click", () => chooseProduct(choice));
}
chooseProduct(choices[0]);

const stage = canvas.closest(".mockup-stage");
const unavailable = document.getElementById("mockup-unavailable");
function showUnavailable() {
  unavailable.hidden = false;
  canvas.hidden = true;
  stage.querySelector(".mockup-view-controls").hidden = true;
  stage.querySelector(".mockup-drag-hint").hidden = true;
  upload.disabled = true;
  remove.hidden = true;
  color.disabled = true;
  size.disabled = true;
}

if (!renderer) {
  showUnavailable();
} else {
  canvas.addEventListener("webglcontextlost", showUnavailable);
  new ResizeObserver(draw).observe(canvas);
  color.addEventListener("change", draw);
  size.addEventListener("input", draw);

  upload.addEventListener("change", async () => {
    const [file] = upload.files;
    if (!file) return;
    upload.disabled = true;
    error.hidden = true;
    try {
      const image = new Image();
      image.src = await readFileAsBase64(file);
      await image.decode().catch(() => {
        throw new Error("This image could not be opened. Choose another logo file.");
      });
      if (!unavailable.hidden) return;
      renderer.setLogo(image);
      size.disabled = false;
      remove.hidden = false;
      resetView();
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
      upload.value = "";
    } finally {
      upload.disabled = !unavailable.hidden;
    }
  });

  remove.addEventListener("click", () => {
    renderer.setLogo(null);
    upload.value = "";
    error.hidden = true;
    remove.hidden = true;
    size.disabled = true;
    upload.focus();
    draw();
  });

  document.getElementById("mockup-left").addEventListener("click", () => {
    yaw -= Math.PI / 6;
    draw();
  });
  document.getElementById("mockup-right").addEventListener("click", () => {
    yaw += Math.PI / 6;
    draw();
  });
  document.getElementById("mockup-reset").addEventListener("click", resetView);

  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    yaw += (event.clientX - drag.x) * 0.009;
    pitch = Math.max(-1.1, Math.min(1.1, pitch + (event.clientY - drag.y) * 0.009));
    drag.x = event.clientX;
    drag.y = event.clientY;
    draw();
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
}
