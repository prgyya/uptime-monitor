# AI Development Log (Code0)

Tool: Code0 (CodeZero) VS Code extension, chat provider OpenRouter (free model, "Auto (free)"), mode "asks first", so Code0 had to ask before editing files or running commands.

## Setup notes
- Signed in to Frigga through the extension and connected OpenRouter. The chat first defaulted to the Copilot provider, which was not set up, so I switched it to OpenRouter.
- The "Add a repository" command (`code0.addRepository`) failed with "Cannot read properties of undefined (reading 'split')". While investigating, I found my git remote had mismatched fetch and push URLs and fixed it. The error may be an extension bug, so I did not rely on repository indexing and used the chat directly.
- I approved only read-only commands (such as `git status` and `git log`) and did not use "Allow always".

### Task 1: Review of the check logic (checker.js)
- What I asked Code0: Review checker.js for timeout, error-handling or performance problems, and what happens if a URL redirects or hangs.
- How it helped: Confirmed the 10s timeout, the try/catch that returns a "down" result, the 5-redirect cap, and why Promise.allSettled is used.
- What I verified myself: A redirect loop gave isUp false with ERR_FR_TOO_MANY_REDIRECTS. A 4xx response (httpbin 400) was recorded as down with its status code. A nonexistent domain gave ENOTFOUND. A working URL was up. Results were visible in Compass. I did not test a real hanging URL.
- What it missed or got wrong: It suggested raising the timeout and called the lack of caching a problem, which does not apply to a monitor. It did not mention the full response body being downloaded, silent failures in allSettled, or SSRF risk.
- Final outcome: No code changes. Limitations documented in the README.