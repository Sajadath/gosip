"use client";
import type { Environments } from "@/app/page";
import PatchComponent from "@/components/patch/PatchComponent";
import { useRouter } from "next/navigation";
import type { Dispatch, SetStateAction } from "react";
import ScanButton from "../ui/buttons/ScanButton";
import InstallButton from "./InstallButton";

function SelectEnv({
  setEnvironment,
}: {
  setEnvironment: Dispatch<SetStateAction<Environments>>;
}) {
  const router = useRouter();

  return (
    <div className="flex flex-col gap-8 px-20 pt-20">
      <h1 className="text-2xl text-center ">Select Your Environment </h1>
      <div className="flex flex-col gap-4 items-start">
        <ScanButton onClick={() => setEnvironment("local")}>Chat</ScanButton>
        <ScanButton onClick={() => router.push("/streams")}>Stream</ScanButton>
      </div>
      <InstallButton />
      <PatchComponent />
    </div>
  );
}

export default SelectEnv;
