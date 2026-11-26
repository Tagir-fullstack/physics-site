# Monitoring variants: behavior contract

Scope: laboratory variant lists and expected-result/archive links. This captures existing Clement behavior and the explicitly requested electrostatics alignment, not a change to permissions or submission policy.

| Capability | Canonical owner / source | Allowed behavior | Verification |
| --- | --- | --- | --- |
| List styling | assessment-monitor.css; ClementVariants.tsx | Narrow container, one panel, shared toolbar/table/actions | Browser desktop, mobile and themes |
| Search and sorting | Clement variants list + server-scoped electrostatics API | Local immediate filtering of loaded scoped profiles; clear returns focus; name/variant order | Browser multi-page fixture; filters combine |
| Group select | Native select, group values from scoped profiles | All groups or one existing group | Browser keyboard/change |
| Result links | ElectrostaticsExpected and ElectroResultsPreview | Open expected result for any assigned profile; archive link only for existing submission | Browser link targets |
| Destructive action | DeleteStudentButton + student-profile deleteStudent API | Admin only, explicit typed confirmation, pessimistic server mutation | Existing server authorization tests; browser cancel only |
| Recovery | student-profile issueRecovery API, existing Clement workflow | Admin-only, short-lived one-time link, pending disables duplicate calls, error and copy fallback | Browser mocked mutation; server access tests |
| Async scope | useApiClient; AbortController | Cancel stale list requests on account/route changes; never display another account's profiles or recovery token | Browser aborted/late request fixture |
| Review | Existing electrostatics detail/reviewVersion | Preserve history, status/comment editing and version conflict protection | Existing API tests |

Only list display and controls are aligned. New submissions remain disabled. Teacher routes retain their scoped list and do not expose admin recovery/deletion controls.

Molecular assessment: the shared assessment/session APIs own admission, deadlines, autosave, weighted grading and scheduled release. Public tasks must never contain computed expected answers or solutions. Submitted-but-sealed payloads contain aggregate grades only; admin review remains privileged. The molecular period has 4 maximum points; score storage uses integer hundredths. Generated full-task fingerprints are globally unique in the existing database index. Basic/PRO never changes exam admission or grants preview privileges.


Electrostatics instrument: the device owns the numerical field grid. Solve once per selected variant in a Web Worker; probe readings, measured-point connectivity and normal checks run locally without instrument API calls. Keep the grid inside the resident worker; never put it in React state. Ready references are absent from student UI and require the existing teacher/admin monitor API. Basic keeps its analogue meter. Preserve authenticated profile access, teacher ownership checks and existing drafts. Obfuscation and isolated console decoys only raise extraction effort; do not claim the local model is impossible to inspect. Decoy calls must never modify the actual map, measurements, drafts or exports.

Assessment projector is an explicit, reversible full-viewport display of the selected session’s authorized participant roster. It refreshes every three seconds independently of the normal list pause, keeps surname ordering stable, offers auto-fit/manual columns and group selection, and returns to the unchanged list on close. The overlay fills the viewport without a native fullscreen action. All participants of the selected session are shown by default, with active/completed filters restricted to that same roster. Match work to participants by the server-provided attempt ID, never by name. Opening refreshes immediately; slow refreshes do not overlap and initial fetching is distinct from a connection error. Cards show surname, first name and event count only; scores, answers, and destructive actions remain in the normal monitor. Recorded events and hidden pages are red with text labels. Loss of refresh marks the feed stale and keeps retrying. An unobserved return is not proof of cheating. Proposed 20-second review locks remain an unimplemented idea in docs/ideas/assessment-review-lock.md.

Current-assessment cards use only surname, first name and event count. The session roster above the participant table is authoritative, including joined participants who have no attempt yet. Completed previews never include other sessions or period-wide results.
