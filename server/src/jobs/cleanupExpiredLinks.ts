import { Queue, Worker } from "bullmq";
import { redisConnection } from "../lib/redis";
import { prisma } from "../lib/prisma";

const QUEUE_NAME = "cleanup-expired-links";

export const cleanupQueue = new Queue(QUEUE_NAME, { connection: redisConnection });

export const cleanupWorker = new Worker(
  QUEUE_NAME,
  async () => {
    const now = new Date();

    // Find expired links first (with file + owner info) before deleting them
    const expiredLinks = await prisma.shareLink.findMany({
      where: { expiresAt: { lt: now } },
      include: { file: { select: { name: true, ownerId: true } } },
    });

    if (expiredLinks.length > 0) {
      // Create a notification per affected user
      await prisma.notification.createMany({
        data: expiredLinks.map((link: typeof expiredLinks[number]) => ({
          userId: link.file.ownerId,
          message: `Your share link for "${link.file.name}" has expired and was removed.`,
        })),
      });
    }

    const result = await prisma.shareLink.deleteMany({
      where: { expiresAt: { lt: now } },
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