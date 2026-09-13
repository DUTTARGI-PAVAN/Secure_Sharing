import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes";
import fileRoutes from "./routes/file.routes";
import shareRoutes from "./routes/share.routes";
import folderRoutes from "./routes/folder.routes";
import { scheduleCleanupJob } from "./jobs/cleanupExpiredLinks";
import teamRoutes from "./routes/team.routes";
import notificationRoutes from "./routes/notification.routes";

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/files", fileRoutes);
app.use("/api", shareRoutes);
app.use("/api/folders", folderRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/notifications", notificationRoutes);

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  scheduleCleanupJob();
});