// Browser client.
//
//   const engine = new PrintEngine({ token });
//   const job = await engine.print({ template: "invoice", data });
//   // One label per dataset, as one job:
//   await engine.print({ template: "label", datasets: [data1, data2] });
//   // Several templates as one job, all on the same paper:
//   await engine.printWithPreview({ documents: [
//     { template: "invoice", data }, { template: "delivery-note", data: other } ] });
//   for await (const { event, job } of engine.events()) { ... }
export class PrintEngine {
  constructor({ url = "http://127.0.0.1:48120", token }) {
    this.base = `${url}/api/v1`;
    this.token = token;
  }

  printers() {
    return this.#json("GET", "/printers");
  }

  print(request) {
    return this.#json("POST", "/print", request);
  }

  /** Opens a preview window on this computer; the user decides there. */
  printWithPreview(request) {
    return this.#json("POST", "/print/preview", request);
  }

  job(id) {
    return this.#json("GET", `/jobs/${encodeURIComponent(id)}`);
  }

  cancel(id) {
    return this.#json("DELETE", `/jobs/${encodeURIComponent(id)}`);
  }

  /** Returns a PNG blob. */
  async preview(request) {
    const response = await this.#fetch("POST", "/preview", request, {
      accept: "image/png",
    });
    return response.blob();
  }

  /** Job events. EventSource is not used because it cannot send the token. */
  async *events(signal) {
    const response = await this.#fetch("GET", "/events", undefined, {}, signal);
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += value;
      const messages = buffer.split("\n\n");
      buffer = messages.pop();
      for (const message of messages) {
        const event = message.match(/^event: ?(.*)$/m)?.[1];
        const data = message.match(/^data: ?(.*)$/m)?.[1];
        if (event && data) yield { event, job: JSON.parse(data) };
      }
    }
  }

  async #json(method, path, body) {
    return (await this.#fetch(method, path, body)).json();
  }

  async #fetch(method, path, body, headers = {}, signal) {
    const response = await fetch(this.base + path, {
      method,
      signal,
      headers: {
        authorization: `Bearer ${this.token}`,
        ...(body ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) {
      const { error } = await response.json().catch(() => ({}));
      throw Object.assign(
        new Error(error?.message ?? `HTTP ${response.status}`),
        { status: response.status, ...error },
      );
    }
    return response;
  }
}
