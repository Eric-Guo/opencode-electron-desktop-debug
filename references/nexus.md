# Nexus development loop

## Identify the serving path

`packages/nexus-ui` is a nested Git checkout, ignored by the parent monorepo. Read its `AGENTS.md` and check its own diff. `bun run dev` in that checkout runs standalone Vite, normally on `localhost:4779`. It can serve a freshly edited module or an isolated component fixture immediately. The standalone bridge may need its own paired-service settings. Keep credentials in the server-side environment.

The native Electron tab uses its own `oc://renderer` protocol handler and persistent session partition. Its `/api/7777/` requests go through the desktop's authenticated bridge. The main OpenCode renderer can be using Vite even while Nexus is reading built assets. The generic local-tab development URL applies to tabs using the generic loader. Check `packages/desktop-tab/src/main/nexus-renderer.ts` for the dedicated Nexus path before assuming the same setting works there.

## Update the live desktop renderer assets

Use the helper only when the user requests a fix or a desktop update and the running Dev app serves the renderer output from this source checkout. From `packages/desktop`, use the same channel as the running dev build. The example uses `local`.

```bash
OPENCODE_CHANNEL=local bun <skill-dir>/scripts/update-nexus-renderer.ts --dry-run
OPENCODE_CHANNEL=local bun <skill-dir>/scripts/update-nexus-renderer.ts
```

Use the dry run to preview the generated asset changes when useful. The helper calls the host's `prepareDevExtension` with a staging output. That build compiles the shared renderer graph used by the desktop-tab extension. The helper walks the staged Nexus entry's static and dynamic imports, checks shared files for collisions, copies new assets, then atomically replaces only `out/renderer/sigma-agents/nexus-ui.html`. Existing content-hashed assets remain available to live tabs. The standalone `dist/` build does not feed this path.

Before using the tab bar's Reload button, confirm Nexus is the active tab because the button reloads whichever tab is active. Switching away and back can also reload Nexus if that recreates its WebContents. Re-resolve the target if it changes. Compare the served entry with the live document's module URL to confirm that the new code loaded, then reopen or exercise the affected UI.

## Browser divider and timeline spacing

The conversation and Browser toolbars live in the Nexus renderer. The web page inside the Browser is a separate native `WebContentsView` layered over the pane. A clipped screenshot of the Nexus renderer can show an empty Browser surface even when the embedded page is visible in the window. Inspect the selected Browser page's own target for its viewport dimensions.

For divider bugs, check the handle's bounds and hit target at the split. Reuse the shared `ResizeHandle` and keep its pointer hit area outside the native Browser view. Check that the existing Browser bounds observer carries the new layout to the embed. Drag in both directions, measure the conversation and Browser widths in Nexus and the embedded target's `innerWidth`, and restore the original split after the check. Use a browser fixture to exercise the narrow layout, where the Browser opens as a full-width overlay and the divider is hidden.

For timeline spacing, measure both edges of the rendered message column relative to the scroll viewport and inspect the viewport's computed padding. A utility class in the DOM can be missing from the bundled CSS. The Nexus layout applies padding to the actual `ScrollView` viewport and uses the scroller as the container for the compact spacing rule, so a narrow conversation in a wide window gets the compact insets.

## Window dragging from the Nexus header

Locate the header the user tried to grab. The top administration toolbar (`.nexus-management-bar`), conversation title row (`[data-slot="session-header"]`), and open management panel header are separate regions. Compare their screen position and computed `app-region`. A draggable conversation title row gives no coverage to empty toolbar space above it.

Use the existing `data-tauri-drag-region` convention on the active Electron header. Check both the empty part of the toolbar and its interactive descendants. Shared CSS excludes controls such as buttons and selects with `app-region: no-drag`. When a panel covers the underlying headers, the panel header owns the drag region. The Nexus management component tests exercise the toolbar with an Electron user agent, check the drag exclusions, and open and close a panel through its controls.

When you need to confirm Chromium sent regions to Electron, `ELECTRON_DEBUG_DRAGGABLE_REGIONS=1` with `ELECTRON_ENABLE_LOGGING=1` can show the computed native hit-test bounds in an isolated Electron fixture on versions that support it. A hidden-window smoke run stalled with this overlay enabled, so use the regular smoke run for suite results. On macOS, missing input access can prevent an automated native gesture even when Electron registers the region.

## Rename dialog example

`packages/nexus-ui/src/session/commands/session-actions.tsx` uses the shared dialog and text input. The dialog content is a flex column aligned to the start. A block form inside it shrank to about 164.5 px in a 480 px dialog, squeezing both the field and footer to the left. The field's full-width class was relative to that form.

The fix used `class="contents"` on the form and `class="px-4"` on its `DialogBody`, matching the existing main-app rename dialog in `packages/app/src/shell/titlebar/project-session-row.tsx`. This let the body and footer stretch in the dialog while retaining the form's submit semantics. Electron Debug MCP verified a 448 px field inside the 480 px dialog, with 16 px insets on both sides and a 16 px right inset for Save. An isolated 390 px viewport yielded the same insets.

Verify the visual alignment as well as form behavior. The existing `component-tests/nexus-chat.spec.ts` tests for rename, archive, and delete can run against fixtures without changing a live session. This example was verified with those focused component tests, the Nexus unit tests, typecheck and production build, the monorepo check, and the live Electron measurements. Prefer focused checks appropriate to the change and follow the current repository instructions.
