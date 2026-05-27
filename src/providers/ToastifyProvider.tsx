"use client";

import { ReactNode } from "react";
import { ToastContainer } from "react-toastify";

function ToastifyProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <ToastContainer theme="dark" stacked />
    </>
  );
}

export default ToastifyProvider;
