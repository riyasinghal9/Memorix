import type { RepeatProbabilityBreakdown } from "@flashcards/shared";

interface RepeatProbabilityPreviewProps {
  breakdown: RepeatProbabilityBreakdown;
}

export function RepeatProbabilityPreview({ breakdown }: RepeatProbabilityPreviewProps) {
  return (
    <div className="form-group create-card-field" data-testid="repeat-probability-preview">
      <label>
        Repeat Probability <span className="create-card-hint">(auto)</span>
      </label>
      <div className="difficulty-pills" role="group" aria-label="Repeat Probability (auto)">
        {([1, 2, 3, 4] as const).map((tier) => {
          const active = breakdown.level === tier;
          return (
            <button
              key={tier}
              type="button"
              aria-pressed={active}
              className={`difficulty-pill${active ? " is-active" : ""}`}
              disabled
              style={{ cursor: "default", opacity: active ? 1 : 0.65 }}
            >
              {tier}
            </button>
          );
        })}
      </div>
    </div>
  );
}
