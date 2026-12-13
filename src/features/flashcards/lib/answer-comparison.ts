export type AnswerMatchLevel = "exact" | "close" | "different";

export interface AnswerComparisonResult {
  level: AnswerMatchLevel;
  similarity: number;
  message: string;
}

function normalizeAnswerText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[.,!?;:'"()[\]{}]/g, "")
    .replace(/\s+/g, " ");
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        curr[j - 1] + 1,
        prev[j] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

/**
 * Provides an automatic comparison aid for Q&A and Fill-in-the-Blank cards
 * without locking the user's self-assessment rating when answers are semantically equivalent.
 */
export function compareTypedAnswer(
  userAnswer: string,
  expectedAnswer: string,
): AnswerComparisonResult {
  const normUser = normalizeAnswerText(userAnswer);
  const normExpected = normalizeAnswerText(expectedAnswer);

  if (!normUser) {
    return {
      level: "different",
      similarity: 0,
      message: "No typed answer provided — compare with the expected answer and rate honestly.",
    };
  }

  if (normUser === normExpected) {
    return {
      level: "exact",
      similarity: 1,
      message: "Exact match.",
    };
  }

  const maxLen = Math.max(normUser.length, normExpected.length);
  const dist = levenshteinDistance(normUser, normExpected);
  const charSimilarity = maxLen > 0 ? 1 - dist / maxLen : 0;

  const userTokens = new Set(normUser.split(" ").filter(Boolean));
  const expectedTokens = new Set(normExpected.split(" ").filter(Boolean));
  let intersection = 0;
  for (const token of userTokens) {
    if (expectedTokens.has(token)) {
      intersection++;
    }
  }
  const tokenUnion = new Set([...userTokens, ...expectedTokens]).size;
  const tokenSimilarity = tokenUnion > 0 ? intersection / tokenUnion : 0;

  const similarity = Math.max(charSimilarity, tokenSimilarity);

  if (similarity >= 0.72) {
    return {
      level: "close",
      similarity,
      message: "Close match — check minor phrasing differences and choose your rating.",
    };
  }

  return {
    level: "different",
    similarity,
    message: "Differs from the reference wording — if semantically equivalent, rate accordingly.",
  };
}
