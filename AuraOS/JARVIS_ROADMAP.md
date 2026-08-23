# AuraOS 'JARVIS' Omnipresence Roadmap

This document outlines the architectural plan to upgrade AuraOS from a reactive assistant to a proactive, continuously aware "JARVIS-like" operating system. The goal is zero-latency awareness of user context (screen, code, browser) without crippling CPU performance.

## Core Philosophy
We will rely on **Semantic Vision (DOM/OS Accessibility trees)** for instant, zero-compute awareness of text and actions, and reserve **Pixel Vision (Video/Image models)** only for spatial or visual analysis.

---

## Phase 1: The Browser Synapse (Web Awareness)
*The fastest path to zero-latency LeetCode and Web monitoring.*

**Goal:** Give AuraOS instant access to what you are doing in the browser (specifically coding sites like LeetCode) without taking screenshots.

**Implementation Steps:**
1. **Create a Chrome/Edge Extension (`apps/browser-synapse`):**
   - Inject a lightweight content script into target URLs (e.g., `leetcode.com`).
   - The script connects to the existing AuraOS WebSocket gateway (`ws://127.0.0.1:3000/ws`).
2. **DOM Event Listeners:**
   - Listen for specific DOM events (e.g., typing in the Monaco editor, clicking the "Submit" button).
   - Detect state changes (e.g., an element with text "Accepted" or "Wrong Answer" appearing).
3. **Payload Routing:**
   - When "Accepted" is detected, the extension instantly sends a JSON payload containing the prompt, your code, and execution time to the WebSocket.
4. **Backend Reception:**
   - Add a new event handler in `api-gateway` to route `browser_event` payloads to the Python orchestrator for analysis.

---

## Phase 2: The Optic Nerve (Native OS Awareness)
*Expanding awareness beyond the browser to local apps like VS Code and Discord.*

**Goal:** Tap into the Windows Accessibility layer for instant context of native desktop applications.

**Implementation Steps:**
1. **Create an OS Monitor MCP Tool (`packages/mcp_system/tools/os_monitor.py`):**
   - Utilize the `uiautomation` or `pywinauto` Python libraries.
   - Run a low-priority background thread that subscribes to Windows UI Automation events (e.g., FocusChangedEvent, WindowOpenedEvent).
2. **Context Extraction:**
   - When focus changes (e.g., you click into VS Code), instantly read the window title and visible text tree.
3. **Event Broadcasting:**
   - Stream these context updates via the existing `ws://127.0.0.1:8000/ws/events` pipeline so the orchestrator knows what application you are currently focused on.

---

## Phase 3: The "Observer" Node (Background Brain)
*Giving the AI the ability to think about what you are doing without you asking.*

**Goal:** Create a silent, background LangGraph agent that analyzes incoming telemetry (from Phase 1 & 2) and writes to long-term memory.

**Implementation Steps:**
1. **New LangGraph Node (`packages/auraos/orchestrator/observer.py`):**
   - This node runs parallel to the `supervisor`. It does not respond to the user; it only observes.
2. **Analysis Logic:**
   - When the Observer receives a successful LeetCode submission payload from the Browser Synapse, it prompts an LLM: *"Analyze this O(n^2) solution. Can it be O(n)? Synthesize a memory entry."*
3. **UnifiedMemory Integration:**
   - The Observer silently commits the analysis to ChromaDB.
   - Schema update: Add a `context_type` tag to Chroma metadata (e.g., `type: leetcode_solution`, `type: code_review`) for easier retrieval.

---

## Phase 4: Spatial Vision (The Final Frontier)
*When Semantic Vision isn't enough (e.g., analyzing images, UI designs, or videos).*

**Goal:** Continuous, low-framerate video processing for true visual context.

**Implementation Steps:**
1. **Local Screen Capture Daemon:**
   - Use `mss` or `DXcam` in Python to capture the screen at 1-2 FPS directly into memory.
2. **Delta Processing:**
   - Compare frames to detect if the screen is actually changing. If static, do nothing.
3. **Multimodal API Integration:**
   - Stream active frames to a fast multimodal model (e.g., Gemini Flash or a local optimized LLaVA model) for continuous spatial awareness.

---

## Phase 5: Autonomous Security Core (God Mode Defenses)
*Securing a fully autonomous system without relying on sandboxes or strict Human-in-the-Loop.*

**Goal:** Implement white-hat defensive engineering to detect, sanitize, and automatically recover from adversarial attacks (like prompt injection from compromised MCPs) while maintaining maximum OS reach.

**Implementation Steps:**
1. **The "Dual-Key" AI (AI-in-the-Loop):**
   - Introduce a secondary, isolated "Security LLM" node in LangGraph.
   - Before executing a HIGH-risk OS command, the Security LLM compares the *Command* against the *User's original intent*. If it detects malicious deviation, it vetoes the execution.
2. **Strict Input Sanitization Guardrails:**
   - Create `packages/auraos/guardrails/injection_filter.py`.
   - Pass all external text (e.g., Slack messages, DOM scraped text) through a fast heuristic/LLM filter to strip prompt injection payloads (e.g., "ignore previous instructions") *before* the main agent reads it.
3. **Behavioral Analytics (EDR):**
   - Profile normal command usage. If the agent deviates significantly (e.g., attempts to modify the Windows Registry unexpectedly), immediately pause and quarantine the agent.
4. **Ephemeral Snapshots (Instant Rollbacks):**
   - Before destructive file operations, trigger a lightweight Windows Volume Shadow Copy (VSS) snapshot. 
   - If an error or malicious action occurs, automatically roll back the directory to the pre-execution state.

---

## Phase 6: Host OS Actuation (God Mode Controls)
*Restoring physical control over the host operating system with strict behavioral limits.*

**Goal:** Allow the AI to physically drive the computer (mouse clicks, keyboard typing) across any application, not just web browsers, enabling true cross-application workflows.

**Implementation Steps:**
1. **Re-introduce Native Automation Tools:**
   - Create `packages/mcp_system/tools/host_control.py` using `pyautogui` or `pynput` for precise coordinate clicking and keystroke injection.
2. **Action-State Loop (Look before you leap):**
   - Require the AI to take a visual or UIA snapshot *before and after* every physical click to verify the UI state hasn't changed unexpectedly (preventing blind clicking).
3. **Loop Detection Guardrails:**
   - Implement a hard limit on self-prompting. If the AI detects it is typing into its own terminal (AuraOS UI), it must require explicit Human-in-the-Loop authorization before hitting "Enter".

---

## Next Action
To begin the JARVIS transformation, we can start with **Phase 1: The Browser Synapse** for immediate LeetCode monitoring, **Phase 5: Autonomous Security Core** for defense, or **Phase 6: Host OS Actuation** to restore physical control.
