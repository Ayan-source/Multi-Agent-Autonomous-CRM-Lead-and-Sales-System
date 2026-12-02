import type { PrismaClient } from "../generated/prisma/client.ts";
import { validateWorkflowState } from "./ai/workflow-state.ts";
import { createWorkflowsService, WorkflowConflictError } from "./workflows.service.ts";
import { InputError } from "../validators/crm.validation.ts";
/** Queue only after saved decisions exist. This never supplies an approval itself. */
export async function resumeReadyCampaign(database: () => PrismaClient, runId: string) {
    const run = await database().workflowRun.findFirst({ where: { id: runId, autonomous: true, status: "paused" } });
    if (!run)
        return false;
    const state = validateWorkflowState(run.state);
    const input: {
        expectedVersion: number;
        reviewId?: string;
        draftId?: string;
        replyReviewId?: string;
    } = { expectedVersion: run.resumeVersion };
    if (state.stage === "fit_review") {
        const rows = await database().reviewItem.findMany({ where: { ownerId: run.ownerId, id: { in: state.reviewIds } }, select: { id: true, status: true } });
        if (!rows.length || rows.length !== state.reviewIds.length || rows.some(row => row.status === "pending"))
            return false;
        input.reviewId = rows[0].id;
    }
    else if (state.stage === "draft_review" || state.stage === "followup_draft_review") {
        const rows = await database().outreachDraft.findMany({ where: { ownerId: run.ownerId, sourceRunId: run.id, id: { in: state.draftIds } }, select: { id: true, status: true } });
        if (!rows.length || rows.length !== state.draftIds.length || rows.some(row => !["approved", "rejected"].includes(row.status)))
            return false;
        input.draftId = rows[0].id;
    }
    else if (state.stage === "reply_review") {
        const rows = await database().followUpReview.findMany({ where: { ownerId: run.ownerId, responseId: { in: state.replyIds }, response: { sourceRunId: run.id } }, select: { id: true, status: true } });
        if (!rows.length || rows.some(row => row.status === "pending"))
            return false;
        input.replyReviewId = rows[0].id;
    }
    else if (state.stage === "awaiting_reply") {
        if (!await database().leadResponse.count({ where: { ownerId: run.ownerId, sourceRunId: run.id, leadId: { in: state.leadIds }, id: { notIn: state.replyIds } } }))
            return false;
    }
    else if (state.stage === "icp_review") {
        const profile = await database().businessProfile.findFirst({ where: { id: run.profileId, ownerId: run.ownerId }, select: { selectedIcpId: true } });
        if (!profile?.selectedIcpId)
            return false;
    }
    else
        return false;
    try {
        await createWorkflowsService(database).resume(run.ownerId, run.id, input);
        return true;
    }
    catch (error) {
        if (error instanceof WorkflowConflictError || error instanceof InputError)
            return false;
        throw error;
    }
}
