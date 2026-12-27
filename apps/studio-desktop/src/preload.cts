import { contextBridge, ipcRenderer } from "electron";
type SaveState = "completed" | "cancelled" | "interrupted";
if (process.isMainFrame && location.href === "tshwp://studio/") {
  contextBridge.exposeInMainWorld("studioDownloads", {
    listen(callback: (url: string, state: SaveState) => void) {
      const receive = (
        _event: Electron.IpcRendererEvent,
        url: unknown,
        state: unknown,
      ) => {
        if (
          typeof url === "string" &&
          url.startsWith("blob:tshwp://studio/") &&
          (state === "completed" ||
            state === "cancelled" ||
            state === "interrupted")
        )
          callback(url, state);
      };
      ipcRenderer.on("draft:result", receive);
      return () => {
        ipcRenderer.off("draft:result", receive);
      };
    },
  });
}
