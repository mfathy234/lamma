/** Asks before something is lost. The question and its button both name the thing. */
import { useRef, useState } from "react";
import { useUi } from "./context";

interface Question {
  readonly title: string;
  readonly text: string;
  readonly yes: string;
  /** What not doing it is called, where "Keep it" makes no sense. */
  readonly no?: string;
  readonly act: () => void;
}

export function useConfirm() {
  const { t } = useUi();
  const dialog = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const ask = (next: Question) => {
    setQuestion(next);
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();
  const box = (
    <dialog ref={dialog} aria-labelledby="question">
      <h2 id="question">{question?.title}</h2>
      <p>{question?.text}</p>
      <div className="choices">
        <button type="button" className="secondary" autoFocus onClick={close}>
          {question?.no ?? t("Keep it", "إبقاء")}
        </button>
        <button type="button" className="danger" onClick={() => { close(); question?.act(); }}>
          {question?.yes}
        </button>
      </div>
    </dialog>
  );
  return { ask, box };
}
