import {
  state,
  canvas,
  render,
  updateCanvasSize,
  setStatus,
  measureTextLayout,
  AUTO_LAYOUT,
  fitTextToCanvas,
  findFreeTextPosition,
  reflowAllTexts
} from "./state.js?v=20261211-vertical-strip-layout-1";

import { handleFile } from "./file-validation.js?v=20261211-vertical-strip-layout-1";

import {
  createTemplate,
  openTemplateModal,
  closeTemplateModal,
  exportToJson,
  importFromJson
} from "./template.js?v=20261211-vertical-strip-layout-1";

import {
  addCustomFont,
  restoreCustomFonts
} from "./assets-library.js";

import { BUILTIN_STICKERS } from "./sticker-assets.js?v=20261209-face-emoji-stickers-1";

// ======================================
// 1. 기본 설정
// ======================================

const $ = id => document.getElementById(id);

function setupBrushPicker() {
  const picker = $("brushPicker");
  const select = $("brushType");
  const trigger = $("brushTypeTrigger");
  const menu = $("brushTypeMenu");
  const currentName = $("brushTypeCurrent");
  if (!picker || !select || !trigger || !menu || !currentName) return;

  const names = {
    normal: "일반 펜",
    highlighter: "형광펜",
    neon: "네온 펜",
    glitter: "✨ 글리터 펜"
  };

  const sync = value => {
    const selectedName = names[value] || names.normal;
    const selectedOption = menu.querySelector(`[data-brush-type="${value}"]`);
    const selectedPreview = selectedOption?.querySelector(".brush-preview");
    const triggerPreview = trigger.querySelector(".brush-preview");
    currentName.textContent = selectedName;
    if (selectedPreview && triggerPreview) {
      triggerPreview.className = selectedPreview.className;
      triggerPreview.innerHTML = selectedPreview.innerHTML;
    }
    menu.querySelectorAll("[data-brush-type]").forEach(option => {
      const selected = option.dataset.brushType === value;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-selected", String(selected));
    });
  };

  const close = ({restoreFocus = false} = {}) => {
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus();
  };

  trigger.addEventListener("click", () => {
    const open = menu.hidden;
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open) menu.querySelector('[aria-selected="true"]')?.focus();
  });

  menu.addEventListener("click", event => {
    const option = event.target.closest("[data-brush-type]");
    if (!option) return;
    select.value = option.dataset.brushType;
    select.dispatchEvent(new Event("change", {bubbles: true}));
    sync(select.value);
    close({restoreFocus: true});
  });

  menu.addEventListener("keydown", event => {
    const options = [...menu.querySelectorAll("[data-brush-type]")];
    const index = options.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      close({restoreFocus: true});
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      options[(index + step + options.length) % options.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      options[event.key === "Home" ? 0 : options.length - 1]?.focus();
    }
  });

  document.addEventListener("pointerdown", event => {
    if (!picker.contains(event.…20192 tokens truncated…: { x, y, fontSize } — 퍼센트 좌표와 최종 글자 크기
 */
export function findFreeTextPosition(textItem) {
  const canvasW = canvas.width;
  const canvasH = canvas.height;
  const margin = AUTO_LAYOUT.CANVAS_MARGIN;
  const gap = AUTO_LAYOUT.GAP;

  // 기존 텍스트들의 바운즈 수집
  const existingBounds = state.texts
    .filter(t => t.id !== textItem.id)
    .map(t => measureTextLayout(t).bounds);

  const originalSize = Math.max(
    12,
    Math.min(120, Number(textItem.fontSize) || 44)
  );

  let fontSize = originalSize;

  // ★ 공간이 부족하면 크기를 줄여가며 재시도
  for (
    let step = 0;
    step < AUTO_LAYOUT.MAX_SHRINK_STEPS &&
    fontSize >= AUTO_LAYOUT.MIN_FONT_SIZE;
    step++
  ) {
    const layout = measureTextLayout(
      { ...textItem, fontSize, x: 50, y: 50 },
      canvasW - margin * 2
    );

    const w = layout.bounds.width;
    const h = layout.bounds.height;

    // 위에서 아래로, 왼쪽에서 오른쪽으로 스캔
    const startY = margin + h / 2;

    for (
      let cy = startY;
      cy <= canvasH - margin - h / 2 + 0.5;
      cy += h + gap
    ) {
      for (
        let cx = margin + w / 2;
        cx <= canvasW - margin - w / 2 + 0.5;
        cx += w + gap
      ) {
        const candidate = {
          left: cx - w / 2,
          right: cx + w / 2,
          top: cy - h / 2,
          bottom: cy + h / 2
        };

        const overlaps = existingBounds.some(b =>
          !(
            candidate.right + gap < b.left ||
            candidate.left - gap > b.right ||
            candidate.bottom + gap < b.top ||
            candidate.top - gap > b.bottom
          )
        );

        if (!overlaps) {
          return {
            x: (cx / canvasW) * 100,
            y: (cy / canvasH) * 100,
            fontSize
          };
        }
      }
    }

    // 공간을 못 찾으면 글자 크기 축소 후 재시도
    fontSize = Math.max(
      AUTO_LAYOUT.MIN_FONT_SIZE,
      Math.floor(fontSize * 0.9)
    );
  }

  // ★ 최후: 중앙에 배치 (겹침 허용)
  return {
    x: 50,
    y: 50,
    fontSize: AUTO_LAYOUT.MIN_FONT_SIZE
  };
}

/**
 * 화면비 변경, 템플릿 불러오기 등으로 캔버스 크기가 바뀌었을 때
 * 모든 텍스트를 캔버스 안으로 재배치하고 필요 시 축소합니다.
 *
 * 옵션:
 * - shrink: 글자 크기 자동 축소 허용 (기본 true)
 * - reposition: 겹침 방지 재배치 허용 (기본 false)
 */
export function reflowAllTexts({
  shrink = true,
  reposition = false
} = {}) {
  if (!state.texts.length) return;

  const canvasH = canvas.height;
  const margin = AUTO_LAYOUT.CANVAS_MARGIN;

  for (const text of state.texts) {
    if (shrink) {
      const { fontSize } = fitTextToCanvas(text);
      text.fontSize = fontSize;
    }

    // 캔버스 밖으로 나간 텍스트를 안으로 clamp
    const layout = measureTextLayout(text);

    if (layout.bounds.top < margin) {
      const dy =
        (margin - layout.bounds.top) / canvasH * 100;
      text.y = Math.min(100, text.y + dy);
    } else if (layout.bounds.bottom > canvasH - margin) {
      const dy =
        (layout.bounds.bottom - (canvasH - margin)) /
        canvasH * 100;
      text.y = Math.max(0, text.y - dy);
    }
  }

  if (reposition) {
    // 겹침 제거는 선택적 (사용자가 수동 배치한 걸 덮어쓸 수 있음)
    // 필요 시 구현
  }
}

// ======================================
// 8. 배경 그리기
// ======================================

function drawBackground() {
  const splitFrameActive = isSplitLayout(state.splitLayout) &&
    state.frameType && state.frameType !== "none";
  ctx.fillStyle = splitFrameActive
    ? (state.frameColor || "#f472b6")
    : state.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

// ======================================
// 9. 이미지 그리기
// ======================================

function getSplitGeometry(index) {
  const width = canvas.width;
  const height = canvas.height;
  const { cols, rows } = getSplitGridDimensions(state.splitLayout);
  const framed = state.frameType && state.frameType !== "none";
  const unit = Math.min(width, height);
  const frameLine = unit * Math.max(1, Math.min(30, state.frameWidth || 8)) / 1000;
  const insetX = !framed ? 0 : state.frameType === "solid" ? frameLine * 3 : width * 0.035;
  const insetY = !framed ? 0 : state.frameType === "solid" ? frameLine * 3 : width * 0.035;
  const gapX = !framed ? 10 : state.frameType === "solid" ? frameLine : width * 0.035;
  const gapY = gapX;
  const cellWidth = (width - insetX * 2 - gapX * (cols - 1)) / cols;
  const cellHeight = (height - insetY * 2 - gapY * (rows - 1)) / rows;
  const row = Math.floor(index / cols);
  const col = index % cols;
  return {
    x: insetX + col * (cellWidth + gapX),
    y: insetY + row * (cellHeight + gapY),
    width: cellWidth,
    height: cellHeight
  };
}

function getImageDisplayGeometry(image, target, splitSlot = null) {
  if (!image) return null;
  const baseWidth = splitSlot?.width ?? canvas.width;
  const baseHeight = splitSlot?.height ?? canvas.height;
  const fitBase = splitSlot
    ? Math.max(baseWidth / image.naturalWidth, baseHeight / image.naturalHeight)
    : (state.imageFit === "contain"
        ? Math.min(baseWidth / image.naturalWidth, baseHeight / image.naturalHeight)
        : Math.max(baseWidth / image.naturalWidth, baseHeight / image.naturalHeight));
  const fit = fitBase * (target.scale ?? state.imageScale ?? 1);
  const width = image.naturalWidth * fit * (target.scaleX ?? 1);
  const height = image.naturalHeight * fit * (target.scaleY ?? 1);
  const centerX = splitSlot
    ? splitSlot.x + splitSlot.width * (target.x ?? 50) / 100
    : canvas.width * state.imageX / 100;
  const centerY = splitSlot
    ? splitSlot.y + splitSlot.height * (target.y ?? 50) / 100
    : canvas.height * state.imageY / 100;
  return { centerX, centerY, width, height, rotation: target.rotation || 0 };
}

function drawImage() {
  const width = canvas.width;
  const height = canvas.height;

  if (isSplitLayout(state.splitLayout)) {
    const slotCount = getSplitSlotCount(state.splitLayout);
    for (let index = 0; index < slotCount; index++) {
      const img = state.splitImages[index];
      const slot = getSplitGeometry(index);
      if (state.frameType && state.frameType !== "none") {
        ctx.fillStyle = "#fff";
        ctx.fillRect(slot.x, slot.y, slot.width, slot.height);
      }
      if (!img) continue;
      const transform = state.splitImageTransforms?.[index] || { x: 50, y: 50, scale: 1 };
      const rect = getImageDisplayGeometry(img, transform, slot);

      ctx.save();
      ctx.beginPath();
      ctx.rect(slot.x, slot.y, slot.width, slot.height);
      ctx.clip();
      ctx.translate(rect.centerX, rect.centerY);
      ctx.rotate(rect.rotation * Math.PI / 180);
      ctx.drawImage(img, -rect.width / 2, -rect.height / 2, rect.width, rect.height);
      ctx.restore();
    }
    return;
  }

  if (!state.image) return;
  const rect = getImageDisplayGeometry(state.image, {
    scale: state.imageScale,
    scaleX: state.imageScaleX,
    scaleY: state.imageScaleY,
    rotation: state.imageRotation
  });

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.translate(rect.centerX, rect.centerY);
  ctx.rotate(rect.rotation * Math.PI / 180);
  ctx.drawImage(state.image, -rect.width / 2, -rect.height / 2, rect.width, rect.height);
  ctx.restore();
}

function drawImageSelectionControls() {
  if (!state.imageEditing) return;

  let rect = null;
  let slot = null;
  if (isSplitLayout(state.splitLayout)) {
    const index = state.selectedSplitImageIndex;
    if (index === null || index === undefined || !state.splitImages[index]) return;
    slot = getSplitGeometry(index);
    rect = getImageDisplayGeometry(
      state.splitImages[index],
      state.splitImageTransforms[index],
      slot
    );
  } else {
    if (!state.imageSelected || !state.image) return;
    rect = getImageDisplayGeometry(state.image, {
      scaleX: state.imageScaleX,
      scaleY: state.imageScaleY,
      rotation: state.imageRotation
    });
  }

  const handleOffset = Math.max(26, Math.min(42, Math.min(rect.width, rect.height) * 0.14));
  const handleRadius = Math.max(7, Math.min(11, canvas.width / 110));
  const corners = [
    [-rect.width / 2, -rect.height / 2],
    [rect.width / 2, -rect.height / 2],
    [rect.width / 2, rect.height / 2],
    [-rect.width / 2, rect.height / 2]
  ];
  const edgeHandles = [
    [-rect.width / 2, 0],
    [rect.width / 2, 0],
    [0, -rect.height / 2],
    [0, rect.height / 2]
  ];
  const angle = rect.rotation * Math.PI / 180;
  const region = slot || { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const clampHandle = ([x, y]) => [
    Math.max(region.x + handleRadius, Math.min(region.x + region.width - handleRadius, x)),
    Math.max(region.y + handleRadius, Math.min(region.y + region.height - handleRadius, y))
  ];
  const toWorld = (x, y) => [
    rect.centerX + x * Math.cos(angle) - y * Math.sin(angle),
    rect.centerY + x * Math.sin(angle) + y * Math.cos(angle)
  ];
  const cornerPoints = corners.map(([x, y]) => clampHandle(toWorld(x, y)));
  const edgePoints = edgeHandles.map(([x, y]) => clampHandle(toWorld(x, y)));
  const rotationAnchor = clampHandle(toWorld(0, -rect.height / 2));
  let rotationHandle = clampHandle(toWorld(0, -rect.height / 2 - handleOffset));
  const interactionThreshold = Math.max(18, canvas.width * 0.018);
  if (Math.min(...edgePoints.map(point => Math.hypot(rotationHandle[0] - point[0], rotationHandle[1] - point[1]))) < interactionThreshold * 2) {
    rotationHandle = clampHandle([rect.centerX, region.y + handleRadius + interactionThreshold * 2]);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(region.x, region.y, region.width, region.height);
  ctx.clip();
  ctx.translate(rect.centerX, rect.centerY);
  ctx.rotate(angle);
  ctx.strokeStyle = "#1681ff";
  ctx.lineWidth = Math.max(2, canvas.width / 500);
  ctx.setLineDash([8, 5]);
  ctx.strokeRect(-rect.width / 2, -rect.height / 2, rect.width, rect.height);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "#1681ff";
  ctx.lineWidth = Math.max(2, canvas.width / 500);
  ctx.beginPath();
  ctx.moveTo(rotationAnchor[0], rotationAnchor[1]);
  ctx.lineTo(rotationHandle[0], rotationHandle[1]);
  ctx.stroke();

  for (const [x, y] of [...cornerPoints, ...edgePoints]) {
    ctx.beginPath();
    ctx.arc(x, y, handleRadius, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#1681ff";
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(rotationHandle[0], rotationHandle[1], handleRadius + 1, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#1681ff";
  ctx.stroke();
  ctx.restore();
}

// ======================================
// 10. 그림 렌더링
// ======================================

function glitterRandom(seed) {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

function getShapePathPoints(stroke) {
  const source = stroke.points || [];
  if (!stroke.shape || source.length === 0) return source;

  const xs = source.map(point => point.x * canvas.width / 100);
  const ys = source.map(point => point.y * canvas.height / 100);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const toPercent = (x, y) => ({ x: x / canvas.width * 100, y: y / canvas.height * 100 });

  if (stroke.shape.type === "line") return [source[0], source[source.length - 1]];
  if (stroke.shape.type === "rectangle") {
    return [
      toPercent(left, top),
      toPercent(right, top),
      toPercent(right, bottom),
      toPercent(left, bottom),
      toPercent(left, top)
    ];
  }
  if (stroke.shape.type === "triangle") {
    return [
      toPercent((left + right) / 2, top),
      toPercent(right, bottom),
      toPercent(left, bottom),
      toPercent((left + right) / 2, top)
    ];
  }
  if (stroke.shape.type === "ellipse") {
    return Array.from({ length: 49 }, (_, index) => {
      const angle = index / 48 * Math.PI * 2;
      return toPercent(
        (left + right) / 2 + (right - left) / 2 * Math.cos(angle),
        (top + bottom) / 2 + (bottom - top) / 2 * Math.sin(angle)
      );
    });
  }
  return source;
}

function drawGlitterStroke(stroke) {
  const points = getShapePathPoints(stroke);
  if (points.length === 0) return;

  const width = canvas.width;
  const height = canvas.height;
  const size = Math.max(2, Number(stroke.size) || 6);
  const pixelPoints = points.map(point => ({
    x: point.x * width / 100,
    y: point.y * height / 100
  }));

  const bounds = pixelPoints.reduce((box, point) => ({
    left: Math.min(box.left, point.x),
    right: Math.max(box.right, point.x),
    top: Math.min(box.top, point.y),
    bottom: Math.max(box.bottom, point.y)
  }), {
    left: Infinity,
    right: -Infinity,
    top: Infinity,
    bottom: -Infinity
  });

  const gradientStops = Array.isArray(stroke.gradientStops) && stroke.gradientStops.length >= 2
    ? stroke.gradientStops.slice().sort((a, b) => a.position - b.position)
    : [{position: 0, color: stroke.color}, {position: 100, color: stroke.colorEnd}];
  const gradientEnabled = Boolean(stroke.gradient && gradientStops.length >= 2);
  const angle = (Number(stroke.gradientAngle) || 0) * Math.PI / 180;
  const axisX = Math.cos(angle);
  const axisY = Math.sin(angle);
  const corners = [
    [bounds.left, bounds.top],
    [bounds.right, bounds.top],
    [bounds.left, bounds.bottom],
    [bounds.right, bounds.bottom]
  ];
  const projections = corners.map(([x, y]) => x * axisX + y * axisY);
  const projectionMin = Math.min(...projections);
  const projectionRange = Math.max(1, Math.max(...projections) - projectionMin);

  const parseHex = color => {
    let hex = String(color || "#000000").replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(char => char + char).join("");
    return [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16) || 0);
  };
  const colorAt = (x, y) => {
    if (!gradientEnabled) return null;
    const amount = Math.max(0, Math.min(
      1,
      (x * axisX + y * axisY - projectionMin) / projectionRange
    )) * 100;
    let left = gradientStops[0];
    let right = gradientStops[gradientStops.length - 1];
    for (let index = 0; index < gradientStops.length - 1; index += 1) {
      if (amount <= gradientStops[index + 1].position) {
        left = gradientStops[index];
        right = gradientStops[index + 1];
        break;
      }
    }
    const range = Math.max(0.01, right.position - left.position);
    const ratio = Math.max(0, Math.min(1, (amount - left.position) / range));
    const leftRgb = parseHex(left.color);
    const rightRgb = parseHex(right.color);
    const rgb = leftRgb.map((value, index) =>
      Math.round(value + (rightRgb[index] - value) * ratio)
    );
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  };

  const centerX = (bounds.left + bounds.right) / 2;
  const centerY = (bounds.top + bounds.bottom) / 2;
  const radius = Math.max(
    1,
    Math.hypot(bounds.right - bounds.left, bounds.bottom - bounds.top) / 2
  );
  const offsetX = axisX * radius;
  const offsetY = axisY * radius;
  let glitterGradient = null;
  if (gradientEnabled) {
    glitterGradient = ctx.createLinearGradient(
      centerX - offsetX,
      centerY - offsetY,
      centerX + offsetX,
      centerY + offsetY
    );
    gradientStops.forEach(stop => glitterGradient.addColorStop(
      Math.max(0, Math.min(1, stop.position / 100)),
      stop.color
    ));
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = glitterGradient || stroke.color;
  ctx.lineWidth = size * 0.65;
  ctx.shadowColor = stroke.color;
  ctx.shadowBlur = size * 2;
  ctx.beginPath();

  pixelPoints.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });

  if (pixelPoints.length === 1) {
    const point = pixelPoints[0];
    ctx.lineTo(point.x + 0.01, point.y + 0.01);
  }

  ctx.stroke();
  ctx.shadowBlur = 0;

  const drawSparkle = (x, y, sparkleRadius, seed) => {
    const spreadAngle = glitterRandom(seed + 1) * Math.PI * 2;
    const distance = glitterRandom(seed + 2) * size * 2;
    const sx = x + Math.cos(spreadAngle) * distance;
    const sy = y + Math.sin(spreadAngle) * distance;

    ctx.fillStyle = gradientEnabled
      ? colorAt(sx, sy)
      : glitterRandom(seed + 3) > 0.5 ? "#ffffff" : "#fff5b8";

    ctx.beginPath();
    ctx.arc(sx, sy, sparkleRadius, 0, Math.PI * 2);
    ctx.fill();

    if (glitterRandom(seed + 4) > 0.72) {
      const length = sparkleRadius * 3;

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, sparkleRadius * 0.45);
      ctx.beginPath();
      ctx.moveTo(sx - length, sy);
      ctx.lineTo(sx + length, sy);
      ctx.moveTo(sx, sy - length);
      ctx.lineTo(sx, sy + length);
      ctx.stroke();
    }
  };

  let previous = null;
  let travelled = 0;
  const spacing = Math.max(4, size * 0.7);
  let particleIndex = 0;

  for (const current of pixelPoints) {
    if (!previous) {
      previous = current;
      drawSparkle(
        current.x,
        current.y,
        Math.max(1.5, size * 0.18),
        particleIndex++
      );
      continue;
    }

    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) continue;

    let distance = spacing - travelled;
    while (distance <= length) {
      const ratio = distance / length;
      const x = previous.x + dx * ratio;
      const y = previous.y + dy * ratio;
      const sparkleRadius =
        Math.max(1.5, size * 0.18) *
        (0.6 + glitterRandom(particleIndex + 10));

      drawSparkle(x, y, sparkleRadius, particleIndex * 7 + 3);
      particleIndex++;
      distance += spacing;
    }

    travelled = (travelled + length) % spacing;
    previous = current;
  }

  ctx.restore();
}
function drawStrokes() {
  for (const stroke of state.drawings) {
    if (!stroke.points || stroke.points.length === 0) continue;

    if (stroke.type === "glitter") {
      drawGlitterStroke(stroke);
      continue;
    }

    ctx.save();
    ctx.beginPath();

    if (stroke.shape) {
      const xs = stroke.points.map(point => point.x * canvas.width / 100);
      const ys = stroke.points.map(point => point.y * canvas.height / 100);
      const left = Math.min(...xs);
      const right = Math.max(...xs);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      const width = right - left;
      const height = bottom - top;

      if (stroke.shape.type === "line") {
        const first = stroke.points[0];
        const last = stroke.points[stroke.points.length - 1];
        ctx.moveTo(first.x * canvas.width / 100, first.y * canvas.height / 100);
        ctx.lineTo(last.x * canvas.width / 100, last.y * canvas.height / 100);
      } else if (stroke.shape.type === "rectangle") {
        ctx.rect(left, top, width, height);
      } else if (stroke.shape.type === "ellipse") {
        ctx.ellipse(left + width / 2, top + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
      } else if (stroke.shape.type === "triangle") {
        ctx.moveTo(left + width / 2, top);
        ctx.lineTo(right, bottom);
        ctx.lineTo(left, bottom);
        ctx.closePath();
      }
    } else {
      stroke.points.forEach((point, index) => {
        const x = point.x * canvas.width / 100;
        const y = point.y * canvas.height / 100;

        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });

      if (stroke.points.length === 1) {
        const p = stroke.points[0];
        ctx.lineTo(
          p.x * canvas.width / 100 + 0.01,
          p.y * canvas.height / 100 + 0.01
        );
      }
    }

    ctx.lineWidth = stroke.size;

    let strokeStyle = stroke.color;
    if (stroke.gradient && (Array.isArray(stroke.gradientStops) ? stroke.gradientStops.length >= 2 : stroke.colorEnd)) {
      const points = stroke.points.map(point => ({
        x: point.x * canvas.width / 100,
        y: point.y * canvas.height / 100
      }));
      const bounds = points.reduce((box, point) => ({
        left: Math.min(box.left, point.x),
        right: Math.max(box.right, point.x),
        top: Math.min(box.top, point.y),
        bottom: Math.max(box.bottom, point.y)
      }), {
        left: Infinity,
        right: -Infinity,
        top: Infinity,
        bottom: -Infinity
      });
      const centerX = (bounds.left + bounds.right) / 2;
      const centerY = (bounds.top + bounds.bottom) / 2;
      const radius = Math.max(
        1,
        Math.hypot(bounds.right - bounds.left, bounds.bottom - bounds.top) / 2
      );
      const angle = (Number(stroke.gradientAngle) || 0) * Math.PI / 180;
      const offsetX = Math.cos(angle) * radius;
      const offsetY = Math.sin(angle) * radius;
      const gradient = ctx.createLinearGradient(
        centerX - offsetX,
        centerY - offsetY,
        centerX + offsetX,
        centerY + offsetY
      );
      const stops = Array.isArray(stroke.gradientStops) && stroke.gradientStops.length >= 2
        ? stroke.gradientStops.slice().sort((a, b) => a.position - b.position)
        : [{position: 0, color: stroke.color}, {position: 100, color: stroke.colorEnd}];
      stops.forEach(stop => gradient.addColorStop(
        Math.max(0, Math.min(1, stop.position / 100)),
        stop.color
      ));
      strokeStyle = gradient;
    }

    ctx.strokeStyle = strokeStyle;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (stroke.type === "highlighter") {
      ctx.globalAlpha = 0.4;
    }

    if (stroke.type === "neon") {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = stroke.size * 2;
    }

    ctx.stroke();
    ctx.restore();
  }
}

// ======================================
// 11. 텍스트 렌더링
// 실제 측정된 텍스트 레이아웃 사용
// ======================================

function drawTexts() {
  for (const text of state.texts) {
    if (state.inlineEditingTextId === text.id) continue;

    ctx.save();

    // 텍스트 크기와 줄바꿈 정보를 한 번에 계산
    const layout = measureTextLayout(text);

    const fontFamily = text.fontFamily || "sans-serif";
    const fontWeight = text.bold ? "bold" : "normal";

    // 측정 함수와 동일한 글꼴 설정
    ctx.font =
      `${fontWeight} ${layout.fontSize}px ${fontFamily}`;

    ctx.fillStyle = text.color || "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // 글자 외곽선
    ctx.strokeStyle = "#0008";
    ctx.lineWidth = 3;

    // 텍스트의 중심 위치
    const centerX = layout.centerX;

    // ★ lineMetrics의 y를 그대로 사용 (측정=렌더링 일치)
    layout.lines.forEach((line, index) => {
      const y = layout.lineMetrics[index]
        ? layout.lineMetrics[index].y
        : layout.centerY;

      ctx.strokeText(line, centerX, y);
      ctx.fillText(line, centerX, y);
    });

    ctx.restore();
  }
}

// ======================================
// 12. 스티커 렌더링
// ======================================

const stickerImageCache = new Map();

function getStickerImage(src) {
  if (!src) return null;

  if (stickerImageCache.has(src)) {
    return stickerImageCache.get(src);
  }

  const img = new Image();

  img.onload = () => {
    render();
  };

  img.onerror = () => {
    console.error("스티커 이미지 로드 실패:", src);
  };

  stickerImageCache.set(src, img);
  img.src = src;

  return img;
}

function drawStickers() {
  for (const sticker of state.stickers) {
    if (!sticker) continue;

    ctx.save();

    const x = (Number(sticker.x) || 0) * canvas.width / 100;
    const y = (Number(sticker.y) || 0) * canvas.height / 100;
    const size = Number(sticker.size) || 120;

    ctx.translate(x, y);

    const rotation =
      (Number(sticker.rotation) || 0) * Math.PI / 180;

    ctx.rotate(rotation);

    if (
      sticker.kind === "image" ||
      sticker.type === "custom" ||
      sticker.type === "image"
    ) {
      const img = getStickerImage(sticker.src);

      if (img && img.complete && img.naturalWidth > 0) {
        const ratio = Math.min(
          size / img.naturalWidth,
          size / img.naturalHeight
        );

        const width = img.naturalWidth * ratio;
        const height = img.naturalHeight * ratio;

        ctx.drawImage(
          img,
          -width / 2,
          -height / 2,
          width,
          height
        );
      }
    } else if (
      sticker.kind === "speech" ||
      sticker.type === "speech"
    ) {
      const message = sticker.text || sticker.emoji || "💬";

      ctx.font = `bold ${size * 0.2}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const textWidth = ctx.measureText(message).width;
      const padding = size * 0.2;
      const boxWidth = textWidth + padding * 2;
      const boxHeight = Math.max(size * 0.65, size * 0.5);
      const shape = sticker.speechShape || "rounded";
      const fill = sticker.speechFill || sticker.color || "white";

      ctx.beginPath();
      if (shape === "circle") {
        const radius = Math.max(boxWidth, boxHeight) / 2;
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
      } else {
        ctx.roundRect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight, size * 0.15);
      }

      if (fill !== "none") {
        ctx.fillStyle = fill === "white" ? "#ffffff" : fill;
        ctx.fill();
      }
      if (sticker.speechOutline === true) {
        ctx.strokeStyle = sticker.speechOutlineColor || "#111827";
        ctx.lineWidth = Math.max(2, size * 0.025);
        ctx.stroke();
      }

      ctx.fillStyle = sticker.textColor || "#333333";
      ctx.fillText(message, 0, 0);
    } else {
      ctx.font =
        `${size}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sticker.emoji || "⭐", 0, 0);
    }

    ctx.restore();
  }
}

// ======================================
// 13. 사진 프레임 그리기
// ======================================

function drawFrameContent() {
  const type = state.frameType;
  if (!type || type === "none") return;

  const w = canvas.width;
  const h = canvas.height;
  const unit = Math.min(w, h);
  const margin = unit * 0.035;

  ctx.save();

  if (type === "solid") {
    const lineWidth = unit * Math.max(1, Math.min(30, state.frameWidth || 8)) / 1000;
    ctx.strokeStyle = state.frameColor || "#f472b6";
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(
      lineWidth / 2,
      lineWidth / 2,
      w - lineWidth,
      h - lineWidth
    );
  } else if (type === "heart") {
    ctx.strokeStyle = state.frameColor || "#ff7eb6";
    ctx.lineWidth = unit * 0.025;
    ctx.strokeRect(
      margin,
      margin,
      w - margin * 2,
      h - margin * 2
    );

    ctx.font = `${unit * 0.055}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const hearts = ["💗", "💕", "💖", "💗"];

    for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) * w / 8;
      ctx.fillText(hearts[i % hearts.length], x, margin);
      ctx.fillText(hearts[i % hearts.length], x, h - margin);
    }
  } else if (type === "sparkle") {
    ctx.strokeStyle = state.frameColor || "#ffe58f";
    ctx.lineWidth = unit * 0.018;
    ctx.shadowColor = state.frameColor || "#fff1a8";
    ctx.shadowBlur = unit * 0.025;

    ctx.strokeRect(
      margin,
      margin,
      w - margin * 2,
      h - margin * 2
    );

    ctx.shadowBlur = 0;
    ctx.font = `${unit * 0.055}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < 9; i++) {
      const x = i * w / 8;
      ctx.fillText("✨", x, margin);
      ctx.fillText("✨", x, h - margin);
    }
  } else if (type === "lace") {
    ctx.strokeStyle = state.frameColor || "#ffb6d5";
    ctx.lineWidth = unit * 0.035;

    ctx.strokeRect(
      margin,
      margin,
      w - margin * 2,
      h - margin * 2
    );

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = unit * 0.008;
    ctx.setLineDash([unit * 0.012, unit * 0.012]);

    ctx.strokeRect(
      margin,
      margin,
      w - margin * 2,
      h - margin * 2
    );

    ctx.setLineDash([]);
    ctx.font = `${unit * 0.07}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText("🎀", margin, margin);
    ctx.fillText("🎀", w - margin, margin);
    ctx.fillText("🎀", margin, h - margin);
    ctx.fillText("🎀", w - margin, h - margin);
  } else if (type === "polaroid") {
    const side = unit * 0.06;
    const bottom = unit * 0.16;

    ctx.fillStyle = state.frameColor || "#ffffff";
    ctx.fillRect(0, 0, side, h);
    ctx.fillRect(w - side, 0, side, h);
    ctx.fillRect(0, 0, w, side);
    ctx.fillRect(0, h - bottom, w, bottom);

    ctx.fillStyle = "#777777";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `italic ${unit * 0.035}px cursive`;

    ctx.fillText(
      "my lovely moment ♡",
      w / 2,
      h - bottom / 2
    );
  } else if (type === "y2k") {
    ctx.strokeStyle = state.frameColor || "#d8a8ff";
    ctx.lineWidth = unit * 0.045;

    ctx.strokeRect(
      margin,
      margin,
      w - margin * 2,
      h - margin * 2
    );

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${unit * 0.06}px sans-serif`;

    ctx.fillText("💿", margin, margin);
    ctx.fillText("⭐", w - margin, margin);
    ctx.fillText("💖", margin, h - margin);
    ctx.fillText("🦋", w - margin, h - margin);
  }

  ctx.restore();
}

function drawLaceBow(x, y, size, color, lineWidth) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - size * 0.2, y - size * 0.58, x - size * 0.95, y - size * 0.52, x - size * 0.75, y - size * 0.08);
  ctx.bezierCurveTo(x - size * 0.56, y + size * 0.35, x - size * 0.18, y + size * 0.12, x, y);
  ctx.bezierCurveTo(x + size * 0.2, y - size * 0.58, x + size * 0.95, y - size * 0.52, x + size * 0.75, y - size * 0.08);
  ctx.bezierCurveTo(x + size * 0.56, y + size * 0.35, x + size * 0.18, y + size * 0.12, x, y);
  ctx.moveTo(x - size * 0.08, y + size * 0.05);
  ctx.quadraticCurveTo(x - size * 0.52, y + size * 0.88, x - size * 0.72, y + size * 0.66);
  ctx.moveTo(x + size * 0.08, y + size * 0.05);
  ctx.quadraticCurveTo(x + size * 0.52, y + size * 0.88, x + size * 0.72, y + size * 0.66);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.13, size * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSplitFrameGrid() {
  const width = canvas.width;
  const height = canvas.height;
  const { cols, rows } = getSplitGridDimensions(state.splitLayout);
  const unit = Math.min(width, height);
  const rail = width * 0.035;
  const frameStyles = {
    heart: ["💗", "💕", "💖", "💗"],
    sparkle: ["☁️", "✨", "✦", "✨"],
    lace: [],
    polaroid: ["♡", "📸", "♡"],
    y2k: ["💿", "⭐", "💖", "🦋"]
  };
  const marks = frameStyles[state.frameType] || frameStyles.lace;
  const xRails = [rail / 2];
  const yRails = [rail / 2];
  const cellWidth = (width - rail * 2 - rail * (cols - 1)) / cols;
  const cellHeight = (height - rail * 2 - rail * (rows - 1)) / rows;

  for (let col = 1; col < cols; col++) {
    xRails.push(rail + col * cellWidth + (col - 0.5) * rail);
  }
  xRails.push(width - rail / 2);
  for (let row = 1; row < rows; row++) {
    yRails.push(rail + row * cellHeight + (row - 0.5) * rail);
  }
  yRails.push(height - rail / 2);

  ctx.save();
  const markSize = Math.max(12, rail * 0.8);
  const step = Math.max(markSize * 1.8, unit * 0.16);
  const drawMark = (x, y, index) => {
    if (state.frameType === "lace") {
      drawLaceBow(x, y, rail * 1.5, "#ffffff", Math.max(2, rail * 0.09));
      return;
    }
    ctx.save();
    ctx.font = `${markSize}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(marks[index % marks.length], x, y);
    ctx.restore();
  };

  if (state.frameType === "lace") {
    yRails.forEach(y => xRails.forEach((x, index) => drawMark(x, y, index)));
    ctx.fillStyle = "rgba(255,255,255,.8)";
    const beadStep = Math.max(12, unit * 0.045);
    for (let x = beadStep / 2; x < width; x += beadStep) {
      yRails.forEach(y => {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.5, rail * 0.045), 0, Math.PI * 2);
        ctx.fill();
      });
    }
  } else {
    let index = 0;
    yRails.forEach(y => {
      for (let x = step / 2; x < width; x += step) drawMark(x, y, index++);
    });
    xRails.forEach(x => {
      for (let y = step / 2; y < height; y += step) drawMark(x, y, index++);
    });
  }
  ctx.restore();
}

function drawFrame() {
  if (!state.frameType || state.frameType === "none") return;
  if (!isSplitLayout(state.splitLayout)) {
    drawFrameContent();
    return;
  }
  if (state.frameType !== "solid") {
    drawSplitFrameGrid();
    return;
  }
}

// ======================================
// 14. 전체 렌더링
// ======================================

export function render(options = {}) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawBackground();
  drawImage();
  drawStrokes();
  drawStickers();
  drawTexts();
  drawFrame();
  if (options.showControls !== false) drawImageSelectionControls();
}
