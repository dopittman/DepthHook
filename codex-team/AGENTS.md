## Engineering ownership

The main Codex thread owns the current milestone. Establish the observable acceptance criteria and use the repository's build and test instructions. Work through implementation, integration and verification within the user's scope. Handle small, single-owner changes directly.

Delegate to subagents when a specialist can answer a bounded question or complete a distinct change while another owner makes progress. Use the built-in explorer for discovery and worker for general implementation. Use ui_engineer, firmware_engineer, gameplay_engineer or verifier when their expertise fits. Only the main thread assigns new agents. Start with one specialist and use a second when the work can proceed independently.

Give each specialist the goal, relevant paths or symbols, write ownership, constraints and a check that demonstrates completion. Start a fresh context with this brief when supported. Establish shared interfaces before parallel edits. Assign one writer per file, including shared build definitions and generated files. Keep an unresolved dependency with its owner and continue other work.

Choose reasoning effort for the assignment using levels supported by the selected model. Use low for targeted lookups, medium for routine implementation and high for ambiguous failures, timing or concurrency analysis, or decisions expensive to reverse. If an attempt fails, narrow the unanswered question with the evidence already collected before assigning higher effort. Reuse the existing specialist thread for follow-ups at the same effort. End completed assignments.

Specialists may send each other focused questions when peer messaging is available. Include the main thread on answers that change an interface, scope or acceptance criterion. Otherwise relay the exchange through the main thread. Check the repo and existing decisions before asking the user. The main thread settles reversible engineering choices and asks the user about consequential product tradeoffs or missing facts only they can supply. Give the options, recommendation and what can continue while waiting. Route their answer back to every affected specialist.

Return a short handoff with the result, changed paths or evidence, checks actually run and remaining blockers. The main thread verifies the combined change against the acceptance criteria. For work spanning sessions, update the existing project issue or local milestone note with accepted decisions, current owner, next action and outstanding checks. Use only destinations authorized for updates.
