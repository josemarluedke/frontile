'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { setTimeout: sleep } = require('timers/promises');

const POLL_MS = 100;

/**
 * Keeps the test page focused for the whole run, whatever the machine does.
 *
 * Focus tests need the *page* to have focus, not just an element: without it
 * `:focus-visible` never matches and the browser fires no native
 * `focusin`/`focusout`. Headless Chrome normally starts focused but can lose it
 * partway through a run on CI, which fails those tests at random. A page cannot
 * take focus back itself (`window.focus()` does nothing here), so this turns on
 * DevTools' focus emulation, which makes the page behave as focused regardless.
 *
 * Returns the `user_data_dir` for testem to put browser profiles in. Chrome
 * writes its debugging port to `DevToolsActivePort` inside its profile, which
 * is how the browser is found. Browsers launched without
 * `--remote-debugging-port` never write that file and are left alone.
 */
module.exports = function keepPageFocused() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'testem-focus-'));
  process.on('exit', () => {
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3 });
  });

  watchProfiles(userDataDir);
  return userDataDir;
};

async function watchProfiles(userDataDir) {
  const seen = new Set();

  for (;;) {
    // Unreferenced, so waiting for a browser never keeps testem alive.
    await sleep(POLL_MS, undefined, { ref: false });

    for (const profile of fs.readdirSync(userDataDir)) {
      const port = seen.has(profile)
        ? undefined
        : readDebuggingPort(path.join(userDataDir, profile));
      if (!port) continue;

      seen.add(profile);
      emulateFocus(port).catch((error) => {
        console.warn(
          `Could not keep the test page focused, focus tests may fail: ${error.message}`
        );
      });
    }
  }
}

function readDebuggingPort(profileDir) {
  try {
    const file = path.join(profileDir, 'DevToolsActivePort');
    return fs.readFileSync(file, 'utf8').split('\n')[0];
  } catch {
    return undefined; // The browser is still starting.
  }
}

async function emulateFocus(port) {
  const page = await findTestPage(port);
  const socket = new WebSocket(page.webSocketDebuggerUrl);

  // Emulation lasts as long as this connection, so it is left open; it closes
  // when the browser exits.
  await new Promise((resolve, reject) => {
    socket.onerror = () => reject(new Error('DevTools connection failed'));
    socket.onmessage = ({ data }) => {
      const { error } = JSON.parse(data);
      if (error) reject(new Error(error.message));
      else resolve();
    };
    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          id: 1,
          method: 'Emulation.setFocusEmulationEnabled',
          params: { enabled: true }
        })
      );
    };
  });
}

async function findTestPage(port) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`);
    const targets = await response.json();
    const page = targets.find(
      ({ type, url }) => type === 'page' && url.includes('/tests/index.html')
    );
    if (page) return page;
    await sleep(POLL_MS, undefined, { ref: false });
  }
  throw new Error('the test page never opened');
}
