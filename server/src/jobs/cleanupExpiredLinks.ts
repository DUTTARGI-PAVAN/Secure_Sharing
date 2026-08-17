import { Queue, Worker } from "bullmq";
import { redisConnection } from "../lib/redis";
import { prisma } from "../lib/prisma";

const QUEUE_NAME = "cleanup-expired-links";

export const cleanupQueue = new Queue(QUEUE_NAME, { connection: redisConnection });

export const cleanupWorker = new Worker(
  QUEUE_NAME,
  async () => {
    const now = new Date();

    const result = await prisma.shareLink.deleteMany({
      where: {
        expiresAt: { lt: now },
      },
    });

    console.log(`[cleanup] Removed ${result.count} expired share link(s) at ${now.toISOString()}`);
  },
  { connection: redisConnection }
);

cleanupWorker.on("failed", (job, err) => {
  console.error(`[cleanup] Job ${job?.id} failed:`, err);
});

export async function scheduleCleanupJob() {
    await cleanupQueue.upsertJobScheduler(
      "cleanup-scheduler",
      { every: 10 * 60 * 1000 }, // every 10 minutes
      {
        name: "cleanup-job",
        opts: {
          removeOnComplete: true,
          removeOnFail: true,
        },
      }
    );
    console.log("[cleanup] Scheduled recurring cleanup job (every 10 min)");
  }