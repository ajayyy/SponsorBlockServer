import { db } from "../databases/databases";
import { getVideoDetails } from "./getVideoDetails";
import { Logger } from "./logger";

const sleepTime = 2000;
export async function startVideoInfoUpdateJob() {
    let videoID = "";
    try {
        const nextJobs = await db.prepare("all", `SELECT s."videoID" FROM "sponsorTimes" s JOIN "videoInfo" v ON s."videoID" = v."videoID" WHERE "timeSubmitted" > 1767225600000 AND published = 0 ORDER BY views DESC LIMIT 20 OFFSET ?`, [Math.floor(Math.random() * 30000 + 50)]);
        const nextJob = nextJobs.length > 0 ? nextJobs[Math.floor(Math.random() * nextJobs.length)] : null;

        if (nextJob?.videoID) {
            videoID = nextJob?.videoID;

            const videoDetails = await getVideoDetails(videoID, true);
            if (videoDetails && videoDetails.published) {
                Logger.info(`Got video info update for ${videoID} (${videoDetails.authorId})`);
                await db.prepare("run", `UPDATE "videoInfo" SET "published" = ? WHERE "videoID" = ?`, [videoDetails.published, videoID]);
                if (videoDetails.authorId) {
                    await db.prepare("run", `UPDATE "videoInfo" SET "channelID" = ? WHERE "videoID" = ?`, [videoDetails.authorId, videoID]);
                }
                if (videoDetails.title) {
                    await db.prepare("run", `UPDATE "videoInfo" SET "title" = ? WHERE "videoID" = ?`, [videoDetails.title, videoID]);
                }
            } else {
                Logger.info(`Failed to get video info update for ${videoID}`);
            }
        } else {
            // No more to fix
            return;
        }
    } catch (e) {
        Logger.error(`Failed to update video info for ${videoID}. Error: ${e}`);
    }

    setTimeout(() => { startVideoInfoUpdateJob().catch(Logger.error) }, sleepTime);
}