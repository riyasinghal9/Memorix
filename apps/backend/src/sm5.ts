// Grade mapping: 1=Again, 3=Hard, 4=Good, 5=Easy
export type Grade = 1 | 3 | 4 | 5;

export type Sm5State = {
  easeFactor: number; // EF (ease factor, typically starts at 2.5)
  intervalDays: number; // I (current interval in days)
  repetitions: number; // n (number of successful repetitions)
};

export type Sm5Config = {
  initialEaseFactor?: number; // Default: 2.5
  minEaseFactor?: number; // Default: 1.3
  maxEaseFactor?: number; // Default: 2.5 (can be higher)
  againInterval?: number; // Default: 1 day
  hardIntervalMultiplier?: number; // Default: 1.2 (Hard gives shorter interval)
  easyBonus?: number; // Default: 1.3 (Easy gives bonus to EF)
};

const DEFAULT_CONFIG: Required<Sm5Config> = {
  initialEaseFactor: 2.0,
  minEaseFactor: 1.3,
  maxEaseFactor: 2.0,
  againInterval: 1,
  hardIntervalMultiplier: 1.0,
  easyBonus: 1.1,
};

/**
 * SM-5 algorithm (improved SM-2 variant) for spaced repetition.
 * 
 * Grade meanings:
 * - 1 (Again): Failed - reset repetitions, interval = 1 day
 * - 3 (Hard): Difficult - reduce ease factor slightly, shorter interval
 * - 4 (Good): Correct - standard progression
 * - 5 (Easy): Too easy - increase ease factor, longer interval
 * 
 * Algorithm:
 * - Ease Factor (EF) adjusts based on performance
 * - Intervals increase exponentially: 1 day → 6 days → EF * previous interval
 * - Hard grade uses a multiplier to give shorter intervals
 * - Easy grade gives a bonus to ease factor
 */
export function sm5Next(state: Sm5State, grade: Grade, config: Sm5Config = {}): Sm5State {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  let ef = state.easeFactor;
  let intervalDays: number;
  let repetitions: number;

  // Handle "Again" (grade 1) - complete failure, reset
  if (grade === 1) {
    // Slightly decrease ease factor on failure
    ef = Math.max(cfg.minEaseFactor, ef - 0.2);
    return {
      easeFactor: ef,
      intervalDays: cfg.againInterval,
      repetitions: 0,
    };
  }

  // Handle "Hard" (grade 3) - correct but difficult
  if (grade === 3) {
    // Slightly decrease ease factor
    ef = Math.max(cfg.minEaseFactor, ef - 0.15);
    const n = state.repetitions;
    
    if (n === 0) {
      // First review: 1 day
      intervalDays = cfg.againInterval;
      repetitions = 1;
    } else if (n === 1) {
      // Second review: 3 days
      intervalDays = 3;
      repetitions = 2;
    } else {
      // Subsequent: use reduced interval (multiply by EF * hardMultiplier), cap at 90 days
      intervalDays = Math.min(90, Math.max(1, Math.round(state.intervalDays * ef * cfg.hardIntervalMultiplier)));
      repetitions = n + 1;
    }
    
    return { easeFactor: ef, intervalDays, repetitions };
  }

  // Handle "Good" (grade 4) - standard correct answer
  if (grade === 4) {
    // Standard ease factor update (SM-2 formula)
    ef = ef + (0.1 - (5 - 4) * (0.08 + (5 - 4) * 0.02));
    ef = Math.max(cfg.minEaseFactor, Math.min(cfg.maxEaseFactor, ef));
    
    const n = state.repetitions + 1;
    
    if (n === 1) {
      intervalDays = 1;
    } else if (n === 2) {
      intervalDays = 4;
    } else {
      intervalDays = Math.min(90, Math.round(state.intervalDays * ef));
    }
    
    return { easeFactor: ef, intervalDays, repetitions: n };
  }

  // Handle "Easy" (grade 5) - too easy, increase difficulty
  if (grade === 5) {
    // Bonus to ease factor
    ef = ef + 0.15;
    ef = Math.max(cfg.minEaseFactor, Math.min(cfg.maxEaseFactor * cfg.easyBonus, ef));
    
    const n = state.repetitions + 1;
    
    if (n === 1) {
      intervalDays = 2; // Longer than Good on first review
    } else if (n === 2) {
      intervalDays = 5; // Longer than Good on second review
    } else {
      // Use bonus multiplier for interval, cap at 90 days
      intervalDays = Math.min(90, Math.round(state.intervalDays * ef * cfg.easyBonus));
    }
    
    return { easeFactor: ef, intervalDays, repetitions: n };
  }

  // Fallback (shouldn't happen with proper types)
  return state;
}

