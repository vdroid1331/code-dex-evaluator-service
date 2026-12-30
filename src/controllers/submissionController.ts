import { Request, Response } from 'express';

import logger from '../config/logger';
import { CreateSubmissionDto } from '../dtos/CreateSubmissionDto';


export function addSubmission(req: Request, res: Response) {
    const submissionDto = req.body as CreateSubmissionDto;
    logger.debug({ problemId: submissionDto.problemId, language: submissionDto.language }, "received a submission");
    // TODO: Add validation using zod

    return res.status(201).json({
        success: true,
        error: {},
        message: 'Successfully collected the submission',
        data: submissionDto
    });
}