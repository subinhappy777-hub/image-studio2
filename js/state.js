// ======================================
// 1. 편집 상태
// ======================================

export const state = {
  image: null,
  imageFit: "cover",
  imageRotation: 0,
  imageSelected: false,
  imageEditing: false,
  selectedSplitImageIndex: null,
  aspectRatio: "1:1",
  zoomLevel: 1,
  canvasWidthScale: 1,
  canvasHeightScale: 1,

  frameType: "none",
  frameColor: "#f472b6",
  frameWidth: 8,

  texts: [],
  drawings: [],
  stickers: [],

  selectedTextId: null,
  selectedStickerId: null,
  inlineEditingTextId: null,

  imageScale: 1,
  imageScaleX: 1,
  imageScaleY: 1,
  imageX: 50,
  imageY: 50,

  background: "#222b42",

  splitLayout: 1,
  splitImages: Array(9).fill(null),
  splitImageTransforms: Array.from({ length: 9 }, () => ({ x: 50, y: 50, scale: 1, scaleX: 1, scaleY: 1, rotation: 0 }))
};

function isSplitLayout(layout) {
  return [2, 4, 6, 9, 12, 13, 14].includes(layout);
}

function getSplitSlotCount(layout) {
  return [12, 13, 14].includes(layout) ? layout - 10 : isSplitLayout(layout) ? layout : 0;
}

function getSplitGridDimensions(layout) {
  if ([12, 13, 14].includes(layout)) return { cols: 1, rows: layout - 10 };
  if (layout === 2) return { cols: 2, rows: 1 };
  if (layout === 4) return { cols: 2, rows: 2 };
  if (layout === 6) return { cols: 3, rows: 2 };
  if (layout === 9) return { cols: 3, rows: 3 };
  return { cols: 1, rows: 1 };
}

// ======================================
// 2. 이미지 제한
// ======================================

export const LIMITS = {
  MAX_BYTES: 10 * 1024 * 1024,
  MAX_SIDE: 8000,
  MAX_PIXELS: 32000000
};

// ======================================
// 2-1. 자동 배치 설정 (2차 작업)
// ======================================

export const AUTO_LAYOUT = {
  CANVAS_MARGIN: 24,        // 캔버스 가장자리 여백(px)
  MIN_FONT_SIZE: 12,        // 자동 축소 하한
  MAX_SHRINK_STEPS: 24,     // 최대 축소 시도 횟수
  LINE_HEIGHT_RATIO: 1.25,  // 줄 간격 비율
  GAP: 8                    // 텍스트 간 최소 간격(px)
};

// ======================================
// 3. 캔버스
// ======================================

export const canvas = document.getElementById("canvas");
export const ctx = canvas.getContext("2d");

// ======================================
// 4. 상태 메시지
// ======================================

export function setStatus(message, error = false) {
  const element = document.getElementById("status");
  element.textContent = message;
  element.classList.toggle("error", error);
}

// ======================================
// 5. 화면비에 따른 크기
// ======================================

export const CANVAS_SIZES = {
  "1:1": [1080, 1080],
  "4:5": [1080, 1350],
  "16:9": [1920, 1080]
};

// ======================================
// 6. 캔버스 크기 변경
// ======================================

export function updateCanvasSize() {
  const [width, height] =
    CANVAS_SIZES[state.aspectRatio] || CANVAS_SIZES["1:1"];

  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const stage = document.querySelector(".canvas-stage");

  const availableWidth = Math.max(120, stage.clientWidth - 32);
  const stageHeight = stage.clientHeight || Math.min(510, window.innerHeight * 0.58);
  const availableHeight = Math.max(120, stageHeight - 32);

  const scale = Math.min(availableWidth / width, availableHeight / height) * state.zoomLevel;

  const displayWidth = Math.max(1, Math.round(width * scale * state.canvasWidthScale));
  const displayHeight = Math.max(1, Math.round(height * scale * state.canvasHeightScale));

  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;

  const container = document.getElementById("canvasContainer");
  container.style.width = `${displayWidth}px`;
  container.style.height = `${displayHeight}px`;

  document.getElementById("zoomLabel").textContent =
    `${Math.round(state.zoomLevel * 100)}%`;
  const widthSlider = document.getElementById("canvasWidthSlider");
  const heightSlider = document.getElementById("canvasHeightSlider");
  const widthPercent = Math.round(state.canvasWidthScale * 100);
  const heightPercent = Math.round(state.canvasHeightScale * 100);
  if (widthSlider) widthSlider.value = String(widthPercent);
  if (heightSlider) heightSlider.value = String(heightPercent);
  const widthValue = document.getElementById("canvasWidthValue");
  const heightValue = document.getElementById("canvasHeightValue");
  if (widthValue && document.activeElement !== widthValue) widthValue.value = String(widthPercent);
  if (heightValue && document.activeElement !== heightValue) heightValue.value = String(heightPercent);

  render();
}

