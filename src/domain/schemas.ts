import { z } from "zod";
import { CATEGORIES } from "./ladder";

const SeveritySchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
const IssueIdSchema = z.union([z.number().int().positive(), z.uuid()]);
export const DatabaseIssueIdSchema = z.uuid();

export const CreateIssueSchema = z.object({
  title: z.string().trim().min(5, "Title must be at least 5 characters.").max(120, "Title must be 120 characters or fewer."),
  cat: z.enum(CATEGORIES),
  declaredSev: SeveritySchema,
  desc: z.string().trim().max(2000, "Details must be 2,000 characters or fewer."),
  photos: z.array(z.string().min(1, "Photo data cannot be empty.")).max(4, "You can attach up to 4 photos per issue."),
}).strict();

// Server requests deliberately omit browser photo data. Photos are uploaded
// through the secure Storage pipeline planned for Phase 3.2.
export const CreateIssueRequestSchema = CreateIssueSchema.omit({ photos: true }).extend({
  areaId: DatabaseIssueIdSchema,
}).strict();

export const VoteSchema = z.object({ issueId: IssueIdSchema }).strict();

export const FlagSchema = z.object({
  issueId: IssueIdSchema,
  reason: z.string().trim().min(3).max(1000).default("Reported as potentially inaccurate"),
}).strict();

export const AuthorityActionSchema = z.object({
  issueId: IssueIdSchema,
  action: z.enum(["resolve", "no_funds"]),
}).strict();

export const PledgeSchema = z.object({ issueId: IssueIdSchema }).strict();

export type CreateIssueInput = z.infer<typeof CreateIssueSchema>;
export type VoteInput = z.infer<typeof VoteSchema>;
export type FlagInput = z.infer<typeof FlagSchema>;
export type AuthorityActionInput = z.infer<typeof AuthorityActionSchema>;
export type PledgeInput = z.infer<typeof PledgeSchema>;
