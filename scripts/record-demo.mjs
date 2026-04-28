import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { join } from "node:path";

const appUrl = "http://127.0.0.1:4173";
const chromePort = 9222;
const frameDir = "/tmp/cloud-agent-task-board-demo-frames";
const artifactDir = "/opt/cursor/artifacts";
const outputPath = `${artifactDir}/basic-app-demo.mp4`;

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    request(url, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        body += chunk;
      });
      response.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (error) {
          reject(error);
        }
      });
    })
      .on("error", reject)
      .end();
  });
}

async function waitForChrome() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      return await getJson(`http://127.0.0.1:${chromePort}/json/version`);
    } catch {
      await wait(250);
    }
  }

  throw new Error("Chrome did not expose a DevTools endpoint in time.");
}

function connectToChrome(webSocketDebuggerUrl) {
  const socket = new WebSocket(webSocketDebuggerUrl);
  let id = 0;
  const callbacks = new Map();
  const listeners = new Map();

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);

    if (message.id && callbacks.has(message.id)) {
      const { resolve, reject } = callbacks.get(message.id);
      callbacks.delete(message.id);
      if (message.error) {
        reject(new Error(message.error.message));
      } else {
        resolve(message.result);
      }
      return;
    }

    const eventListeners = listeners.get(message.method) ?? [];
    for (const listener of eventListeners) {
      listener(message);
    }
  });

  const opened = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    async send(method, params = {}, sessionId) {
      await opened;
      id += 1;
      const payload = { id, method, params };
      if (sessionId) {
        payload.sessionId = sessionId;
      }
      socket.send(JSON.stringify(payload));
      return new Promise((resolve, reject) => {
        callbacks.set(id, { resolve, reject });
      });
    },
    on(method, listener) {
      listeners.set(method, [...(listeners.get(method) ?? []), listener]);
    },
    close() {
      socket.close();
    },
  };
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} exited with status ${code}`));
      }
    });
  });
}

async function captureFrames(cdp, sessionId, count, startIndex) {
  for (let offset = 0; offset < count; offset += 1) {
    const frameNumber = String(startIndex + offset).padStart(4, "0");
    const { data } = await cdp.send(
      "Page.captureScreenshot",
      { format: "png", captureBeyondViewport: false },
      sessionId,
    );
    await writeFile(join(frameDir, `frame-${frameNumber}.png`), Buffer.from(data, "base64"));
    await wait(125);
  }

  return startIndex + count;
}

async function setCaption(cdp, sessionId, text) {
  await cdp.send(
    "Runtime.evaluate",
    {
      expression: `
        (() => {
          let caption = document.querySelector("#demo-caption");
          if (!caption) {
            caption = document.createElement("div");
            caption.id = "demo-caption";
            Object.assign(caption.style, {
              position: "fixed",
              left: "24px",
              bottom: "24px",
              zIndex: "1000",
              padding: "12px 16px",
              borderRadius: "999px",
              color: "white",
              font: "700 16px system-ui, sans-serif",
              background: "rgba(17, 24, 39, 0.9)",
              boxShadow: "0 14px 36px rgba(17, 24, 39, 0.24)"
            });
            document.body.append(caption);
          }
          caption.textContent = ${JSON.stringify(text)};
        })();
      `,
    },
    sessionId,
  );
}

async function perform(cdp, sessionId, caption, expression, frameIndex) {
  await setCaption(cdp, sessionId, caption);
  if (expression) {
    await cdp.send("Runtime.evaluate", { expression, awaitPromise: true }, sessionId);
  }
  await wait(350);
  return captureFrames(cdp, sessionId, 8, frameIndex);
}

async function main() {
  await mkdir(artifactDir, { recursive: true });
  await rm(frameDir, { recursive: true, force: true });
  await mkdir(frameDir, { recursive: true });

  const chrome = spawn("google-chrome", [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    `--remote-debugging-port=${chromePort}`,
    "--user-data-dir=/tmp/cloud-agent-task-board-chrome",
    "about:blank",
  ]);

  try {
    const { webSocketDebuggerUrl } = await waitForChrome();
    const cdp = connectToChrome(webSocketDebuggerUrl);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });

    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false },
      sessionId,
    );
    await cdp.send("Page.navigate", { url: appUrl }, sessionId);
    await wait(1000);

    let frameIndex = 1;
    frameIndex = await perform(cdp, sessionId, "Starter checklist loads with live progress", "", frameIndex);
    frameIndex = await perform(
      cdp,
      sessionId,
      "Add a new setup task",
      `
        document.querySelector("#task-input").value = "Verify production environment";
        document.querySelector("#task-form").requestSubmit();
      `,
      frameIndex,
    );
    frameIndex = await perform(
      cdp,
      sessionId,
      "Complete checklist items and watch progress update",
      `
        document.querySelectorAll("#task-list input[type='checkbox']")[1].click();
        document.querySelectorAll("#task-list input[type='checkbox']")[2].click();
      `,
      frameIndex,
    );
    frameIndex = await perform(
      cdp,
      sessionId,
      "Remove a task from the board",
      `document.querySelectorAll(".remove-task")[3].click();`,
      frameIndex,
    );
    frameIndex = await perform(
      cdp,
      sessionId,
      "Reset the demo checklist",
      `document.querySelector("#reset-button").click();`,
      frameIndex,
    );

    cdp.close();

    await run("ffmpeg", [
      "-y",
      "-framerate",
      "8",
      "-i",
      `${frameDir}/frame-%04d.png`,
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outputPath,
    ]);

    console.log(`Recorded demo: ${outputPath}`);
  } finally {
    chrome.kill("SIGTERM");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