/**
 * Initialize SM-5 state for a new card
 */
export function sm5Init(config: Sm5Config = {}): Sm5State {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  return {
    easeFactor: cfg.initialEaseFactor,
    intervalDays: 0,
    repetitions: 0,
  };
}

// ============================================================================
// ENHANCED ADAPTIVE SPACED REPETITION ALGORITHM
// Addresses limitations of SM-2/SM-5:
// 1. Per-card difficulty rating (not just ease factor)
// 2. Better lapse handling (graduated recovery instead of hard reset)
// 3. Retention rate optimization (target ~90% retention)
// 4. Performance history tracking
// 5. Adaptive intervals based on difficulty
// 6. Better initial scheduling
// ============================================================================

export type ReviewContext = {
  elapsedDays?: number;
  responseTimeMs?: number | null;
};

export type EnhancedState = {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  difficulty: number; // 0.1 (easy) to 0.9 (hard), seeded from Card Builder metadata
  lapseCount: number;
  consecutiveCorrect: number;
  totalReviews: number;
  lastGrade: number | null;

  // Dynamic retention & exam fields
  recallProbability: number; // Probability of recalling the card (0.0 to 1.0)
  forgettingFrequency: number; // Count of forgetting occurrences
  examRepeatProbability: number; // Probability of repeating for exams (0.0 to 1.0)
  nextDueMinutes?: number; // Optional sub-day step (e.g. 10 min on Again)
};

export type EnhancedConfig = {
  targetRetention?: number; // Target retention rate (0.85-0.95), default 0.9
  initialDifficulty?: number; // Default 0.3 (moderate)
  difficultyWeight?: number; // How much difficulty affects intervals (0.0-1.0), default 0.5
  lapsePenalty?: number; // How much to reduce interval after lapse, default 0.5
  minInterval?: number; // Minimum interval in days, default 1
  maxInterval?: number; // Maximum interval in days, default 365
  easeFactorMin?: number; // Default 1.3
  easeFactorMax?: number; // Default 2.5
  consecutiveBonus?: number; // Bonus multiplier after N consecutive correct, default 1.1
  consecutiveThreshold?: number; // N consecutive correct for bonus, default 5
};

const DEFAULT_ENHANCED_CONFIG: Required<EnhancedConfig> = {
  targetRetention: 0.9,
  initialDifficulty: 0.3,
  difficultyWeight: 0.6,
  lapsePenalty: 0.5,
  minInterval: 1,
  maxInterval: 90,
  easeFactorMin: 1.3,
  easeFactorMax: 2.0,
  consecutiveBonus: 1.03,
  consecutiveThreshold: 5,
};

/**
 * Calculate optimal interval based on retention rate and difficulty.
 * Uses exponential backoff adjusted by difficulty and ease factor.
 */
function calculateOptimalInterval(
  state: EnhancedState,
  grade: Grade,
  config: Required<EnhancedConfig>
): number {
  const { difficulty, easeFactor, repetitions, consecutiveCorrect } = state;
  
  // Base interval calculation
  let interval: number;
  
  if (repetitions === 0) {
    // First review: 1-2 days based on difficulty
    interval = 1 + (1 - difficulty) * 1;
  } else if (repetitions === 1) {
    // Second review: 3-5 days based on difficulty
    interval = 3 + (1 - difficulty) * 2;
  } else {
    // Subsequent reviews: controlled growth with difficulty dampening
    const baseInterval = state.intervalDays * easeFactor;
    
    // Stronger difficulty dampening for shorter intervals
    const difficultyAdjustment = 1 - (difficulty * config.difficultyWeight);
    interval = baseInterval * (0.4 + difficultyAdjustment * 0.35);
    
    // Apply consecutive correct bonus
    if (consecutiveCorrect >= config.consecutiveThreshold) {
      interval *= config.consecutiveBonus;
    }
  }
  
  // Grade-specific adjustments
  if (grade === 3) {
    // Hard: reduce interval by 40-50% based on difficulty
    interval *= 0.5 + (difficulty * 0.1);
  } else if (grade === 5) {
    // Easy: slight increase only
    interval *= 1.1 + (1 - difficulty) * 0.1;
  }
  
  // Clamp to min/max
  return Math.max(config.minInterval, Math.min(config.maxInterval, Math.round(interval)));
}

