import type { CopySource, SaveRequest } from "./messages";
import { drawPreview } from "./preview";
declare global {
  interface Window {
    studioDownloads?: {
      listen(
        callback: (
          url: string,
          state: "completed" | "cancelled" | "interrupted",
        ) => void,
      ): () => void;
    };
  }
}
export function setupDraft() {
  const dialog = document.querySelector<HTMLDialogElement>("#draft");
  const open = document.querySelector<HTMLButtonElement>("#compose");
  const field = document.querySelector<HTMLTextAreaElement>("#draft-text");
  const name = document.querySelector<HTMLInputElement>("#draft-name");
  const save = document.querySelector<HTMLButtonElement>("#export");
  const close = document.querySelector<HTMLButtonElement>("#dismiss");
  const toggle = document.querySelector<HTMLButtonElement>("#toggle-preview");
  const preview = document.querySelector<HTMLElement>("#draft-preview");
  const paper = document.querySelector<HTMLCanvasElement>("#draft-paper");
  if (!toggle || !preview || !paper) throw new Error("Missing thumbnail UI");
  const count = document.querySelector<HTMLElement>("#draft-count");
  const status = document.querySelector<HTMLElement>("#draft-status");
  if (
    !dialog ||
    !open ||
    !field ||
    !name ||
    !save ||
    !close ||
    !count ||
    !status
  )
    throw new Error("Missing draft UI");
  const title = document.getElementById("draft-title");
  const guide = document.getElementById("draft-guide");
  if (!title || !guide) throw new Error("Missing dialog labels");
  const defaultGuide = guide.textContent;
  let source: CopySource | undefined;
  let draftState:
    | { text: string; filename: string; downloaded: string }
    | undefined;
  let worker: Worker | undefined;
  let downloaded = "";
  let pending: { url: string; text: string; timer: number } | undefined;
  const unsubscribe = window.studioDownloads?.listen((url, state) => {
    if (pending?.url !== url) return;
    window.clearTimeout(pending.timer);
    if (state === "completed") downloaded = pending.text;
    pending = undefined;
    save.disabled = false;
    URL.revokeObjectURL(url);
    status.textContent =
      state === "completed"
        ? field.value === downloaded
          ? "HWPX 저장 완료"
          : "이전 내용 저장 완료 · 변경 사항 있음"
        : state === "cancelled"
          ? "저장을 취소했습니다."
          : "저장이 중단되었습니다.";
  });
  const wide = window.matchMedia("(min-width: 760px)");
  let timer: number | undefined;
  let drawn: string | undefined;
  const paint = (text: string) => {
    if (drawn === text) return;
    drawn = undefined;
    drawPreview(paper, text);
    drawn = text;
  };
  const refresh = () => {
    window.clearTimeout(timer);
    if (preview.hidden || !dialog.open) return;
    try {
      paint(field.value);
      paper.hidden = false;
    } catch {
      paper.hidden = true;
      status.textContent = "미리보기를 만들 수 없습니다.";
    }
  };
  const showPreview = (show: boolean) => {
    preview.hidden = !show;
    field.hidden = show && !wide.matches;
    toggle.setAttribute("aria-pressed", String(show));
    toggle.textContent = show
      ? wide.matches
        ? "미리보기 닫기"
        : "편집으로"
      : "미리보기";
    refresh();
  };
  const resized = () => showPreview(wide.matches);
  wide.addEventListener("change", resized);
  toggle.onclick = () => {
    showPreview(!!preview.hidden);
    if (preview.hidden) field.focus();
  };
  const changed = () => {
    window.clearTimeout(timer);
    if (!preview.hidden) timer = window.setTimeout(refresh, 150);
    let chars = 0,
      lines = 1;
    for (const ch of field.value)
      if (ch === "\n") lines++;
      else chars++;
    count.textContent =
      lines.toLocaleString("ko-KR") +
      "문단 · " +
      chars.toLocaleString("ko-KR") +
      "자";
    status.textContent = "";
    if (!source)
      open.textContent = field.value ? "작성 이어가기" : "새 문서 작성";
  };
  field.oninput = changed;
  name.oninput = () => {
    status.textContent = "";
  };
  open.onclick = () => {
    dialog.showModal();
    showPreview(wide.matches);
    field.focus();
  };
  const canDismiss = () => {
    if (!source) return true;
    if (pending) {
      status.textContent = "저장 결과를 기다리고 있습니다.";
      return false;
    }
    return (
      field.value === downloaded ||
      window.confirm("저장하지 않은 사본의 변경 사항을 버릴까요?")
    );
  };
  close.onclick = () => {
    if (canDismiss()) dialog.close();
  };
  dialog.oncancel = (event) => {
    if (!canDismiss()) event.preventDefault();
  };
  const stop = () => {
    worker?.terminate();
    worker = undefined;
    save.disabled = false;
    field.readOnly = false;
    name.readOnly = false;
  };
  dialog.onclose = () => {
    drawn = undefined;
    window.clearTimeout(timer);
    if (worker) {
      stop();
      status.textContent = "저장을 취소했습니다.";
    }
    if (draftState) {
      source = undefined;
      field.value = draftState.text;
      downloaded = draftState.downloaded;
      name.value = draftState.filename;
      draftState = undefined;
      title.textContent = "문서 작성";
      guide.textContent = defaultGuide;
      field.setAttribute("aria-label", "새 문서 본문");
      save.textContent = "HWPX 저장";
      changed();
    }
  };
  const fail = () => {
    stop();
    status.textContent = source
      ? "원본 구조를 보존할 수 없어 사본을 저장하지 않았습니다. 수정 범위가 서식 경계나 개체에 걸치는지 확인하세요."
      : "파일을 만들지 못했습니다. 본문의 제어 문자를 확인하세요.";
  };
  save.onclick = () => {
    if (worker || pending) return;
    const text = field.value;
    if (source && text.split("\n").length !== source.paragraphs.length) {
      status.textContent =
        "문단 수를 유지해 주세요. 원본은 " +
        source.paragraphs.length +
        "문단입니다.";
      return;
    }
    const base =
      name.value
        .trim()
        .replace(/\.hwpx$/i, "")
        .replace(/[\\/:*?"<>|\p{Cc}]/gu, "_")
        .replace(/[ .]+$/, "") || "새 문서";
    const filename =
      (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(base) ? "_" : "") +
      base +
      ".hwpx";
    if (source && filename.toLowerCase() === source.file.name.toLowerCase()) {
      status.textContent = "사본은 원본과 다른 파일명을 사용해 주세요.";
      name.focus();
      return;
    }
    status.textContent = "HWPX 생성 및 본문 확인 중…";
    try {
      paint(text);
      const image = Uint8Array.from(
        atob(paper.toDataURL("image/png").split(",")[1] ?? ""),
        (ch) => ch.charCodeAt(0),
      );
      const task = new Worker(new URL("./create.worker.ts", import.meta.url), {
        type: "module",
      });
      worker = task;
      save.disabled = true;
      field.readOnly = true;
      name.readOnly = true;
      task.onerror = () => {
        if (worker === task) fail();
      };
      task.onmessage = ({
        data,
      }: MessageEvent<{ bytes?: Uint8Array<ArrayBuffer> }>) => {
        if (worker !== task) return;
        if (!data.bytes) {
          fail();
          return;
        }
        stop();
        try {
          const url = URL.createObjectURL(
            new Blob([data.bytes], { type: "application/hwp+zip" }),
          );
          try {
            const link = document.createElement("a");
            link.href = url;
            link.download = filename;
            document.body.append(link);
            try {
              if (unsubscribe) {
                save.disabled = true;
                status.textContent = "파일 저장 중…";
                pending = {
                  text,
                  url,
                  timer: window.setTimeout(() => {
                    pending = undefined;
                    save.disabled = false;
                    URL.revokeObjectURL(url);
                    status.textContent =
                      "저장 결과를 확인할 수 없습니다. 파일을 확인하세요.";
                  }, 120000),
                };
              }
              link.click();
            } finally {
              link.remove();
            }
            if (unsubscribe) return;
            if (location.protocol === "tshwp:") {
              status.textContent =
                "저장 결과를 확인할 수 없습니다. 파일을 확인하세요.";
              return;
            }
            downloaded = text;
            status.textContent = "본문 확인 완료 · 다운로드 요청됨";
          } finally {
            if (!unsubscribe) setTimeout(() => URL.revokeObjectURL(url), 30000);
          }
        } catch {
          if (pending) {
            window.clearTimeout(pending.timer);
            URL.revokeObjectURL(pending.url);
            pending = undefined;
          }
          fail();
        }
      };
      task.postMessage(
        { text, image, ...(source ? { source } : {}) } satisfies SaveRequest,
        [image.buffer],
      );
    } catch {
      fail();
    }
  };
  dialog.onkeydown = (e) => {
    if (
      !e.isComposing &&
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "s"
    ) {
      e.preventDefault();
      save.click();
    }
  };
  window.addEventListener("beforeunload", (e) => {
    if (
      field.value !== downloaded ||
      draftState?.text !== draftState?.downloaded
    ) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  window.addEventListener("pagehide", (event) => {
    if (worker) stop();
    if (!event.persisted) {
      wide.removeEventListener("change", resized);
      window.clearTimeout(timer);
      unsubscribe?.();
      if (pending) {
        window.clearTimeout(pending.timer);
        URL.revokeObjectURL(pending.url);
        pending = undefined;
      }
    }
  });
  return {
    get open() {
      return dialog.open;
    },
    edit(file: File, paragraphs: string[]) {
      if (worker || pending || source || dialog.open) return false;
      draftState = { text: field.value, filename: name.value, downloaded };
      source = { file, paragraphs };
      field.value = downloaded = paragraphs.join("\n");
      name.value = file.name.replace(/\.hwpx$/i, "") + " 사본";
      title.textContent = "사본 편집";
      guide.textContent =
        "한 줄이 한 문단입니다. 줄 수를 유지하세요. 한 문단에서는 한 서식 구간 안에서만 수정하세요.";
      field.setAttribute("aria-label", "사본 본문");
      save.textContent = "사본 저장";
      changed();
      dialog.showModal();
      showPreview(wide.matches);
      field.focus();
      return true;
    },
  };
}
