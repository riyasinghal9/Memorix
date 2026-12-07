import { useEffect, useRef, useState } from "react";
import {
  CHALLENGE_TAGS,
  COGNITIVE_TAGS,
  DIFFICULTY_TAGS,
  MEMORY_BEHAVIOR_TAGS,
  type CardCategory,
  type ChallengeTag,
  type DifficultyTag,
  type MemoryBehaviorTag,
} from "@flashcards/shared";

type TagOption<T extends string> = {
  readonly value: T;
  readonly label: string;
  readonly description?: string;
};

type TaggedOptionDropdownProps<T extends string> = {
  value: T | "";
  onChange: (value: any) => void;
  labelId: string;
  options: readonly TagOption<T>[];
  disabled?: boolean;
  allowEmpty?: boolean;
  placeholder?: string;
  emptyLabel?: string;
};

function TaggedOptionDropdown<T extends string>({
  value,
  onChange,
  labelId,
  options,
  disabled = false,
  allowEmpty = false,
  placeholder = "Select an option",
  emptyLabel = "None",
}: TaggedOptionDropdownProps<T>) {
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const selectedTag = options.find((tag) => tag.value === value);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsidePointerDown(event: MouseEvent) {
      if (detailsRef.current && !detailsRef.current.contains(event.target as Node)) {
        detailsRef.current.open = false;
      }
    }
    document.addEventListener("mousedown", handleOutsidePointerDown);
    return () => document.removeEventListener("mousedown", handleOutsidePointerDown);
  }, [isOpen]);

  return (
    <details
      ref={detailsRef}
      className="memory-behavior-dropdown"
      aria-labelledby={labelId}
      aria-disabled={disabled}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary
        className="memory-behavior-summary"
        tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) event.preventDefault();
        }}
      >
        {selectedTag ? (
          <span className="memory-behavior-selected">
            <strong>{selectedTag.label}</strong>
            {selectedTag.description && <span>{selectedTag.description}</span>}
          </span>
        ) : (
          <span className="memory-behavior-placeholder">{placeholder}</span>
        )}
      </summary>
      <div className="memory-behavior-options" role="listbox" aria-labelledby={labelId}>
        {allowEmpty && (
          <button
            type="button"
            className="memory-behavior-option"
            role="option"
            aria-selected={!value}
            disabled={disabled}
            onClick={(event) => {
              onChange("");
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
          >
            <strong>{emptyLabel}</strong>
          </button>
        )}
        {options.map((tag) => (
          <button
            key={tag.value}
            type="button"
            className="memory-behavior-option"
            role="option"
            aria-selected={value === tag.value}
            disabled={disabled}
            onClick={(event) => {
              onChange(tag.value);
              event.currentTarget.closest("details")?.removeAttribute("open");
            }}
          >
            <strong>{tag.label}</strong>
            {tag.description && <span>{tag.description}</span>}
          </button>
        ))}
      </div>
    </details>
  );
}

type MemoryBehaviorTagDropdownProps = {
  value: MemoryBehaviorTag | string;
  onChange: (value: any) => void;
  labelId: string;
  options?: readonly TagOption<string>[];
  disabled?: boolean;
};

export function MemoryBehaviorTagDropdown({
  value,
  onChange,
  labelId,
  options = MEMORY_BEHAVIOR_TAGS,
  disabled = false,
}: MemoryBehaviorTagDropdownProps) {
  return (
    <TaggedOptionDropdown
      value={value}
      onChange={onChange}
      labelId={labelId}
      options={options}
      disabled={disabled}
      allowEmpty
      placeholder="Select a tag"
      emptyLabel="No tag"
    />
  );
}

type CognitiveTagDropdownProps = {
  value: CardCategory | string;
  onChange: (value: any) => void;
  labelId: string;
  options?: readonly TagOption<string>[];
  disabled?: boolean;
};

export function CognitiveTagDropdown({
  value,
  onChange,
  labelId,
  options = COGNITIVE_TAGS,
  disabled = false,
}: CognitiveTagDropdownProps) {
  return (
    <TaggedOptionDropdown
      value={value}
      onChange={onChange}
      labelId={labelId}
      options={options}
      disabled={disabled}
      allowEmpty={false}
      placeholder="Select a cognitive tag"
    />
  );
}

type ChallengeTagDropdownProps = {
  value: ChallengeTag | string;
  onChange: (value: any) => void;
  labelId: string;
  options?: readonly TagOption<string>[];
  disabled?: boolean;
};

export function ChallengeTagDropdown({
  value,
  onChange,
  labelId,
  options = CHALLENGE_TAGS,
  disabled = false,
}: ChallengeTagDropdownProps) {
  return (
    <TaggedOptionDropdown
      value={value}
      onChange={onChange}
      labelId={labelId}
      options={options}
      disabled={disabled}
      allowEmpty
      placeholder="Select a challenge tag"
      emptyLabel="No tag"
    />
  );
}

type DifficultyTagDropdownProps = {
  value: DifficultyTag | string;
  onChange: (value: any) => void;
  labelId: string;
  options?: readonly TagOption<string>[];
  disabled?: boolean;
};

export function DifficultyTagDropdown({
  value,
  onChange,
  labelId,
  options = DIFFICULTY_TAGS,
  disabled = false,
}: DifficultyTagDropdownProps) {
  return (
    <TaggedOptionDropdown
      value={value}
      onChange={onChange}
      labelId={labelId}
      options={options}
      disabled={disabled}
      allowEmpty
      placeholder="Select difficulty tag"
      emptyLabel="No tag"
    />
  );
}
