import { RiFile2Line } from "react-icons/ri";

function FileNameLabel({ fileName }: { fileName: string }) {
  return (
    <div className="rounded-2xl overflow-hidden mt-2">
      <div className="w-full h-px bg-linear-to-r via-transparent from-primarry/20 to-transparent" />
      <div className="flex gap-1 items-center ">
        <span className="text-lg text-primarry rounded-2xl  ">
          <RiFile2Line />
        </span>
        <span className="text-xs px-2 py-1 wrap-break-word max-w-full truncate">
          {fileName}
        </span>
      </div>
      <div className="w-full h-px bg-linear-to-r  from-primarry/20 via-transparent to-transparent" />
    </div>
  );
}

export default FileNameLabel;
