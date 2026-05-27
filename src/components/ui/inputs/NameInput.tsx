"use client";

import { Dispatch, SetStateAction, useState } from "react";

interface NameInputProps {
  userName: string;
  setUserName: Dispatch<SetStateAction<string>>;
}

function NameInput({ setUserName, userName }: NameInputProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <div className="relative  ">
      <input
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        value={userName}
        onChange={(e) => setUserName(e.target.value)}
        required
        className="
        outline-none
        border-primarry border-2
        focus:border-secondary
        px-3 py-2
        rounded-md
        shadow-[0px_0px_5px_1px] shadow-primarry focus:shadow-secondary
        "
        type="text"
        maxLength={20}
        name="name"
        id="name"
      />
      <label
        htmlFor="name"
        className={` absolute transition-all duration-150 font-semibold top-0 left-1 rounded-lg bg-neutral-900/80 backdrop-blur-md px-2  -translate-y-1/2 pointer-events-none ${isFocused ? " text-secondary text-xs" : " text-primarry text-sm"}`}
      >
        Your Name
      </label>
    </div>
  );
}

export default NameInput;
