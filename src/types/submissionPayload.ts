import { z } from "zod";

export const testCaseSchema = z.object({
    input: z.string(),
    output: z.string(),
    isSample: z.boolean().default(false),
});

export const submissionPayloadSchema = z.object({
    submissionId: z.string(),
    userId: z.string(),
    language: z.string(),
    code: z.string(),
    solutionPosition: z.object({
        offset: z.number().int().min(0),
        count: z.number().int().min(1),
    }).optional(),
    testCases: z.array(testCaseSchema).min(1),
});

export type TestCase = z.infer<typeof testCaseSchema>;
export type SubmissionPayload = z.infer<typeof submissionPayloadSchema>;
