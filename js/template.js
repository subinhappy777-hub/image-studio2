import {
  state,
  updateCanvasSize,
  setStatus,
  reflowAllTexts
} from "./state.js?v=20261211-image-state-singleton-1";

// ======================================
// 1. 저장소 설정
// ======================================

const STORAGE_KEY = "zzal_card_templates_v2";
const LEGACY_KEY = "zzal_card_templates";

const $ = id => document.getElementById(id);

let currentTemplateId = null;

function clone(value) {
  return structuredClone(value);
}

// ======================================
// 2. 저장된 템플릿 가져오기
// ======================================

export function getTemplates() {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_KEY) ??
      "[]";

    const templates = JSON.parse(raw);

    return Array.isArray(templates) ? templates : [];

  } catch (error) {
    console.error("템플릿 읽기 오류:", error);
    return [];
  }
}

// ======================================
// 3. 템플릿 목록 저장
// ======================================

function saveTemplates(templates) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(templates)
    );

    return true;

  } catch (error) {
    console.error("템플릿 저장 오류:", error);

    setStatus(
      "브라우저 저장 공간이 부족하거나 저장이 차단되었습니다.",
      true
    );

    return false;
  }
}

// ======================================
// 4. 이미지 저장 데이터 생성
// ======================================

function imageToData(image) {
  if (!image) return null;

  const tempCanvas = document.createElement("canvas");

  const maxSide = 1400;

  const scale = Math.min(
    1,
    maxSide / Math.max(
      image.naturalWidth,
      image.naturalHeight
    )
  );

  tempCanvas.width = Math.max(
    1,
    Math.round(image.naturalWidth * scale)
  );

  tempCanvas.height = Math.max(
    1,
    Math.round(image.naturalHeight * scale)
  );

  const tempCtx = tempCanvas.getContext("2d");

  tempCtx.drawImage(
    image,
    0,
    0,
    tempCanvas.width,
    tempCanvas.height
  );

  // ★ PNG(투명도 보존) vs JPEG 구분
  const src = image.src || "";
  const isPng = src.startsWith("data:image/png") || /\.png($|\?)/i.test(src);

  return isPng
    ? tempCanvas.toDataURL("image/png")
    : tempCanvas.toDataURL("image/jpeg", 0.8);
}

// ======================================
// 4-1. 이미지 데이터 → Image 객체 복원 헬퍼
// ======================================

async function dataToImage(source) {
  if (!source) return null;

  if (!/^data:image\/(png|jpeg|webp);base64,/i.test(source)) {
    throw new Error("지원하지 않는 이미지 데이터");
  }

  const image = new Image();

  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = source;
  });

  return image;
}

// ======================================
// 5. 현재 편집 상태 복사
// ======================================

function getCurrentState() {
  return {
    aspectRatio: state.aspectRatio,

    frameType: state.frameType || "none",
    frameColor: state.frameColor,
    frameWidth: state.frameWidth,

    texts: clone(state.texts),

    drawings: clone(state.drawings),

    stickers: clone(state.stickers),

    imageData: imageToData(state.image),

    imageScale: state.imageScale,
    imageScaleX: state.imageScaleX ?? 1,
    imageScaleY: state.imageScaleY ?? 1,
    imageFit: state.imageFit || "cover",
    imageRotation: state.imageRotation || 0,

    imageX: state.imageX,
    imageY: state.imageY,

    background: state.background,

    // ★ 사진 분할 저장 추가
    splitLayout: state.splitLayout || 1,
    splitImages: (state.splitImages || []).map(img =>
      imageToData(img)
    ),
    splitImageTransforms: (state.splitImageTransforms || []).map(transform => ({
      x: transform?.x ?? 50,
      y: transform?.y ?? 50,
      scale: transform?.scale ?? 1,
      scaleX: transform?.scaleX ?? 1,
      scaleY: transform?.scaleY ?? 1,
      rotation: transform?.rotation ?? 0
    }))
  };
}

// ======================================
// 6. 템플릿 생성
// ======================================

