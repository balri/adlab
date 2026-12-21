import CryptoJS from "crypto-js";
import { LabStage } from "../../src/types.js";

const POSSIBLE_NUMBER_QUESTIONS = [
	"how much",
	"how many",
	"date",
	"month",
	"year",
	"how old",
	"when",
	"number",
	"numeral",
	"digit",
	"how far",
	"what code",
];

const POSSIBLE_COLOURS = [
	"red",
	"green",
	"blue",
	"yellow",
	"black",
	"white",
	"pink",
	"purple",
	"orange",
	"brown",
];

const MONTHS = [
	"january",
	"february",
	"march",
	"april",
	"may",
	"june",
	"july",
	"august",
	"september",
	"october",
	"november",
	"december",
];

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

const ones = [
	"",
	"one",
	"two",
	"three",
	"four",
	"five",
	"six",
	"seven",
	"eight",
	"nine",
	"ten",
	"eleven",
	"twelve",
	"thirteen",
	"fourteen",
	"fifteen",
	"sixteen",
	"seventeen",
	"eighteen",
	"nineteen",
];

const tens = [
	"",
	"",
	"twenty",
	"thirty",
	"forty",
	"fifty",
	"sixty",
	"seventy",
	"eighty",
	"ninety",
];

const QUESTION_TYPES = [
	{
		matches: (question: string) =>
			/\bsi\s+(?:number|identification|identifier)\b/.test(question) ||
			/\bsign\s+(?:identification|identifier)\b/.test(question),
		candidates: () => signIdentifiers(),
	},
	{
		matches: (question: string) => /\b\d+\s*-?\s*digit\b/.test(question),
		candidates: (question: string) => {
			const match = question.match(/\b(\d+)\s*-?\s*digit\b/);

			if (!match) {
				return [];
			}

			const digits = Number(match[1]);

			if (digits > 6) {
				return [];
			}

			return digitRange(digits);
		},
	},
	{
		matches: (question: string) =>
			POSSIBLE_NUMBER_QUESTIONS.some((text) => question.includes(text)),
		candidates: () => numbers(),
	},
	{
		matches: (question: string) =>
			question.includes("colour") || question.includes("color"),
		candidates: () => POSSIBLE_COLOURS,
	},
	{
		matches: (question: string) => question.includes("letter"),
		candidates: () => LETTERS,
	},
	{
		matches: (question: string) => question.includes("month"),
		candidates: () => MONTHS,
	},
];

export const hashAnswer = (answer: string, userGuid: string) => {
	const normalizedAnswer = answer
		.replaceAll(/[\u2013\u2014]/g, "-")
		.replaceAll(/[\u2018\u2019]/g, "'")
		.replaceAll(/[\u201C\u201D]/g, '"')
		.replaceAll(" ", "");

	return CryptoJS.MD5((userGuid + normalizedAnswer).toLowerCase()).toString();
};

export const checkAnswer = (
	userGuid: string,
	stage: LabStage,
	answer: string,
): boolean => {
	const hashResult = hashAnswer(answer, userGuid);

	return (
		hashResult === stage.findCodeHashBase16v2 ||
		stage.answerCodeHashesBase16v2.includes(hashResult)
	);
};

const findMatchingAnswer = (
	userGuid: string,
	stage: LabStage,
	candidates: Iterable<string>,
): string | null => {
	for (const candidate of candidates) {
		if (checkAnswer(userGuid, stage, candidate)) {
			return candidate;
		}
	}

	return null;
};

const findMatchingPhrases = (
	userGuid: string,
	stage: LabStage,
	maxWords = 3,
): string | null => {
	const words = stage.description.match(/\b[\w'-]+\b/g) ?? [];

	for (let wordCount = 1; wordCount <= maxWords; wordCount++) {
		for (let i = 0; i <= words.length - wordCount; i++) {
			const candidate = words.slice(i, i + wordCount).join(" ");

			if (checkAnswer(userGuid, stage, candidate)) {
				return candidate;
			}
		}
	}

	return null;
};

const numbers = function* () {
	for (let i = 0; i <= 99999; i++) {
		yield String(i);

		if (i <= 100) {
			const inWords = numberToWords(i);

			yield inWords;
			yield inWords.replaceAll("-", "");
		}
	}
};

const digitRange = (digits: number): Iterable<string> => {
	const min = digits === 1 ? 0 : 10 ** (digits - 1);
	const max = 10 ** digits - 1;

	return (function* () {
		for (let i = min; i <= max; i++) {
			yield String(i);
		}
	})();
};

const signIdentifiers = function* () {
	for (let i = 1; i <= 9999; i++) {
		yield `si${String(i).padStart(4, "0")}`;
		yield `${String(i).padStart(4, "0")}`;
	}
};

export const calculateAnswer = (
	userGuid: string,
	stage: LabStage,
): string | null => {
	if (stage.challengeType === "MultiChoice") {
		return findMatchingAnswer(
			userGuid,
			stage,
			stage.multiChoiceOptions?.map(
				(option: { text: string }) => option.text,
			) ?? [],
		);
	}

	const question = stage.question.toLowerCase();

	for (const type of QUESTION_TYPES) {
		if (type.matches(question)) {
			const answer = findMatchingAnswer(
				userGuid,
				stage,
				type.candidates(question),
			);

			if (answer) {
				return answer;
			}
		}
	}

	// Finally, try words in the description.
	return findMatchingPhrases(userGuid, stage, 3);
};

function numberToWords(n: number): string {
	if (n === 100) {
		return "one hundred";
	}

	if (n < 20) {
		return ones[n];
	}

	return tens[Math.floor(n / 10)] + (n % 10 ? `-${ones[n % 10]}` : "");
}