/**
 * Update difficulty rating based on performance.
 * Difficulty increases when card is hard/forgotten, decreases when easy.
 */
function updateDifficulty(
  currentDifficulty: number,
  grade: Grade,
  lapseCount: number,
  config: Required<EnhancedConfig>
): number {
  let newDifficulty = currentDifficulty;
  
  if (grade === 1) {
    // Again: increase difficulty significantly
    newDifficulty += 0.15 + (lapseCount * 0.05);
  } else if (grade === 3) {
    // Hard: increase difficulty slightly
    newDifficulty += 0.08;
  } else if (grade === 4) {
    // Good: slight decrease if consistently good
    newDifficulty -= 0.02;
  } else if (grade === 5) {
    // Easy: decrease difficulty
    newDifficulty -= 0.1;
  }
  
  // Clamp difficulty between 0.0 and 1.0
  return Math.max(0.0, Math.min(1.0, newDifficulty));
}

/**
 * Update ease factor with difficulty-aware adjustments.
 */
function updateEaseFactor(
  currentEf: number,
  grade: Grade,
  difficulty: number,
  config: Required<EnhancedConfig>
): number {
  let ef = currentEf;
  
  // Base SM-2 style adjustment
  if (grade === 1) {
    ef -= 0.2 + (difficulty * 0.1); // More penalty for harder cards
  } else if (grade === 3) {
    ef -= 0.15 + (difficulty * 0.05);
  } else if (grade === 4) {
    // Standard SM-2 formula
    ef = ef + (0.1 - (5 - 4) * (0.08 + (5 - 4) * 0.02));
  } else if (grade === 5) {
    ef += 0.15 - (difficulty * 0.05); // Less bonus for harder cards
  }
  
  // Clamp ease factor
  return Math.max(config.easeFactorMin, Math.min(config.easeFactorMax, ef));
}

/**
 * Enhanced adaptive spaced repetition algorithm.
 * 
 * Improvements over SM-2/SM-5:
 * 1. Per-card difficulty tracking (auto-adjusted)
 * 2. Graduated lapse recovery (not hard reset)
 * 3. Retention-optimized intervals
 * 4. Performance history awareness
 * 5. Adaptive ease factor based on difficulty
 * 6. Consecutive correct bonus
 */
