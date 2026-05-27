import { MouseEvent } from "react";
import { RiMailSendFill } from "react-icons/ri";
import Button from "./Button";

type ShareButtonProps = {
  handleClick: (event: MouseEvent) => void;
  isSavingTheText: boolean;
  rounded?: boolean;
};

function ShareButton({
  handleClick,
  isSavingTheText,
  rounded,
}: ShareButtonProps) {
  return (
    <Button
      className={`grow-0  ${rounded ? "rounded-full" : ""} p-3!`}
      disabled={isSavingTheText}
      onClick={(e) => {
        handleClick(e);
      }}
    >
      {isSavingTheText ? (
        <span className="flex items-center gap-2">
          <svg
            className="w-5 h-5 text-primarry animate-spin"
            viewBox="0 0 50 50"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="25"
              cy="25"
              r="20"
              stroke="currentColor"
              strokeWidth="5"
              fill="none"
            />
            <path
              className="opacity-100"
              fill="currentColor"
              d="M25 5a20 20 0 0120 20h-5a15 15 0 10-15-15V5z"
            />
          </svg>
        </span>
      ) : (
        <RiMailSendFill className="size-3 sm:size-5" />
      )}
    </Button>
  );
}

export default ShareButton;
