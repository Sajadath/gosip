"use client";

import SelectEnv from "@/components/entrance/SelectEnv";
import SetNameModal from "@/components/entrance/SetNameModal";
import HomePage from "@/components/homePage/HomePage";
import { useEffect, useState } from "react";

export type DataBaseEnvironment = "local" | "db";
export type Environments = DataBaseEnvironment | "notSelected" | "stream";
function Page() {
  const [environment, setEnvironment] = useState<Environments>("notSelected");
  const [name, setName] = useState<string>("");
  const [initialName, setInitialName] = useState(false);
  const [checkingForName, setCheckingForName] = useState(true);

  useEffect(() => {
    const initializeName = () => {
      const storageName = localStorage.getItem("userName");
      if (storageName?.trim()) {
        setName(storageName);
        setInitialName(true);
      }
      setCheckingForName(false);
    };

    initializeName();
  }, []);

  if (environment === "notSelected")
    return (
      <>
        <div className="min-h-dvh flex items-center justify-center selection:bg-white selection:text-black">
          <SelectEnv setEnvironment={setEnvironment} />
        </div>

        {!initialName && (
          <SetNameModal
            checkingForName={checkingForName}
            name={name}
            setName={setName}
          />
        )}
      </>
    );
  if (environment === "db" || environment === "local") {
    return <HomePage pv dbEnvironment={environment} name={name} />;
  }
}

export default Page;
