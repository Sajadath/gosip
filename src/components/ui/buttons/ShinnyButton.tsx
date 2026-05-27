import type { ReactNode } from "react";
import "./shinnyButton.css";

type ShinyButtonProps = {
  children: ReactNode;
  className?: string;
} & React.ButtonHTMLAttributes<HTMLButtonElement>;

const ShinyButton = ({ children, className, ...props }: ShinyButtonProps) => {
  return (
    <div className="relative ">
      <button className={`btn-shine ${className || ""}`} {...props}>
        {children}
      </button>
    </div>
  );
};

export default ShinyButton;