// ======================================
// 7. 문구 줄바꿈 및 텍스트 측정
// ======================================

/**
 * 문자열을 글자 단위로 분리합니다.
 * 한글의 결합 문자 등이 가능한 한 분리되지 않도록
 * Intl.Segmenter를 우선 사용합니다.
 */
function splitGraphemes(value) {
  const text = String(value);

  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter("ko", {
      granularity: "grapheme"
    });

    return Array.from(
      segmenter.segment(text),
      item => item.segment
    );
  }

  return Array.from(text);
}

/**
 * 단어 단위로 줄바꿈합니다.
 *
 * 처리 순서:
 * 1. 사용자가 입력한 줄바꿈을 먼저 분리합니다.
 * 2. 공백과 단어를 각각 토큰으로 구분합니다.
 * 3. 단어가 한 줄에 들어가면 그대로 배치합니다.
 * 4. 단어가 너무 길면 글자 단위로 나눕니다.
 */
function wrapText(text, maxWidth) {
  const lines = [];
  const safeWidth = Math.max(1, Number(maxWidth) || 1);

  const explicitLines = String(text ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");

  function pushLongToken(token) {
    let current = "";

    for (const char of splitGraphemes(token)) {
      const candidate = current + char;

      if (
        current &&
        ctx.measureText(candidate).width > safeWidth
      ) {
        lines.push(current);
        current = char;
      } else {
        current = candidate;
      }
    }

    return current;
  }

  for (const originalLine of explicitLines) {
    // 빈 줄도 사용자가 입력한 줄바꿈이므로 유지
    if (originalLine === "") {
      lines.push("");
      continue;
    }

    // 공백 토큰과 일반 단어 토큰을 분리
    const tokens = originalLine.match(/\s+|[^\s]+/gu) || [];

    let line = "";

    for (const token of tokens) {
      const candidate = line + token;

      // 현재 줄에 토큰을 추가해도 너비가 허용 범위 이내인 경우
      if (ctx.measureText(candidate).width <= safeWidth) {
        line = candidate;
        continue;
      }

      // 공백 토큰인 경우
      if (/^\s+$/u.test(token)) {
        if (line) {
          lines.push(line.trimEnd());
          line = "";
        }
        continue;
      }

      // 기존 줄에 내용이 있다면 먼저 확정
      if (line.trim() !== "") {
        lines.push(line.trimEnd());
        line = "";
      }

      // 단어 자체가 한 줄보다 긴 경우 글자 단위로 분할
      if (ctx.measureText(token).width > safeWidth) {
        line = pushLongToken(token);
      } else {
        line = token;
      }
    }

    lines.push(line);
  }

  // 빈 배열 방지
  return lines.length ? lines : [""];
}

/**
 * 텍스트의 실제 렌더링 크기와 위치를 계산합니다.
 *
 * drawTexts()와 main.js의 pickText()가
 * 동일한 계산 결과를 사용하도록 만든 함수입니다.
 *
 * maxWidth를 지정하지 않으면 캔버스 여백을 고려한
 * 안전 폭을 자동으로 사용합니다. (2차 작업)
 */
export function measureTextLayout(textItem, maxWidth = null) {
  // ★ 캔버스 여백을 고려한 안전 폭
  const safeMaxWidth =
    maxWidth !== null
      ? maxWidth
      : Math.max(
          40,
          canvas.width - AUTO_LAYOUT.CANVAS_MARGIN * 2
        );

  const size = Math.max(
    12,
    Math.min(120, Number(textItem.fontSize) || 44)
  );

  const fontFamily = textItem.fontFamily || "sans-serif";
  const fontWeight = textItem.bold ? "bold" : "normal";

  ctx.save();

  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const lines = wrapText(textItem.text ?? "", safeMaxWidth);
  const lineHeight = size * AUTO_LAYOUT.LINE_HEIGHT_RATIO;

  const centerX = Number(textItem.x) * canvas.width / 100;
  const centerY = Number(textItem.y) * canvas.height / 100;

  const startY =
    centerY - ((lines.length - 1) * lineHeight) / 2;

  let maxLineWidth = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const lineMetrics = lines.map((line, index) => {
    const metrics = ctx.measureText(line);
    const lineWidth = metrics.width;

    maxLineWidth = Math.max(maxLineWidth, lineWidth);

    const ascent =
      Number(metrics.actualBoundingBoxAscent) || size * 0.8;

    const descent =
      Number(metrics.actualBoundingBoxDescent) || size * 0.2;

    // ★ 중앙 정렬이므로 width 기반 대칭 계산 (브라우저 호환성)
    const left = lineWidth / 2;
    const right = lineWidth / 2;

    const x = centerX;
    const y = startY + index * lineHeight;

    minX = Math.min(minX, x - left);
    maxX = Math.max(maxX, x + right);
    minY = Math.min(minY, y - ascent);
    maxY = Math.max(maxY, y + descent);

    return {
      text: line,
      x,
      y,
      width: lineWidth,
      ascent,
      descent
    };
  });

  // 텍스트가 비어 있거나 글자 폭이 없는 경우를 위한 보정
  if (!Number.isFinite(minX)) {
    minX = centerX;
    maxX = centerX;
    minY = centerY - size / 2;
    maxY = centerY + size / 2;
  }

  // 텍스트 외곽선과 선택 영역을 위한 여유 공간
  const strokePadding = 3;

  minX -= strokePadding;
  maxX += strokePadding;
  minY -= strokePadding;
  maxY += strokePadding;

  ctx.restore();

  return {
    lines,
    lineMetrics,
    lineHeight,
    fontSize: size,
    width: maxLineWidth,
    height: maxY - minY,
    centerX,
    centerY,

    // 실제 글자와 외곽선을 포함한 선택 영역
    bounds: {
      left: minX,
      right: maxX,
      top: minY,
      bottom: maxY,
      width: maxX - minX,
      height: maxY - minY
    }
  };
}

// ======================================
// 7-1. 자동 배치 / 자동 축소 (2차 작업)
// ======================================

/**
 * 텍스트가 캔버스 세로/가로 영역을 벗어나면
 * 글자 크기를 자동으로 줄여 영역 안에 맞춥니다.
 *
 * 반환: { fontSize, layout } — 축소된 크기와 최종 레이아웃
 */
export function fitTextToCanvas(textItem) {
  const canvasW = canvas.width;
  const canvasH = canvas.height;
  const margin = AUTO_LAYOUT.CANVAS_MARGIN;

  const maxWidth = Math.max(40, canvasW - margin * 2);
  const maxHeight = Math.max(40, canvasH - margin * 2);

  const originalSize = Math.max(
    12,
    Math.min(120, Number(textItem.fontSize) || 44)
  );

  let fontSize = originalSize;
  let layout = measureTextLayout(
    { ...textItem, fontSize },
    maxWidth
  );

  // ★ 세로/가로 영역을 모두 만족할 때까지 축소
  let step = 0;
  while (
    step < AUTO_LAYOUT.MAX_SHRINK_STEPS &&
    fontSize > AUTO_LAYOUT.MIN_FONT_SIZE &&
    (layout.bounds.height > maxHeight ||
      layout.bounds.width > maxWidth)
  ) {
    fontSize = Math.max(
      AUTO_LAYOUT.MIN_FONT_SIZE,
      Math.floor(fontSize * 0.92)
    );

    layout = measureTextLayout(
      { ...textItem, fontSize },
      maxWidth
    );

    step++;
  }

  // ★ 여전히 넘치면 y 위치를 캔버스 안으로 clamp
  if (
    layout.bounds.top < margin ||
    layout.bounds.bottom > canvasH - margin
  ) {
    const clampedY = Math.max(
      margin + layout.bounds.height / 2,
      Math.min(
        canvasH - margin - layout.bounds.height / 2,
        layout.centerY
      )
    );

    layout = measureTextLayout(
      {
        ...textItem,
        fontSize,
        y: (clampedY / canvasH) * 100
      },
      maxWidth
    );
  }

  return { fontSize, layout };
}

/**
 * 새 텍스트를 캔버스에 겹치지 않게 배치할 위치를 찾습니다.
 * 공간이 부족하면 글자 크기를 자동으로 줄입니다.
 *
 * 반환: { x, y, fontSize } — 퍼센트 좌표와 최종 글자 크기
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

function drawStickers({ compensateDisplayScale = true } = {}) {
  const displayScaleX = Math.max(0.01, Number(state.canvasWidthScale) || 1);
  const displayScaleY = Math.max(0.01, Number(state.canvasHeightScale) || 1);

  for (const sticker of state.stickers) {
    if (!sticker) continue;

    ctx.save();

    const x = (Number(sticker.x) || 0) * canvas.width / 100;
    const y = (Number(sticker.y) || 0) * canvas.height / 100;
    const size = Number(sticker.size) || 120;

    // 캔버스의 CSS 가로·세로 크기 조절은 편집 화면만 늘입니다.
    // 스티커는 역비율을 먼저 적용해 화면에서 원래 크기와 비율을 유지합니다.
    ctx.translate(x, y);

    if (compensateDisplayScale) {
      ctx.scale(1 / displayScaleX, 1 / displayScaleY);
    }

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

      const left = -boxWidth / 2, right = boxWidth / 2;
      const top = -boxHeight / 2, bottom = boxHeight / 2;
      const drawPath = (kind = shape) => {
        ctx.beginPath();
        if (["circle", "oval-hand", "oval-accent"].includes(kind)) {
          if (kind === "oval-hand") {
            ctx.moveTo(-boxWidth*.48, 0);
            ctx.bezierCurveTo(-boxWidth*.58,-boxHeight*.58,boxWidth*.18,-boxHeight*.64,boxWidth*.46,-boxHeight*.24);
            ctx.bezierCurveTo(boxWidth*.66,boxHeight*.12,boxWidth*.38,boxHeight*.55,-boxWidth*.08,boxHeight*.48);
            ctx.bezierCurveTo(-boxWidth*.5,boxHeight*.42,-boxWidth*.58,boxHeight*.14,-boxWidth*.48,0);ctx.closePath();
          } else ctx.ellipse(0,0,boxWidth*.56,boxHeight*.68,0,0,Math.PI*2);
        } else if (["bubble", "bubble-left", "bubble-right"].includes(kind)) {
          const corner=Math.min(size*.15,boxHeight*.35),tailX=kind==="bubble-left"?left+boxWidth*.2:kind==="bubble-right"?right-boxWidth*.2:left+boxWidth*.28;
          const tw=Math.min(size*.24,boxWidth*.32),th=size*.22;
          ctx.moveTo(left+corner,top);ctx.lineTo(right-corner,top);ctx.quadraticCurveTo(right,top,right,top+corner);ctx.lineTo(right,bottom-corner);
          ctx.quadraticCurveTo(right,bottom,right-corner,bottom);ctx.lineTo(tailX+tw/2,bottom);ctx.quadraticCurveTo(tailX+tw*.35,bottom+th*.4,tailX,bottom+th);
          ctx.quadraticCurveTo(tailX-tw*.3,bottom+th*.4,tailX-tw/2,bottom);ctx.lineTo(left+corner,bottom);ctx.quadraticCurveTo(left,bottom,left,bottom-corner);
          ctx.lineTo(left,top+corner);ctx.quadraticCurveTo(left,top,left+corner,top);ctx.closePath();
        } else if (kind==="hand-bubble") {
          ctx.moveTo(-boxWidth*.48,-boxHeight*.04);ctx.bezierCurveTo(-boxWidth*.58,-boxHeight*.62,boxWidth*.2,-boxHeight*.68,boxWidth*.45,-boxHeight*.25);
          ctx.bezierCurveTo(boxWidth*.68,boxHeight*.15,boxWidth*.33,boxHeight*.54,-boxWidth*.05,boxHeight*.48);ctx.lineTo(-boxWidth*.3,boxHeight*.42);
          ctx.lineTo(-boxWidth*.49,boxHeight*.67);ctx.lineTo(-boxWidth*.46,boxHeight*.34);ctx.bezierCurveTo(-boxWidth*.58,boxHeight*.18,-boxWidth*.55,0,-boxWidth*.48,-boxHeight*.04);ctx.closePath();
        } else if (kind==="hexagon") {
          ctx.moveTo(-boxWidth*.36,top);ctx.lineTo(boxWidth*.28,top);ctx.lineTo(right,-boxHeight*.08);ctx.lineTo(boxWidth*.72,boxHeight*.25);
          ctx.lineTo(boxWidth*.84,boxHeight*.38);ctx.lineTo(boxWidth*.55,boxHeight*.34);ctx.lineTo(boxWidth*.38,bottom);ctx.lineTo(-boxWidth*.34,bottom);ctx.lineTo(left,boxHeight*.12);ctx.closePath();
        } else if (kind==="burst") {
          for(let i=0;i<24;i++){const angle=-Math.PI/2+i*Math.PI/12,r=i%2?0.78:1,x=Math.cos(angle)*boxWidth*.58*r,y=Math.sin(angle)*boxHeight*.78*r;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();
        } else if (kind==="thought") ctx.ellipse(0,-size*.035,boxWidth*.52,boxHeight*.59,0,0,Math.PI*2);
        else if (kind==="double-rectangle") ctx.rect(left,top,boxWidth,boxHeight);
        else ctx.roundRect(left,top,boxWidth,boxHeight,size*.15);
      };
      const strokeSpeechOutline = () => {
        if (sticker.speechOutline !== true) return;
        ctx.save();
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        if (fill === "none" && !sticker.speechOutlineColor) {
          ctx.strokeStyle = "rgba(15, 23, 42, 0.92)";
          ctx.lineWidth = Math.max(3, size * 0.05);
          ctx.stroke();
          ctx.strokeStyle = "#fffdf7";
          ctx.lineWidth = Math.max(1.5, size * 0.022);
          ctx.stroke();
        } else {
          ctx.strokeStyle = sticker.speechOutlineColor || "#111827";
          ctx.lineWidth = Math.max(2, size * 0.025);
          ctx.stroke();
        }
        ctx.restore();
      };
      const paintPath = (kind = shape, fillShape = true) => {
        drawPath(kind);
        if(fillShape&&fill!=="none"){ctx.fillStyle=fill==="white"?"#ffffff":fill;ctx.fill();}
        strokeSpeechOutline();
      };
      paintPath();
      if(shape==="thought"){
        for(const dot of [{x:boxWidth*.3,y:boxHeight*.64,r:size*.065},{x:boxWidth*.43,y:boxHeight*.82,r:size*.04}]){
          ctx.beginPath();ctx.arc(dot.x,dot.y,dot.r,0,Math.PI*2);if(fill!=="none"){ctx.fillStyle=fill==="white"?"#ffffff":fill;ctx.fill();}
          strokeSpeechOutline();
        }
      }
      if(shape==="double-rectangle"&&sticker.speechOutline===true){
        ctx.save();ctx.translate(size*.035,size*.045);ctx.scale(.94,.88);drawPath("double-rectangle");ctx.strokeStyle=sticker.speechOutlineColor||"#111827";
        ctx.lineWidth=Math.max(2,size*.025);ctx.stroke();ctx.restore();
      }
      if(shape==="oval-accent"&&sticker.speechOutline===true){
        ctx.beginPath();ctx.arc(0,0,boxWidth*.62,Math.PI*1.08,Math.PI*1.38);ctx.moveTo(boxWidth*.45,boxHeight*.4);
        ctx.arc(0,0,boxWidth*.62,Math.PI*.17,Math.PI*.38);strokeSpeechOutline();
      }

      ctx.save();
      ctx.fillStyle = sticker.textColor || (fill === "none" ? "#ffffff" : "#333333");
      if (fill === "none" && !sticker.textColor) {
        ctx.shadowColor = "rgba(15, 23, 42, 0.95)";
        ctx.shadowBlur = Math.max(3, size * 0.08);
        ctx.shadowOffsetY = size * 0.015;
      }
      ctx.fillText(message, 0, 0);
      ctx.restore();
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
  drawStickers({ compensateDisplayScale: options.compensateStickerDisplayScale !== false });
  drawTexts();
  drawFrame();
  if (options.showControls !== false) drawImageSelectionControls();
}

