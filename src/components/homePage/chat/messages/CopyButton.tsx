import { MdOutlineContentCopy } from "react-icons/md";
import CoppiedSvg from "./CoppiedSvg";
import { Dispatch, SetStateAction } from "react";

function CopyButton({
  isCoppied,
  copyToClipboard,
  setIsCoppied,
  itemValue,
}: {
  isCoppied: boolean;
  copyToClipboard: (copyLink: string) => Promise<void>;
  setIsCoppied: Dispatch<SetStateAction<boolean>>;
  itemValue: string;
}) {
  return (
    <button
      className="p-2 rounded cursor-pointer hover:scale-120 transition-all duration-300 "
      disabled={isCoppied}
      onClick={async () => {
        await copyToClipboard(itemValue);
        setIsCoppied(true);
      }}
    >
      {isCoppied ? (
        <div>
          <CoppiedSvg />
        </div>
      ) : (
        <div className="flex items-center justify-center gap-2">
          <MdOutlineContentCopy className="size-4 text-primarry  drop-shadow-primarry  drop-shadow-sm" />
        </div>
      )}
    </button>
  );
}

export default CopyButton;
