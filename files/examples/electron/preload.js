// Gives the website `window.printing`. Every call returns { result } or
// { error: { kind, message } }.
//
//   const { result: job, error } = await window.printing.print({ template, datasets });
//   const stop = window.printing.onEvent((name, job) => { ... });
const { contextBridge, ipcRenderer } = require("electron");

const call = (name, params = {}) => ipcRenderer.invoke("print:call", name, params);

contextBridge.exposeInMainWorld("printing", {
  printers: () => call("printers"),
  print: (request) => call("print", request),
  printWithPreview: (request) => call("printWithPreview", request),
  job: (id) => call("job", { job_id: id }),
  cancel: (id) => call("cancel", { job_id: id }),
  /** `name` is "print.progress" or "print.completed". Returns a function that stops it. */
  onEvent(listener) {
    const handler = (_event, name, job) => listener(name, job);
    ipcRenderer.on("print:event", handler);
    return () => ipcRenderer.removeListener("print:event", handler);
  },
});
