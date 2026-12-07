import { DEFAULT_CARD_BUILDER_CONFIG, PYQ_MONTH_OPTIONS, type PyqExamConfigItem, type PyqMonth } from "@flashcards/shared";

type PyqSelectorProps = {
  isPyq: boolean;
  pyqExam: string;
  pyqOtherExam: string;
  pyqMonth: PyqMonth | "";
  pyqYear: string;
  onTogglePyq: (next: boolean) => void;
  onExamChange: (next: any) => void;
  onOtherExamChange: (next: string) => void;
  onMonthChange: (next: PyqMonth | "") => void;
  onYearChange: (next: string) => void;
  examOptions?: readonly PyqExamConfigItem[];
  minYear?: number;
  idPrefix: string;
  disabled?: boolean;
};

function buildPyqYearOptions(currentValue: string, minYear: number): string[] {
  const maxYear = new Date().getFullYear();
  const safeMin = Math.min(maxYear, Math.max(1970, minYear));
  const years: string[] = [];
  for (let year = maxYear; year >= safeMin; year -= 1) {
    years.push(String(year));
  }
  if (currentValue && !years.includes(currentValue)) {
    years.push(currentValue);
  }
  return years;
}

/** Compact PYT (Previous Year Topic) selector with conditional exam, month, and year dropdowns. */
export function PyqSelector({
  isPyq,
  pyqExam,
  pyqOtherExam,
  pyqMonth,
  pyqYear,
  onTogglePyq,
  onExamChange,
  onOtherExamChange,
  onMonthChange,
  onYearChange,
  examOptions = DEFAULT_CARD_BUILDER_CONFIG.pyqExams,
  minYear = DEFAULT_CARD_BUILDER_CONFIG.pyqMinYear,
  idPrefix,
  disabled = false,
}: PyqSelectorProps) {
  const yearOptions = buildPyqYearOptions(pyqYear, minYear);
  const selectedExamConfig = examOptions.find((exam) => exam.value === pyqExam);
  const showMonths = Boolean(selectedExamConfig?.hasMonths ?? (pyqExam === "INICET"));

  return (
    <div className="pyq-selector">
      <div className="pyq-toggle-pills" role="radiogroup" aria-label="Is this a Previous Year Topic">
        {[
          { value: false, label: "No" },
          { value: true, label: "Yes" },
        ].map((option) => {
          const active = isPyq === option.value;
          return (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={active}
              className={`difficulty-pill${active ? " is-active" : ""}`}
              onClick={() => onTogglePyq(option.value)}
              disabled={disabled}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {isPyq && (
        <div className="pyq-extra-fields">
          <div className="pyq-details-row">
            <select
              id={`${idPrefix}-pyq-exam`}
              aria-label="PYT Exam"
              className="create-card-input"
              value={pyqExam}
              onChange={(event) => {
                const nextExam = event.target.value;
                onExamChange(nextExam);
                const nextCfg = examOptions.find((exam) => exam.value === nextExam);
                if (!(nextCfg?.hasMonths ?? (nextExam === "INICET"))) onMonthChange("");
              }}
              disabled={disabled}
            >
              <option value="">Select exam</option>
              {examOptions.map((exam) => (
                <option key={exam.value} value={exam.value}>{exam.label}</option>
              ))}
            </select>
            <select
              id={`${idPrefix}-pyq-year`}
              aria-label="PYT Year"
              className="create-card-input"
              value={pyqYear}
              onChange={(event) => onYearChange(event.target.value)}
              disabled={disabled}
            >
              <option value="">Select year</option>
              {yearOptions.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
          {showMonths && (
            <select
              id={`${idPrefix}-pyq-month`}
              aria-label="Exam Month"
              className="create-card-input"
              value={pyqMonth}
              onChange={(event) => onMonthChange(event.target.value as PyqMonth | "")}
              disabled={disabled}
            >
              <option value="">Select month</option>
              {PYQ_MONTH_OPTIONS.map((month) => (
                <option key={month.value} value={month.value}>{month.label}</option>
              ))}
            </select>
          )}
          {pyqExam === "OTHER" && (
            <input
              id={`${idPrefix}-pyq-other`}
              aria-label="Other PYT Exam Name"
              className="create-card-input"
              placeholder="Specify exam name"
              value={pyqOtherExam}
              maxLength={120}
              onChange={(event) => onOtherExamChange(event.target.value)}
              disabled={disabled}
            />
          )}
        </div>
      )}
    </div>
  );
}
