function PatchNumber({ patchNumber }: { patchNumber: number }) {
  return (
    <div className="text-sm flex items-center justify-center bg-primarry/10 text-primarry border border-primarry/40 w-fit px-2 py-1 rounded-l-2xl font-bold">
      {patchNumber}
    </div>
  );
}

export default PatchNumber;
