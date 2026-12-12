import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router, protectedProcedure } from "./_core/trpc";
import { z } from "zod";
import {
  getHackathons,
  getHackathonById,
  createSubmission,
  getPendingSubmissions,
  getSubmissionById,
  approveSubmission,
  rejectSubmission,
  addFavorite,
  removeFavorite,
  isFavorited,
  getUserFavorites,
  logAdminAction,
} from "./db";
import { judgeProject, judgeProjectChat, extractHackathonDetails, classifyDifficulty } from "./services/aiJudge";
import { extractHackathonFromURL, SAMPLE_HACKATHONS } from "./services/ingestion";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // ============ HACKATHON QUERIES ============
  hackathons: router({
    list: publicProcedure
      .input(
        z.object({
          source: z.string().optional(),
          mode: z.string().optional(),
          difficulty: z.string().optional(),
          search: z.string().optional(),
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        try {
          const results = await getHackathons(input);
          return results || SAMPLE_HACKATHONS.slice(0, input.limit);
        } catch (error) {
          console.error("[API] Error fetching hackathons:", error);
          return SAMPLE_HACKATHONS.slice(0, input.limit);
        }
      }),

    byId: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const hackathon = await getHackathonById(input.id);
        return hackathon;
      }),
  }),

  // ============ SUBMISSIONS ============
  submissions: router({
    create: protectedProcedure
      .input(
        z.object({
          url: z.string().url(),
          title: z.string().optional(),
          description: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        try {
          // Extract data from URL
          const extracted = await extractHackathonFromURL(input.url);

          const submissionId = await createSubmission({
            userId: ctx.user.id,
            url: input.url,
            title: input.title || extracted?.title,
            description: input.description || extracted?.description,
            source: new URL(input.url).hostname,
            extractedData: extracted,
          });

          return { success: !!submissionId, submissionId };
        } catch (error) {
          console.error("[API] Error creating submission:", error);
          throw new Error("Failed to create submission");
        }
      }),

    pending: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user?.role !== "admin") {
        throw new Error("Unauthorized");
      }

      return await getPendingSubmissions();
    }),

    approve: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user?.role !== "admin") {
          throw new Error("Unauthorized");
        }

        const success = await approveSubmission(input.id);
        if (success) {
          await logAdminAction(ctx.user.id, "approve_submission", input.id, "submission");
        }

        return { success };
      }),

    reject: protectedProcedure
      .input(z.object({ id: z.number(), reason: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user?.role !== "admin") {
          throw new Error("Unauthorized");
        }

        const success = await rejectSubmission(input.id, input.reason);
        if (success) {
          await logAdminAction(ctx.user.id, "reject_submission", input.id, "submission", { reason: input.reason });
        }

        return { success };
      }),
  }),

  // ============ FAVORITES ============
  favorites: router({
    add: protectedProcedure
      .input(z.object({ hackathonId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const success = await addFavorite(ctx.user.id, input.hackathonId);
        return { success };
      }),

    remove: protectedProcedure
      .input(z.object({ hackathonId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const success = await removeFavorite(ctx.user.id, input.hackathonId);
        return { success };
      }),

    check: protectedProcedure
      .input(z.object({ hackathonId: z.number() }))
      .query(async ({ input, ctx }) => {
        const isFav = await isFavorited(ctx.user.id, input.hackathonId);
        return { isFavorited: isFav };
      }),

    list: protectedProcedure.query(async ({ ctx }) => {
      return await getUserFavorites(ctx.user.id);
    }),
  }),

  // ============ AI JUDGE ============
  judge: router({
    evaluate: publicProcedure
      .input(
        z.object({
          description: z.string(),
          githubUrl: z.string().url().optional(),
          skillLevel: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
        })
      )
      .mutation(async ({ input }) => {
        try {
          const feedback = await judgeProject(input.description, input.githubUrl, input.skillLevel);
          return feedback;
        } catch (error) {
          console.error("[API] Error judging project:", error);
          throw new Error("Failed to evaluate project");
        }
      }),

    chat: publicProcedure
      .input(
        z.object({
          messages: z.array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string(),
            })
          ),
          skillLevel: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
        })
      )
      .mutation(async ({ input }) => {
        try {
          const stream = await judgeProjectChat(input.messages, input.skillLevel);

          // Collect stream into a single response
          let fullResponse = "";
          for await (const chunk of stream) {
            if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
              fullResponse += chunk.delta.text;
            }
          }

          return { message: fullResponse };
        } catch (error) {
          console.error("[API] Error in judge chat:", error);
          throw new Error("Failed to process chat message");
        }
      }),
  }),

  // ============ DEMO DATA ============
  demo: router({
    hackathons: publicProcedure.query(() => {
      return SAMPLE_HACKATHONS;
    }),
  }),
});

export type AppRouter = typeof appRouter;
