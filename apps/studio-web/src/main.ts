import { setupDraft } from "./draft";
import { tableView } from "./table-view";
import { appendRow } from "./styled-text";
import type { Action, Result } from "./messages";
function element<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing UI element ${id}`);
  return el as T;
}
const file = element<HTMLInputElement>("file"),
  query = element<HTMLInputElement>("query"),
  article = element("text"),
  status = element("status"),
  drop = element("drop");
const draft = setupDraft();
const copyButton = element<HTMLButtonElement>("edit-copy");
let active: Worker | null = null,
  pending: Worker | null = null,
  zoom = 100;
function message(text: string, error = false) {
  status.classList.toggle("error", error);
  status.textContent = text;
}
function zoomTo(n: number) {
  zoom = Math.max(60, Math.min(300, n));
  article.style.fontSize = `${zoom}%`;
  article.style.setProperty("--reader-scale", String(zoom / 100));
  element("reset").textContent = `${zoom}%`;
  element<HTMLButtonElement>("larger").disabled = zoom === 300;
  element<HTMLButtonElement>("smaller").disabled = zoom === 60;
}
function render(data: Extract<Result, { type: "content" }>) {
  const content = document.createDocumentFragment();
  const appendParagraph = tableView(content);
  let section = 0;
  for (const [i, row] of data.rows.entries()) {
    if (data.sectionCount > 1 && row.section !== section) {
      section = row.section;
      const h = document.createElement("h2");
      h.textContent = `${section}구역`;
      content.append(h);
    }
    const p = document.createElement("p");
    const match = data.match;
    appendRow(p, row, match?.row === i ? match : null);
    appendParagraph(data.start + i, row.location, p);
  }
  if (!data.total) content.append("읽을 수 있는 본문이 없습니다.");
  article.replaceChildren(content);
  element("result").textContent = data.notice;
  copyButton.hidden = data.format !== "HWPX";
  element("info").textContent = `${data.format} · ${data.sectionCount}개 구역`;
  element("range").textContent = data.total
    ? `${data.start + 1}–${data.start + data.rows.length} / ${data.total}문단`
    : "0문단";
  element<HTMLButtonElement>("previous").disabled = data.start === 0;
  element<HTMLButtonElement>("next").disabled =
    data.start + data.rows.length >= data.total;
  element("scroll").scrollTop = 0;
  article.querySelector("mark")?.scrollIntoView({ block: "center" });
}
function showReading(visible: boolean) {
  copyButton.disabled = !!pending;
  element("start").hidden = visible;
  element("reader").hidden = !visible;
  element("close").hidden = !visible && !pending;
  for (const btn of document.querySelectorAll<HTMLElement>(
    "header [data-open]",
  ))
    btn.hidden = !visible;
}
function close() {
  active?.terminate();
  pending?.terminate();
  active = null;
  pending = null;
  article.replaceChildren();
  query.value = "";
  element("name").textContent = "텍스트 뷰어";
  message("");
  showReading(false);
  document.querySelector<HTMLButtonElement>(".primary")?.focus();
}
function openFile(input: File) {
  pending?.terminate();
  pending = null;
  message("문서를 읽고 있습니다…");
  let worker: Worker;
  try {
    worker = new Worker(new URL("./reader.worker.ts", import.meta.url), {
      type: "module",
    });
  } catch {
    message("문서 읽기 작업을 시작하지 못했습니다.", true);
    showReading(!!active);
    return;
  }
  const name = input.name;
  pending = worker;
  showReading(!!active);
  function fail(reason: string) {
    if (worker === pending) {
      pending = null;
      showReading(!!active);
    } else if (worker === active) {
      active = null;
      article.replaceChildren();
      showReading(false);
    } else return;
    worker.terminate();
    message(reason, true);
  }
  worker.onerror = () =>
    fail("문서 처리 중 오류가 발생했습니다. 다른 파일을 열어 주세요.");
  worker.onmessage = ({ data }: MessageEvent<Result>) => {
    if (worker !== pending && worker !== active) return;
    if (data.type === "edit") {
      if (worker !== active || pending || draft.open) return;
      if (!data.paragraphs)
        message(
          "사본 편집은 한 구역의 일반 문단에서 지원합니다. 표·그림·복합 서식·문단 안 줄바꿈은 읽기 전용입니다.",
          true,
        );
      else if (!draft.edit(input, data.paragraphs))
        message("진행 중인 저장이 끝난 뒤 다시 시도하세요.", true);
      else message("");
      return;
    }
    if (data.type === "error") {
      fail(data.message);
      return;
    }
    if (worker === pending) {
      active?.terminate();
      active = worker;
      pending = null;
      query.value = "";
      zoomTo(100);
      message("");
      showReading(true);
      element("name").textContent = name;
      article.focus({ preventScroll: true });
    }
    render(data);
  };
  try {
    worker.postMessage({ type: "open", file: input } satisfies Action);
  } catch {
    fail("파일을 읽을 수 없습니다. 파일을 다시 선택하세요.");
  }
}
function send(action: Action) {
  active?.postMessage(action);
}
for (const button of document.querySelectorAll("[data-open]"))
  button.addEventListener("click", () => file.click());
file.onchange = () => {
  const input = file.files?.[0];
  file.value = "";
  if (input) openFile(input);
};
copyButton.onclick = () => {
  if (!pending) send({ type: "edit" });
};
element("close").onclick = close;
element("previous").onclick = () => send({ type: "move", delta: -1 });
element("next").onclick = () => send({ type: "move", delta: 1 });
element("find").onsubmit = (e) => {
  e.preventDefault();
  send({ type: "search", term: query.value });
};
query.oninput = () => {
  element("result").textContent = "";
  if (!query.value) send({ type: "search", term: "" });
};
element("smaller").onclick = () => zoomTo(zoom - 10);
element("larger").onclick = () => zoomTo(zoom + 10);
element("reset").onclick = () => zoomTo(100);
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (!draft.open && e.dataTransfer?.types.includes("Files"))
    drop.hidden = false;
});
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) drop.hidden = true;
});
window.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.hidden = true;
  if (draft.open) return;
  const input = e.dataTransfer?.files[0];
  if (input) openFile(input);
});
window.addEventListener("keydown", (e) => {
  if (draft.open) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "o")
      e.preventDefault();
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  if (e.key.toLowerCase() === "o") {
    e.preventDefault();
    file.click();
  }
  if (active && e.key.toLowerCase() === "f") {
    e.preventDefault();
    query.focus();
    query.select();
  }
});
window.addEventListener("pagehide", (e) => {
  if (!e.persisted) {
    active?.terminate();
    pending?.terminate();
  }
});
