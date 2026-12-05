/**
 * Skill Runner: interface only in Phase 0.
 *
 * Two kinds of skill:
 *  - prompt_only: SKILL.md instructions only (e.g. hiring-panel). Our worker runs
 *    them as parallel Claude API calls, which lets the UI stream each reviewer
 *    as a separate card.
 *  - needs_sandbox: the skill runs scripts or edits files. These go to Claude
 *    Managed Agents, which gives each session its own container.
 *
 * Every third-party skill is reviewed before use (skills.review_status) and keeps
 * its license and attribution.
 */

export type SkillKind = "prompt_only" | "needs_sandbox";

export interface SkillRunInput {
  skillSlug: string;
  userId: string;
  resumeVersionId: string;
  /** Optional target job; many resume skills work better with a posting. */
  jobId?: string;
}

export type SkillRunEvent =
  | { type: "step_started"; stepId: string; label: string }
  | { type: "step_output"; stepId: string; text: string }
  | { type: "step_finished"; stepId: string }
  | { type: "resume_revision"; content: string }
  | { type: "done"; skillRunId: string }
  | { type: "error"; message: string };

export interface SkillRunner {
  /** Streams events so the editor can show progress and a diff as it happens. */
  run(input: SkillRunInput): AsyncIterable<SkillRunEvent>;
}

export * from "./resume";
