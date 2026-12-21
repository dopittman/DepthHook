# A small Codex engineering team

Use one main Codex thread for each active project milestone. It owns delivery. Start specialists only when there is an assignment for them. The starter defines UI, firmware, gameplay and verification roles and uses Codex's built-in worker for general coding and explorer for discovery.

## Set up a repository

1. Extract the ZIP into a temporary folder. The starter includes a hidden `.codex` directory. On macOS, Shift–Command–period shows hidden files in Finder.
2. In a repo with no Codex configuration, copy `AGENTS.md` and the entire `.codex` directory into the repository root. With existing configuration, append the relevant guidance to the existing `AGENTS.md`, merge the three keys into its existing or new `[agents]` table, and copy the desired role files into `.codex/agents/`. Resolve any name collisions deliberately. The README can stay outside your repo.
3. Open that repository as a trusted project in local Codex and start a new main thread. Add project-specific build commands, devices or simulators, and acceptance checks to your repository guidance if they are missing.
4. Try the short exercise below. In the desktop app, inspect the specialist activity from the main thread. In the CLI use `/subagents`. You can ask the main thread to relay instructions to a named specialist.

### Check delegation and the return path

> Use one verifier subagent at low effort. Have it find the documented test entry point and send you one question about which target I want verified. Relay the question to me, pass my answer back to that same specialist, and have it report the exact command for my chosen target. Leave the repo untouched.

You should see one specialist, a question in the main conversation, and a final command tied to your answer. If the role is missing, check the trusted repo root, hidden directory and fresh thread first.

## Run a milestone

> Own this milestone through a verified build. Add controller remapping to the settings screen. Players must be able to rebind an action, cancel a change and retain the binding after restart. Follow the repo's delegation rules. Use the existing issue for context. Bring me any decision that changes player-visible behavior.

The lead can first settle the binding interface. The UI and gameplay engineers can then implement the screen and persistence in distinct files. If both need to touch a scene, assign one owner to that scene. A meaningful human question is what to do when two actions request the same button. Once you answer, the lead sends the same decision to both engineers and exercises the conflict case after integration.

## Control effort and spend

The starter caps concurrent specialist threads at two and gives newly spawned specialists medium effort by default. The role files omit a fixed model and effort so the same UI or firmware specialist can handle an easy or hard assignment. Use levels supported by the active model. A role file that pins effort takes precedence over a spawn request. [Codex subagent configuration](https://learn.chatgpt.com/docs/agent-configuration/subagents)

| Assignment | Starting point | Example |
| --- | --- | --- |
| Small change in one known place | Main thread alone | Correct a menu label and run the existing UI check |
| Bounded discovery | Low effort, one specialist if useful | Locate the board's linker script and report its path |
| Implementation with a clear interface | Medium effort | Add input persistence against the agreed schema |
| Expensive uncertainty | High effort for the specific question | Explain intermittent sample loss at DMA buffer wrap using a trace and the driver code |

Example steering request: “Keep UI implementation at medium. Give the firmware timing investigation high effort and pass it the trace and the buffer ownership contract.” Choose effort when launching the assignment. If you need a different level later, hand the evidence and remaining question to a new assignment at that level.

Concurrency controls peak activity. Total usage also depends on the number of assignments, context size, reasoning and retries. Give specialists relevant paths and a short brief, keep raw logs in the workspace, and reuse answers to shared questions. For comparable milestones, record usage where the client exposes it, elapsed time and rework. Keep a role or higher effort when it repeatedly earns its cost.

## Optional Dot for work between sessions

Give one Dot responsibility for milestones, blockers and contacting you. Keep the technical decisions and integrated result in the Codex project thread. Give the Dot a project identifier, the milestone or task link it can access, and a contact method. For local repo work connect the intended machine through the Dot profile and keep it online with the ChatGPT app open. [Working with a Dot](https://learn.chatgpt.com/docs/dots)

> Track this project through the controller-remapping milestone. Continue the existing Codex task when it is accessible. Ask me in ChatGPT when the team needs a player-facing decision. Relay my answer to the project lead, confirm it reached the task, and tell me when there is a build I can play. Keep routine engineering discussion in Codex.

If you switch machines or start a new session, hand off the task link, latest accepted decisions, remaining work and verification status. Dot-managed Codex work counts toward the usual Codex usage limits. [Introducing dots](https://openai.com/index/introducing-dots/)