export function createTemplate() {
  const templates = getTemplates();

  const input = prompt(
    "템플릿 이름을 입력하세요.",
    `템플릿 ${templates.length + 1}`
  );

  if (input === null) return;

  const name = input.trim().slice(0, 50);

  if (!name) {
    setStatus(
      "템플릿 이름을 입력해야 합니다.",
      true
    );
    return;
  }

  try {
    const id = crypto.randomUUID();

    const now = new Date().toISOString();

    const newTemplate = {
      id,
      name,
      createdAt: now,
      updatedAt: now,
      ...getCurrentState()
    };

    const updated = [...templates, newTemplate];

    if (!saveTemplates(updated)) return;

    currentTemplateId = id;

    setStatus(
      `"${name}" 템플릿을 저장했습니다.`
    );

    renderTemplateList();

  } catch (error) {
    console.error(error);

    setStatus(
      "템플릿 생성에 실패했습니다.",
      true
    );
  }
}

// ======================================
// 7. 템플릿 불러오기
// ======================================

export async function loadTemplate(id) {
  const template = getTemplates().find(
    item => item.id === id
  );

  if (!template) {
    setStatus(
      "템플릿을 찾을 수 없습니다.",
      true
    );
    return false;
  }

  try {
    // ======================================
    // 이미지 복원 (본문 이미지)
    // ======================================

    const source = template.imageData || template.imageSrc;
    const image = await dataToImage(source);

    // ======================================
    // 사진 분할 이미지 복원
    // ======================================

    const splitImages = await Promise.all(
      (template.splitImages || []).map(async src => {
        if (!src) return null;
        try {
          return await dataToImage(src);
        } catch {
          return null;
        }
      })
    );

    // 9칸 슬롯까지 복원하며 이전 템플릿의 4칸 데이터도 유지
    const paddedSplitImages = Array(9).fill(null);
    for (let i = 0; i < 9; i++) {
      paddedSplitImages[i] = splitImages[i] || null;
    }

    const splitImageTransforms = Array.from({ length: 9 }, (_, index) => {
      const transform = template.splitImageTransforms?.[index];
      return {
        x: Number.isFinite(transform?.x) ? transform.x : 50,
        y: Number.isFinite(transform?.y) ? transform.y : 50,
        scale: Number.isFinite(transform?.scale)
          ? Math.min(3, Math.max(0.2, transform.scale))
          : 1,
        scaleX: Number.isFinite(transform?.scaleX)
          ? Math.min(2.5, Math.max(0.3, transform.scaleX))
          : 1,
        scaleY: Number.isFinite(transform?.scaleY)
          ? Math.min(2.5, Math.max(0.3, transform.scaleY))
          : 1,
        rotation: Number.isFinite(transform?.rotation)
          ? transform.rotation
          : 0
      };
    });

    // ======================================
    // 이미지 복원 성공 후 상태 변경
    // ======================================

    const allowedRatios = [
      "1:1",
      "4:5",
      "16:9"
    ];

    const allowedFrames = [
      "none",
      "solid",
      "heart",
      "sparkle",
      "lace",
      "polaroid",
      "y2k"
    ];

    state.image = image;

    state.aspectRatio =
      allowedRatios.includes(template.aspectRatio)
        ? template.aspectRatio
        : "1:1";

    state.frameType =
      allowedFrames.includes(template.frameType)
        ? template.frameType
        : "none";
    state.frameColor =
      /^#[0-9a-f]{6}$/i.test(template.frameColor || "")
        ? template.frameColor
        : "#f472b6";
    state.frameWidth =
      Number.isFinite(template.frameWidth)
        ? Math.min(30, Math.max(1, template.frameWidth))
        : 8;

    state.texts = clone(
      Array.isArray(template.texts)
        ? template.texts
        : []
    );

    state.drawings = clone(
      Array.isArray(template.drawings)
        ? template.drawings
        : []
    );

    state.stickers = clone(
      Array.isArray(template.stickers)
        ? template.stickers
        : []
    );

    // 선택 상태 초기화
    state.selectedTextId = null;
    state.selectedStickerId = null;

    state.imageScale =
      Number.isFinite(template.imageScale)
        ? template.imageScale
        : 1;
    state.imageScaleX = Number.isFinite(template.imageScaleX)
      ? Math.min(2.5, Math.max(0.3, template.imageScaleX))
      : 1;
    state.imageScaleY = Number.isFinite(template.imageScaleY)
      ? Math.min(2.5, Math.max(0.3, template.imageScaleY))
      : 1;
    state.imageFit = template.imageFit === "contain" ? "contain" : "cover";
    state.imageRotation = Number.isFinite(template.imageRotation) ? template.imageRotation : 0;
    state.imageSelected = false;
    state.selectedSplitImageIndex = null;

    state.imageX =
      Number.isFinite(template.imageX)
        ? template.imageX
        : 50;

    state.imageY =
      Number.isFinite(template.imageY)
        ? template.imageY
        : 50;

    state.background =
      /^#[0-9a-f]{6}$/i.test(template.background || "")
        ? template.background
        : "#222b42";

    // ★ 사진 분할 상태 복원
    state.splitLayout =
      [1, 2, 4, 6, 9, 12, 13, 14].includes(template.splitLayout)
        ? template.splitLayout
        : 1;

    state.splitImages = paddedSplitImages;
    state.splitImageTransforms = splitImageTransforms;

    currentTemplateId = id;

    // ======================================
    // HTML 설정값 복원
    // ======================================

    $("aspectRatio").value = state.aspectRatio;

    $("bgColor").value = state.background;

    $("frameType").value = state.frameType;
    $("frameColor").value = state.frameColor;
    $("frameColorControls").hidden = !state.frameType || state.frameType === "none";
    $("frameWidth").value = String(state.frameWidth);
    $("frameWidthValue").textContent = String(state.frameWidth);
    $("solidFrameControls").hidden = state.frameType !== "solid";

    $("imageScale").value = String(
      Math.round(state.imageScale * 100)
    );
    $("imageWidthScale").value = String(Math.round(state.imageScaleX * 100));
    $("imageHeightScale").value = String(Math.round(state.imageScaleY * 100));
    $("imageFit").value = state.imageFit;
    $("imageFit").disabled = [2, 4, 6, 9, 12, 13, 14].includes(state.splitLayout);
    $("imageScale").disabled = !image && !paddedSplitImages.some(Boolean);
    $("imageWidthScale").disabled = !image && !paddedSplitImages.some(Boolean);
    $("imageHeightScale").disabled = !image && !paddedSplitImages.some(Boolean);
    $("uploadPlaceholder").style.display = image ? "none" : "flex";

    // 이미지 업로드 안내 표시 여부
    $("uploadPlaceholder").style.display =
      image ? "none" : "flex";

    // ======================================
    // 캔버스 크기 및 화면 갱신
    // ======================================

    updateCanvasSize();

    // ★ 사진 분할 UI 동기화 이벤트 (main.js가 수신)
    document.dispatchEvent(
      new CustomEvent("splitLayoutChanged", {
        detail: { layout: state.splitLayout }
      })
    );

    // ★ 템플릿 복원 후 캔버스에 맞게 재배치/축소
    reflowAllTexts({ shrink: true });

    document.dispatchEvent(
      new CustomEvent("requestRender")
    );

    setStatus(
      `"${template.name}" 템플릿을 불러왔습니다.`
    );

    return true;

  } catch (error) {
    console.error(error);

    setStatus(
      "템플릿을 복원하지 못했습니다. 기존 작업은 유지됩니다.",
      true
    );

    return false;
  }
}

