---
name: opencode-electron-desktop-debug
description: Inspect a running OpenCode Electron desktop window with Electron Debug MCP and verify authorized fixes in the live Nexus tab. Use for renderer targets, dialogs, pane resizing, window dragging, and the Nexus rebuild-and-refresh loop.
---

# OpenCode Electron Desktop Debug

## Attach and inspect

1. Identify the current Electron PID and executable. Find Electron Debug MCP in the active tools. If the tool is configured locally but absent from discovery, start the configured server through stdio as described in [Electron Debug MCP attachment](references/electron-mcp.md).
2. Attach only to the requested app. Try the PID or a confirmed loopback DevTools port. Verify port ownership and the Chromium DevTools response before using a port. If attachment is blocked and the user asked for help in that case, ask them to launch OpenCode Dev with an available debug port and open the affected UI. Keep the app and its managed service running while diagnosing.
3. Select the page target for the affected UI. The native Nexus tab has a dedicated WebContents at `oc://renderer/sigma-agents/nexus-ui.html`. The main renderer and tab bar have separate targets. An unrelated page can time out during monitoring even when the Nexus target is usable.
4. Capture the smallest useful screenshot and inspect computed styles and bounding boxes through MCP. Avoid dumping conversation data or input values. The [attachment reference](references/electron-mcp.md#send-pointer-input-to-one-renderer) covers pointer input when a browser-wide Playwright attachment stalls. Leave the live window's theme, motion preferences, and focus alone.

## Fix and verify

Honor the user's scope. A request to look at the live UI calls for evidence and a diagnosis. When the user asks for a fix, map the target to its source checkout and use the existing shared UI patterns. Nexus UI is a nested Git checkout at `packages/nexus-ui`. Run its Git commands there.

For Nexus, determine whether the target loads Vite or the bundled renderer before promising hot reload. The bundled tab uses `packages/desktop/out/renderer`. The standalone Nexus Vite server commonly listens at `http://localhost:4779`. Use [the Nexus development loop](references/nexus.md) to stage a renderer build, update the generated Nexus entry, and verify what the live tab loads without a desktop or server restart.

Check the fix at the normal UI entry point. Use fixtures for operations that would otherwise save, rename, delete, or submit real data. For a drag issue, distinguish [resizing the panes](references/nexus.md#browser-divider-and-timeline-spacing) from [moving the desktop window](references/nexus.md#window-dragging-from-the-nexus-header). Report which behavior you observed in the fixture, the live renderer, and the native window.
