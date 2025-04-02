const qubitsInput = document.getElementById("qubitsInput");
const depthInput = document.getElementById("depthInput");
const noiseInput = document.getElementById("noiseInput");

const qubitsValue = document.getElementById("qubitsValue");
const depthValue = document.getElementById("depthValue");
const noiseValue = document.getElementById("noiseValue");

const generateBtn = document.getElementById("generateBtn");
const optimizeBtn = document.getElementById("optimizeBtn");
const resetBtn = document.getElementById("resetBtn");

const origGates = document.getElementById("origGates");
const optGates = document.getElementById("optGates");
const depthReduction = document.getElementById("depthReduction");
const fidelityGain = document.getElementById("fidelityGain");

const origCanvas = document.getElementById("origCanvas");
const optCanvas = document.getElementById("optCanvas");
const octx = origCanvas.getContext("2d");
const pctx = optCanvas.getContext("2d");

const GATE_POOL = ["H", "X", "Z", "S", "CX"];

let original = [];
let optimized = [];

function randomGate(qubits) {
  const gate = GATE_POOL[Math.floor(Math.random() * GATE_POOL.length)];
  if (gate === "CX" && qubits > 1) {
    const control = Math.floor(Math.random() * qubits);
    let target = Math.floor(Math.random() * qubits);
    if (target === control) target = (target + 1) % qubits;
    return { type: gate, control, target };
  }
  return { type: gate, target: Math.floor(Math.random() * qubits) };
}

function generateCircuit() {
  const q = Number(qubitsInput.value);
  const d = Number(depthInput.value);
  original = [];

  for (let i = 0; i < d; i += 1) {
    const layer = [];
    const layerGates = 1 + Math.floor(Math.random() * Math.max(1, q / 2));
    for (let j = 0; j < layerGates; j += 1) {
      layer.push(randomGate(q));
    }
    original.push(layer);
  }

  optimized = JSON.parse(JSON.stringify(original));
  render();
}

function optimizeCircuit() {
  // Pass 1: cancel adjacent inverse/self-inverse single-qubit gates on same target.
  const collapsed = [];
  for (const layer of optimized) {
    const filtered = [];
    for (const gate of layer) {
      const prev = filtered[filtered.length - 1];
      const selfInverse = gate.type === "H" || gate.type === "X" || gate.type === "Z";
      if (
        prev &&
        selfInverse &&
        prev.type === gate.type &&
        prev.target === gate.target &&
        prev.control === gate.control
      ) {
        filtered.pop();
      } else {
        filtered.push(gate);
      }
    }
    if (filtered.length) collapsed.push(filtered);
  }

  // Pass 2: merge sparse layers when they touch disjoint qubits.
  const merged = [];
  for (const layer of collapsed) {
    const prev = merged[merged.length - 1];
    if (!prev) {
      merged.push(layer);
      continue;
    }

    const usedPrev = new Set();
    prev.forEach((g) => {
      usedPrev.add(g.target);
      if (g.control !== undefined) usedPrev.add(g.control);
    });

    let disjoint = true;
    for (const g of layer) {
      if (usedPrev.has(g.target) || (g.control !== undefined && usedPrev.has(g.control))) {
        disjoint = false;
        break;
      }
    }

    if (disjoint) {
      prev.push(...layer);
    } else {
      merged.push(layer);
    }
  }

  optimized = merged;
  render();
}

function estimateFidelity(circuit) {
  const noise = Number(noiseInput.value);
  const gates = circuit.reduce((sum, layer) => sum + layer.length, 0);
  return Math.exp(-noise * gates);
}

function drawCircuit(ctx, circuit) {
  const q = Number(qubitsInput.value);
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  const top = 30;
  const spacing = (h - 60) / Math.max(1, q - 1);

  ctx.strokeStyle = "rgba(200,215,255,0.32)";
  ctx.lineWidth = 1;
  for (let i = 0; i < q; i += 1) {
    const y = top + i * spacing;
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(w - 20, y);
    ctx.stroke();

    ctx.fillStyle = "#d8e3ff";
    ctx.font = "11px monospace";
    ctx.fillText(`q${i}`, 4, y + 4);
  }

  const depth = Math.max(1, circuit.length);
  const xStep = (w - 80) / depth;

  circuit.forEach((layer, li) => {
    const x = 40 + li * xStep;
    layer.forEach((g) => {
      if (g.type === "CX") {
        const y1 = top + g.control * spacing;
        const y2 = top + g.target * spacing;

        ctx.strokeStyle = "#ff8fb0";
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x, y2);
        ctx.stroke();

        ctx.fillStyle = "#ff8fb0";
        ctx.beginPath();
        ctx.arc(x, y1, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#ff8fb0";
        ctx.beginPath();
        ctx.arc(x, y2, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 8, y2);
        ctx.lineTo(x + 8, y2);
        ctx.moveTo(x, y2 - 8);
        ctx.lineTo(x, y2 + 8);
        ctx.stroke();
      } else {
        const y = top + g.target * spacing;
        ctx.fillStyle = "#93a8ff";
        ctx.fillRect(x - 10, y - 10, 20, 20);
        ctx.fillStyle = "#0c1530";
        ctx.font = "bold 11px monospace";
        ctx.fillText(g.type, x - 7, y + 4);
      }
    });
  });
}

function render() {
  const origGateCount = original.reduce((sum, layer) => sum + layer.length, 0);
  const optGateCount = optimized.reduce((sum, layer) => sum + layer.length, 0);

  const origDepth = original.length || 1;
  const optDepth = optimized.length || 1;

  const f0 = estimateFidelity(original);
  const f1 = estimateFidelity(optimized);

  origGates.textContent = String(origGateCount);
  optGates.textContent = String(optGateCount);
  depthReduction.textContent = `${(((origDepth - optDepth) / origDepth) * 100).toFixed(1)}%`;
  fidelityGain.textContent = `${((f1 - f0) * 100).toFixed(2)}%`;

  drawCircuit(octx, original);
  drawCircuit(pctx, optimized);
}

function syncLabels() {
  qubitsValue.textContent = qubitsInput.value;
  depthValue.textContent = depthInput.value;
  noiseValue.textContent = Number(noiseInput.value).toFixed(3);
}

[qubitsInput, depthInput, noiseInput].forEach((el) => {
  el.addEventListener("input", syncLabels);
});

generateBtn.addEventListener("click", generateCircuit);
optimizeBtn.addEventListener("click", optimizeCircuit);
resetBtn.addEventListener("click", () => {
  original = [];
  optimized = [];
  render();
});

syncLabels();
generateCircuit();
