// Lets a website inside an Electron window print. Runs in the main process.
//
//   const window = new BrowserWindow({
//     webPreferences: { preload: path.join(__dirname, "preload.js") } });
//   const printing = registerPrinting({
//     window,
//     origin: "https://app.example.com", // the only site that may print
//     executable: path.join(folder, "print-engine.exe"),
//     // Optional. Without it, print-engine.ini decides:
//     templates: path.join(folder, "templates"),
//   });
//   app.on("will-quit", () => printing.close());
const { ipcMain } = require("electron");
const { PrintEngine } = require("./print-engine.js");

// Everything the website may do. Do not pass on arbitrary method names.
const METHODS = {
  printers: "printer.list",
  print: "print.submit",
  printWithPreview: "print.preview",
  job: "print.status",
  cancel: "print.cancel",
};

function registerPrinting({ window, origin, executable, templates }) {
  let engine = null;
  const originOf = (url) => (URL.canParse(url) ? new URL(url).origin : null);

  // One engine for the whole application; a new one if it has stopped.
  function running() {
    if (engine) return engine;
    // --restricted refuses file paths, because the requests come from a website.
    const args = templates ? ["--restricted", "--templates", templates] : ["--restricted"];
    const started = new PrintEngine(executable, args);
    const stopped = () => {
      if (engine === started) engine = null;
    };
    started.on("exit", stopped);
    started.process.on("error", stopped);
    started.on("log", (text) => console.error("print engine:", text));
    for (const name of ["print.progress", "print.completed"]) {
      started.on(name, (job) => {
        if (!window.isDestroyed() && originOf(window.webContents.getURL()) === origin) {
          window.webContents.send("print:event", name, job);
        }
      });
    }
    return (engine = started);
  }

  ipcMain.handle("print:call", async (event, name, params) => {
    const failure = (kind, message) => ({ error: { kind, message } });
    if (!event.senderFrame || originOf(event.senderFrame.url) !== origin) {
      return failure("forbidden", "this page may not print");
    }
    if (!Object.hasOwn(METHODS, name)) {
      return failure("method_not_found", `"${name}" does not exist`);
    }
    try {
      return { result: await running().call(METHODS[name], params) };
    } catch (error) {
      // Electron only keeps the message of an error, so send the kind as data.
      return failure(error.data?.kind ?? "internal", error.message);
    }
  });

  return {
    /** Finishes queued jobs. */
    close() {
      ipcMain.removeHandler("print:call");
      engine?.close();
    },
  };
}

module.exports = { registerPrinting };
