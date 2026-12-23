import { BadRequestException, Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ProcessCopilotQueryUseCase } from '../../../core/application/use-cases/ProcessCopilotQueryUseCase';
import { UserQuery } from '../../../core/domain/entities/UserQuery';
import { RefusedQueryError } from '../../../core/domain/errors/errors';
import { AuthenticatedRequest, AuthGuard, UserThrottlerGuard } from './guards';

const MAX_QUESTION_LENGTH = 500;

@Controller('api/v1/copilot')
export class CopilotController {
    constructor(@Inject(ProcessCopilotQueryUseCase) private readonly processQuery: ProcessCopilotQueryUseCase) {}

    /** The answer is streamed as Server-Sent Events: progress first, then "done" or "error". */
    @Post('ask')
    @HttpCode(200)
    @UseGuards(AuthGuard, UserThrottlerGuard)
    async ask(@Body() body: { question?: unknown }, @Req() req: AuthenticatedRequest, @Res() res: Response): Promise<void> {
        const question = body?.question;
        if (typeof question !== 'string' || question.trim().length === 0) {
            throw new BadRequestException('A question is required');
        }
        if (question.length > MAX_QUESTION_LENGTH) {
            throw new BadRequestException(`The question must have at most ${MAX_QUESTION_LENGTH} characters`);
        }

        const { managerId, role } = req.session!;

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        const send = (event: object) => res.write(`data: ${JSON.stringify(event)}\n\n`);

        try {
            const response = await this.processQuery.execute(
                new UserQuery(question, managerId, role),
                progress => send({ type: 'progress', ...progress })
            );
            send({ type: 'done', data: response });
        } catch (error) {
            // The details stay in the log: they may describe the database or the provider.
            console.error('[CopilotController] Error processing request:', error);
            const message = error instanceof RefusedQueryError
                ? 'This request cannot be answered.'
                : 'Something went wrong while answering. Please try again.';
            send({ type: 'error', message });
        }
        res.end();
    }
}
