import PatchNumber from "./PatchNumber";

function PatchDetail({
  patchNumber,
  patchInfo,
}: {
  patchNumber: number;
  patchInfo: string;
}) {
  return (
    <div className="flex items-stretch max-w-125">
      <PatchNumber patchNumber={patchNumber} />
      <p className="pl-3 grow text-xs border-y border-primarry/40 py-2">
        {patchInfo}
      </p>
    </div>
  );
}

export default PatchDetail;
