import { ButtonHTMLAttributes, ReactNode } from "react";

type ScanButtonProps = {
  className?: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

function ScanButton({ className, children, ...otherProps }: ScanButtonProps) {
  return (
    <button
      data-text="Awesome"
      className={` scanButton ${className}`}
      {...otherProps}
    >
      <span className="actual-text">&nbsp;{children}&nbsp;</span>
      <span aria-hidden="true" className="hover-text">
        &nbsp;{children}&nbsp;
      </span>
    </button>
  );
}

export default ScanButton;
