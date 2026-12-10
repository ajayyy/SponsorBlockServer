import { db } from "../databases/databases";
import { config } from "../config";
import { Request, Response } from "express";
import { Logger } from "../utils/logger";

const maxRewardTimePerSegmentInSeconds = config.maxRewardTimePerSegmentInSeconds ?? 86400;

export async function getWrapped(req: Request, res: Response): Promise<void> {
    try {
        const year = req.query?.year;
        const userID = req.query?.userID;
        if (!year || typeof year !== "string"
                || !["2026", "2025", "2024", "2023", "2022", "2021", "2020", "2019", "alltime"].includes(year) || !userID) {
            res.status(400).send();
            return;
        }

        const startTime = year === "alltime" ? 0 : new Date(parseInt(year), 0, 1).getTime();
        const endTime = year === "alltime" ? Infinity : new Date(parseInt(year) + 1, 0, 1).getTime();

        const totalMinutesSaved = (await db.prepare("get", 'SELECT SUM(((CASE WHEN "endTime" - "startTime" > ? THEN ? ELSE "endTime" - "startTime" END) / 60) * "views") as "minutesSaved" FROM "sponsorTimes" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ?', [maxRewardTimePerSegmentInSeconds, maxRewardTimePerSegmentInSeconds, userID, startTime, endTime], { useReplica: true }))
            ?.minutesSaved;

        const topSubmissions = await db.prepare("all", `SELECT "videoID", MAX("views") FROM "sponsorTimes" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ? GROUP BY "videoID" ORDER BY MAX("views") DESC LIMIT 10`, [userID, startTime, endTime]);

        const quickestSubmissions = await db.prepare("all", `SELECT s."videoID", MIN("timeSubmitted") - "published" * 1000 as diff, MIN("timeSubmitted"), "published", "title", "channelID" FROM "sponsorTimes" s RIGHT JOIN "videoInfo" v ON s."videoID" = v."videoID" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ? AND "published" != 0 GROUP BY s."videoID", v."published", v."title", v."channelID" ORDER BY (MIN("timeSubmitted") - "published" * 1000) ASC LIMIT 10`, [userID, startTime, endTime]);

        const submissionsPerChannel = await db.prepare("all", `SELECT COUNT(*) as count, "channelID" FROM "sponsorTimes" s RIGHT JOIN "videoInfo" v ON s."videoID" = v."videoID" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ? AND "channelID" != '' AND "channelID" IS NOT NULl GROUP BY "channelID" ORDER BY COUNT(*) DESC LIMIT 10`, [userID, startTime, endTime]);
        const skipsPerChannel = await db.prepare("all", `SELECT SUM("views") as skips, "channelID" FROM "sponsorTimes" s RIGHT JOIN "videoInfo" v ON s."videoID" = v."videoID" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ? AND "channelID" != '' AND "channelID" IS NOT NULl GROUP BY "channelID" ORDER BY SUM("views") DESC LIMIT 10`, [userID, startTime, endTime]);

        const submissionsPerVideo = await db.prepare("all", `SELECT COUNT(*) as count, s."videoID" FROM "sponsorTimes" s RIGHT JOIN "videoInfo" v ON s."videoID" = v."videoID" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ? GROUP BY s."videoID" ORDER BY COUNT(*) DESC LIMIT 10`, [userID, startTime, endTime]);
        const skipsPerVideo = await db.prepare("all", `SELECT SUM("views") as skips, s."videoID" FROM "sponsorTimes" s RIGHT JOIN "videoInfo" v ON s."videoID" = v."videoID" WHERE "userID" = ? AND "timeSubmitted" > ? AND "timeSubmitted" < ? GROUP BY s."videoID" ORDER BY SUM("views") DESC LIMIT 10`, [userID, startTime, endTime]);

        const username = await db.prepare("get", `SELECT "userName" FROM "userNames" WHERE "userID" = ?`, [userID], { useReplica: true });

        res.send({
            username: username?.userName,
            sponsorBlock: {
                totalMinutesSaved,
                topSubmissions,
                quickestSubmissions,
                submissionsPerChannel,
                skipsPerChannel,
                submissionsPerVideo,
                skipsPerVideo
            }
        });

    } catch (e) {
        Logger.error(e as string);
        res.sendStatus(500);
    }
}