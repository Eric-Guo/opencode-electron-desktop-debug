# Electron Debug MCP attachment

## Find the running app and its port

On macOS, use the requested PID first. Substitute the current PID and the port actually owned by it.

```bash
ps -p PID -o pid=,comm=,args=
lsof -nP -a -p PID -iTCP -sTCP:LISTEN
curl --noproxy '*' --max-time 2 -fsS http://127.0.0.1:PORT/json/version
```

Electron can listen on other local ports for application services and authenticated proxies. A 403 or 407 from `/json/version` does not identify a DevTools endpoint. Verify that the successful response describes Chromium and includes `webSocketDebuggerUrl`. With a port of zero, look for `DevToolsActivePort` in the requested app's actual Electron user-data directory. A file from a different profile or a previous launch is insufficient.

Electron Debug MCP's `attach_by_pid` can fail to find a port set programmatically from an environment variable, particularly on macOS. If a verified port exists, call `attach` with `debugPort`. Once attached, pass the MCP session ID as `processId`. The OS PID and MCP session ID are different.

The OpenCode Dev launcher commonly requests port 9222. Another Chromium process can already own that port. Check for an available loopback port before suggesting a relaunch. In a source checkout using the desktop-tab extension, a confirmed free 9223 can be selected from the monorepo root with

```bash
OPENCODE_DESKTOP_EXTENSION=../desktop-tab OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT=9223 bun run dev:desktop
```

Preserve the launcher's original extension and service options. Check `packages/desktop/src/main/diagnostics/options.ts` for which builds allow the debug port. If the user needs to relaunch, ask them to reopen the affected UI, then resolve the new PID before attaching.

## Use the MCP tools

Prefer the active Electron Debug MCP tools. The local configuration used in the original investigation was `[mcp_servers.electron-debug]` in Codex's `config.toml`, running `npx -y electron-debug-mcp@latest`. Consult the actual configuration before starting a stdio client. If Electron Debug MCP is configured but unavailable as a direct tool, a local Node client can invoke the same MCP server without changing the config. In the OpenCode Bun workspace, the SDK may be installed only under `node_modules/.bun`. Resolve the current installed SDK path and run standard Node if the REPL's dependency resolution fails.

This example runs from the monorepo root. Substitute the verified port and the configured transport command if it differs.

```bash
ELECTRON_DEBUG_PORT=9223 node --input-type=module <<'JS'
import { globSync } from "node:fs"
const [sdk] = globSync("node_modules/.bun/@modelcontextprotocol+sdk@*/node_modules/@modelcontextprotocol/sdk/dist/esm/client")
if (!sdk) throw new Error("Resolve the installed MCP SDK before continuing")
const { Client } = await import("./" + sdk + "/index.js")
const { StdioClientTransport } = await import("./" + sdk + "/stdio.js")
const client = new Client({ name: "opencode-desktop-inspection", version: "1.0.0" })
await client.connect(new StdioClientTransport({ command: "npx", args: ["-y", "electron-debug-mcp@latest"] }))
try {
  const response = await client.callTool({
    name: "attach",
    arguments: { debugPort: Number(process.env.ELECTRON_DEBUG_PORT) },
  })
  const content = response.content.find(item => item.type === "text")
  if (response.isError) throw new Error(content?.text)
  const app = JSON.parse(content.text)
  const nexus = app.targets.find(target => URL.parse(target.url)?.pathname === "/sigma-agents/nexus-ui.html")
  console.log({ processId: app.id, nexusTargetId: nexus?.id })
  // Keep the client open here while calling evaluate or screenshot.
} finally {
  await client.close()
}
JS
```

Use `list_targets` when needed. Supply the exact `targetId` to `evaluate` and `screenshot` so they do not default to the main renderer or a stalled page. On a multi-target app, avoid evaluating every page serially. If a saved MCP `processId` fails with `Process not found`, reattach to the verified port and resolve the target again. Re-list targets when a tab switch or reload replaces its WebContents.

- Use `evaluate` to read `getBoundingClientRect()`, `getComputedStyle()`, and the document's module script URL.
- Use `screenshot` with a selector such as `[data-slot="dialog-container"]` to clip the capture. Forward the image or write the decoded image bytes to a local temporary file. Avoid printing the base64 payload or including unrelated session content.
- Use `fetch(location.pathname, { cache: "reload" })` inside the Nexus target to compare the served HTML's module script URL with the loaded document's module URL. Fetch the new module to confirm it is served. This reads the deployed assets without reloading the tab.

## Send pointer input to one renderer

When attaching Playwright to a live window, use `chromium.connectOverCDP(endpoint, { noDefaults: true })` to preserve theme, motion preferences, and focus. Chromium's browser-level WebSocket can connect while Playwright still times out initializing targets. If MCP can evaluate the Nexus page, use the exact Nexus page's `webSocketDebuggerUrl` from the verified loopback endpoint's `/json/list` for targeted CDP input. Match the page type, URL scheme, hostname, and pathname so the hash can change with the conversation.

For a custom divider, locate the handle with `getBoundingClientRect()` and confirm the start point with `document.elementFromPoint()`. Send `Input.dispatchMouseEvent` with `mouseMoved`, `mousePressed` using the left button, incremental `mouseMoved` events with `buttons: 1`, and `mouseReleased` using the left button. Use viewport CSS coordinates. Release the button in a cleanup path and close the page socket. This exercises pointer capture in the renderer. HTML drag-and-drop tools exercise a different event sequence.

Renderer CDP input bypasses the operating system's window drag. Verify actual window movement with a native pointer gesture and before-and-after window bounds when the environment supports it. If native input is unavailable, report the registration evidence and the verification limit.