// ======================================
// 8. 템플릿 수정
// ======================================

export function updateTemplate(id = currentTemplateId) {
  if (!id) {
    setStatus(
      "수정할 템플릿을 먼저 선택하세요.",
      true
    );
    return;
  }

  const templates = getTemplates();

  const index = templates.findIndex(
    item => item.id === id
  );

  if (index === -1) {
    setStatus(
      "수정할 템플릿이 없습니다.",
      true
    );
    return;
  }

  try {
    templates[index] = {
      ...templates[index],
      ...getCurrentState(),
      updatedAt: new Date().toISOString()
    };

    if (!saveTemplates(templates)) return;

    currentTemplateId = id;

    setStatus(
      `"${templates[index].name}" 템플릿을 수정했습니다.`
    );

    renderTemplateList();

  } catch (error) {
    console.error(error);

    setStatus(
      "템플릿 수정에 실패했습니다.",
      true
    );
  }
}

// ======================================
// 9. 템플릿 삭제
// ======================================

export function deleteTemplate(id) {
  const templates = getTemplates();

  const target = templates.find(
    item => item.id === id
  );

  if (!target) return;

  const confirmed = confirm(
    `"${target.name}" 템플릿을 삭제하시겠습니까?`
  );

  if (!confirmed) return;

  const remaining = templates.filter(
    item => item.id !== id
  );

  if (!saveTemplates(remaining)) return;

  if (currentTemplateId === id) {
    currentTemplateId = null;
  }

  setStatus(
    `"${target.name}" 템플릿을 삭제했습니다.`
  );

  renderTemplateList();
}