export function enhancedSm5Next(
  state: EnhancedState,
  grade: Grade,
  config: EnhancedConfig = {},
  context: ReviewContext = {}
): EnhancedState {
  const cfg = { ...DEFAULT_ENHANCED_CONFIG, ...config };

  let {
    easeFactor,
    intervalDays,
    repetitions,
    difficulty,
    lapseCount,
    consecutiveCorrect,
    totalReviews,
  } = state;

  totalReviews += 1;

  const elapsedDays = Math.max(0, context.elapsedDays ?? 0);
  const currentStability = repetitions === 0 ? 0 : Math.max(1, intervalDays);
  const retrievability =
    repetitions === 0 || currentStability <= 0
      ? 0
      : Math.pow(0.9, elapsedDays / currentStability);

  // Response-time fluency multiplier
  const rt = context.responseTimeMs;
  let fluencyMult = 1.0;
  if (rt != null && rt > 0) {
    if (grade >= 4 && rt < 6000) {
      fluencyMult = 1.15;
    } else if (grade >= 3 && rt > 20000) {
      fluencyMult = 0.85;
    }
  }

  // Handle "Again" (grade 1) -> same-session re-learning in 10 minutes
  if (grade === 1) {
    lapseCount += 1;
    consecutiveCorrect = 0;
    repetitions = 0;

    difficulty = updateDifficulty(difficulty, grade, lapseCount, cfg);
    easeFactor = updateEaseFactor(easeFactor, grade, difficulty, cfg);

    const examRepeatProbability = Math.max(
      state.examRepeatProbability,
      calculateExamRepeatProbability(difficulty, lapseCount, totalReviews, consecutiveCorrect)
    );

    return {
      easeFactor,
      intervalDays: 1,
      nextDueMinutes: 10,
      repetitions,
      difficulty,
      lapseCount,
      consecutiveCorrect,
      totalReviews,
      lastGrade: grade,
      recallProbability: 0.2,
      forgettingFrequency: lapseCount,
      examRepeatProbability,
    };
  }

  // Successful recall (Hard=3, Good=4, Easy=5)
  const prevRepetitions = repetitions;
  if (lapseCount > 0) {
    lapseCount = Math.max(0, lapseCount - 1);
  }

  consecutiveCorrect += 1;
  repetitions += 1;

  difficulty = updateDifficulty(difficulty, grade, lapseCount, cfg);
  easeFactor = updateEaseFactor(easeFactor, grade, difficulty, cfg);

  // Compute next FSRS-style stability (days at 90% retrievability)
  let nextStability: number;
  if (prevRepetitions === 0) {
    if (grade === 3) {
      nextStability = 1;
    } else if (grade === 5) {
      nextStability = Math.max(2, (5.0 - difficulty * 2.0) * fluencyMult);
    } else {
      nextStability = Math.max(1, (3.0 - difficulty * 1.5) * fluencyMult);
    }
  } else {
    const gradeFactor = grade === 3 ? 0.8 : grade === 5 ? 1.3 : 1.0;
    const spacingBonus = 1 + (1 - retrievability) * 1.6;
    const difficultyFactor = Math.max(0.35, 1.15 - difficulty * 0.75);
    const growth = Math.max(
      1.1,
      (1 + easeFactor * 0.45 * difficultyFactor * spacingBonus) * gradeFactor * fluencyMult
    );
    nextStability = Math.min(cfg.maxInterval, Math.max(currentStability + 1, currentStability * growth));
  }

  const examRepeatProbability = Math.max(
    state.examRepeatProbability,
    calculateExamRepeatProbability(difficulty, lapseCount, totalReviews, consecutiveCorrect)
  );
  // Schedule slightly earlier (93% retention) for high-yield / PYQ cards
  const targetRetention = examRepeatProbability >= 0.7 ? 0.93 : 0.9;
  const rawInterval = nextStability * (Math.log(targetRetention) / Math.log(0.9));
  intervalDays = Math.max(1, Math.min(cfg.maxInterval, Math.round(rawInterval)));

  const recallProbability = calculateRecallProbability(
    grade, difficulty, consecutiveCorrect, totalReviews, lapseCount
  );

  return {
    easeFactor,
    intervalDays,
    repetitions,
    difficulty,
    lapseCount,
    consecutiveCorrect,
    totalReviews,
    lastGrade: grade,
    recallProbability,
    forgettingFrequency: lapseCount,
    examRepeatProbability,
  };
}

/**
 * Calculate recall probability using Ebbinghaus forgetting curve
 * R = e^(-t/S) where:
 * - t = time since review (we use 0 for just-reviewed cards)
 * - S = stability (based on interval, repetitions, and ease factor)
 * 
 * For a just-reviewed card, we estimate based on performance history
 */
function calculateRecallProbability(
  grade: Grade,
  difficulty: number,
  consecutiveCorrect: number,
  totalReviews: number,
  lapseCount: number
): number {
  if (totalReviews === 0) {
    // New card - no recall probability yet (user hasn't seen it)
    return 0.0;
  }
  
  // Base recall probability after successful review
  let recall = 0.9; // Target 90% retention
  
  // Adjust based on grade
  if (grade === 1) {
    recall = 0.3; // Failed - low recall
  } else if (grade === 3) {
    recall = 0.6; // Hard - moderate recall
  } else if (grade === 4) {
    recall = 0.85; // Good - high recall
  } else if (grade === 5) {
    recall = 0.95; // Easy - very high recall
  }
  
  // Adjust based on difficulty (harder cards = lower recall)
  recall *= (1 - difficulty * 0.3);
  
  // Adjust based on consecutive correct (more = higher confidence)
  const confidenceBonus = Math.min(consecutiveCorrect * 0.02, 0.1);
  recall += confidenceBonus;
  
  // Penalize based on lapse history
  const lapsePenalty = Math.min(lapseCount * 0.05, 0.2);
  recall -= lapsePenalty;
  
  return Math.max(0.0, Math.min(1.0, recall));
}

