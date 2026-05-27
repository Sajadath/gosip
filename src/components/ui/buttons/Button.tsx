import { ButtonHTMLAttributes, ReactNode } from "react";

type EnvButtonProps = {
  className?: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

function Button({ className, children, ...otherProps }: EnvButtonProps) {
  return (
    <button
      className={` transition-all duration-300 hover:bg-primarry hover:text-black cursor-pointer border-2 border-primarry py-2 px-4 rounded-2xl bg-transparent text-primarry backdrop-blur-sm font-bold shadow-primarry shadow-[0px_0px_10px,inset_0_0_6px] ${className}`}
      {...otherProps}
    >
      {children}
    </button>
  );
}

export default Button;
