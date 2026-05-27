import PatchDetail from "./PatchDetail";

const patches = [
  { patchVersion: 0.3, patchInformation: "Audio and video preview" },
  { patchVersion: 0.2, patchInformation: "App styles is changed" },
  { patchVersion: 0.1, patchInformation: "You can now upload files!" },
];

function PatchComponent() {
  return (
    <>
      <h2 className="text-xs text-center font-bold my-3 ">Patch Note</h2>
      <div className=" overflow-y-auto max-h-40">
        <div className="flex flex-col gap-3 items-stretch">
          {patches.map((patch, index) => (
            <PatchDetail
              key={index}
              patchNumber={patch.patchVersion}
              patchInfo={patch.patchInformation}
            />
          ))}
        </div>
      </div>
    </>
  );
}

export default PatchComponent;
