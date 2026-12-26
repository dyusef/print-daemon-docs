// Wrapper for the Electron main process (or plain Node.js).
//
//   const engine = new PrintEngine("print-engine.exe");
//   engine.on("print.completed", (job) => console.log(job.status));
//   const job = await engine.call("print.submit", { template: "invoice.pft", data });
//   // Or let the user look at the pages and choose the printer first:
//   await engine.call("print.preview", { template: "invoice.pft", data });
const { spawn } = require("node:child_process");
const { EventEmitter } = require("node:events");
const readline = require("node:readline");

class PrintEngine extends EventEmitter {
  #nextId = 1;
  #pending = new Map();

  constructor(executable, args = []) {
    super();
    this.process = spawn(executable, ["--stdio", ...args], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.process.on("error", (error) => this.#fail(error));
    this.process.on("exit", (code) => {
      this.#fail(new Error(`print engine exited with code ${code}`));
      this.emit("exit", code);
    });
    this.process.stdin.on("error", (error) => this.#fail(error));
    this.process.stderr.setEncoding("utf8");
    this.process.stderr.on("data", (text) => this.emit("log", text));
    readline
      .createInterface({ input: this.process.stdout })
      .on("line", (line) => this.#receive(JSON.parse(line)));
  }

  call(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (this.process.exitCode !== null) {
        reject(new Error("print engine is not running"));
        return;
      }
      const id = this.#nextId++;
      this.#pending.set(id, { resolve, reject });
      this.process.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
      );
    });
  }

  /** The engine finishes queued jobs and then exits. */
  close() {
    this.process.stdin.end();
  }

  #receive(message) {
    if (message.id === undefined) {
      this.emit(message.method, message.params);
      return;
    }
    const request = this.#pending.get(message.id);
    if (!request) return;
    this.#pending.delete(message.id);
    if (message.error) {
      request.reject(
        Object.assign(new Error(message.error.message), message.error),
      );
    } else {
      request.resolve(message.result);
    }
  }

  #fail(error) {
    for (const { reject } of this.#pending.values()) reject(error);
    this.#pending.clear();
  }
}

module.exports = { PrintEngine };
