import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getAdventure, getAdventuresPlatform } from "../_lib/groundspeak.js";
import {
	deleteStoredAnswer,
	getNumAnswers,
	getStoredAnswers,
	upsertAnswer,
} from "../_lib/database.js";
import { calculateAnswer, checkAnswer } from "../_lib/answer.js";
import { LabStage } from "../../src/types.js";
import { createLabStatusMeta } from "../../src/utils/createLabStatusMeta.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
	if (req.method !== "GET") {
		res.status(405).json({ error: "Method not allowed" });
		return;
	}

	const authHeader = req.headers.authorization;
	if (!authHeader?.startsWith("Bearer ")) {
		res.status(401).json({ error: "Unauthorized" });
		return;
	}

	const accessToken = authHeader.substring(7);
	const platform = getAdventuresPlatform(req.headers);

	const guid = req.query.guid;
	if (typeof guid !== "string" || guid.length === 0) {
		res.status(400).json({ error: "guid path param is required" });
		return;
	}

	try {
		const lab = await getAdventure(guid, accessToken, platform);
		const userGuid = req.cookies.userGuid;

		const storedAnswers = await getStoredAnswers(guid);

		const answerMap = new Map(
			storedAnswers.map((row) => [row.stage_guid, row.calculated_answer]),
		);

		const stageSummaries = await Promise.all(
			lab.stageSummaries.map(async (stage: LabStage) => {
				let calculatedAnswer = answerMap.get(stage.id);
				let hasStaleStoredAnswer = false;

				if (userGuid) {
					// Answer may have changed since storage
					if (calculatedAnswer !== undefined) {
						const isAnswerCorrect = checkAnswer(
							userGuid,
							stage,
							calculatedAnswer,
						);
						if (!isAnswerCorrect) {
							hasStaleStoredAnswer = true;
							calculatedAnswer = undefined;
						}
					}

					if (calculatedAnswer === undefined) {
						calculatedAnswer = calculateAnswer(userGuid, stage);

						if (calculatedAnswer !== null) {
							await upsertAnswer(
								guid,
								stage.id,
								calculatedAnswer,
							);
						} else if (hasStaleStoredAnswer) {
							await deleteStoredAnswer(guid, stage.id);
						}
					}
				}

				return {
					...stage,
					correctAnswer: calculatedAnswer ?? null,
				};
			}),
		);
		const stagesTotalCount = stageSummaries.length;
		const [{ count }] = await getNumAnswers(guid);

		res.setHeader("Cache-Control", "no-store");
		res.status(200).json({
			...lab,
			stageSummaries,
			stagesTotalCount,
			meta: createLabStatusMeta({
				stageSummaries,
				stagesTotalCount,
				ownedByUser: lab.ownerPublicGuid === userGuid,
				numAnswers: Number(count),
			}),
		});
	} catch (err) {
		res.status(502).json({ error: (err as Error).message });
	}
}
