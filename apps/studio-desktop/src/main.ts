import { app, BrowserWindow, protocol, session, dialog } from "electron";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const home = "tshwp://studio/";
const hidden = process.argv.includes("--smoke-test");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "tshwp",
    privileges: { standard: true, secure: true, supportFetchAPI: true },
  },
]);
app.enableSandbox();
function openWindow() {
  const win = new BrowserWindow({
    width: 1120,
    height: 800,
    minWidth: 360,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: fileURLToPath(new URL("./preload.cjs", import.meta.url)),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      webSecurity: true,
    },
  });
  const web = win.webContents;
  web.setWindowOpenHandler(() => ({ action: "deny" }));
  web.on("will-navigate", (event) => event.preventDefault());
  web.on("will-attach-webview", (event) => event.preventDefault());
  web.on("will-prevent-unload", (event) => {
    if (
      dialog.showMessageBoxSync(win, {
        type: "warning",
        buttons: ["계속 작성", "변경 내용 버리기"],
        defaultId: 0,
        cancelId: 0,
        message: "저장하지 않은 초안이 있습니다. 닫을까요?",
      }) === 1
    )
      event.preventDefault();
  });
  if (!hidden) win.once("ready-to-show", () => win.show());
  void win.loadURL(home).catch((error) => {
    console.error(error);
    app.exit(1);
  });
}
void app.whenReady().then(() => {
  const local = session.defaultSession;
  local.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false),
  );
  local.setPermissionCheckHandler(() => false);
  local.webRequest.onBeforeRequest((request, callback) =>
    callback({
      cancel:
        !request.url.startsWith(home) &&
        !request.url.startsWith("blob:" + home),
    }),
  );
  local.on("will-download", (event, item, owner) => {
    const url = item.getURL();
    if (
      !owner ||
      owner.getURL() !== home ||
      !url.startsWith("blob:" + home) ||
      !item.getFilename().toLowerCase().endsWith(".hwpx")
    )
      return event.preventDefault();
    item.once("done", (_event, state) => {
      if (!owner.isDestroyed() && owner.getURL() === home)
        owner.send("draft:result", url, state);
    });
  });
  protocol.handle("tshwp", async (request) => {
    if (request.method !== "GET" || !request.url.startsWith(home))
      return new Response(null, { status: 403 });
    const path = request.url.slice(home.length) || "index.html";
    if (path !== "index.html" && !/^assets\/[\w.-]+\.(css|js)$/.test(path))
      return new Response(null, { status: 404 });
    try {
      const data = await readFile(
        new URL("../../studio-web/dist/" + path, import.meta.url),
      );
      return new Response(new Uint8Array(data), {
        headers: {
          "Content-Type": path.endsWith(".js")
            ? "text/javascript"
            : path.endsWith(".css")
              ? "text/css"
              : "text/html; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy":
            "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self'; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
  openWindow();
  app.on("activate", () => {
    if (!BrowserWindow.getAllWindows().length) openWindow();
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
});
