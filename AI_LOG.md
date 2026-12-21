# AI Development Log (Code0)

Tool: Code0 (CodeZero) VS Code extension, chat provider OpenRouter (free model, "Auto (free)"), mode "asks first", so Code0 had to ask before editing files or running commands. I approved only read-only commands (such as `git status` and `git log`) and did not use "Allow always".

## Setup notes
- Signed in to Frigga through the extension and connected OpenRouter. The chat first defaulted to the Copilot provider, which was not set up, so I switched it to OpenRouter.
- The "Add a repository" command (`code0.addRepository`) failed with "Cannot read properties of undefined (reading 'split')". While investigating, I found my git remote had mismatched fetch and push URLs and fixed it. The error may be an extension bug, so I did not rely on repository indexing and used the chat directly.

## Other AI tools
Besides Code0, I used general-purpose AI assistants (Claude and ChatGPT) for project planning, scaffolding, troubleshooting and the SSRF hardening of `checker.js`. I ran, tested and reviewed that code myself, and I can explain how every part works. Code0 was used for the reviews and analysis documented below.

---

### Task 1: Review of the check logic (checker.js)
- **What I asked Code0:** Review `checker.js` for timeout, error-handling or performance problems, and what happens if a URL redirects or hangs.
- **How it helped:** Confirmed the 10-second timeout, the try/catch that returns a "down" result instead of throwing, the 5-redirect cap, and why `Promise.allSettled` is used so one failing service cannot stop the others.
- **What I verified myself:** A redirect loop gave `isUp: false` with `ERR_FR_TOO_MANY_REDIRECTS` before the later hardening. A 4xx response (httpbin 400) was recorded as down with its status code. A nonexistent domain gave `ENOTFOUND`. A working URL was up. Results were visible in Compass. I did not test a real hanging URL.
- **What it missed or got wrong:** It suggested raising the timeout and called the lack of caching a problem, which does not apply to a monitor. It did not mention SSRF risk, the lack of a concurrency limit, or silent failures in `allSettled`.
- **Final outcome:** The review itself changed no code. Afterwards `checker.js` was hardened: private and local addresses are blocked using `ipaddr.js`, redirect following is disabled, and scheduled checks are limited to 10 at a time. I implemented these changes with Claude's guidance and applied them to `checker.js`. I tested localhost, private IPv4, private IPv6, a public IP, a working website, an HTTP 400 response, a nonexistent domain and a redirect loop. The checker tests passed.

---

### Task 2: Review of authentication code
- **What I asked Code0:** Review `User.js`, `auth.js` middleware and `auth.controller.js` for security problems or bugs, and explain why `select: false` is used on the password field.
- **How it helped:** Explained that `select: false` keeps the password hash out of query results by default, and that the login controller needs `.select('+password')` to compare the hash. It also suggested hardening ideas: a password-strength policy, rate limiting, JWT revocation, environment variable validation, and trimming the fields returned by `/me`.
- **What I verified myself:** In Postman: registration returned 201, a duplicate email 409, invalid input 400, a wrong password 401, and `/me` returned the user with a token and 401 without one. In Compass the stored password was a bcrypt hash. The automated auth tests also pass.
- **What it missed or got wrong:** It found no critical bug in the authentication flow. Its other points (password policy, rate limiting) are hardening improvements, not proof that the existing flow is broken.
- **Final outcome:** I used the review to understand the design and listed the improvements as limitations in the README. I made no authentication code changes because of it.

---

### Task 3: Review of frontend error handling
- **What I asked Code0:** Review `api.js`, `AuthContext.jsx`, `AuthPage.jsx`, `Dashboard.jsx` and `ServiceDetail.jsx` to trace API failures, loading states and user-facing error messages, without modifying files.
- **How it helped:** Traced how the JWT is attached by the Axios request interceptor, how a 401 logs the user out, how error messages are extracted, and which component handles each API call. It pointed out that the dashboard's add, pause and delete actions have no loading guard, so a fast double click could send duplicate requests.
- **What I verified myself:** I did not reproduce the double-submit issue before fixing it. After the review, I added loading guards to the Add, Pause/Resume and Delete actions in `Dashboard.jsx` with help from ChatGpt. I then tested all three actions manually and they work correctly.
- **What it missed or got wrong:** I found no incorrect finding. Some points, such as stale data after a partial failure on the detail page, are usability concerns and not crashes.
- **Final outcome:** The review itself changed no files. I then added the loading guards to `Dashboard.jsx` as described above.

---

### Task 4: Backend test coverage review
- **What I asked Code0:** Review the Jest and Supertest tests in `server/tests` (`auth.test.js`, `checker.test.js`, `health.test.js`, `service.test.js`), identify missing edge cases and suggest additional tests.
- **How it helped:** Summarised what each suite covers and suggested more cases: short-password and missing-field validation for auth, the manual check endpoint, and more unauthorized-request cases.
- **What I verified myself:** I ran `npm test` before and after additions. The additional tests (including `checker.test.js`) were written with help from ChatGPT, and I ran and read them. All 4 suites and 21 tests pass.
- **What it missed or got wrong:** Code0 reported that SSRF protection was absent from the checker. That was wrong: I checked the current `checker.js` and the passing checker tests, and the protection exists. I also did not adopt its redirect-following suggestions, because redirects are intentionally disabled.
- **Final outcome:** No files were changed by the review itself. The result was 4 suites and 21 passing tests.

### Task 5: Final project review
- **What I asked Code0:** Review the project structure, backend, frontend, README and AI_LOG for important bugs, security concerns and documentation mismatches without modifying any files.
- **How it helped:** Identified possible improvements, including graceful server shutdown, authentication rate limiting and better frontend network error messages.
- **What I verified myself:** Checked its findings against the source code, particularly the SSRF protection, redirect configuration, dashboard loading guards and MongoDB TTL index. I also compared the findings with the README and existing test results.
- **What it missed or got wrong:** It incorrectly flagged a redirect-based SSRF bypass despite maxRedirects: 0, overlooked the existing dashboard loading guards and misunderstood how MongoDB TTL expiration works. Its suggested PID-file locking approach was also unsuitable for this Windows-based project.
- **Final outcome:** No files were changed during the review. I rejected the incorrect findings and kept the remaining suggestions as possible future improvements.