// ======================================
// 10. JSON 파일로 내보내기
// ======================================

export function exportToJson() {
  try {
    const data = {
      version: "2.0",
      exportedAt: new Date().toISOString(),
      state: getCurrentState()
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `짤카드_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setStatus("JSON 파일로 저장되었습니다.");
  } catch (error) {
    console.error(error);
    setStatus("JSON 저장에 실패했습니다.", true);
  }
}

// ======================================
// 11. JSON 파일 불러오기
// ======================================

export function importFromJson(file) {
  if (!file) return;
  const reader = new FileReader();

  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed.state) throw new Error("올바른 JSON 형식이 아닙니다.");

      const template = {
        id: crypto.randomUUID(),
        name: `가져온 JSON ${new Date().toLocaleTimeString()}`,
        ...parsed.state
      };

      const templates = getTemplates();
      templates.push(template);

      if (saveTemplates(templates)) {
        // ★ 저장 후 즉시 현재 상태에 적용 (기존엔 목록 저장만 했음)
        const ok = await loadTemplate(template.id);

        if (ok) {
          setStatus("JSON 파일을 불러와 적용했습니다.");
        }

        renderTemplateList();
      }
    } catch (err) {
      console.error(err);
      setStatus("JSON 파일을 읽는 데 실패했습니다.", true);
    }
  };
  reader.readAsText(file);
}

// ======================================
// 12. 템플릿 목록 표시
// ======================================

export function renderTemplateList() {
  const list = $("templateList");

  list.replaceChildren();

  const templates = getTemplates();

  if (!templates.length) {
    const li = document.createElement("li");

    li.textContent = "저장된 템플릿이 없습니다.";

    list.appendChild(li);
    return;
  }

  templates.forEach(template => {
    const li = document.createElement("li");

    const name = document.createElement("span");
    name.textContent = template.name;

    const buttons = document.createElement("div");
    buttons.className = "template-buttons";

    // 불러오기
    const loadButton = document.createElement("button");
    loadButton.textContent = "불러오기";

    loadButton.addEventListener("click", async () => {
      const success = await loadTemplate(template.id);

      if (success) {
        closeTemplateModal();
      }
    });

    // 수정
    const updateButton = document.createElement("button");
    updateButton.textContent = "수정";

    updateButton.addEventListener("click", () => {
      const confirmed = confirm(
        `현재 편집 상태로 "${template.name}"을 덮어쓰시겠습니까?`
      );

      if (confirmed) {
        updateTemplate(template.id);
      }
    });

    // 삭제
    const deleteButton = document.createElement("button");
    deleteButton.textContent = "삭제";
    deleteButton.className = "delete-btn";

    deleteButton.addEventListener("click", () => {
      deleteTemplate(template.id);
    });

    buttons.append(
      loadButton,
      updateButton,
      deleteButton
    );

    li.append(name, buttons);

    list.appendChild(li);
  });
}

// ======================================
// 13. 템플릿 창 열기
// ======================================

export function openTemplateModal() {
  renderTemplateList();

  $("templateModal").classList.add("open");

  $("templateModal").setAttribute(
    "aria-hidden",
    "false"
  );
}

// ======================================
// 14. 템플릿 창 닫기
// ======================================

export function closeTemplateModal() {
  $("templateModal").classList.remove("open");

  $("templateModal").setAttribute(
    "aria-hidden",
    "true"
  );
}