/**
 * Calculate exam repeat probability based on:
 * - Difficulty of the card
 * - Forgetting frequency (lapse count)
 * - How important the card is (based on review patterns)
 */
function calculateExamRepeatProbability(
  difficulty: number,
  lapseCount: number,
  totalReviews: number,
  consecutiveCorrect: number
): number {
  if (totalReviews === 0) {
    // New card - moderate exam probability (unknown importance)
    return 0.5;
  }
  
  // Base probability from difficulty
  let examProb = difficulty * 0.5; // Harder cards more likely in exams
  
  // Cards that are frequently forgotten are likely important
  const lapseRatio = totalReviews > 0 ? lapseCount / totalReviews : 0;
  examProb += lapseRatio * 0.3;
  
  // Cards reviewed many times are likely important
  const reviewImportance = Math.min(totalReviews / 20, 0.2);
  examProb += reviewImportance;
  
  // Cards consistently correct are well-learned (lower exam priority)
  if (consecutiveCorrect >= 5) {
    examProb *= 0.7;
  }
  
  return Math.max(0.0, Math.min(1.0, examProb));
}

export type CardMetadataHints = {
  difficultyTag?: string | null;
  challengeTag?: string | null;
  memoryBehaviorTag?: string | null;
  forgetabilityProbability?: number | null;
  repeatProbability?: number | null;
  isPyq?: boolean | null;
};

/**
 * Derive initial difficulty and exam-repeat probability from Card Builder metadata.
 */
export function deriveInitialFromCardMetadata(hints?: CardMetadataHints): {
  initialDifficulty: number;
  initialExamRepeatProbability: number;
} {
  if (!hints) return { initialDifficulty: 0.3, initialExamRepeatProbability: 0.5 };

  const tag = (hints.difficultyTag || "").toLowerCase();
  let diff =
    tag.includes("very_hard") || tag.includes("very hard")
      ? 0.72
      : tag.includes("hard")
        ? 0.55
        : tag.includes("easy")
          ? 0.16
          : 0.3;

  if (typeof hints.forgetabilityProbability === "number" && Number.isFinite(hints.forgetabilityProbability)) {
    const forgetNorm = Math.max(0, Math.min(1, hints.forgetabilityProbability / 100));
    diff = diff * 0.55 + forgetNorm * 0.45;
  }

  const challenge = (hints.challengeTag || "").toLowerCase();
  const behavior = (hints.memoryBehaviorTag || "").toLowerCase();
  if (challenge.includes("trap") || challenge.includes("confus") || behavior.includes("volatile") || behavior.includes("rote")) {
    diff += 0.08;
  }

  const initialDifficulty = Math.max(0.1, Math.min(0.85, Math.round(diff * 100) / 100));

  let examProb = 0.5;
  if (typeof hints.repeatProbability === "number" && hints.repeatProbability > 0) {
    examProb = Math.max(0.1, Math.min(1.0, hints.repeatProbability / 100));
  } else if (hints.isPyq) {
    examProb = 0.75;
  }

  return { initialDifficulty, initialExamRepeatProbability: examProb };
}

/**
 * Initialize enhanced state for a new card
 */
export function enhancedSm5Init(config: EnhancedConfig = {}, hints?: CardMetadataHints): EnhancedState {
  const cfg = { ...DEFAULT_ENHANCED_CONFIG, ...config };
  const derived = deriveInitialFromCardMetadata(hints);
  return {
    easeFactor: 2.5,
    intervalDays: 0,
    repetitions: 0,
    difficulty: hints ? derived.initialDifficulty : cfg.initialDifficulty,
    lapseCount: 0,
    consecutiveCorrect: 0,
    totalReviews: 0,
    lastGrade: null,

    // New fields - properly initialized
    recallProbability: 0.0, // New cards have 0 recall (not yet learned)
    forgettingFrequency: 0,
    examRepeatProbability: derived.initialExamRepeatProbability,
  };
}


