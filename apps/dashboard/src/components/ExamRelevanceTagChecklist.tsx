import { EXAM_RELEVANCE_TAGS } from "@flashcards/shared";

type ExamRelevanceOption = {
  readonly value: string;
  readonly label: string;
};

type ExamRelevanceTagChecklistProps = {
  value: string[];
  onChange: (value: any) => void;
  labelId: string;
  options?: readonly ExamRelevanceOption[];
  disabled?: boolean;
};

/** Two-column checkbox selector for exam relevance tags so all options remain visible without scrolling. */
export function ExamRelevanceTagChecklist({
  value,
  onChange,
  labelId,
  options = EXAM_RELEVANCE_TAGS,
  disabled = false,
}: ExamRelevanceTagChecklistProps) {
  function toggleTag(tagValue: string) {
    if (value.includes(tagValue)) {
      onChange(value.filter((item) => item !== tagValue));
    } else {
      onChange([...value, tagValue]);
    }
  }

  return (
    <div
      className={`exam-relevance-grid${disabled ? " is-disabled" : ""}`}
      role="group"
      aria-labelledby={labelId}
    >
      {options.map((tag) => {
        const checked = value.includes(tag.value);
        return (
          <label key={tag.value} className={`exam-relevance-option${checked ? " is-checked" : ""}`}>
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={() => toggleTag(tag.value)}
            />
            <span>{tag.label}</span>
          </label>
        );
      })}
    </div>
  );
}
