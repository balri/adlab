import { createLabStatusMeta } from "./createLabStatusMeta";

describe("createLabStatusMeta", () => {
	it("does not report all answers when a stored answer is no longer valid", () => {
		const meta = createLabStatusMeta({
			stageSummaries: [
				{
					isComplete: false,
					correctAnswer: "current answer",
					challengeType: "SingleChoice",
				},
				{ isComplete: false, challengeType: "SingleChoice" },
			],
			stagesTotalCount: 2,
			numAnswers: 2,
		});

		expect(meta.hasAllAnswers).toBe(false);
		expect(meta.incompleteStagesWithAnswerCount).toBe(1);
	});

	it("reports all answers when every current stage has a valid answer", () => {
		const meta = createLabStatusMeta({
			stageSummaries: [
				{
					isComplete: false,
					correctAnswer: "answer one",
					challengeType: "SingleChoice",
				},
				{
					isComplete: false,
					correctAnswer: "answer two",
					challengeType: "SingleChoice",
				},
			],
			stagesTotalCount: 2,
			numAnswers: 2,
		});

		expect(meta.hasAllAnswers).toBe(true);
	});
});
